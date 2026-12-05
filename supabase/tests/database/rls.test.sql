-- Row Level Security tests. Run with: npm run db:test  (supabase test db)
-- Everything runs inside a transaction that is rolled back at the end.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- Fixtures: two users. The auth trigger should create their profiles.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.com');

select is(
  (select count(*)::int from public.profiles
   where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  2,
  'a profile is created for every new user'
);

select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.tasks'::regclass, 'public.profiles'::regclass)),
  'RLS is enabled on every table'
);

-- ---------------------------------------------------------------------------
-- Act as Alice
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.tasks (id, title) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Alice task') $$,
  'users can create their own tasks (user_id defaults to auth.uid())'
);

select is(
  (select user_id from public.tasks where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'new tasks belong to the caller'
);

select throws_ok(
  $$ insert into public.tasks (title, user_id) values ('Forged', '22222222-2222-4222-8222-222222222222') $$,
  '42501',
  null,
  'users cannot create tasks for someone else'
);

select lives_ok(
  $$ insert into public.tasks (id, title, updated_at)
     values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Clock test', '2999-01-01') $$,
  'clients may send updated_at...'
);

select ok(
  (select updated_at < '2100-01-01'::timestamptz from public.tasks
   where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  '...but the server sets it'
);

-- ---------------------------------------------------------------------------
-- Act as Bob
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.tasks (id, title) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Bob task') $$,
  'a second user can create tasks'
);

select results_eq(
  $$ select id from public.tasks $$,
  $$ values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid) $$,
  'users only see their own tasks'
);

select is_empty(
  $$ update public.tasks set title = 'Hijacked' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning id $$,
  'users cannot update other users'' tasks'
);

select is_empty(
  $$ delete from public.tasks where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning id $$,
  'users cannot delete other users'' tasks'
);

select throws_ok(
  $$ insert into public.tasks (id, title, user_id)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Upsert hijack', '22222222-2222-4222-8222-222222222222')
     on conflict (id) do update set title = excluded.title $$,
  '42501',
  null,
  'users cannot take over another user''s row with an upsert'
);

select throws_ok(
  $$ update public.tasks set user_id = '11111111-1111-4111-8111-111111111111'
     where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  '42501',
  null,
  'users cannot give their rows to someone else'
);

select results_eq(
  $$ select id from public.profiles $$,
  $$ values ('22222222-2222-4222-8222-222222222222'::uuid) $$,
  'users only see their own profile'
);

select lives_ok(
  $$ update public.profiles set display_name = 'Bob' where id = '22222222-2222-4222-8222-222222222222' $$,
  'users can update their display name'
);

select throws_ok(
  $$ update public.profiles set created_at = now() where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501',
  null,
  'users cannot change protected profile columns'
);

-- ---------------------------------------------------------------------------
-- Anonymous (signed out) callers
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select * from public.tasks $$,
  '42501',
  null,
  'signed-out callers cannot read tasks'
);

select * from finish();
rollback;
