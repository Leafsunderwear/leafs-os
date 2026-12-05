-- LEAFS OS — Phase 2 (continued): calendar & meetings, announcements, goals & KPIs, @mentions.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('company.read',            'company',  'See the company calendar, announcements and company goals'),
  ('calendar.company.write',  'calendar', 'Add events to the company calendar'),
  ('announcements.write',     'company',  'Publish announcements (company-wide, or for a department)'),
  ('goals.write',             'goals',    'Create and update goals (company-wide, or for a department)')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, m.perm from public.roles r
join (values
  ('department_manager', 'company.read'), ('department_manager', 'calendar.company.write'),
  ('department_manager', 'announcements.write'), ('department_manager', 'goals.write'),
  ('employee', 'company.read'), ('creative_strategist', 'company.read'),
  ('media_buyer', 'company.read'), ('cs_agent', 'company.read')
) as m(role_key, perm) on m.role_key = r.key
on conflict do nothing;

-- Permission check for a given user (used where one user's action notifies another).
create or replace function app.has_permission_for(p_user uuid, perm text, dept uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.status = 'active')
    and exists (
      select 1 from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      where ur.user_id = p_user
        and (rp.permission_key = perm or rp.permission_key = '*')
        and (ur.department_id is null or (dept is not null and ur.department_id = dept))
    );
$$;

create or replace function app.my_department()
returns uuid language sql stable security definer set search_path = ''
as $$ select department_id from public.profiles where id = (select auth.uid()); $$;

-- ---------------------------------------------------------------------------
-- Calendar & meetings
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  description text,
  kind text not null default 'meeting' check (kind in ('meeting', 'event', 'deadline', 'launch', 'leave')),
  calendar text not null default 'personal' check (calendar in ('personal', 'department', 'company')),
  department_id uuid references public.departments (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  location text,
  meeting_url text,
  external_source text check (external_source in ('google')),   -- prepared for Google Calendar sync
  external_id text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at),
  check (calendar <> 'department' or department_id is not null),
  unique (external_source, external_id)
);
create index calendar_events_range on public.calendar_events (starts_at, ends_at);
create trigger calendar_events_touch before update on public.calendar_events for each row execute function app.touch_updated_at();

create table public.event_attendees (
  event_id uuid not null references public.calendar_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined')),
  primary key (event_id, user_id)
);
create index event_attendees_user on public.event_attendees (user_id);

