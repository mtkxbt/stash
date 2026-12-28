-- Stash — Idempotent upgrade for databases created before Phase 42
-- Run in the Supabase SQL Editor. Safe to run repeatedly.
-- Does not recreate tables or delete user data.

-- =============================================================================
-- 1. Add the `days` warranty unit to existing `items` tables
-- =============================================================================

alter table public.items drop constraint if exists items_warranty_unit_check;
alter table public.items
  add constraint items_warranty_unit_check
  check (warranty_unit in ('none', 'days', 'months', 'years'));

-- =============================================================================
-- 2. Transactional category rename/delete RPCs
-- =============================================================================

create or replace function public.rename_category(
  p_category_id uuid,
  p_new_name text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_name text;
  v_updated public.categories;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_new_name is null or char_length(btrim(p_new_name)) = 0 then
    raise exception 'Category name cannot be empty';
  end if;

  select * into v_updated
  from public.categories
  where id = p_category_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Category not found';
  end if;

  v_old_name := v_updated.name;

  update public.categories
  set name = btrim(p_new_name)
  where id = p_category_id and user_id = v_user_id
  returning * into v_updated;

  update public.items
  set category = v_updated.name
  where user_id = v_user_id
    and lower(category) = lower(v_old_name);

  return to_jsonb(v_updated);
end;
$$;

create or replace function public.delete_category(p_category_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select name into v_name
  from public.categories
  where id = p_category_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Category not found';
  end if;

  update public.items
  set category = ''
  where user_id = v_user_id
    and lower(category) = lower(v_name);

  delete from public.categories
  where id = p_category_id and user_id = v_user_id;
end;
$$;

revoke all on function public.rename_category(uuid, text) from public;
revoke all on function public.delete_category(uuid) from public;
grant execute on function public.rename_category(uuid, text) to authenticated;
grant execute on function public.delete_category(uuid) to authenticated;

notify pgrst, 'reload schema';
