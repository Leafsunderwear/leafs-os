-- Ready for the team (18 Dec): access admin, two-step sign-in for admin changes, invitation limits, editor defaults.

-- 1. Two-step sign-in (authenticator app) is required for every change to who has access.
--    Supabase puts the assurance level in the JWT: aal2 = signed in with a second factor.
create or replace function app.aal2()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'; $$;

drop policy if exists role_permissions_admin on public.role_permissions;
create policy role_permissions_admin on public.role_permissions for all to authenticated
  using (app.is_superadmin() and app.aal2()) with check (app.is_superadmin() and app.aal2());

drop policy if exists roles_admin on public.roles;
create policy roles_admin on public.roles for all to authenticated
  using (app.has_permission('admin.roles.manage') and app.aal2()) with check (app.has_permission('admin.roles.manage') and app.aal2());

drop policy if exists user_roles_insert on public.user_roles;
create policy user_roles_insert on public.user_roles for insert to authenticated
  with check (app.has_permission('admin.roles.manage') and app.aal2());
drop policy if exists user_roles_delete on public.user_roles;
create policy user_roles_delete on public.user_roles for delete to authenticated
  using (app.has_permission('admin.roles.manage') and app.aal2());

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles for update to authenticated
  using (app.has_permission('admin.users.manage') and app.aal2()) with check (app.has_permission('admin.users.manage') and app.aal2());

-- 2. Invitations: resend tracking and a limit against mistakes or a hijacked admin session.
alter table public.invitations add column if not exists last_sent_at timestamptz not null default now();
alter table public.invitations add column if not exists send_count int not null default 1;

create or replace function app.invites_last_hour()
returns int language sql stable security definer set search_path = ''
as $$ select count(*)::int from public.invitations
  where invited_by = (select auth.uid()) and last_sent_at > now() - interval '1 hour'; $$;

drop policy if exists invitations_write on public.invitations;
create policy invitations_insert on public.invitations for insert to authenticated
  with check (app.has_permission('admin.users.manage') and app.aal2() and app.invites_last_hour() < 20);
create policy invitations_update on public.invitations for update to authenticated
  using (app.has_permission('admin.users.manage') and app.aal2()) with check (app.has_permission('admin.users.manage') and app.aal2());
create policy invitations_delete on public.invitations for delete to authenticated
  using (app.has_permission('admin.users.manage') and app.aal2());

-- 3. Role defaults for the first team members.
--    Video editors: their own creatives (row rules already allow owner/maker), the Wiki and the brand files they edit with.
insert into public.role_permissions (role_id, permission_key)
select r.id, p.k from public.roles r, (values ('assets.read')) as p(k)
where r.key = 'video_editor'
on conflict do nothing;
--    Customer Success: the Wiki/hubs and assets (product photos, size guide) they answer customers with.
insert into public.role_permissions (role_id, permission_key)
select r.id, p.k from public.roles r, (values ('assets.read')) as p(k)
where r.key = 'cs_agent'
on conflict do nothing;
