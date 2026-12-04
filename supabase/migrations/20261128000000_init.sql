-- Ask a Philosopher — initial schema (phase 2).
-- Every user table has Row Level Security: people can only read and change their own rows.
-- The source library is readable by signed-in users and written only by the server (secret key).
-- "Grant API access to new tables automatically" is OFF in this project, so grants are explicit.

create extension if not exists vector with schema extensions;

-- ───────────────────────── Profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  interests text[] not null default '{}',
  reader_prefs jsonb not null default '{"theme":"dark","size":17}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Reading ─────────────────────────
create table public.reading_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null,
  paragraph integer not null check (paragraph >= 0),
  total integer not null check (total > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null,
  paragraph integer not null,
  start_offset integer,
  end_offset integer,
  quote text not null,
  note text,
  created_at timestamptz not null default now()
);
create index highlights_user_idx on public.highlights (user_id, created_at desc);

-- ───────────────────────── Notebook (journal) ─────────────────────────
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('reflection', 'note', 'saved_answer', 'journey')),
  title text,
  body text not null,
  -- where it came from: { bookId, paragraph, philosopherId, journeyId, day }
  source jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_user_idx on public.journal_entries (user_id, created_at desc);

-- ───────────────────────── Philosopher memory (Premium) ─────────────────────────
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  philosopher_id text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index memories_user_idx on public.memories (user_id, philosopher_id);

-- ───────────────────────── Usage limits (written only by the server) ─────────────────────────
create table public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('chat', 'explain', 'socratic', 'debate')),
  count integer not null default 0,
  primary key (user_id, day, kind)
);

-- ───────────────────────── Source library ─────────────────────────
create table public.philosophers (
  id text primary key,
  name text not null,
  dates text,
  is_free boolean not null default false,
  sort integer not null default 0
);

create table public.books (
  id text primary key,
  philosopher_id text not null references public.philosophers (id),
  title text not null,
  translator text,
  year text,
  language text not null default 'en',
  pg_id integer,
  storage_path text
);

-- Passages used to ground answers and verify quotations (rules 1 and 4).
-- embedding: 1024 dimensions (Voyage AI voyage-3.5 / voyage-3-large). Change if the embedding model changes.
create table public.passages (
  id bigint generated always as identity primary key,
  book_id text not null references public.books (id) on delete cascade,
  paragraph integer not null,
  section text,
  content text not null,
  embedding extensions.vector(1024)
);
create index passages_book_idx on public.passages (book_id, paragraph);
create index passages_embedding_idx on public.passages using hnsw (embedding extensions.vector_cosine_ops);

-- ───────────────────────── updated_at helper ─────────────────────────
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger journal_touch before update on public.journal_entries for each row execute function public.touch_updated_at();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.profiles enable row level security;
alter table public.reading_progress enable row level security;
alter table public.highlights enable row level security;
alter table public.journal_entries enable row level security;
alter table public.memories enable row level security;
alter table public.usage_daily enable row level security;
alter table public.philosophers enable row level security;
alter table public.books enable row level security;
alter table public.passages enable row level security;

-- Own profile: read and update (rows are created by the trigger).
create policy "profiles: read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Own rows: full access.
create policy "progress: own" on public.reading_progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "highlights: own" on public.highlights for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "journal: own" on public.journal_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "memories: own" on public.memories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Usage: users can see their own counts; only the server changes them.
create policy "usage: read own" on public.usage_daily for select to authenticated using ((select auth.uid()) = user_id);

-- Library: readable by signed-in users; only the server writes.
create policy "philosophers: read" on public.philosophers for select to anon, authenticated using (true);
create policy "books: read" on public.books for select to anon, authenticated using (true);
create policy "passages: read" on public.passages for select to authenticated using (true);

-- ───────────────────────── Grants (Data API) ─────────────────────────
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.reading_progress, public.highlights, public.journal_entries, public.memories to authenticated;
grant select on public.usage_daily to authenticated;
grant select on public.philosophers, public.books to anon, authenticated;
grant select on public.passages to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
