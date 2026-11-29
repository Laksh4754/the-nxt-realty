-- Apply only after the production website has switched to
-- public.published_property_details and its health checks pass.
drop policy if exists "Public can view published properties" on public.properties;
revoke select on public.properties from public, anon;
