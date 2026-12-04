-- Allow the free group-chat counter (10 philosopher replies a day).
alter table public.usage_daily drop constraint if exists usage_daily_kind_check;
alter table public.usage_daily add constraint usage_daily_kind_check check (kind in ('chat', 'explain', 'socratic', 'debate', 'group'));

-- Full-text search over the philosophers' own texts (used to ground every answer).
-- Embeddings (pgvector) can be added later; keyword search works without any extra service.

alter table public.passages
  add column if not exists fts tsvector generated always as (to_tsvector('english', content)) stored;
create index if not exists passages_fts_idx on public.passages using gin (fts);

-- Top passages for a philosopher, best match first.
create or replace function public.search_passages(p_philosopher text, p_query text, p_limit int default 6)
returns table (book_id text, paragraph int, section text, content text, title text, translator text, rank real)
language sql
stable
set search_path = ''
as $$
  select p.book_id, p.paragraph, p.section, p.content, b.title, b.translator,
         ts_rank(p.fts, websearch_to_tsquery('english', p_query)) as rank
  from public.passages p
  join public.books b on b.id = p.book_id
  -- Socrates wrote nothing: he speaks through Plato's dialogues.
  where (b.philosopher_id = p_philosopher or (p_philosopher = 'socrates' and b.philosopher_id = 'plato'))
    and p.fts @@ websearch_to_tsquery('english', p_query)
  order by rank desc
  limit greatest(1, least(p_limit, 12));
$$;

revoke all on function public.search_passages(text, text, int) from public, anon, authenticated;
grant execute on function public.search_passages(text, text, int) to service_role;

-- Atomic daily usage counter for limits (called by the server only).
create or replace function public.bump_usage(p_user uuid, p_kind text, p_limit int)
returns int
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.usage_daily (user_id, day, kind, count)
  values (p_user, (now() at time zone 'utc')::date, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = public.usage_daily.count + 1
  returning count into n;
  if n > p_limit then
    update public.usage_daily set count = count - 1
    where user_id = p_user and day = (now() at time zone 'utc')::date and kind = p_kind;
    return -1;
  end if;
  return n;
end;
$$;

revoke all on function public.bump_usage(uuid, text, int) from public, anon, authenticated;
grant execute on function public.bump_usage(uuid, text, int) to service_role;
