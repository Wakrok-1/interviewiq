-- Run this once in Supabase: SQL Editor, New query, paste, Run.
-- It only adds things. It does not touch custom_questions, and it can be run again safely.

-- 1. Results of full interviews, one row for each interview ---------------------------

create table if not exists public.interviews (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  job text not null check (char_length(job) between 1 and 120),
  score smallint not null check (score between 0 and 100),
  report jsonb not null check (octet_length(report::text) < 600000)
);
create index if not exists interviews_by_user on public.interviews (user_id, created_at desc);

-- Row level security: everybody sees and changes only their own rows
alter table public.interviews enable row level security;
drop policy if exists "Own interviews only" on public.interviews;
create policy "Own interviews only" on public.interviews
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on public.interviews from anon;
grant select, insert, update, delete on public.interviews to authenticated;

-- Keeps the newest 50 of each person, so nobody can fill the database
create or replace function public.keep_newest_interviews() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.interviews
  where user_id = new.user_id and id in (
    select id from public.interviews
    where user_id = new.user_id
    order by created_at desc, id
    offset 50
  );
  return null;
end $$;
revoke execute on function public.keep_newest_interviews() from public, anon, authenticated;
drop trigger if exists keep_newest_interviews on public.interviews;
create trigger keep_newest_interviews after insert on public.interviews
  for each row execute function public.keep_newest_interviews();

-- 2. One request counter that all copies of the server share ----------------------------

create table if not exists public.request_counts (
  key text primary key,        -- a scrambled visitor, never an IP address
  count int not null,
  ends_at timestamptz not null
);
-- No policies at all: browsers can never read or change this
alter table public.request_counts enable row level security;
revoke all on public.request_counts from anon, authenticated;

-- Returns 0 when the request is allowed, otherwise the seconds to wait
create or replace function public.take_turn(p_key text, p_limit int, p_seconds int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  row public.request_counts;
begin
  if random() < 0.01 then
    delete from public.request_counts where ends_at < now();
  end if;

  insert into public.request_counts as c (key, count, ends_at)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set
    count = case when c.ends_at <= now() then 1 else least(c.count + 1, p_limit + 1) end,
    ends_at = case when c.ends_at <= now() then excluded.ends_at else c.ends_at end
  returning * into row;

  if row.count <= p_limit then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from row.ends_at - now()))::int);
end $$;
revoke execute on function public.take_turn(text, int, int) from public, anon, authenticated;
grant execute on function public.take_turn(text, int, int) to service_role;
