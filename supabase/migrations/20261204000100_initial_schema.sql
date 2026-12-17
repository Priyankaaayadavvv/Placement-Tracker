create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dsa_problems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  topic text not null check (length(btrim(topic)) > 0),
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  platform text not null check (length(btrim(platform)) > 0),
  status text not null check (status in ('Solved', 'Attempted', 'Pending')),
  date date not null,
  url text check (url is null or url ~* '^https?://'),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  description text not null default '',
  date date not null,
  category text not null check (category in ('DSA', 'Projects', 'Applications', 'Learning', 'Other')),
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completed or completed_at is null)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  description text not null default '',
  tech_stack text not null default '',
  status text not null check (status in ('Planning', 'In Progress', 'Completed')),
  progress numeric(5, 2) not null default 0 check (progress between 0 and 100),
  github_url text check (github_url is null or github_url ~* '^https?://'),
  deployment_url text check (deployment_url is null or deployment_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.internship_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  company text not null check (length(btrim(company)) > 0),
  role text not null check (length(btrim(role)) > 0),
  application_date date not null,
  application_url text check (application_url is null or application_url ~* '^https?://'),
  status text not null check (status in ('Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected')),
  notes text not null default '',
  follow_up_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dsa_problems_user_id_idx on public.dsa_problems (user_id);
create index if not exists dsa_problems_user_date_idx on public.dsa_problems (user_id, date desc);
create index if not exists dsa_problems_user_topic_idx on public.dsa_problems (user_id, topic);
create index if not exists dsa_problems_user_status_idx on public.dsa_problems (user_id, status);
create index if not exists daily_goals_user_date_idx on public.daily_goals (user_id, date desc);
create index if not exists daily_goals_user_category_idx on public.daily_goals (user_id, category);
create index if not exists projects_user_status_idx on public.projects (user_id, status);
create index if not exists internship_applications_user_status_idx on public.internship_applications (user_id, status);
create index if not exists internship_applications_user_date_idx on public.internship_applications (user_id, application_date desc);
create index if not exists internship_applications_user_follow_up_idx on public.internship_applications (user_id, follow_up_date);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name;
  return new;
end;
$$;

insert into public.profiles (id, email, full_name)
select id, email, coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists dsa_problems_set_updated_at on public.dsa_problems;
create trigger dsa_problems_set_updated_at before update on public.dsa_problems
  for each row execute function public.set_updated_at();
drop trigger if exists daily_goals_set_updated_at on public.daily_goals;
create trigger daily_goals_set_updated_at before update on public.daily_goals
  for each row execute function public.set_updated_at();
drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
drop trigger if exists internship_applications_set_updated_at on public.internship_applications;
create trigger internship_applications_set_updated_at before update on public.internship_applications
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.dsa_problems enable row level security;
alter table public.daily_goals enable row level security;
alter table public.projects enable row level security;
alter table public.internship_applications enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles for delete to authenticated
  using ((select auth.uid()) = id);

drop policy if exists dsa_problems_select_own on public.dsa_problems;
create policy dsa_problems_select_own on public.dsa_problems for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists dsa_problems_insert_own on public.dsa_problems;
create policy dsa_problems_insert_own on public.dsa_problems for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists dsa_problems_update_own on public.dsa_problems;
create policy dsa_problems_update_own on public.dsa_problems for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists dsa_problems_delete_own on public.dsa_problems;
create policy dsa_problems_delete_own on public.dsa_problems for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists daily_goals_select_own on public.daily_goals;
create policy daily_goals_select_own on public.daily_goals for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists daily_goals_insert_own on public.daily_goals;
create policy daily_goals_insert_own on public.daily_goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists daily_goals_update_own on public.daily_goals;
create policy daily_goals_update_own on public.daily_goals for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists daily_goals_delete_own on public.daily_goals;
create policy daily_goals_delete_own on public.daily_goals for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists projects_select_own on public.projects;
create policy projects_select_own on public.projects for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists projects_insert_own on public.projects;
create policy projects_insert_own on public.projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists projects_update_own on public.projects;
create policy projects_update_own on public.projects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists projects_delete_own on public.projects;
create policy projects_delete_own on public.projects for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists internship_applications_select_own on public.internship_applications;
create policy internship_applications_select_own on public.internship_applications for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists internship_applications_insert_own on public.internship_applications;
create policy internship_applications_insert_own on public.internship_applications for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists internship_applications_update_own on public.internship_applications;
create policy internship_applications_update_own on public.internship_applications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists internship_applications_delete_own on public.internship_applications;
create policy internship_applications_delete_own on public.internship_applications for delete to authenticated
  using ((select auth.uid()) = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.dsa_problems to authenticated;
grant select, insert, update, delete on public.daily_goals to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.internship_applications to authenticated;