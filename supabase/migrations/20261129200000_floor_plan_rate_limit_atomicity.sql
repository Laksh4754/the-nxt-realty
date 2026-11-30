-- Make the IP and phone rate-limit update atomic.
-- Advisory locks serialize requests for each subject so a blocked phone
-- does not consume the shared IP allowance.
create or replace function public.consume_floor_plan_rate_limit(p_ip_hash text,p_phone_hash text)
returns boolean
language plpgsql
security definer
set search_path=pg_catalog,private
as $$
declare
  v_window timestamptz := date_trunc('hour',now());
  v_ip_count integer;
  v_phone_count integer;
begin
  if length(p_ip_hash) not between 32 and 128 or length(p_phone_hash) not between 32 and 128 then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('floor-plan-ip:' || p_ip_hash,0));
  perform pg_advisory_xact_lock(hashtextextended('floor-plan-phone:' || p_phone_hash,0));

  select coalesce((select hit_count from private.floor_plan_rate_limits
    where subject_type='ip' and subject_hash=p_ip_hash and window_start=v_window),0)
    into v_ip_count;
  select coalesce((select hit_count from private.floor_plan_rate_limits
    where subject_type='phone' and subject_hash=p_phone_hash and window_start=v_window),0)
    into v_phone_count;

  if v_ip_count >= 20 or v_phone_count >= 5 then
    return false;
  end if;

  delete from private.floor_plan_rate_limits where window_start < v_window - interval '48 hours';

  insert into private.floor_plan_rate_limits(subject_type,subject_hash,window_start,hit_count)
    values('ip',p_ip_hash,v_window,1)
    on conflict(subject_type,subject_hash,window_start)
    do update set hit_count=private.floor_plan_rate_limits.hit_count+1;

  insert into private.floor_plan_rate_limits(subject_type,subject_hash,window_start,hit_count)
    values('phone',p_phone_hash,v_window,1)
    on conflict(subject_type,subject_hash,window_start)
    do update set hit_count=private.floor_plan_rate_limits.hit_count+1;

  return true;
end;
$$;

revoke all on function public.consume_floor_plan_rate_limit(text,text) from public,anon,authenticated;
grant execute on function public.consume_floor_plan_rate_limit(text,text) to service_role;
