-- LEAFS OS — Phase 1 foundation
-- Identity, roles & permissions, shared core (audit, activity, notifications, links, comments),
-- and the minimal work model (projects, statuses, tasks, assignees).
-- Every table has Row Level Security. Authorization lives in SQL functions, never only in the UI.

create schema if not exists app;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text,
  avatar_url text,
  title text,
  department_id uuid references public.departments (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'deactivated')),
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]+$'),
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key,            -- e.g. 'projects.read'; '*' = everything (Super Admin)
  module text not null,
  description text not null
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_id, permission_key)
);

-- department_id null = the role applies company-wide; otherwise only inside that department.
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete restrict,
  department_id uuid references public.departments (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index user_roles_unique
  on public.user_roles (user_id, role_id, coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  role_id uuid not null references public.roles (id) on delete cascade,
  department_id uuid references public.departments (id) on delete set null,
  invited_by uuid references public.profiles (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index invitations_one_pending on public.invitations (email) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Authorization helpers (security definer: they read tables the caller may not see)
-- ---------------------------------------------------------------------------

create or replace function app.is_active_user()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;

-- True when the current user holds `perm` company-wide, or inside `dept` when one is given.
create or replace function app.has_permission(perm text, dept uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = (select auth.uid())
      and (rp.permission_key = perm or rp.permission_key = '*')
      and (ur.department_id is null or (dept is not null and ur.department_id = dept))
  );
$$;

-- True when the current user holds `perm` in at least one scope (any department or company-wide).
create or replace function app.has_permission_anywhere(perm text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = (select auth.uid())
      and (rp.permission_key = perm or rp.permission_key = '*')
  );
$$;

create or replace function app.is_superadmin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = (select auth.uid()) and rp.permission_key = '*'
  );
$$;

-- ---------------------------------------------------------------------------
-- Shared core
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created on public.audit_log (created_at desc);

create table public.activity_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  verb text not null,               -- 'task.created', 'task.status_changed', 'task.assigned', ...
  entity_type text not null,
  entity_id uuid not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_events_entity on public.activity_events (entity_type, entity_id, created_at desc);
create index activity_events_created on public.activity_events (created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,               -- 'task.assigned', 'mention', ...
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  actor_id uuid references public.profiles (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, read_at, created_at desc);

create table public.entity_links (
  id uuid primary key default gen_random_uuid(),
  from_type text not null,
  from_id uuid not null,
  to_type text not null,
  to_id uuid not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (from_type, from_id, to_type, to_id)
);

-- ---------------------------------------------------------------------------
-- Work: projects, statuses, tasks
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name text not null,
  description text,
  department_id uuid references public.departments (id) on delete set null,
  visibility text not null default 'department' check (visibility in ('company', 'department', 'members')),
  task_counter integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'editor' check (member_role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- project_id null = the default workflow used by every project without its own.
create table public.statuses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  name text not null,
  category text not null check (category in ('todo', 'in_progress', 'review', 'done', 'canceled')),
  position integer not null default 0,
  color text not null default '#6b716e'
);

create sequence public.personal_task_seq;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete restrict,  -- null = personal task
  identifier text unique,           -- 'MKT-8' or 'T-12', set by trigger
  title text not null check (length(title) between 1 and 500),
  description text,
  status_id uuid not null references public.statuses (id),
  priority smallint not null default 0 check (priority between 0 and 4),  -- 0 none … 4 urgent
  due_date date,
  parent_id uuid references public.tasks (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id),
  completed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_project on public.tasks (project_id) where archived_at is null;
create index tasks_due on public.tasks (due_date) where archived_at is null and completed_at is null;

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignees_user on public.task_assignees (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('task')),  -- extended per module
  entity_id uuid not null,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (length(body) between 1 and 10000),
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index comments_entity on public.comments (entity_type, entity_id, created_at);

-- ---------------------------------------------------------------------------
-- Access functions for work items
-- ---------------------------------------------------------------------------

create or replace function app.project_role(p_project uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select pm.member_role from public.project_members pm
  where pm.project_id = p_project and pm.user_id = (select auth.uid());
$$;

create or replace function app.can_read_project(p_project uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.projects p
    where p.id = p_project and (
      app.has_permission('projects.read_all')
      or app.project_role(p.id) is not null
      or (p.visibility = 'company' and app.has_permission_anywhere('projects.read'))
      or (p.visibility = 'department' and p.department_id is not null
          and app.has_permission('projects.read', p.department_id))
    )
  );
$$;

create or replace function app.can_write_project(p_project uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.projects p
    where p.id = p_project and (
      app.has_permission('projects.write_all')
      or app.project_role(p.id) in ('owner', 'editor')
      or (p.visibility <> 'members' and p.department_id is not null
          and app.has_permission('projects.write', p.department_id))
    )
  );
$$;

create or replace function app.is_task_assignee(p_task uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.task_assignees ta
    where ta.task_id = p_task and ta.user_id = (select auth.uid())
  );
$$;

create or replace function app.can_read_task(p_task uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.tasks t
    where t.id = p_task and (
      t.created_by = (select auth.uid())
      or app.is_task_assignee(t.id)
      or app.has_permission('projects.read_all')
      or (t.project_id is not null and app.can_read_project(t.project_id))
    )
  );
$$;

create or replace function app.can_write_task(p_task uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.tasks t
    where t.id = p_task and (
      t.created_by = (select auth.uid())
      or app.is_task_assignee(t.id)
      or (t.project_id is not null and app.can_write_project(t.project_id))
    )
  );
$$;

-- People you work with: same project, or on a task you can see together.
create or replace function app.shares_work(p_other uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.project_members a
    join public.project_members b on b.project_id = a.project_id
    where a.user_id = (select auth.uid()) and b.user_id = p_other
  ) or exists (
    select 1 from public.task_assignees a
    join public.task_assignees b on b.task_id = a.task_id
    where a.user_id = (select auth.uid()) and b.user_id = p_other
  ) or exists (
    select 1 from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id
    where (t.created_by = (select auth.uid()) and ta.user_id = p_other)
       or (t.created_by = p_other and ta.user_id = (select auth.uid()))
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function app.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;

create trigger profiles_touch before update on public.profiles for each row execute function app.touch_updated_at();
create trigger projects_touch before update on public.projects for each row execute function app.touch_updated_at();
create trigger tasks_touch before update on public.tasks for each row execute function app.touch_updated_at();

-- New auth user → profile. An invitation grants its role; company-domain accounts start
-- without roles; anyone else is deactivated until an admin decides.
create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invitations%rowtype;
  v_email text := lower(new.email);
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
    update public.invitations set status = 'accepted', accepted_at = now() where id = inv.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- Non-admins may only change their own name, avatar and title.
create or replace function app.guard_profile_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or app.has_permission('admin.users.manage') then
    if new.status = 'deactivated' and old.status = 'active' then
      new.deactivated_at := now();
    elsif new.status = 'active' then
      new.deactivated_at := null;
    end if;
    return new;
  end if;
  if new.email is distinct from old.email or new.status is distinct from old.status
     or new.department_id is distinct from old.department_id or new.id is distinct from old.id then
    raise exception 'Only an admin can change email, status or department' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles for each row execute function app.guard_profile_update();

-- Granting the Super Admin role requires being one; the last active Super Admin cannot be removed.
create or replace function app.guard_user_roles()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_role uuid := coalesce(new.role_id, old.role_id);
  v_is_super boolean;
  v_remaining integer;
begin
  select exists (select 1 from public.role_permissions where role_id = v_role and permission_key = '*') into v_is_super;
  if not v_is_super then return coalesce(new, old); end if;

  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null and not app.is_superadmin() then
      raise exception 'Only a Super Admin can grant the Super Admin role' using errcode = '42501';
    end if;
    return new;
  end if;

  select count(distinct ur.user_id) into v_remaining
  from public.user_roles ur
  join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission_key = '*'
  join public.profiles p on p.id = ur.user_id and p.status = 'active'
  where ur.id <> old.id;
  if v_remaining = 0 then
    raise exception 'The last active Super Admin cannot be removed' using errcode = '42501';
  end if;
  return old;
end;
$$;
create trigger user_roles_guard before insert or delete on public.user_roles
  for each row execute function app.guard_user_roles();

create or replace function app.guard_last_superadmin_deactivation()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_remaining integer;
begin
  if new.status = 'deactivated' and old.status = 'active' and exists (
    select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = old.id and rp.permission_key = '*'
  ) then
    select count(distinct ur.user_id) into v_remaining
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission_key = '*'
    join public.profiles p on p.id = ur.user_id and p.status = 'active'
    where ur.user_id <> old.id;
    if v_remaining = 0 then
      raise exception 'The last active Super Admin cannot be deactivated' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger profiles_guard_superadmin before update of status on public.profiles
  for each row execute function app.guard_last_superadmin_deactivation();

-- Audit trail for access changes.
create or replace function app.audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'profiles' and tg_op = 'UPDATE'
     and (to_jsonb(new) ->> 'status') is not distinct from (to_jsonb(old) ->> 'status')
     and (to_jsonb(new) ->> 'department_id') is not distinct from (to_jsonb(old) ->> 'department_id') then
    return new;
  end if;
  insert into public.audit_log (actor_id, action, entity_type, entity_id, before, after)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'),
             (to_jsonb(new) ->> 'role_id'), (to_jsonb(old) ->> 'role_id')),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;
create trigger audit_user_roles after insert or delete on public.user_roles for each row execute function app.audit();
create trigger audit_role_permissions after insert or delete on public.role_permissions for each row execute function app.audit();
create trigger audit_roles after insert or update or delete on public.roles for each row execute function app.audit();
create trigger audit_profiles after update on public.profiles for each row execute function app.audit();
create trigger audit_invitations after insert or update on public.invitations for each row execute function app.audit();

-- Task identifiers, completion timestamps and activity.
create or replace function app.task_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_key text; v_n integer; v_cat text;
begin
  if tg_op = 'INSERT' then
    if new.project_id is null then
      new.identifier := 'T-' || nextval('public.personal_task_seq');
    else
      update public.projects set task_counter = task_counter + 1
      where id = new.project_id returning key, task_counter into v_key, v_n;
      new.identifier := v_key || '-' || v_n;
    end if;
  elsif new.project_id is distinct from old.project_id or new.identifier is distinct from old.identifier then
    raise exception 'Moving tasks between projects is not supported yet' using errcode = '0A000';
  end if;

  select category into v_cat from public.statuses where id = new.status_id;
  if v_cat = 'done' and (tg_op = 'INSERT' or old.completed_at is null) then
    new.completed_at := now();
  elsif v_cat <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function app.task_before_write();

create or replace function app.task_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'task.created', 'task', new.id, jsonb_build_object('title', new.title, 'identifier', new.identifier));
  elsif new.status_id is distinct from old.status_id then
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'task.status_changed', 'task', new.id,
            jsonb_build_object('from', old.status_id, 'to', new.status_id, 'identifier', new.identifier));
  end if;
  return new;
end;
$$;
create trigger tasks_activity after insert or update on public.tasks
  for each row execute function app.task_activity();

create or replace function app.assignee_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = new.task_id;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values ((select auth.uid()), 'task.assigned', 'task', new.task_id,
          jsonb_build_object('assignee', new.user_id, 'identifier', t.identifier));
  if new.user_id is distinct from (select auth.uid()) then
    insert into public.notifications (user_id, type, title, entity_type, entity_id, actor_id)
    values (new.user_id, 'task.assigned', t.identifier || ' · ' || t.title, 'task', t.id, (select auth.uid()));
  end if;
  return new;
end;
$$;
create trigger task_assignees_activity after insert on public.task_assignees
  for each row execute function app.assignee_activity();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;
alter table public.entity_links enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.statuses enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.comments enable row level security;

-- Reference data every active user needs
create policy departments_read on public.departments for select to authenticated using (app.is_active_user());
create policy departments_admin on public.departments for all to authenticated
  using (app.has_permission('admin.users.manage')) with check (app.has_permission('admin.users.manage'));
create policy roles_read on public.roles for select to authenticated using (app.is_active_user());
create policy roles_admin on public.roles for all to authenticated
  using (app.has_permission('admin.roles.manage')) with check (app.has_permission('admin.roles.manage'));
create policy permissions_read on public.permissions for select to authenticated using (app.is_active_user());
create policy role_permissions_read on public.role_permissions for select to authenticated using (app.is_active_user());
create policy role_permissions_admin on public.role_permissions for all to authenticated
  using (app.is_superadmin()) with check (app.is_superadmin());

-- Profiles: yourself always; the directory with permission; otherwise only people you work with
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or app.has_permission('directory.read')
  or (app.is_active_user() and app.shares_work(id))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()) and app.is_active_user()) with check (id = (select auth.uid()));
