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
