-- LEAFS OS — Phase 2 (projects): project owners, comment notifications, mentions-ready activity.

-- The creator of a project becomes its owner automatically.
create or replace function app.project_add_owner()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.project_members (project_id, user_id, member_role)
    values (new.id, new.created_by, 'owner')
    on conflict (project_id, user_id) do update set member_role = 'owner';
  end if;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values ((select auth.uid()), 'project.created', 'project', new.id, jsonb_build_object('key', new.key, 'name', new.name));
  return new;
end;
$$;
create trigger projects_add_owner after insert on public.projects
  for each row execute function app.project_add_owner();

-- A comment notifies the task's creator and assignees (not the author) and lands in the activity stream.
create or replace function app.comment_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare t public.tasks%rowtype;
begin
  if new.entity_type <> 'task' then return new; end if;
  select * into t from public.tasks where id = new.entity_id;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values (new.author_id, 'task.commented', 'task', t.id, jsonb_build_object('identifier', t.identifier));

  insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
  select distinct u.user_id, 'task.commented', t.identifier || ' · ' || t.title, left(new.body, 240), 'task', t.id, new.author_id
  from (
    select t.created_by as user_id
    union select ta.user_id from public.task_assignees ta where ta.task_id = t.id
  ) u
  join public.profiles p on p.id = u.user_id and p.status = 'active'
  where u.user_id is distinct from new.author_id;
  return new;
end;
$$;
create trigger comments_activity after insert on public.comments
  for each row execute function app.comment_activity();

-- Project archive/rename and task field changes show up in the activity stream.
create or replace function app.task_field_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.due_date is distinct from old.due_date then
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'task.due_changed', 'task', new.id, jsonb_build_object('identifier', new.identifier, 'to', new.due_date));
  end if;
  if new.priority is distinct from old.priority then
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'task.priority_changed', 'task', new.id, jsonb_build_object('identifier', new.identifier, 'to', new.priority));
  end if;
  return new;
end;
$$;
create trigger tasks_field_activity after update of due_date, priority on public.tasks
  for each row execute function app.task_field_activity();

-- Activity on projects is readable by whoever can read the project.
drop policy activity_read on public.activity_events;
create policy activity_read on public.activity_events for select to authenticated using (
  actor_id = (select auth.uid())
  or (entity_type = 'task' and app.can_read_task(entity_id))
  or (entity_type = 'project' and app.can_read_project(entity_id))
);

-- Removing an assignee is recorded too.
create or replace function app.unassign_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_identifier text;
begin
  select identifier into v_identifier from public.tasks where id = old.task_id;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values ((select auth.uid()), 'task.unassigned', 'task', old.task_id, jsonb_build_object('assignee', old.user_id, 'identifier', v_identifier));
  return old;
end;
$$;
create trigger task_assignees_unassign after delete on public.task_assignees
  for each row execute function app.unassign_activity();

create index if not exists tasks_status on public.tasks (status_id);
create index if not exists project_members_user on public.project_members (user_id);

grant execute on all functions in schema app to authenticated;
revoke execute on function app.project_add_owner(), app.comment_activity(), app.task_field_activity(), app.unassign_activity() from authenticated, public;
