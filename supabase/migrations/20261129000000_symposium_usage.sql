-- The Symposium gets its own free daily allowance (1 a day), separate from "Debate me".
alter table public.usage_daily drop constraint if exists usage_daily_kind_check;
alter table public.usage_daily add constraint usage_daily_kind_check check (kind in ('chat', 'explain', 'socratic', 'debate', 'group', 'symposium'));

-- "Report a problem with this answer" (chat message menu). Users can file reports; only the
-- service role (moderators' tools) can read them.
create table if not exists public.answer_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  philosopher_id text not null,
  answer text not null,
  reason text not null check (reason in ('inaccurate', 'out_of_character', 'harmful', 'other')),
  created_at timestamptz not null default now()
);
alter table public.answer_reports enable row level security;
drop policy if exists "answer_reports: insert own" on public.answer_reports;
create policy "answer_reports: insert own" on public.answer_reports for insert to authenticated with check ((select auth.uid()) = user_id);
grant insert on public.answer_reports to authenticated;
