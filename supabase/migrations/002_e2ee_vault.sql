-- Stash — Zero-Knowledge E2EE Vault Upgrade
-- Run in the project SQL Editor. Safe to run repeatedly.
-- Does not recreate tables or delete user data.

-- =============================================================================
-- 1. Encrypted record storage columns
-- =============================================================================

alter table public.categories add column if not exists encrypted_data text;
alter table public.items add column if not exists encrypted_data text;

-- =============================================================================
-- 2. Per-user wrapped vault keys
-- =============================================================================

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

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_vaults_updated_at on public.vaults;
create trigger set_vaults_updated_at
  before update on public.vaults
  for each row
  execute function public.handle_updated_at();

-- =============================================================================
-- 3. Row Level Security for vault metadata
-- =============================================================================

alter table public.vaults enable row level security;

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

-- =============================================================================
-- 4. Remove plaintext-dependent category RPCs
-- =============================================================================

drop function if exists public.rename_category(uuid, text);
drop function if exists public.delete_category(uuid);

-- =============================================================================
-- 5. Private receipts bucket accepts client-encrypted blobs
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

notify pgrst, 'reload schema';
