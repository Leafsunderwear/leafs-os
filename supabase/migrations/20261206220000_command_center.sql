-- LEAFS OS — Command Center: daily figures from Shopify, Klaviyo and Commslayer.
-- Only aggregated numbers are stored (no customer data). Rows are written by the daily sync
-- with the service role; people read them according to their permissions.

create table public.metrics_daily (
  source text not null check (source in ('shopify', 'klaviyo', 'commslayer')),
  metric text not null,
  date date not null,
  dimension text not null default '',          -- '' = total; otherwise product, flow, list, contact reason …
  value numeric not null,
  updated_at timestamptz not null default now(),
  primary key (source, metric, date, dimension)
);
create index metrics_daily_lookup on public.metrics_daily (source, metric, date);

create table public.inventory_levels (
  variant_id text primary key,
  product_title text not null,
  variant_title text,
  sku text,
  available integer not null,
  updated_at timestamptz not null default now()
);

create table public.integration_status (
  source text primary key check (source in ('shopify', 'klaviyo', 'commslayer')),
  status text not null check (status in ('ok', 'error', 'not_configured')),
  message text,
  last_run_at timestamptz not null default now(),
  last_ok_at timestamptz,
  details jsonb not null default '{}'::jsonb
);

-- Who reads what: founders and managers see everything; media buyers (marketing figures) see
-- Shopify sales and Klaviyo; the Customer Success department sees Commslayer; operations sees stock.
-- Department-scoped permissions only count in their own department (an employee in Creative with
-- cs.read for Creative does not see Customer Success numbers).
create or replace function app.dept_by_slug(p_slug text)
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.departments where slug = p_slug; $$;

create or replace function app.can_read_source(p_source text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    app.has_permission_anywhere('commandcenter.read')
    or (p_source in ('shopify', 'klaviyo') and app.has_permission_anywhere('commandcenter.read_marketing'))
    or (p_source = 'commslayer' and app.has_permission('cs.read', app.dept_by_slug('customer-success')))
  );
$$;

alter table public.metrics_daily enable row level security;
alter table public.inventory_levels enable row level security;
alter table public.integration_status enable row level security;

create policy metrics_read on public.metrics_daily for select to authenticated using (app.can_read_source(source));
create policy inventory_read on public.inventory_levels for select to authenticated using (
  app.is_active_user() and (
    app.has_permission_anywhere('commandcenter.read')
    or app.has_permission('ops.read', app.dept_by_slug('operations'))
    or app.has_permission_anywhere('ops.read_stock')
  )
);
create policy integration_status_read on public.integration_status for select to authenticated using (app.can_read_source(source));
-- No insert/update/delete policies: only the server sync (service role) writes these tables.

revoke all on public.metrics_daily, public.inventory_levels, public.integration_status from anon;
grant execute on function app.can_read_source(text), app.dept_by_slug(text) to authenticated;
