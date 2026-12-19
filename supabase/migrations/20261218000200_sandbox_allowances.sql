-- Keep one usage count across test plan changes. Only the API verifies store access.
create or replace function public.student_test_credits(operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  access_result jsonb := public.student_access('request');
  uid uuid := auth.uid();
  today date := (clock_timestamp() at time zone 'UTC')::date;
  bucket nibloft_private.student_test_usage;
  allowance integer;
  free_limit integer;
  paid_limit integer;
begin
  if access_result->>'status' is distinct from 'ok' then return access_result; end if;
  if operation is null or operation not in ('balance','chat','call') then
    return jsonb_build_object('status','invalid');
  end if;
  insert into nibloft_private.student_test_usage(owner_id,day_utc) values(uid,today)
    on conflict (owner_id) do nothing;
  select * into strict bucket from nibloft_private.student_test_usage where owner_id=uid for update;
  select daily_limit into strict free_limit from nibloft_private.test_allowances where tier='free';
  select daily_limit into strict paid_limit from nibloft_private.test_allowances where tier='paid';
  allowance := case when bucket.tier = 'paid' then paid_limit else free_limit end;
  if bucket.day_utc <> today then bucket.used := 0; end if;
  if operation <> 'balance' then bucket.used := least(bucket.used+1,greatest(free_limit,paid_limit)); end if;
  update nibloft_private.student_test_usage set day_utc=today,used=bucket.used where owner_id=uid;
  return jsonb_build_object('status','ok','tier',bucket.tier,'daily',allowance,
    'used',bucket.used,'free',free_limit,'paid',paid_limit,
    'remaining',greatest(0,allowance-bucket.used),'resets',today+1,'simulation',true);
end;
$$;
revoke all on function public.student_test_credits(text) from public, anon;
grant execute on function public.student_test_credits(text) to authenticated;