create table public.meeting_notes (
  event_id uuid primary key references public.calendar_events (id) on delete cascade,
  agenda text,
  notes text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.action_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.calendar_events (id) on delete cascade,
  title text not null check (length(title) between 1 and 500),
  assignee_id uuid references public.profiles (id) on delete set null,
  due_date date,
  task_id uuid references public.tasks (id) on delete set null,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index action_items_event on public.action_items (event_id);

create or replace function app.is_event_attendee(p_event uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.event_attendees where event_id = p_event and user_id = (select auth.uid())); $$;

create or replace function app.can_read_event(p_event uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.calendar_events e where e.id = p_event and (
      e.created_by = (select auth.uid())
      or app.is_event_attendee(e.id)
      or app.has_permission('projects.read_all')
      or (e.calendar = 'company' and app.has_permission_anywhere('company.read'))
      or (e.calendar = 'department' and (e.department_id = app.my_department() or app.has_permission('projects.read', e.department_id)))
    )
  );
$$;

create or replace function app.can_write_event(p_event uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and exists (
    select 1 from public.calendar_events e where e.id = p_event and (
      e.created_by = (select auth.uid()) or app.is_superadmin()
    )
  );
$$;

alter table public.calendar_events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.meeting_notes enable row level security;
alter table public.action_items enable row level security;

create policy events_read on public.calendar_events for select to authenticated using (
  app.is_active_user() and (
    created_by = (select auth.uid())
    or app.is_event_attendee(id)
    or app.has_permission('projects.read_all')
    or (calendar = 'company' and app.has_permission_anywhere('company.read'))
    or (calendar = 'department' and (department_id = app.my_department() or app.has_permission('projects.read', department_id)))
  )
);
create policy events_insert on public.calendar_events for insert to authenticated with check (
  app.is_active_user() and created_by = (select auth.uid()) and (
    calendar = 'personal'
    or (calendar = 'company' and app.has_permission_anywhere('calendar.company.write'))
    or (calendar = 'department' and (department_id = app.my_department() or app.has_permission('projects.write', department_id)))
  )
);
create policy events_update on public.calendar_events for update to authenticated
  using (app.can_write_event(id))
  with check (app.is_active_user() and (created_by = (select auth.uid()) or app.is_superadmin()));
create policy events_delete on public.calendar_events for delete to authenticated using (app.can_write_event(id));

create policy attendees_read on public.event_attendees for select to authenticated using (app.can_read_event(event_id));
create policy attendees_write on public.event_attendees for insert to authenticated with check (app.can_write_event(event_id));
create policy attendees_delete on public.event_attendees for delete to authenticated using (app.can_write_event(event_id));
create policy attendees_respond on public.event_attendees for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy notes_read on public.meeting_notes for select to authenticated using (app.can_read_event(event_id));
create policy notes_write on public.meeting_notes for all to authenticated
  using (app.can_write_event(event_id) or app.is_event_attendee(event_id))
  with check (app.can_write_event(event_id) or app.is_event_attendee(event_id));

create policy action_items_read on public.action_items for select to authenticated using (app.can_read_event(event_id));
create policy action_items_write on public.action_items for all to authenticated
  using (app.can_write_event(event_id) or app.is_event_attendee(event_id))
  with check (app.can_write_event(event_id) or app.is_event_attendee(event_id));

-- Invited attendees get a notification.
create or replace function app.attendee_notify()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare e public.calendar_events%rowtype;
begin
  select * into e from public.calendar_events where id = new.event_id;
  if new.user_id is distinct from e.created_by then
    insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
    values (new.user_id, 'event.invited', e.title,
            to_char(e.starts_at at time zone 'Europe/Amsterdam', 'Dy DD Mon, HH24:MI'), 'event', e.id, e.created_by);
  end if;
  return new;
end;
$$;
create trigger event_attendees_notify after insert on public.event_attendees
  for each row execute function app.attendee_notify();

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  body text not null check (length(body) between 1 and 10000),
  audience text not null default 'company' check (audience in ('company', 'department')),
  department_id uuid references public.departments (id) on delete cascade,
  pinned boolean not null default false,
  author_id uuid not null default auth.uid() references public.profiles (id),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (audience <> 'department' or department_id is not null)
);
create index announcements_published on public.announcements (published_at desc);
alter table public.announcements enable row level security;

create policy announcements_read on public.announcements for select to authenticated using (
  app.is_active_user() and (
    author_id = (select auth.uid())
    or app.has_permission('projects.read_all')
    or (audience = 'company' and app.has_permission_anywhere('company.read'))
    or (audience = 'department' and (department_id = app.my_department() or app.has_permission('projects.read', department_id)))
  )
);
create policy announcements_insert on public.announcements for insert to authenticated with check (
  author_id = (select auth.uid()) and (
    (audience = 'company' and app.has_permission('announcements.write'))
    or (audience = 'department' and app.has_permission('announcements.write', department_id))
  )
);
create policy announcements_update on public.announcements for update to authenticated
  using (author_id = (select auth.uid()) or app.is_superadmin())
  with check (author_id = (select auth.uid()) or app.is_superadmin());
create policy announcements_delete on public.announcements for delete to authenticated
  using (author_id = (select auth.uid()) or app.is_superadmin());

-- ---------------------------------------------------------------------------
-- Goals & KPIs
-- ---------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.goals (id) on delete cascade,     -- objective → key results
  title text not null check (length(title) between 1 and 300),
  description text,
  level text not null check (level in ('company', 'department', 'personal')),
  department_id uuid references public.departments (id) on delete set null,
  owner_id uuid not null references public.profiles (id),
  period text,                                                        -- e.g. '2027-Q1'
  due_date date,
  unit text not null default '%',                                     -- '€', '%', '#', or free text
  start_value numeric not null default 0,
  target_value numeric not null,
  current_value numeric not null default 0,
  status text not null default 'on_track' check (status in ('on_track', 'at_risk', 'off_track', 'done')),
  created_by uuid not null default auth.uid() references public.profiles (id),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (level <> 'department' or department_id is not null)
);
create index goals_parent on public.goals (parent_id);
create trigger goals_touch before update on public.goals for each row execute function app.touch_updated_at();

create table public.goal_updates (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  value numeric not null,
  status text not null check (status in ('on_track', 'at_risk', 'off_track', 'done')),
  note text,
  created_at timestamptz not null default now()
);
create index goal_updates_goal on public.goal_updates (goal_id, created_at desc);

create or replace function app.can_read_goal_row(p_level text, p_dept uuid, p_owner uuid, p_creator uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    p_owner = (select auth.uid()) or p_creator = (select auth.uid())
    or app.has_permission('projects.read_all')
    or (p_level = 'company' and app.has_permission_anywhere('company.read'))
    or (p_level = 'department' and (p_dept = app.my_department() or app.has_permission('projects.read', p_dept)))
    or (p_level = 'personal' and p_dept is not null and app.has_permission('people.team.read', p_dept))
  );
$$;

create or replace function app.can_write_goal_row(p_level text, p_dept uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    p_owner = (select auth.uid())
    or (p_level = 'company' and app.has_permission('goals.write'))
    or (p_level in ('department', 'personal') and p_dept is not null and app.has_permission('goals.write', p_dept))
    or app.is_superadmin()
  );