create policy profiles_update_admin on public.profiles for update to authenticated
  using (app.has_permission('admin.users.manage')) with check (app.has_permission('admin.users.manage'));

create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or app.has_permission('admin.users.read'));
create policy user_roles_insert on public.user_roles for insert to authenticated
  with check (app.has_permission('admin.roles.manage'));
create policy user_roles_delete on public.user_roles for delete to authenticated
  using (app.has_permission('admin.roles.manage'));

create policy invitations_read on public.invitations for select to authenticated using (app.has_permission('admin.users.read'));
create policy invitations_write on public.invitations for all to authenticated
  using (app.has_permission('admin.users.manage')) with check (app.has_permission('admin.users.manage'));

create policy audit_read on public.audit_log for select to authenticated using (app.has_permission('admin.audit.read'));

create policy activity_read on public.activity_events for select to authenticated using (
  actor_id = (select auth.uid())
  or (entity_type = 'task' and app.can_read_task(entity_id))
);

create policy notifications_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy entity_links_read on public.entity_links for select to authenticated using (
  (from_type = 'task' and app.can_read_task(from_id)) or app.has_permission('links.read_all')
);
create policy entity_links_write on public.entity_links for insert to authenticated with check (
  created_by = (select auth.uid()) and from_type = 'task' and app.can_write_task(from_id)
);
create policy entity_links_delete on public.entity_links for delete to authenticated using (
  from_type = 'task' and app.can_write_task(from_id)
);

