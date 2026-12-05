-- Chat history kept in the account, so it follows people to any phone or the web.
-- One row per saved item: a philosopher chat (chat:<id>), a group (groups) and its messages (groupchat:<id>),
-- a Mentor/Debate/Symposium session (session:<kind>:<id>), and chat names/pins (chatMeta).
-- Row Level Security: people can only ever see and change their own rows. Rows go when the account is deleted.
create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  value jsonb not null check (pg_column_size(value) < 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_data enable row level security;

create policy "Read own chat history" on public.user_data for select using (auth.uid() = user_id);
create policy "Add own chat history" on public.user_data for insert with check (auth.uid() = user_id);
create policy "Change own chat history" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Delete own chat history" on public.user_data for delete using (auth.uid() = user_id);

-- "Grant API access to new tables automatically" is OFF in this project, so access is granted explicitly
-- (logged-in people only; Row Level Security above still limits them to their own rows).
grant select, insert, update, delete on public.user_data to authenticated;
grant all on public.user_data to service_role;
