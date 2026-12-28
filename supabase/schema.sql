-- Stash — Supabase Database & Storage Schema
-- Run this entire script once in your Supabase project's SQL Editor.

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- =============================================================================
-- 1. Tables
-- =============================================================================

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- Prevent duplicate category names per user (case-insensitive)
create unique index if not exists categories_user_lower_name_idx
  on public.categories (user_id, lower(name));

create index if not exists categories_user_id_idx
  on public.categories (user_id);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  category text not null default '',
  store text not null default '',
  purchase_date date not null,
  price numeric(14, 2) not null default 0 check (price >= 0),
  currency text not null default 'USD' check (currency in ('MMK', 'USD', 'JPY')),
  warranty_value integer not null default 0 check (warranty_value >= 0),
  warranty_unit text not null default 'none' check (warranty_unit in ('none', 'days', 'months', 'years')),
  serial_number text not null default '',
  notes text not null default '',
  receipt_path text,
  receipt_name text,
  receipt_mime_type text,
  receipt_size bigint check (receipt_size is null or receipt_size >= 0),
  receipt_added_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists items_user_created_at_idx
  on public.items (user_id, created_at desc);

-- Upgrade existing installs created before the `days` warranty unit was added.
-- Safe to run repeatedly; does not recreate tables or touch existing rows.
alter table public.items drop constraint if exists items_warranty_unit_check;
alter table public.items
  add constraint items_warranty_unit_check
  check (warranty_unit in ('none', 'days', 'months', 'years'));

-- Keep updated_at current on every update
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_items_updated_at on public.items;
create trigger set_items_updated_at
  before update on public.items
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 2. Row Level Security (RLS)
-- =============================================================================

alter table public.categories enable row level security;
alter table public.items enable row level security;

-- Categories policies: each user can only access their own rows
drop policy if exists "Users can view own categories" on public.categories;
create policy "Users can view own categories"
  on public.categories for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own categories" on public.categories;
create policy "Users can insert own categories"
  on public.categories for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own categories" on public.categories;
create policy "Users can update own categories"
  on public.categories for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own categories" on public.categories;
create policy "Users can delete own categories"
  on public.categories for delete
  using (auth.uid() = user_id);

-- Items policies: each user can only access their own rows
drop policy if exists "Users can view own items" on public.items;
create policy "Users can view own items"
  on public.items for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own items" on public.items;
create policy "Users can insert own items"
  on public.items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own items" on public.items;
create policy "Users can update own items"
  on public.items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own items" on public.items;
create policy "Users can delete own items"
  on public.items for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- 3. Transactional Category Mutation RPCs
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

-- =============================================================================
-- 4. Private Storage Bucket & Policies (receipts)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  15728640, -- 15 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies: objects must live inside `${auth.uid()}/...`
drop policy if exists "Users can view own receipts" on storage.objects;
create policy "Users can view own receipts"
  on storage.objects for select
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload own receipts" on storage.objects;
create policy "Users can upload own receipts"
  on storage.objects for insert
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own receipts" on storage.objects;
create policy "Users can update own receipts"
  on storage.objects for update
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own receipts" on storage.objects;
create policy "Users can delete own receipts"
  on storage.objects for delete
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

notify pgrst, 'reload schema';