-- Policies on projects and tasks read the row's own columns (not a lookup by id), so a row
-- that is being inserted or updated is judged on its new values.
create policy projects_read on public.projects for select to authenticated using (
  app.is_active_user() and (
    app.has_permission('projects.read_all')
    or app.project_role(id) is not null
    or (visibility = 'company' and app.has_permission_anywhere('projects.read'))
    or (visibility = 'department' and department_id is not null and app.has_permission('projects.read', department_id))
  )
);
create policy projects_insert on public.projects for insert to authenticated with check (
  app.has_permission('projects.create', department_id) and created_by = (select auth.uid())
);
create policy projects_update on public.projects for update to authenticated
  using (app.can_write_project(id))
  with check (
    app.has_permission('projects.write_all')
    or app.project_role(id) in ('owner', 'editor')
    or (visibility <> 'members' and department_id is not null and app.has_permission('projects.write', department_id))
  );

create policy project_members_read on public.project_members for select to authenticated using (app.can_read_project(project_id));
create policy project_members_write on public.project_members for all to authenticated
  using (app.has_permission('projects.write_all') or app.project_role(project_id) = 'owner')
  with check (app.has_permission('projects.write_all') or app.project_role(project_id) = 'owner');

create policy statuses_read on public.statuses for select to authenticated using (
  app.is_active_user() and (project_id is null or app.can_read_project(project_id))
);
create policy statuses_write on public.statuses for all to authenticated
  using (project_id is not null and app.can_write_project(project_id))
  with check (project_id is not null and app.can_write_project(project_id));

