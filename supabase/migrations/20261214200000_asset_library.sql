-- LEAFS OS — Asset Library: one company-wide place for brand files, product photos and documents.
-- Approved designs are not copied here: the page reads approved/live creatives from the Creative Studio.
-- Files live in the private 'library' bucket under '<asset id>/<file name>'.
-- Assets marked for the AI Studio are copied into the studio by the server (the studio keeps its own copy).

insert into public.permissions (key, module, description) values
  ('assets.read',  'knowledge', 'View and download files in the Asset Library'),
  ('assets.write', 'knowledge', 'Upload, edit and remove files in the Asset Library')
on conflict (key) do nothing;

-- Everyone who can read the wiki can read the library; managers and creative strategists can maintain it.
insert into public.role_permissions (role_id, permission_key)
select rp.role_id, 'assets.read' from public.role_permissions rp where rp.permission_key = 'wiki.read'
on conflict do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'assets.write' from public.roles r where r.key in ('department_manager', 'creative_strategist')
on conflict do nothing;

create or replace function app.can_read_assets()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('assets.read'); $$;

create or replace function app.can_write_assets()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('assets.write'); $$;

grant execute on function app.can_read_assets() to authenticated;
grant execute on function app.can_write_assets() to authenticated;

create table public.library_assets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  kind text not null check (kind in ('logo', 'font', 'brandbook', 'product_photo', 'lifestyle', 'design', 'document', 'other')),
  -- Product key the photo belongs to (e.g. 'boxer_black'); used for AI Studio product references.
  product_key text check (product_key ~ '^[a-z0-9_]{2,40}$'),
  tags text[] not null default '{}',
  note text,
  storage_path text not null unique,
  mime text not null,
  bytes bigint not null default 0,
  width int,
  height int,
  -- Where it came from: an upload, or an import (source_ref = Shopify media id) so imports are never duplicated.
  source text not null default 'upload' check (source in ('upload', 'shopify')),
  source_ref text,
  -- Sent to the AI Studio as a reference (product photo), logo or font. studio_asset_id = the studio's copy.
  use_in_ai boolean not null default false,
  studio_asset_id text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_ref)
);
create index library_assets_kind on public.library_assets (kind, created_at desc);
create index library_assets_product on public.library_assets (product_key) where product_key is not null;

create trigger library_assets_updated before update on public.library_assets
  for each row execute function app.touch_updated_at();

alter table public.library_assets enable row level security;
create policy library_assets_read on public.library_assets for select to authenticated using (app.can_read_assets());
create policy library_assets_insert on public.library_assets for insert to authenticated with check (app.can_write_assets());
create policy library_assets_update on public.library_assets for update to authenticated using (app.can_write_assets()) with check (app.can_write_assets());
create policy library_assets_delete on public.library_assets for delete to authenticated using (app.can_write_assets());
revoke all on public.library_assets from anon;

insert into storage.buckets (id, name, public, file_size_limit)
values ('library', 'library', false, 52428800)
on conflict (id) do nothing;

create policy library_files_read on storage.objects for select to authenticated
  using (bucket_id = 'library' and app.can_read_assets());
create policy library_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'library' and app.can_write_assets());
create policy library_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'library' and app.can_write_assets());