$$;

create or replace function app.goal_writable(p_goal uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.goals g where g.id = p_goal and app.can_write_goal_row(g.level, g.department_id, g.owner_id)); $$;

create or replace function app.goal_readable(p_goal uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.goals g where g.id = p_goal and app.can_read_goal_row(g.level, g.department_id, g.owner_id, g.created_by)); $$;

alter table public.goals enable row level security;
alter table public.goal_updates enable row level security;

create policy goals_read on public.goals for select to authenticated
  using (app.can_read_goal_row(level, department_id, owner_id, created_by));
-- Creating company or department goals needs goals.write; anyone may set personal goals for themselves.
create policy goals_insert on public.goals for insert to authenticated with check (
  created_by = (select auth.uid()) and (
    (level = 'company' and app.has_permission('goals.write'))
    or (level = 'department' and app.has_permission('goals.write', department_id))
    or (level = 'personal' and (owner_id = (select auth.uid()) or app.has_permission('goals.write', department_id)))
  )
);
create policy goals_update on public.goals for update to authenticated
  using (app.can_write_goal_row(level, department_id, owner_id))
  with check (app.can_write_goal_row(level, department_id, owner_id));

create policy goal_updates_read on public.goal_updates for select to authenticated using (app.goal_readable(goal_id));
create policy goal_updates_insert on public.goal_updates for insert to authenticated
  with check (author_id = (select auth.uid()) and app.goal_writable(goal_id));

-- A progress update moves the goal's current value and status.
create or replace function app.apply_goal_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.goals set current_value = new.value, status = new.status where id = new.goal_id;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  select new.author_id, 'goal.updated', 'goal', g.id, jsonb_build_object('title', g.title, 'value', new.value, 'status', new.status)
  from public.goals g where g.id = new.goal_id;
  return new;
end;
$$;
create trigger goal_updates_apply after insert on public.goal_updates
  for each row execute function app.apply_goal_update();

drop policy activity_read on public.activity_events;
create policy activity_read on public.activity_events for select to authenticated using (
  actor_id = (select auth.uid())
  or (entity_type = 'task' and app.can_read_task(entity_id))
  or (entity_type = 'project' and app.can_read_project(entity_id))
  or (entity_type = 'goal' and app.goal_readable(entity_id))
);

-- ---------------------------------------------------------------------------
-- @mentions in comments: notify mentioned people who can read the task
-- ---------------------------------------------------------------------------
create or replace function app.can_read_task_for(p_user uuid, p_task uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.status = 'active') and exists (
    select 1 from public.tasks t
    left join public.projects pr on pr.id = t.project_id
    where t.id = p_task and (
      t.created_by = p_user
      or exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.user_id = p_user)
      or app.has_permission_for(p_user, 'projects.read_all')
      or (pr.id is not null and (
        exists (select 1 from public.project_members pm where pm.project_id = pr.id and pm.user_id = p_user)
        or (pr.visibility = 'company' and exists (
              select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
              where ur.user_id = p_user and rp.permission_key in ('projects.read', '*')))
        or (pr.visibility = 'department' and pr.department_id is not null
            and app.has_permission_for(p_user, 'projects.read', pr.department_id))
      ))
    )
  );
$$;

create table public.comment_mentions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (comment_id, user_id)
);
alter table public.comment_mentions enable row level security;
create policy mentions_read on public.comment_mentions for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id and app.can_read_task(c.entity_id)));
create policy mentions_insert on public.comment_mentions for insert to authenticated
  with check (exists (select 1 from public.comments c where c.id = comment_id and c.author_id = (select auth.uid())));

create or replace function app.mention_notify()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare c public.comments%rowtype; t public.tasks%rowtype;
begin
  select * into c from public.comments where id = new.comment_id;
  select * into t from public.tasks where id = c.entity_id;
  if new.user_id is distinct from c.author_id and app.can_read_task_for(new.user_id, t.id) then
    insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
    values (new.user_id, 'mention', t.identifier || ' · ' || t.title, left(c.body, 240), 'task', t.id, c.author_id);
  end if;
  return new;
end;
$$;
create trigger comment_mentions_notify after insert on public.comment_mentions
  for each row execute function app.mention_notify();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.calendar_events, public.event_attendees, public.meeting_notes, public.action_items,
  public.announcements, public.goals, public.goal_updates, public.comment_mentions from anon;
grant execute on all functions in schema app to authenticated;
revoke execute on function app.attendee_notify(), app.apply_goal_update(), app.mention_notify() from authenticated, public;
-- These evaluate access for someone other than the caller; only triggers may use them.
revoke execute on function app.has_permission_for(uuid, text, uuid), app.can_read_task_for(uuid, uuid) from authenticated, public;
