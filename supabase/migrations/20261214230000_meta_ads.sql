-- LEAFS OS — Meta Ads as a Command Center source (daily spend, results and revenue Meta reports).
-- Marketing figures: visible to the full Command Center and to people with commandcenter.read_marketing.

alter table public.metrics_daily drop constraint metrics_daily_source_check;
alter table public.metrics_daily add constraint metrics_daily_source_check check (source in ('shopify', 'klaviyo', 'commslayer', 'meta'));
alter table public.integration_status drop constraint integration_status_source_check;
alter table public.integration_status add constraint integration_status_source_check check (source in ('shopify', 'klaviyo', 'commslayer', 'meta'));

create or replace function app.can_read_source(p_source text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    app.has_permission_anywhere('commandcenter.read')
    or (p_source in ('shopify', 'klaviyo', 'meta') and app.has_permission_anywhere('commandcenter.read_marketing'))
    or (p_source = 'commslayer' and app.has_permission('cs.read', app.dept_by_slug('customer-success')))
  );
$$;
