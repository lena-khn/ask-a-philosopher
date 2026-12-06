-- Search page: find passages in every book in the library (not only the books already on the phone).
-- Best matches first: the exact phrase beats scattered words, then full-text rank.
-- Runs with the caller's rights, so the "passages: read" policy (signed-in readers) still applies.
create or replace function public.search_all_passages(p_query text, p_limit int default 20)
returns table (book_id text, paragraph int, content text, rank real)
language sql
stable
set search_path = ''
as $$
  -- Very common words match thousands of paragraphs: rank at most 3000 of them, so it stays fast.
  with q as (select websearch_to_tsquery('english', p_query) as tsq, lower(trim(p_query)) as phrase),
  hits as (select p.book_id, p.paragraph, p.content, p.fts from public.passages p, q where p.fts @@ q.tsq limit 3000)
  select h.book_id, h.paragraph, h.content,
         (ts_rank(h.fts, q.tsq) + case when length(q.phrase) > 2 and position(q.phrase in lower(h.content)) > 0 then 1 else 0 end)::real as rank
  from hits h, q
  order by rank desc, length(h.content)
  limit greatest(1, least(p_limit, 40));
$$;

revoke all on function public.search_all_passages(text, int) from public, anon;
grant execute on function public.search_all_passages(text, int) to authenticated;
