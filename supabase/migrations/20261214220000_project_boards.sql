-- LEAFS OS — Projects as boards (Monday-style): a folder and color per board, groups inside a board,
-- a start date and a manual order per task. Access stays exactly as before (project RLS).

alter table public.projects
  add column folder text check (folder is null or length(folder) between 1 and 60),
  add column color text not null default '#005c28' check (color ~ '^#[0-9a-fA-F]{6}$');

create table public.task_groups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  color text not null default '#005c28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position double precision not null default 0,
  created_at timestamptz not null default now()
);
create index task_groups_project on public.task_groups (project_id, position);

alter table public.tasks
  add column group_id uuid references public.task_groups (id) on delete set null,
  add column start_date date,
  add column position double precision not null default 0,
  add constraint tasks_start_before_due check (start_date is null or due_date is null or start_date <= due_date);
create index tasks_group on public.tasks (group_id) where archived_at is null;

-- A task may only sit in a group of its own project.
create or replace function app.task_group_matches()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.group_id is not null and not exists (
    select 1 from public.task_groups g where g.id = new.group_id and g.project_id is not distinct from new.project_id
  ) then
    raise exception 'That group belongs to another board';
  end if;
  return new;
end;
$$;
create trigger tasks_group_matches before insert or update of group_id, project_id on public.tasks
  for each row execute function app.task_group_matches();
revoke execute on function app.task_group_matches() from authenticated, public;

alter table public.task_groups enable row level security;
create policy task_groups_read on public.task_groups for select to authenticated
  using (app.is_active_user() and app.can_read_project(project_id));
create policy task_groups_write on public.task_groups for all to authenticated
  using (app.can_write_project(project_id))
  with check (app.can_write_project(project_id));
revoke all on public.task_groups from anon;
