-- LEAFS OS — feedback round 2 (16 Dec 2026)
-- * Department hubs inside Operations: a short profile per department, wiki pages grouped in sections,
--   and imported Notion pages remembered by their source address (so importing again updates, never duplicates).
-- * Goals get a category.
-- * Projects: folders as their own records (so an empty folder can exist), and custom table columns per board.
-- * Research: saved chats with the research assistant (the market data itself stays in the separate databank project).

-- ---------- Department hubs ----------
alter table public.departments
  add column tagline text check (length(tagline) <= 200),
  add column description text check (length(description) <= 4000),
  add column color text not null default '#005c28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  add column lead_id uuid references public.profiles (id) on delete set null;

-- Editing the department profile is covered by the existing departments_admin policy.

alter table public.wiki_pages
  add column section text check (length(section) <= 80),
  add column source_url text check (length(source_url) <= 500);
create unique index wiki_pages_source on public.wiki_pages (source_url) where source_url is not null;

update public.departments set color = '#2f6fdf', tagline = 'World-class support that builds trust, loyalty and lifelong customers.' where slug = 'customer-success';
update public.departments set color = '#9b4dca', tagline = 'The creative machine: briefs, editors and ads that scale.' where slug = 'creative';
update public.departments set color = '#e0771b', tagline = 'Brand, campaigns and growth across every channel.' where slug = 'marketing';
update public.departments set color = '#005c28', tagline = 'Fulfilment, tools, onboarding and the numbers that keep LEAFS running.' where slug = 'operations';
update public.departments set color = '#1a1a1a', tagline = 'P&L, costs and cashflow.' where slug = 'finance';
update public.departments set color = '#5b6470', tagline = 'Founders and company direction.' where slug = 'leadership';

-- ---------- Goals ----------
alter table public.goals
  add column category text check (category in ('revenue', 'growth', 'customer', 'brand', 'operations', 'team'));
alter table public.goals drop constraint if exists goals_metric_check;
alter table public.goals add constraint goals_metric_check check (metric in (
  'revenue', 'net_sales', 'orders', 'aov', 'conversion', 'sessions', 'email_revenue', 'meta_spend', 'roas', 'mer', 'new_customers', 'gross_profit'));

-- ---------- Project folders ----------
create table public.project_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 60),
  color text not null default '#5b6470' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position integer not null default 0,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.project_folders enable row level security;
create policy project_folders_read on public.project_folders for select to authenticated using (app.is_active_user());
create policy project_folders_write on public.project_folders for all to authenticated
  using (app.has_permission_anywhere('projects.create')) with check (app.has_permission_anywhere('projects.create'));
-- Existing folder names become folder records.
insert into public.project_folders (name, created_by)
select distinct p.folder, p.created_by from public.projects p where p.folder is not null
on conflict (name) do nothing;

-- ---------- Custom columns on boards ----------
create table public.board_columns (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  type text not null check (type in ('text', 'number', 'money', 'select', 'date', 'checkbox', 'person', 'link')),
  options jsonb not null default '[]'::jsonb,   -- select: [{"id":"x","label":"High","color":"#e5484d"}]
  position integer not null default 0,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index board_columns_project on public.board_columns (project_id, position);
alter table public.board_columns enable row level security;
create policy board_columns_read on public.board_columns for select to authenticated using (app.can_read_project(project_id));
create policy board_columns_write on public.board_columns for all to authenticated
  using (app.can_write_project(project_id)) with check (app.can_write_project(project_id));

create table public.task_column_values (
  task_id uuid not null references public.tasks (id) on delete cascade,
  column_id uuid not null references public.board_columns (id) on delete cascade,
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (task_id, column_id)
);
alter table public.task_column_values enable row level security;
create or replace function app.column_project(p_column uuid)
returns uuid language sql stable security definer set search_path = ''
as $$ select project_id from public.board_columns where id = p_column; $$;
create policy task_column_values_read on public.task_column_values for select to authenticated
  using (app.can_read_project(app.column_project(column_id)));
create policy task_column_values_write on public.task_column_values for all to authenticated
  using (app.can_write_project(app.column_project(column_id)))
  with check (
    app.can_write_project(app.column_project(column_id))
    and exists (select 1 from public.tasks t where t.id = task_id and t.project_id = app.column_project(column_id))
  );

-- ---------- Research assistant ----------
insert into public.permissions (key, module, description) values
  ('research.use', 'research', 'Ask the research assistant about the databank and generate concepts')
on conflict (key) do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'research.use' from public.roles r where r.key in ('department_manager', 'creative_strategist', 'media_buyer')
on conflict do nothing;

create table public.research_chats (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'New chat' check (length(title) between 1 and 200),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index research_chats_owner on public.research_chats (owner_id, updated_at desc);
create trigger research_chats_touch before update on public.research_chats for each row execute function app.touch_updated_at();

create table public.research_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.research_chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 100000),
  sources jsonb not null default '[]'::jsonb,   -- quotes and ads the answer is based on
  created_at timestamptz not null default now()
);
create index research_messages_chat on public.research_messages (chat_id, created_at);

alter table public.research_chats enable row level security;
alter table public.research_messages enable row level security;
-- Chats are private to their owner.
create policy research_chats_own on public.research_chats for all to authenticated
  using (owner_id = (select auth.uid()) and app.has_permission_anywhere('research.use'))
  with check (owner_id = (select auth.uid()) and app.has_permission_anywhere('research.use'));
create policy research_messages_own on public.research_messages for all to authenticated
  using (exists (select 1 from public.research_chats c where c.id = chat_id and c.owner_id = (select auth.uid())) and app.has_permission_anywhere('research.use'))
  with check (exists (select 1 from public.research_chats c where c.id = chat_id and c.owner_id = (select auth.uid())) and app.has_permission_anywhere('research.use'));

revoke all on public.project_folders, public.board_columns, public.task_column_values, public.research_chats, public.research_messages from anon;
