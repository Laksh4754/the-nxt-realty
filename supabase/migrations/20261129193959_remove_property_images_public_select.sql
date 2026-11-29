-- Public buckets serve known object URLs without a storage.objects SELECT policy.
-- Remove anonymous/authenticated object listing while retaining public image delivery.
drop policy if exists "Anyone can view NXT property images" on storage.objects;
