-- =============================================================================
-- Expo Supabase Starter: initial schema
--
-- Two example tables that demonstrate Row Level Security (RLS) patterns:
--   * profiles: one row per user, created by a trigger, read/update own row only
--   * tasks:    offline-first synced rows, full CRUD on own rows only
--
-- RLS is what keeps data private. The publishable key ships inside the app, so
-- assume anyone can call your API directly and let the policies do the work.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Shared helper: server-controlled modification timestamps
-- -----------------------------------------------------------------------------
-- clock_timestamp() (not now()) gives every row in a bulk upsert a distinct
-- value, which keeps incremental sync cursors unambiguous.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Public profile data for each user. Created automatically at sign-up.';

alter table public.profiles enable row level security;

-- (select auth.uid()) is evaluated once per statement rather than per row,
-- which matters for performance on large tables.
create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No insert or delete policies: rows are created by the trigger below and
-- removed by the foreign key cascade when the auth user is deleted.

-- Least privilege: signed-in users may read, and change only display_name.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row whenever a new auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

-- Security definer functions in an exposed schema should never be callable by clients.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- tasks (offline-first example)
-- -----------------------------------------------------------------------------
create table public.tasks (
  -- Generated on the device so rows can be created offline.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  -- Set by trigger on every insert and update; clients cannot choose it.
  updated_at timestamptz not null default now(),
  -- Soft delete, so deletions can sync to other devices.
  deleted_at timestamptz
);

comment on table public.tasks is 'Example offline-first table. Synced incrementally by updated_at.';

-- Serves the sync query: "my rows changed since X, oldest first".
create index tasks_user_id_updated_at_idx on public.tasks (user_id, updated_at, id);

alter table public.tasks enable row level security;

create policy "Users can view their own tasks"
  on public.tasks for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own tasks"
  on public.tasks for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own tasks"
  on public.tasks for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own tasks"
  on public.tasks for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Explicit grants: Supabase is making default Data API grants opt-in.
revoke all on table public.tasks from anon, authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;

create trigger tasks_set_updated_at
  before insert or update on public.tasks
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Optional housekeeping (run on a schedule, e.g. with pg_cron):
-- permanently remove tombstones older than 90 days. Devices offline for longer
-- than that will not learn about those deletions.
--
--   delete from public.tasks where deleted_at < now() - interval '90 days';
-- -----------------------------------------------------------------------------
