# Floor plan PDF delivery

Each configuration stores its original PDF in the private `floor-plan-private` bucket and its separately selected preview image in the public `property-images` bucket. Preview images are public; there is no automatic blur. Admins must choose a preview safe for public viewing and must not upload a confidential or original plan as the preview. Legacy project-level public floor-plan URLs are no longer rendered.

Visitors submit name, mobile and consent. The `floor-plan-access` Edge Function validates the published listing and visible plan, rate-limits every signed-link request (including idempotent refreshes), records an idempotent lead, then returns a five-minute signed download URL. The rate-limit RPC serializes per-IP and per-phone updates so a phone-limit rejection does not consume the shared IP allowance. The browser reserves a tab on submit, attempts the download after success and retains a backup download button. WhatsApp is an optional click-to-chat handoff.

## Edge Function environment

The function requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` at runtime. Supabase normally provides these to Edge Functions; before deploying, confirm both variable names are available under the target project's **Edge Functions → Secrets**. If either is absent, configure it there. Never place the service-role key in Vercel variables, `config.js`, browser code, Git, logs or test output. It bypasses Row Level Security and must remain server-side. The function currently reads the legacy `SUPABASE_SERVICE_ROLE_KEY`; if the project has moved to named secret keys, update the function to read the supported secret-key variable before deploying.

`verify_jwt = false` is intentional because visitors call this public endpoint. The handler must retain its own input validation, listing/plan checks, consent check, rate limiting and idempotency enforcement.

## Zero-downtime production order

1. Apply `20261129193952_private_floor_plan_storage.sql`. This is additive and preserves anonymous `SELECT` on `public.properties` so the currently deployed website keeps working. It creates the safe `published_property_details` view, private bucket, upload policies, idempotency index and rate-limit RPC.
2. Apply `20261129193959_remove_property_images_public_select.sql`. It blocks object listing in `property-images`; the bucket remains public, so known image and preview URLs continue to load.
3. Apply `20261129200000_floor_plan_rate_limit_atomicity.sql`. This additive update makes the IP and phone counters atomic and rate-limits idempotent signed-link refreshes.
4. Confirm `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are available in the target project's Edge Function secrets, then deploy the updated `floor-plan-access` with `verify_jwt = false`.
5. Merge the approved website PR into `main`; this Vercel project currently deploys production from `main`. Confirm the new production deployment is Ready on `the-nxt-realty.vercel.app`. It reads listing data from `published_property_details`. Verify homepage listings, a property detail, existing images/previews, lead creation and signed PDF download.
6. Only after those checks pass, manually apply `supabase/pending/20261130000000_restrict_anon_property_table_access.sql` using the Supabase migration workflow. This file is deliberately outside `supabase/migrations/`, so ordinary `supabase db push` cannot apply it prematurely. It removes anonymous direct access to `public.properties`; the website must already be using the view.

The order is deliberate: applying the restrictive migration before the website switches can break the old listing query. Never apply step 6 until the deployed website is confirmed to use the view. Do not move this SQL into `supabase/migrations/` or run it as part of a bulk migration push before that verification.

## Rollback

- If the website fails before step 5, roll Vercel back to the preceding production deployment. The additive database changes are backward compatible, and anonymous listing access remains available. Keep the Edge Function deployed unless it is causing a separate issue.
- If the website fails after step 5, restore the old app's database access first, then roll Vercel back:

  ```sql
  grant select on public.properties to anon;
  drop policy if exists "Public can view published properties" on public.properties;
  create policy "Public can view published properties" on public.properties
    for select to anon using (status = 'published');
  ```

- Do not drop the view, private bucket, function support tables, rate-limit RPC or lead idempotency column during rollback. They are additive and do not prevent the old website from operating.

Legacy public PDF objects may remain directly accessible at their old URLs; hiding them from the website does not revoke those URLs. Production legacy object cleanup requires separate approval and content review.
