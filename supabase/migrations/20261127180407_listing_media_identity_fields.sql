-- Preview code support for admin-managed project identity and lifestyle media.
alter table public.properties
  add column if not exists developer_logo_url text,
  add column if not exists project_logo_url text,
  add column if not exists lifestyle_highlights jsonb not null default '[]'::jsonb;

-- Configuration floor plans are stored as objects inside the existing configurations JSONB:
-- [{ label, area, price, bedrooms, floor_plans: [{ url, name, type }] }]
-- The existing property-images bucket and admin-only storage policies remain in use.

alter table public.properties add column if not exists media_assets jsonb not null default '[]'::jsonb;
