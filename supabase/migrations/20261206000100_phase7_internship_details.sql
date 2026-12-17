do $$
declare
  target_table regclass := to_regclass('public.internship_applications');
  rls_enabled boolean;
begin
  if target_table is null then
    raise exception 'Expected public.internship_applications from the initial schema.';
  end if;

  select relrowsecurity into rls_enabled
  from pg_class
  where oid = target_table;
  if not coalesce(rls_enabled, false) then
    raise exception 'Row-level security must remain enabled on public.internship_applications.';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'internship_applications'
      and column_name in ('job_description', 'location', 'work_mode', 'stipend_amount', 'stipend_currency')
  ) then
    raise exception 'One or more Phase 7 internship columns already exist; inspect and reconcile the partial schema before retrying.';
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = target_table
      and conname = 'internship_applications_status_check'
      and contype = 'c'
  ) then
    raise exception 'Expected the initial internship status constraint; inspect the schema before retrying.';
  end if;

  if exists (
    select 1
    from pg_constraint
    where conrelid = target_table
      and conname in (
        'internship_applications_work_mode_check',
        'internship_applications_stipend_check'
      )
  ) or to_regclass('public.internship_applications_user_location_idx') is not null
    or to_regclass('public.internship_applications_user_work_mode_idx') is not null then
    raise exception 'A Phase 7 internship constraint or index already exists; inspect and reconcile the partial schema before retrying.';
  end if;

  if exists (
    select 1
    from public.internship_applications
    where status is null
      or status not in ('Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected')
  ) then
    raise exception 'Existing internship statuses do not match the initial schema; no status constraint will be replaced.';
  end if;
end
$$;

alter table public.internship_applications
  add column job_description text not null default '',
  add column location text not null default '',
  add column work_mode text,
  add column stipend_amount numeric(12, 2),
  add column stipend_currency text not null default '',
  add constraint internship_applications_work_mode_check
    check (work_mode is null or work_mode in ('Remote', 'On-site', 'Hybrid')),
  add constraint internship_applications_stipend_check
    check (
      (stipend_amount is null and stipend_currency = '')
      or (stipend_amount is not null and stipend_amount >= 0 and stipend_currency ~ '^[A-Z]{3}$')
    );

create index internship_applications_user_location_idx
  on public.internship_applications (user_id, location);

create index internship_applications_user_work_mode_idx
  on public.internship_applications (user_id, work_mode);

alter table public.internship_applications
  drop constraint internship_applications_status_check,
  add constraint internship_applications_status_check
    check (status in ('Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected', 'Withdrawn'));
