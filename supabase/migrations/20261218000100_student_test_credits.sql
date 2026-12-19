-- Simulation only. No payment instrument, subscription purchase or monetary value.
-- The current bucket replaces yesterday's, without keeping a conversation ledger.
create table nibloft_private.test_allowances (
  tier text primary key check (tier in ('free','paid')),
  daily_limit integer not null check (daily_limit between 1 and 10000)
);
insert into nibloft_private.test_allowances values ('free',20),('paid',200);
create table nibloft_private.student_test_usage (
  owner_id uuid primary key references nibloft_private.students(owner_id) on delete cascade,
  tier text not null default 'free' references nibloft_private.test_allowances(tier),
  day_utc date not null,
  used integer not null default 0 check (used >= 0)
);
revoke all on nibloft_private.test_allowances, nibloft_private.student_test_usage
  from public, anon, authenticated;

create function public.student_test_credits(operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  access_result jsonb := public.student_access('request');
  uid uuid := auth.uid();
  today date := (clock_timestamp() at time zone 'UTC')::date;
  bucket nibloft_private.student_test_usage;
  allowance integer;
begin
  if access_result->>'status' is distinct from 'ok' then return access_result; end if;
  if operation is null or operation not in ('balance','chat','call') then
    return jsonb_build_object('status','invalid');
  end if;
  insert into nibloft_private.student_test_usage(owner_id,day_utc) values(uid,today)
    on conflict (owner_id) do nothing;
  select * into strict bucket from nibloft_private.student_test_usage where owner_id=uid for update;
  select daily_limit into strict allowance from nibloft_private.test_allowances where tier=bucket.tier;
  if bucket.day_utc <> today then bucket.used := 0; end if;
  if operation <> 'balance' then bucket.used := least(bucket.used+1,allowance); end if;
  update nibloft_private.student_test_usage set day_utc=today,used=bucket.used where owner_id=uid;
  return jsonb_build_object('status','ok','tier',bucket.tier,'daily',allowance,
    'remaining',greatest(0,allowance-bucket.used),'resets',today+1,'simulation',true);
end;
$$;
revoke all on function public.student_test_credits(text) from public, anon;
grant execute on function public.student_test_credits(text) to authenticated;
