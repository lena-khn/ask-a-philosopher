-- Search the philosophers' texts by meaning, not only by shared words (chat quality, stage 4).
-- Each passage gets a 384-number "meaning fingerprint" from Supabase's built-in gte-small model
-- (computed inside our own edge functions: no outside service, no cost). Stored as halfvec to keep
-- the database small (~90 MB for all passages). No vector index: every search is limited to one
-- philosopher's passages (at most ~30,000 rows), which an exact scan handles quickly.

alter table public.passages add column if not exists embedding_small extensions.halfvec(384);

-- Filling the column rewrites every row; clean up the old copies often (every ~3,000 rows instead
-- of ~23,000) so the space is reused and the database stays well under the free plan's 500 MB.
alter table public.passages set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_vacuum_threshold = 1000);

-- The philosopher's passages closest in meaning to the question, with how close they are (0–1)
-- and the keyword rank, so the server can drop weak matches.
create or replace function public.search_passages_meaning(p_philosopher text, p_embedding text, p_query text, p_limit int default 8)
returns table (book_id text, paragraph int, section text, content text, title text, translator text, similarity real, rank real)
language sql
stable
set search_path = ''
as $$
  with q as (select p_embedding::extensions.halfvec(384) as e, websearch_to_tsquery('english', coalesce(p_query, '')) as tsq),
  near as (
    select p.book_id, p.paragraph, p.section, p.content, p.fts, b.title, b.translator,
           (1 - (p.embedding_small operator(extensions.<=>) q.e))::real as similarity
    from public.passages p
    join public.books b on b.id = p.book_id, q
    -- Socrates wrote nothing: he speaks through Plato's dialogues.
    where (b.philosopher_id = p_philosopher or (p_philosopher = 'socrates' and b.philosopher_id = 'plato'))
      and p.embedding_small is not null
    order by p.embedding_small operator(extensions.<=>) q.e
    limit greatest(1, least(p_limit, 20))
  )
  select n.book_id, n.paragraph, n.section, n.content, n.title, n.translator, n.similarity,
         ts_rank(n.fts, q.tsq)::real as rank
  from near n, q
  order by n.similarity desc;
$$;

revoke all on function public.search_passages_meaning(text, text, text, int) from public, anon, authenticated;
grant execute on function public.search_passages_meaning(text, text, text, int) to service_role;

-- Filling in the fingerprints (used by the embed-passages function, server only). Several workers can
-- run at once, each taking its own share of the rows (id modulo the number of workers).
create index if not exists passages_unembedded_idx on public.passages (id) where embedding_small is null;

create or replace function public.passages_to_embed(p_limit int default 8, p_worker int default 0, p_workers int default 1)
returns table (id bigint, content text)
language sql
stable
set search_path = ''
as $$
  select p.id, p.content from public.passages p
  where p.embedding_small is null and p.id % greatest(1, p_workers) = p_worker
  order by p.id limit greatest(1, least(p_limit, 64));
$$;

create or replace function public.set_passage_embeddings(p_rows jsonb)
returns int
language sql
set search_path = ''
as $$
  with u as (
    update public.passages p set embedding_small = (x->>'e')::extensions.halfvec(384)
    from jsonb_array_elements(p_rows) x
    where p.id = (x->>'id')::bigint
    returning 1
  )
  select count(*)::int from u;
$$;

revoke all on function public.passages_to_embed(int, int, int) from public, anon, authenticated;
revoke all on function public.set_passage_embeddings(jsonb) from public, anon, authenticated;
grant execute on function public.passages_to_embed(int, int, int) to service_role;
grant execute on function public.set_passage_embeddings(jsonb) to service_role;
