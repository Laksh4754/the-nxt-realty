-- THE NXT REALTY 2.0 — Supabase schema and security
-- Run in Supabase SQL Editor. For an existing starter database, this script adds the new columns/tables.
-- Never expose the service_role key in browser code.
create extension if not exists pgcrypto;

create table if not exists public.admin_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table if not exists public.properties (
 id uuid primary key default gen_random_uuid(), title text, project_name text not null,
 location text not null,
 locality text, listing_type text not null default 'New Project', property_type text,
 price numeric(14,2), carpet_area numeric(10,2), area_unit text not null default 'sq.ft.',
 bedrooms integer, bathrooms integer, description text, image_url text, gallery_urls text[] not null default '{}',
 amenities text[] not null default '{}', possession_status text, rera_id text, map_url text, brochure_url text,
 latitude double precision, longitude double precision, developer_name text, project_highlights text[] not null default '{}',
 payment_plan text, video_url text, virtual_tour_url text, floor_plans jsonb not null default '[]'::jsonb,
 configurations jsonb not null default '[]'::jsonb, project_type text not null default 'residential',
 developer_logo_url text, project_logo_url text, lifestyle_highlights jsonb not null default '[]'::jsonb,
 media_assets jsonb not null default '[]'::jsonb, featured boolean not null default false,
 status text not null default 'draft' check (status in ('draft','published','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Add columns safely when upgrading the earlier starter schema.
alter table public.properties add column if not exists gallery_urls text[] not null default '{}';
alter table public.properties add column if not exists amenities text[] not null default '{}';
alter table public.properties add column if not exists possession_status text;
alter table public.properties add column if not exists rera_id text;
alter table public.properties add column if not exists map_url text;
alter table public.properties add column if not exists brochure_url text;
alter table public.properties add column if not exists latitude double precision;
alter table public.properties add column if not exists longitude double precision;

create table if not exists public.leads (
 id uuid primary key default gen_random_uuid(), name text not null, phone text not null,
 requirement text, preferred_location text, message text, source text not null default 'website',
 consent boolean not null default false, status text not null default 'new'
   check(status in ('new','contacted','site_visit','qualified','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create or replace function private.is_nxt_admin() returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from public.admin_users where user_id=(select auth.uid()));
$$;
revoke all on function private.is_nxt_admin() from public, anon, authenticated;
grant execute on function private.is_nxt_admin() to authenticated;
create or replace function public.is_nxt_admin() returns boolean language sql stable security invoker set search_path=pg_catalog as $$ select private.is_nxt_admin(); $$;
revoke all on function public.is_nxt_admin() from public, anon;
grant execute on function public.is_nxt_admin() to authenticated;
alter table public.admin_users enable row level security;
alter table public.properties enable row level security;
alter table public.leads enable row level security;

drop policy if exists "Admins can view admin list" on public.admin_users;
create policy "Admins can view admin list" on public.admin_users for select to authenticated using (public.is_nxt_admin());
drop policy if exists "Public can view published properties" on public.properties;
drop policy if exists "Admins can view all properties" on public.properties;
create policy "Public can view published properties" on public.properties for select to anon using(status='published');
create policy "Authenticated can view published properties" on public.properties for select to authenticated using(status='published' or public.is_nxt_admin());
drop policy if exists "Admins can insert properties" on public.properties;
create policy "Admins can insert properties" on public.properties for insert to authenticated with check(public.is_nxt_admin());
drop policy if exists "Admins can update properties" on public.properties;
create policy "Admins can update properties" on public.properties for update to authenticated using(public.is_nxt_admin()) with check(public.is_nxt_admin());
drop policy if exists "Admins can delete properties" on public.properties;
create policy "Admins can delete properties" on public.properties for delete to authenticated using(public.is_nxt_admin());

-- Keep legacy permanent floor-plan URLs out of public property-detail API responses.
-- The owner-privileged barrier view exposes only explicitly selected published fields.
create or replace view public.published_property_details with (security_barrier=true,security_invoker=false) as
select p.id,p.title,p.project_name,p.location,p.locality,p.listing_type,p.property_type,p.price,p.carpet_area,p.area_unit,p.bedrooms,p.bathrooms,p.description,p.image_url,p.gallery_urls,p.amenities,p.possession_status,p.rera_id,p.map_url,p.brochure_url,p.latitude,p.longitude,p.developer_name,p.project_highlights,p.payment_plan,p.video_url,p.virtual_tour_url,
 coalesce((select jsonb_agg((c.value - 'floor_plans') || jsonb_build_object('floor_plans',coalesce((select jsonb_agg(fp.value - 'url') from jsonb_array_elements(case when jsonb_typeof(c.value->'floor_plans')='array' then c.value->'floor_plans' else '[]'::jsonb end) as fp(value) where fp.value->>'type'='application/pdf' and fp.value->>'path' ~ '^floor-plans/[A-Za-z0-9._/-]+[.]pdf$' and position('..' in fp.value->>'path')=0),'[]'::jsonb))) from jsonb_array_elements(coalesce(p.configurations,'[]'::jsonb)) as c(value)),'[]'::jsonb) as configurations,
 p.project_type,p.featured,p.status,p.created_at,p.updated_at
from public.properties p where p.status='published';
grant select on public.published_property_details to anon,authenticated;
revoke select on public.properties from public,anon;
grant select on public.properties to authenticated;
-- Website visitors can submit enquiries only. They cannot read or edit leads.
drop policy if exists "Public can submit consented leads" on public.leads;
create policy "Public can submit consented leads" on public.leads for insert to anon,authenticated with check(consent=true);
drop policy if exists "Admins can view leads" on public.leads;
create policy "Admins can view leads" on public.leads for select to authenticated using(public.is_nxt_admin());
drop policy if exists "Admins can update leads" on public.leads;
create policy "Admins can update leads" on public.leads for update to authenticated using(public.is_nxt_admin()) with check(public.is_nxt_admin());
drop policy if exists "Admins can delete leads" on public.leads;
create policy "Admins can delete leads" on public.leads for delete to authenticated using(public.is_nxt_admin());

insert into storage.buckets(id,name,public) values('property-images','property-images',true) on conflict(id) do update set public=true;
drop policy if exists "Anyone can view NXT property images" on storage.objects;
drop policy if exists "NXT admins can upload property images" on storage.objects;
create policy "NXT admins can upload property images" on storage.objects for insert to authenticated with check(bucket_id='property-images' and public.is_nxt_admin());
drop policy if exists "NXT admins can update property images" on storage.objects;
create policy "NXT admins can update property images" on storage.objects for update to authenticated using(bucket_id='property-images' and public.is_nxt_admin()) with check(bucket_id='property-images' and public.is_nxt_admin());
drop policy if exists "NXT admins can delete property images" on storage.objects;
create policy "NXT admins can delete property images" on storage.objects for delete to authenticated using(bucket_id='property-images' and public.is_nxt_admin());


-- Explicit API grants. Row Level Security policies above remain the access-control boundary.
grant usage on schema public to anon, authenticated;
grant insert, select, update, delete on public.properties to authenticated;
grant insert on public.leads to anon, authenticated;
grant select, update, delete on public.leads to authenticated;
grant select on public.admin_users to authenticated;
grant execute on function public.is_nxt_admin() to authenticated;

-- After creating the admin in Authentication > Users, allow that UUID to manage listings and leads:
-- insert into public.admin_users(user_id) values ('YOUR-AUTH-USER-UUID');

-- Production migration-history reconciliation (source snapshot).
-- These definitions reflect the recorded production migrations and are safe to
-- include in a fresh bootstrap; the versioned files under supabase/migrations
-- remain the authoritative incremental migration history.

-- 20261124113058_nxt_property_form_schema_sync
alter table public.properties
  add column if not exists developer_name text,
  add column if not exists project_highlights text[] not null default '{}',
  add column if not exists payment_plan text,
  add column if not exists video_url text,
  add column if not exists virtual_tour_url text,
  add column if not exists floor_plans jsonb not null default '[]'::jsonb,
  add column if not exists configurations jsonb not null default '[]'::jsonb,
  add column if not exists project_type text not null default 'residential';
alter table public.properties drop constraint if exists properties_location_check;
alter table public.properties add constraint properties_location_check
  check (location = any (array['Mumbai','Navi Mumbai','Thane','Kalyan','Dombivli','Ambernath','Badlapur','Other MMR']));
create or replace function public.nxt_set_updated_at()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists nxt_properties_updated_at on public.properties;
create trigger nxt_properties_updated_at before update on public.properties
for each row execute function public.nxt_set_updated_at();
drop trigger if exists nxt_leads_updated_at on public.leads;
create trigger nxt_leads_updated_at before update on public.leads
for each row execute function public.nxt_set_updated_at();

-- 20261127180407_listing_media_identity_fields
alter table public.properties
  add column if not exists developer_logo_url text,
  add column if not exists project_logo_url text,
  add column if not exists lifestyle_highlights jsonb not null default '[]'::jsonb;
alter table public.properties add column if not exists media_assets jsonb not null default '[]'::jsonb;

-- 20261124144042_add_consent_based_site_analytics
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
