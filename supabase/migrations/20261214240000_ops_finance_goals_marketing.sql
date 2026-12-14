-- LEAFS OS — Operations (onboardings, tools & access), Finance (costs, assumptions, cash),
-- goals linked to live figures, and Marketing campaigns linked to creatives.
-- Passwords are never stored: tools only record WHERE the credentials live (e.g. a 1Password vault).

insert into public.permissions (key, module, description) values
  ('ops.write',     'operations', 'Maintain onboardings, tools and access'),
  ('finance.write', 'finance',    'Edit costs, assumptions and cash figures')
on conflict (key) do nothing;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'ops.write' from public.roles r where r.key = 'department_manager'
on conflict do nothing;

-- ---------- Operations: onboardings ----------

create table public.onboarding_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  role_label text check (length(role_label) <= 80),
  description text check (length(description) <= 4000),
  source_url text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.onboarding_steps (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.onboarding_templates (id) on delete cascade,
  section text not null default 'Week 1' check (length(section) between 1 and 80),
  title text not null check (length(title) between 1 and 300),
  detail text check (length(detail) <= 4000),
  link text check (length(link) <= 1000),
  position double precision not null default 0
);
create index onboarding_steps_template on public.onboarding_steps (template_id, position);

create table public.onboardings (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.onboarding_templates (id) on delete restrict,
  person_id uuid references public.profiles (id) on delete set null,
  person_name text not null check (length(person_name) between 1 and 120),
  buddy_id uuid references public.profiles (id) on delete set null,
  start_date date not null default current_date,
  completed_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.onboarding_progress (
  onboarding_id uuid not null references public.onboardings (id) on delete cascade,
  step_id uuid not null references public.onboarding_steps (id) on delete cascade,
  done_by uuid default auth.uid() references public.profiles (id) on delete set null,
  done_at timestamptz not null default now(),
  primary key (onboarding_id, step_id)
);

create or replace function app.can_ops_write()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('ops.write'); $$;

create or replace function app.can_ops_read()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and (app.has_permission_anywhere('ops.read') or app.has_permission_anywhere('ops.write')); $$;

-- The new hire and their buddy see (and tick off) their own onboarding.
create or replace function app.can_read_onboarding(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.can_ops_read() or (app.is_active_user() and exists (
    select 1 from public.onboardings o where o.id = p_id and (select auth.uid()) in (o.person_id, o.buddy_id)
  ));
$$;

alter table public.onboarding_templates enable row level security;
alter table public.onboarding_steps enable row level security;
alter table public.onboardings enable row level security;
alter table public.onboarding_progress enable row level security;

create policy onboarding_templates_read on public.onboarding_templates for select to authenticated using (
  app.can_ops_read() or exists (select 1 from public.onboardings o where o.template_id = onboarding_templates.id and (select auth.uid()) in (o.person_id, o.buddy_id))
);
create policy onboarding_templates_write on public.onboarding_templates for all to authenticated using (app.can_ops_write()) with check (app.can_ops_write());
create policy onboarding_steps_read on public.onboarding_steps for select to authenticated using (
  app.can_ops_read() or exists (select 1 from public.onboardings o where o.template_id = onboarding_steps.template_id and (select auth.uid()) in (o.person_id, o.buddy_id))
);
create policy onboarding_steps_write on public.onboarding_steps for all to authenticated using (app.can_ops_write()) with check (app.can_ops_write());
create policy onboardings_read on public.onboardings for select to authenticated using (app.can_read_onboarding(id));
create policy onboardings_write on public.onboardings for all to authenticated using (app.can_ops_write()) with check (app.can_ops_write());
create policy onboarding_progress_read on public.onboarding_progress for select to authenticated using (app.can_read_onboarding(onboarding_id));
create policy onboarding_progress_tick on public.onboarding_progress for insert to authenticated with check (app.can_read_onboarding(onboarding_id) and done_by = (select auth.uid()));
create policy onboarding_progress_untick on public.onboarding_progress for delete to authenticated using (app.can_read_onboarding(onboarding_id));

-- ---------- Operations: tools & access ----------

create table public.tools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  category text not null default 'Other' check (length(category) between 1 and 60),
  used_for text check (length(used_for) <= 500),
  url text check (length(url) <= 500),
  owner_id uuid references public.profiles (id) on delete set null,
  cost_monthly numeric(12, 2),
  credentials_location text check (length(credentials_location) <= 200),  -- where, never the password itself
  notes text check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger tools_touch before update on public.tools for each row execute function app.touch_updated_at();

create table public.tool_access (
  tool_id uuid not null references public.tools (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  level text not null default 'user' check (level in ('admin', 'user', 'viewer')),
  granted_at timestamptz not null default now(),
  primary key (tool_id, user_id)
);

alter table public.tools enable row level security;
alter table public.tool_access enable row level security;
create policy tools_read on public.tools for select to authenticated using (
  app.can_ops_read() or exists (select 1 from public.tool_access a where a.tool_id = tools.id and a.user_id = (select auth.uid()))
);
create policy tools_write on public.tools for all to authenticated using (app.can_ops_write()) with check (app.can_ops_write());
create policy tool_access_read on public.tool_access for select to authenticated using (app.can_ops_read() or user_id = (select auth.uid()));
create policy tool_access_write on public.tool_access for all to authenticated using (app.can_ops_write()) with check (app.can_ops_write());

-- ---------- Finance ----------

create or replace function app.can_finance_read()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and (app.has_permission_anywhere('finance.read') or app.has_permission_anywhere('finance.write')); $$;
create or replace function app.can_finance_write()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('finance.write'); $$;

create table public.finance_costs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  category text not null check (category in ('software', 'salaries', 'freelancers', 'marketing', 'fulfilment', 'office', 'finance', 'other')),
  amount numeric(12, 2) not null check (amount >= 0),          -- excl. VAT
  frequency text not null check (frequency in ('monthly', 'yearly', 'one_off')),
  start_date date not null default current_date,
  end_date date,
  note text check (length(note) <= 1000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

-- Single settings document: unit costs and fees used for the daily P&L, plus links to finance sheets.
create table public.finance_settings (
  key text primary key check (key in ('assumptions')),
  doc jsonb not null default '{}'::jsonb,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.finance_cash (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  kind text not null check (kind in ('balance', 'in', 'out')),   -- balance = bank balance on that day; in/out = planned payment
  amount numeric(14, 2) not null,
  account text check (length(account) <= 80),
  description text check (length(description) <= 300),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index finance_cash_date on public.finance_cash (date);

do $$
declare t text;
begin
  foreach t in array array['finance_costs', 'finance_settings', 'finance_cash'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.can_finance_read())', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (app.can_finance_write()) with check (app.can_finance_write())', t || '_write', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------- Goals linked to live figures ----------

alter table public.goals
  add column metric text check (metric in ('revenue', 'orders', 'aov', 'conversion', 'sessions', 'email_revenue', 'meta_spend', 'roas', 'mer')),
  add column metric_start date;

-- ---------- Marketing campaigns ----------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 160),
  objective text check (length(objective) <= 1000),
  channels text[] not null default '{}',
  status text not null default 'planning' check (status in ('planning', 'live', 'done', 'cancelled')),
  start_date date,
  end_date date,
  budget numeric(12, 2),
  owner_id uuid references public.profiles (id) on delete set null,
  meta_match text check (length(meta_match) <= 120),   -- part of the Meta campaign name(s) to pull results from
  color text not null default '#005c28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  notes text check (length(notes) <= 4000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create trigger campaigns_touch before update on public.campaigns for each row execute function app.touch_updated_at();

alter table public.creatives add column campaign_id uuid references public.campaigns (id) on delete set null;
create index creatives_campaign on public.creatives (campaign_id);

create or replace function app.can_marketing_read()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and (app.has_permission_anywhere('marketing.read') or app.has_permission_anywhere('marketing.write')); $$;
create or replace function app.can_marketing_write()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_active_user() and app.has_permission_anywhere('marketing.write'); $$;

alter table public.campaigns enable row level security;
create policy campaigns_read on public.campaigns for select to authenticated using (app.can_marketing_read());
create policy campaigns_write on public.campaigns for all to authenticated using (app.can_marketing_write()) with check (app.can_marketing_write());
revoke all on public.campaigns from anon;

grant execute on function app.can_ops_read(), app.can_ops_write(), app.can_read_onboarding(uuid), app.can_finance_read(),
  app.can_finance_write(), app.can_marketing_read(), app.can_marketing_write() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['onboarding_templates', 'onboarding_steps', 'onboardings', 'onboarding_progress', 'tools', 'tool_access'] loop
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
