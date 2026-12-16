-- LEAFS OS — Projects feedback (16 Dec):
-- * Super Admins (permission '*') hold every permission in every department, also when their role is linked to
--   one department. Before, a founder linked to Leadership could only create boards in Leadership.
-- * Tasks get attachments (files in the private 'task-files' bucket, or web links) and can be linked to
--   other tasks, creatives, goals, wiki pages and boards (entity_links, which already existed for tasks).

create or replace function app.has_permission(perm text, dept uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = (select auth.uid())
      and (rp.permission_key = perm or rp.permission_key = '*')
      and (rp.permission_key = '*' or ur.department_id is null or (dept is not null and ur.department_id = dept))
  );
$$;

-- ---------- Attachments ----------
create table public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  name text not null check (length(name) between 1 and 300),
  storage_path text check (length(storage_path) <= 500),     -- '<task id>/<file>' in the 'task-files' bucket
  url text check (url ~ '^https?://' and length(url) <= 2000),
  mime_type text check (length(mime_type) <= 120),
  size_bytes bigint check (size_bytes >= 0),
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check ((kind = 'file' and storage_path is not null) or (kind = 'link' and url is not null))
);
create index task_attachments_task on public.task_attachments (task_id, created_at);
alter table public.task_attachments enable row level security;
create policy task_attachments_read on public.task_attachments for select to authenticated using (app.can_read_task(task_id));
create policy task_attachments_insert on public.task_attachments for insert to authenticated
  with check (created_by = (select auth.uid()) and app.can_write_task(task_id)
    and (storage_path is null or split_part(storage_path, '/', 1) = task_id::text));
create policy task_attachments_delete on public.task_attachments for delete to authenticated using (app.can_write_task(task_id));
revoke all on public.task_attachments from anon;

insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 52428800)
on conflict (id) do nothing;

create or replace function app.task_from_path(p_name text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy task_files_read on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and app.can_read_task(app.task_from_path(name)));
create policy task_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and app.can_write_task(app.task_from_path(name)));
create policy task_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and app.can_write_task(app.task_from_path(name)));

grant execute on function app.task_from_path(text) to authenticated;
