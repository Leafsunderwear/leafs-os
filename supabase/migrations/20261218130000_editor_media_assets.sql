-- Video editors see the assets they edit with — logos, fonts, brand book, product & lifestyle photos and
-- approved designs — but not the Documents section (contracts, invoices, other files). Mitch, 18 Dec.
insert into public.permissions (key, module, description) values
  ('assets.read_media', 'knowledge', 'View and download brand and product media in the Asset Library (no documents)')
on conflict (key) do nothing;

create or replace function app.is_media_asset_kind(p_kind text)
returns boolean language sql immutable set search_path = ''
as $$ select p_kind not in ('document', 'other'); $$;

create or replace function app.can_read_media_assets()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('assets.read_media'); $$;
grant execute on function app.can_read_media_assets() to authenticated;

drop policy if exists library_assets_read on public.library_assets;
create policy library_assets_read on public.library_assets for select to authenticated
  using (app.can_read_assets() or (app.can_read_media_assets() and app.is_media_asset_kind(kind)));

-- Files follow their library row: a media reader only opens files that belong to a media asset.
create or replace function app.can_read_library_file(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select app.can_read_assets() or (app.can_read_media_assets() and exists (
  select 1 from public.library_assets a where a.storage_path = p_name and app.is_media_asset_kind(a.kind))); $$;
grant execute on function app.can_read_library_file(text) to authenticated;

drop policy if exists library_files_read on storage.objects;
create policy library_files_read on storage.objects for select to authenticated
  using (bucket_id = 'library' and app.can_read_library_file(name));

-- Video editor: media instead of the full library.
delete from public.role_permissions rp using public.roles r
where rp.role_id = r.id and r.key = 'video_editor' and rp.permission_key = 'assets.read';
insert into public.role_permissions (role_id, permission_key)
select r.id, 'assets.read_media' from public.roles r where r.key = 'video_editor'
on conflict do nothing;
