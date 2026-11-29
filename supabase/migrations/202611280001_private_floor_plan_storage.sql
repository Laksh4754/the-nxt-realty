-- Additive phase for private PDF delivery. Keep anon access to public listings until
-- the website has switched to published_property_details; restrict it in a later migration.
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

drop policy if exists "Public can view published properties" on public.properties;
drop policy if exists "Admins can view all properties" on public.properties;
create policy "Public can view published properties" on public.properties for select to anon using(status='published');
create policy "Authenticated can view published properties" on public.properties for select to authenticated using(status='published' or public.is_nxt_admin());

-- Public detail responses must never include legacy permanent floor-plan URLs.
-- The owner-privileged barrier view exposes only explicitly selected published fields.
create or replace view public.published_property_details with (security_barrier=true,security_invoker=false) as
select p.id,p.title,p.project_name,p.location,p.locality,p.listing_type,p.property_type,p.price,p.carpet_area,p.area_unit,p.bedrooms,p.bathrooms,p.description,p.image_url,p.gallery_urls,p.amenities,p.possession_status,p.rera_id,p.map_url,p.brochure_url,p.latitude,p.longitude,p.developer_name,p.project_highlights,p.payment_plan,p.video_url,p.virtual_tour_url,
 coalesce((select jsonb_agg((c.value - 'floor_plans') || jsonb_build_object('floor_plans',coalesce((select jsonb_agg(fp.value - 'url') from jsonb_array_elements(case when jsonb_typeof(c.value->'floor_plans')='array' then c.value->'floor_plans' else '[]'::jsonb end) as fp(value) where fp.value->>'type'='application/pdf' and fp.value->>'path' ~ '^floor-plans/[A-Za-z0-9._/-]+[.]pdf$' and position('..' in fp.value->>'path')=0),'[]'::jsonb))) from jsonb_array_elements(coalesce(p.configurations,'[]'::jsonb)) as c(value)),'[]'::jsonb) as configurations,
 p.project_type,p.featured,p.status,p.created_at,p.updated_at
from public.properties p where p.status='published';
grant select on public.published_property_details to anon,authenticated;
-- Preserve the existing browser client while the website deployment is rolled out.
grant select on public.properties to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('floor-plan-private','floor-plan-private',false,10485760,array['application/pdf']) on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "NXT admins can upload private floor plans" on storage.objects;
create policy "NXT admins can upload private floor plans" on storage.objects for insert to authenticated with check(bucket_id='floor-plan-private' and public.is_nxt_admin());
drop policy if exists "NXT admins can update private floor plans" on storage.objects;
create policy "NXT admins can update private floor plans" on storage.objects for update to authenticated using(bucket_id='floor-plan-private' and public.is_nxt_admin()) with check(bucket_id='floor-plan-private' and public.is_nxt_admin());
drop policy if exists "NXT admins can delete private floor plans" on storage.objects;
create policy "NXT admins can delete private floor plans" on storage.objects for delete to authenticated using(bucket_id='floor-plan-private' and public.is_nxt_admin());

alter table public.leads add column if not exists idempotency_key uuid;
create unique index if not exists leads_idempotency_key_unique on public.leads(idempotency_key) where idempotency_key is not null;
create table if not exists private.floor_plan_rate_limits(subject_type text not null check(subject_type in ('ip','phone')),subject_hash text not null,window_start timestamptz not null,hit_count integer not null default 0,primary key(subject_type,subject_hash,window_start));
alter table private.floor_plan_rate_limits enable row level security;
revoke all on private.floor_plan_rate_limits from public, anon, authenticated;
create or replace function public.consume_floor_plan_rate_limit(p_ip_hash text,p_phone_hash text) returns boolean language plpgsql security definer set search_path=pg_catalog,private as $$
declare v_window timestamptz := date_trunc('hour',now()); v_count integer;
begin
 if length(p_ip_hash) not between 32 and 128 or length(p_phone_hash) not between 32 and 128 then return false; end if;
 delete from private.floor_plan_rate_limits where window_start < v_window - interval '48 hours';
 insert into private.floor_plan_rate_limits(subject_type,subject_hash,window_start,hit_count) values('ip',p_ip_hash,v_window,1) on conflict(subject_type,subject_hash,window_start) do update set hit_count=private.floor_plan_rate_limits.hit_count+1 where private.floor_plan_rate_limits.hit_count < 20 returning hit_count into v_count;
 if not found then return false; end if;
 insert into private.floor_plan_rate_limits(subject_type,subject_hash,window_start,hit_count) values('phone',p_phone_hash,v_window,1) on conflict(subject_type,subject_hash,window_start) do update set hit_count=private.floor_plan_rate_limits.hit_count+1 where private.floor_plan_rate_limits.hit_count < 5 returning hit_count into v_count;
 if not found then return false; end if;
 return true;
end; $$;
revoke all on function public.consume_floor_plan_rate_limit(text,text) from public, anon, authenticated;
grant execute on function public.consume_floor_plan_rate_limit(text,text) to service_role;
