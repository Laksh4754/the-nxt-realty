
create table if not exists public.site_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('page_view','property_view','cta_click')),
  page_path text not null check (char_length(page_path) <= 500),
  property_id uuid null,
  referrer_host text null check (referrer_host is null or char_length(referrer_host) <= 253),
  utm_source text null check (utm_source is null or char_length(utm_source) <= 200),
  utm_medium text null check (utm_medium is null or char_length(utm_medium) <= 200),
  utm_campaign text null check (utm_campaign is null or char_length(utm_campaign) <= 200),
  device_type text not null default 'unknown' check (device_type in ('desktop','mobile','tablet','unknown')),
  browser_family text not null default 'Other' check (char_length(browser_family) <= 40),
  session_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.site_events enable row level security;
revoke all on public.site_events from public;
grant insert on public.site_events to anon, authenticated;
grant select on public.site_events to authenticated;
drop policy if exists "Public can submit anonymous analytics events" on public.site_events;
create policy "Public can submit anonymous analytics events"
on public.site_events for insert to anon, authenticated
with check (
  event_type in ('page_view','property_view','cta_click')
  and char_length(page_path) <= 500
  and (referrer_host is null or char_length(referrer_host) <= 253)
  and (utm_source is null or char_length(utm_source) <= 200)
  and (utm_medium is null or char_length(utm_medium) <= 200)
  and (utm_campaign is null or char_length(utm_campaign) <= 200)
);
drop policy if exists "NXT admins can read analytics events" on public.site_events;
create policy "NXT admins can read analytics events"
on public.site_events for select to authenticated
using ((select public.is_nxt_admin()));
create index if not exists site_events_created_at_idx on public.site_events (created_at desc);
create index if not exists site_events_type_created_at_idx on public.site_events (event_type, created_at desc);
create index if not exists site_events_property_created_at_idx on public.site_events (property_id, created_at desc);
