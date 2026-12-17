do $phase7_preflight$
begin
  if current_setting('server_version_num')::integer < 120000 then
    raise exception 'Phase 7 requires PostgreSQL 12 or later for stored generated columns.';
  end if;

  if to_regclass('public.daily_goals') is null
    or to_regclass('public.profiles') is null
    or to_regclass('public.projects') is null then
    raise exception 'Phase 7 prerequisites are missing: expected public.daily_goals, public.profiles, and public.projects.';
  end if;

  if exists (
    select 1
    from (values
      ('daily_goals', 'user_id', 'uuid', null::integer, null::integer),
      ('daily_goals', 'date', 'date', null::integer, null::integer),
      ('profiles', 'id', 'uuid', null::integer, null::integer),
      ('projects', 'id', 'uuid', null::integer, null::integer),
      ('projects', 'user_id', 'uuid', null::integer, null::integer),
      ('projects', 'progress', 'numeric', 5, 2)
    ) as required_columns(table_name, column_name, data_type, numeric_precision, numeric_scale)
    left join information_schema.columns as existing_columns
      on existing_columns.table_schema = 'public'
      and existing_columns.table_name = required_columns.table_name
      and existing_columns.column_name = required_columns.column_name
    where existing_columns.column_name is null
      or existing_columns.data_type is distinct from required_columns.data_type
      or (
        required_columns.data_type = 'numeric'
        and (
          existing_columns.numeric_precision is distinct from required_columns.numeric_precision
          or existing_columns.numeric_scale is distinct from required_columns.numeric_scale
        )
      )
  ) then
    raise exception 'Phase 7 prerequisites are incompatible: a required base column is missing or has an unexpected type.';
  end if;

  if exists (
    select 1
    from pg_attribute
    where attrelid = 'public.daily_goals'::regclass
      and attname in ('priority', 'priority_rank')
      and attnum > 0
      and not attisdropped
  ) then
    raise exception 'Phase 7 columns already exist on public.daily_goals; inspect and reconcile them before applying this migration.';
  end if;

  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.daily_goals'::regclass
      and conname in (
        'daily_goals_priority_allowed_check',
        'daily_goals_priority_check',
        'daily_goals_priority_rank_check'
      )
  ) then
    raise exception 'A Phase 7 priority constraint already exists; inspect and reconcile it before applying this migration.';
  end if;

  if to_regclass('public.project_progress_history') is not null then
    raise exception 'public.project_progress_history already exists; inspect and reconcile it before applying this migration.';
  end if;

  if to_regclass('public.daily_goals_user_priority_rank_date_idx') is not null
    or to_regclass('public.project_progress_history_user_recorded_idx') is not null
    or to_regclass('public.project_progress_history_user_project_idx') is not null then
    raise exception 'A Phase 7 index name is already in use; inspect and reconcile it before applying this migration.';
  end if;

  if exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.projects'::regclass
      and tgname = 'projects_record_progress_change'
      and not tgisinternal
  ) then
    raise exception 'The Phase 7 project trigger already exists; inspect and reconcile it before applying this migration.';
  end if;

  if to_regprocedure('public.record_project_progress_change()') is not null then
    raise exception 'The Phase 7 trigger function already exists; inspect and reconcile it before applying this migration.';
  end if;
end;
$phase7_preflight$;

alter table public.daily_goals
  add column priority text not null default 'Medium'
  constraint daily_goals_priority_allowed_check
  check (priority in ('High', 'Medium', 'Low'));

alter table public.daily_goals
  add column priority_rank smallint generated always as (
    case priority
      when 'High' then 1::smallint
      when 'Medium' then 2::smallint
      when 'Low' then 3::smallint
    end
  ) stored not null;

create index daily_goals_user_priority_rank_date_idx
  on public.daily_goals (user_id, priority_rank, date);

create table public.project_progress_history (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null,
  previous_progress numeric(5, 2),
  new_progress numeric(5, 2) not null,
  recorded_at timestamptz not null default now(),
  constraint project_progress_history_pkey primary key (id),
  constraint project_progress_history_user_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade,
  constraint project_progress_history_project_fkey
    foreign key (project_id) references public.projects (id) on delete cascade,
  constraint project_progress_history_new_progress_check
    check (new_progress between 0 and 100)
);

create index project_progress_history_user_recorded_idx
  on public.project_progress_history (user_id, recorded_at desc);
create index project_progress_history_user_project_idx
  on public.project_progress_history (user_id, project_id, recorded_at desc);

create function public.record_project_progress_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.project_progress_history (user_id, project_id, previous_progress, new_progress)
    values (new.user_id, new.id, new.progress, new.progress);
  elsif new.progress is distinct from old.progress then
    insert into public.project_progress_history (user_id, project_id, previous_progress, new_progress)
    values (new.user_id, new.id, old.progress, new.progress);
  end if;
  return new;
end;
$$;

revoke all privileges on function public.record_project_progress_change() from public, anon, authenticated;

create trigger projects_record_progress_change
  after insert or update of progress on public.projects
  for each row execute function public.record_project_progress_change();

alter table public.project_progress_history enable row level security;

create policy project_progress_history_select_own on public.project_progress_history for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all privileges on table public.project_progress_history from public, anon, authenticated;
grant select on public.project_progress_history to authenticated;
