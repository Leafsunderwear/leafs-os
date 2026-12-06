-- LEAFS OS — AI Studio (the former standalone LEAFS AI Creative Studio, moved into LEAFS OS).
-- Records are stored as JSON documents (the studio's own data model) with a few indexed columns.
-- Files live in the private 'studio' bucket under '<asset id>.<ext>'.

insert into public.permissions (key, module, description) values
  ('studio.use', 'creative', 'Generate and edit images with AI in the AI Studio (each AI image costs money)')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, m.perm from public.roles r
join (values ('department_manager', 'studio.use'), ('creative_strategist', 'studio.use')) as m(role_key, perm) on m.role_key = r.key
on conflict do nothing;

create or replace function app.can_use_studio()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('studio.use'); $$;

create table public.studio_assets (
  id text primary key check (id ~ '^[a-z0-9]{8,32}$'),
  kind text not null check (kind in ('upload', 'output', 'mask', 'brand_logo', 'brand_font', 'product_ref', 'intermediate')),
  project_id text,
  archived boolean not null default false,
  storage_path text not null,
  doc jsonb not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index studio_assets_kind on public.studio_assets (kind, created_at desc);
create index studio_assets_project on public.studio_assets (project_id);

create table public.studio_projects (
  id text primary key check (id ~ '^[a-z0-9]{8,32}$'),
  doc jsonb not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index studio_projects_updated on public.studio_projects (updated_at desc);

create table public.studio_versions (
  id text primary key check (id ~ '^[a-z0-9]{8,32}$'),
  project_id text not null,
  doc jsonb not null
);
create index studio_versions_project on public.studio_versions (project_id);

create table public.studio_jobs (
  id text primary key check (id ~ '^[a-z0-9]{8,32}$'),
  project_id text not null,
  status text not null,
  doc jsonb not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index studio_jobs_project on public.studio_jobs (project_id, created_at desc);

create table public.studio_settings (
  key text primary key,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);

-- One shared studio for everyone allowed to use it. Records are never deleted (history is kept).
do $$
declare t text;
begin
  foreach t in array array['studio_assets', 'studio_projects', 'studio_versions', 'studio_jobs', 'studio_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.can_use_studio())', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.can_use_studio())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.can_use_studio()) with check (app.can_use_studio())', t || '_update', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Files: private bucket, 50 MB per file (Supabase free plan limit).
insert into storage.buckets (id, name, public, file_size_limit)
values ('studio', 'studio', false, 52428800)
on conflict (id) do nothing;

create policy studio_files_read on storage.objects for select to authenticated
  using (bucket_id = 'studio' and app.can_use_studio());
create policy studio_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'studio' and app.can_use_studio());

grant execute on function app.can_use_studio() to authenticated;

-- Sending a studio image to the Creative Studio copies the file into the 'creatives' bucket;
-- that upload is already governed by the creatives_files_insert policy.

-- Raw browser uploads land in 'uploads/' and are removed once the server has converted and stored them.
create policy studio_uploads_delete on storage.objects for delete to authenticated
  using (bucket_id = 'studio' and name like 'uploads/%' and app.can_use_studio());
