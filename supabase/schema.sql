-- Stash — Database & Storage Schema
-- Run this entire script once in the project's SQL Editor.

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- =============================================================================
-- 1. Tables
-- =============================================================================

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  encrypted_data text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.categories add column if not exists encrypted_data text;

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
  encrypted_data text,
  receipt_path text,
  receipt_name text,
  receipt_mime_type text,
  receipt_size bigint check (receipt_size is null or receipt_size >= 0),
  receipt_added_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.items add column if not exists encrypted_data text;

create index if not exists items_user_created_at_idx
  on public.items (user_id, created_at desc);

create table if not exists public.vaults (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  kdf_algorithm text not null default 'PBKDF2-SHA256',
  kdf_iterations integer not null check (kdf_iterations > 0),
  passphrase_salt text not null,
  passphrase_iv text not null,
  passphrase_wrapped_dek text not null,
  recovery_iterations integer not null check (recovery_iterations > 0),
  recovery_salt text not null,
  recovery_iv text not null,
  recovery_wrapped_dek text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

drop trigger if exists set_vaults_updated_at on public.vaults;
create trigger set_vaults_updated_at
  before update on public.vaults
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 2. Row Level Security (RLS)
-- =============================================================================

alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.vaults enable row level security;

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

-- Vault policies: each user can only access their own wrapped key metadata
drop policy if exists "Users can view own vault" on public.vaults;
create policy "Users can view own vault"
  on public.vaults for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own vault" on public.vaults;
create policy "Users can insert own vault"
  on public.vaults for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own vault" on public.vaults;
create policy "Users can update own vault"
  on public.vaults for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own vault" on public.vaults;
create policy "Users can delete own vault"
  on public.vaults for delete
  using (auth.uid() = user_id);

-- Explicit role grants are required alongside RLS for PostgREST access.
grant select, insert, update, delete on table public.vaults to authenticated;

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

-- Category renames and deletes are handled client-side so category names stay
-- encrypted end-to-end. Row Level Security scopes all table mutations per user.

-- =============================================================================
-- 3. Private Storage Bucket & Policies (receipts)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  16777216, -- 16 MiB (15 MB source limit + encryption overhead)
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf', 'application/octet-stream']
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