create policy tasks_read on public.tasks for select to authenticated using (
  app.is_active_user() and (
    created_by = (select auth.uid())
    or app.is_task_assignee(id)
    or app.has_permission('projects.read_all')
    or (project_id is not null and app.can_read_project(project_id))
  )
);
create policy tasks_insert on public.tasks for insert to authenticated with check (
  app.is_active_user() and created_by = (select auth.uid())
  and (project_id is null or app.can_write_project(project_id))
);
create policy tasks_update on public.tasks for update to authenticated
  using (app.can_write_task(id))
  with check (
    app.is_active_user() and (
      created_by = (select auth.uid())
      or app.is_task_assignee(id)
      or (project_id is not null and app.can_write_project(project_id))
    )
  );
-- No delete policy: tasks are archived, never deleted by users.

create policy task_assignees_read on public.task_assignees for select to authenticated using (app.can_read_task(task_id));
create policy task_assignees_insert on public.task_assignees for insert to authenticated with check (
  app.can_write_task(task_id) and assigned_by = (select auth.uid())
  -- you can only assign people who could see the task's project, or the task is personal
  and (
    (select t.project_id from public.tasks t where t.id = task_id) is null
    or app.has_permission('projects.write_all')
    or app.project_role((select t.project_id from public.tasks t where t.id = task_id)) in ('owner', 'editor')
    or app.has_permission('projects.write', (select p.department_id from public.tasks t join public.projects p on p.id = t.project_id where t.id = task_id))
  )
);
create policy task_assignees_delete on public.task_assignees for delete to authenticated using (app.can_write_task(task_id));

create policy comments_read on public.comments for select to authenticated using (
  entity_type = 'task' and app.can_read_task(entity_id) and deleted_at is null
);
create policy comments_insert on public.comments for insert to authenticated with check (
  author_id = (select auth.uid()) and entity_type = 'task' and app.can_read_task(entity_id)
);
create policy comments_update_own on public.comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants: nothing for anonymous visitors; append-only tables stay append-only.
-- ---------------------------------------------------------------------------

-- Only LEAFS OS tables are touched here; other tables in this database keep their own grants.
revoke all on public.departments, public.profiles, public.roles, public.permissions, public.role_permissions, public.user_roles, public.invitations, public.audit_log, public.activity_events, public.notifications, public.entity_links, public.projects, public.project_members, public.statuses, public.tasks, public.task_assignees, public.comments from anon;
revoke all on sequence public.personal_task_seq from anon;
revoke insert, update, delete on public.audit_log, public.activity_events from authenticated;
revoke insert, delete on public.notifications from authenticated;
grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
revoke execute on function app.handle_new_user() from authenticated, public;
