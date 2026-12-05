-- People who join with "Continue with Google" don't type a name: use the first word of the name
-- Google gives (given_name, else full_name / name) instead of the part of their email before the @.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'given_name'), ''),
      nullif(split_part(trim(new.raw_user_meta_data ->> 'full_name'), ' ', 1), ''),
      nullif(split_part(trim(new.raw_user_meta_data ->> 'name'), ' ', 1), ''),
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$;
