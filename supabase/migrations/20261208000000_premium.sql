-- Premium (owner, 8 Dec 2026): $5.99 a month or a yearly plan, 7-day free trial, sold through Google Play.
-- One row per user: the latest Google Play subscription the server has verified. Only the server
-- (play-billing Edge Function, service role) writes it; the app may read its own row.

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  product_id text not null,
  base_plan text,
  purchase_token text not null unique,
  state text not null,               -- Google's subscriptionState, e.g. SUBSCRIPTION_STATE_ACTIVE
  in_trial boolean not null default false,
  auto_renewing boolean not null default true,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
create policy "subscriptions: read own" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);

grant select on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;

-- True while the user has paid-for (or trial) access. A cancelled subscription keeps access until it expires.
create or replace function public.is_premium(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.expires_at > now()
      and s.state in ('SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED')
  );
$$;

revoke all on function public.is_premium(uuid) from public, anon, authenticated;
grant execute on function public.is_premium(uuid) to service_role;
