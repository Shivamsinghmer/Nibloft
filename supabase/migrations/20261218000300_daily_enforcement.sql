-- Only the hosted service knows the independent, randomly provisioned writer key.
-- This role cannot read chat, payment details, or any other service data.
create table nibloft_private.credit_writer (
 singleton boolean primary key default true check(singleton),
 digest bytea not null check(octet_length(digest)=32)
);
create table nibloft_private.credit_operations (
 id uuid primary key,
 owner_id uuid not null references nibloft_private.students(owner_id) on delete cascade,
 day_utc date not null,
 kind text not null check(kind in ('chat','call')),
 state text not null check(state in ('held','spent','released')),
 created_at timestamptz not null default clock_timestamp()
);
create index credit_ops_student on nibloft_private.credit_operations(owner_id, day_utc);
revoke all on nibloft_private.credit_writer,nibloft_private.credit_operations from public,anon,authenticated;

-- Preserve installed builds' balance reads. Client usage mutations are retired.
alter function public.student_test_credits(text) rename to student_credit_snapshot;
revoke all on function public.student_credit_snapshot(text) from public, anon, authenticated;
create function public.student_test_credits(operation text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if operation is distinct from 'balance' then return jsonb_build_object('status','invalid'); end if;
 return public.student_credit_snapshot('balance');
end $$;
revoke all on function public.student_test_credits(text) from public,anon;
grant execute on function public.student_test_credits(text) to authenticated;

create function public.student_credit_operation(
 writer text, student uuid, ticket uuid, action text, kind text, pro boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 today date := (clock_timestamp() at time zone 'UTC')::date;
 bucket nibloft_private.student_test_usage;
 item nibloft_private.credit_operations;
 allowance int;
begin
 if writer is null or length(writer)<>64 or not exists (
   select 1 from nibloft_private.credit_writer where digest=sha256(convert_to(writer,'UTF8'))
 ) then return jsonb_build_object('status','denied'); end if;
 if student is null or ticket is null or action is null or action not in ('reserve','spend','release')
   or kind is null or kind not in ('chat','call') then return jsonb_build_object('status','invalid'); end if;
 insert into nibloft_private.student_test_usage(owner_id,day_utc) values(student,today) on conflict do nothing;
 select * into strict bucket from nibloft_private.student_test_usage where owner_id=student for update;
 if bucket.day_utc<>today then
   bucket.used:=0;
   update nibloft_private.student_test_usage set used=0,day_utc=today where owner_id=student;
 end if;
 if action='reserve' then
   delete from nibloft_private.credit_operations where owner_id=student and day_utc<today;
   select daily_limit into strict allowance from nibloft_private.test_allowances
     where tier=case when pro then 'paid' else 'free' end;
   if bucket.used>=allowance then return jsonb_build_object('status','exhausted'); end if;
   insert into nibloft_private.credit_operations(id,owner_id,day_utc,kind,state)
     values(ticket,student,today,kind,'held') on conflict do nothing;
   if not found then return jsonb_build_object('status','duplicate'); end if;
   update nibloft_private.student_test_usage set used=used+1 where owner_id=student;
 else
   select * into item from nibloft_private.credit_operations o
      where o.id=ticket and o.owner_id=student and o.kind=student_credit_operation.kind;
   if not found then return jsonb_build_object('status','missing'); end if;
   if item.state='held' then
     update nibloft_private.credit_operations set state=case when action='spend' then 'spent' else 'released' end
       where id=ticket;
     if action='release' and item.day_utc=today then
       update nibloft_private.student_test_usage set used=greatest(used-1,0) where owner_id=student;
     end if;
   end if;
 end if;
 return jsonb_build_object('status','ok');
end $$;
revoke all on function public.student_credit_operation(text,uuid,uuid,text,text,boolean) from public,authenticated;
grant execute on function public.student_credit_operation(text,uuid,uuid,text,text,boolean) to anon;
notify pgrst, 'reload schema';
