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

-- 3. Roles as Mitch set them (18 Dec).
--    Video Editor: own Home, Tasks, Calendar, Projects of Creative + Marketing, own creatives, AI Studio,
--    Operations = only the Creative & video editors hub. Assets stay readable (the AI Studio uses product photos)
--    but the Wiki/Assets tabs only show for company-wide rights.
--    Customer Success Agent: own Home, Tasks, Calendar, Operations = only the Customer Success hub.
--    company.read keeps company events in their Calendar (Goals stay out of their menu, see nav.ts).
--    Both roles are given per department (scope), so wiki.read and projects.* only reach those departments.
delete from public.role_permissions rp using public.roles r
where rp.role_id = r.id and r.key = 'video_editor';
insert into public.role_permissions (role_id, permission_key)
select r.id, p.k from public.roles r,
  (values ('creative.read_assigned'), ('studio.use'), ('projects.read'), ('projects.write'), ('wiki.read'), ('assets.read'), ('company.read')) as p(k)
where r.key = 'video_editor'
on conflict do nothing;

delete from public.role_permissions rp using public.roles r
where rp.role_id = r.id and r.key = 'cs_agent';
insert into public.role_permissions (role_id, permission_key)
select r.id, p.k from public.roles r,
  (values ('cs.read'), ('wiki.read'), ('ops.read_stock'), ('company.read')) as p(k)
where r.key = 'cs_agent'
on conflict do nothing;

-- 4. An invitation can give the role in more than one department (Video Editor: Creative + Marketing).
alter table public.invitations add column if not exists extra_department_ids uuid[] not null default '{}';

create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invitations%rowtype;
  v_email text := lower(new.email);
  d uuid;
begin
  select * into inv from public.invitations
  where email = v_email and status = 'pending' and expires_at > now()
  order by created_at desc limit 1;

  insert into public.profiles (id, email, full_name, avatar_url, department_id, status)
  values (
    new.id, v_email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    inv.department_id,
    case when inv.id is not null or v_email like '%@leafs-underwear.com' then 'active' else 'deactivated' end
  );

  if inv.id is not null then
    insert into public.user_roles (user_id, role_id, department_id, granted_by)
    values (new.id, inv.role_id, inv.department_id, inv.invited_by);
    foreach d in array inv.extra_department_ids loop
      if d is distinct from inv.department_id then
        insert into public.user_roles (user_id, role_id, department_id, granted_by)
        values (new.id, inv.role_id, d, inv.invited_by) on conflict do nothing;
      end if;
    end loop;
    update public.invitations set status = 'accepted', accepted_at = now() where id = inv.id;
  end if;
  return new;
end;
$$;

-- 5. Invite links (no email needed): an admin copies a personal link; opening it signs the person in once.
--    Only a hash of the token is stored; the link works for 14 days and one sign-in.
alter table public.invitations add column if not exists link_token_hash text unique;
alter table public.invitations add column if not exists link_used_at timestamptz;
