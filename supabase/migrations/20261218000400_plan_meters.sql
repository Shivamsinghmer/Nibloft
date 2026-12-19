-- The authenticated owner can read totals. Only the server can create or settle holds.
-- Keep today's old chat tickets. Historic call tickets did not measure time.
update nibloft_private.test_allowances set daily_limit=case tier when 'paid' then 40 else 20 end;
alter table nibloft_private.credit_operations
 drop constraint credit_operations_kind_check,
 add constraint credit_operations_kind_check check(kind in ('chat','call','photo','speech')),
 add column units integer not null default 1 check(units between 0 and 1200),
 add column subscription boolean not null default false;
update nibloft_private.credit_operations set units=0 where kind='call';

create function nibloft_private.meters(student uuid, today date) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
   'monthly',coalesce(sum(units) filter(where kind='chat' and not subscription and day_utc>=date_trunc('month',today::timestamp)::date),0),
   'used',coalesce(sum(units) filter(where kind='chat' and day_utc=today),0),
   'photos',coalesce(sum(units) filter(where kind='photo' and day_utc>=date_trunc('month',today::timestamp)::date),0),
   'trial',coalesce(sum(units) filter(where kind in ('call','speech') and not subscription),0),
   'seconds',coalesce(sum(units) filter(where kind in ('call','speech') and subscription
      and day_utc>=date_trunc('month',today::timestamp)::date),0))
 from nibloft_private.credit_operations where owner_id=student and state<>'released'
$$;
revoke all on function nibloft_private.meters(uuid,date) from public,anon,authenticated;

create or replace function public.student_test_credits(operation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 access_result jsonb := public.student_access('request');
 today date := (clock_timestamp() at time zone 'UTC')::date;
 totals jsonb;
begin
 if access_result->>'status' is distinct from 'ok' then return access_result; end if;
 if operation is distinct from 'balance' then return jsonb_build_object('status','invalid'); end if;
 totals := nibloft_private.meters(auth.uid(),today);
 return totals || jsonb_build_object('status','ok','tier','free','daily',20,
    'free',20,'paid',40,'remaining',greatest(0,20-(totals->>'monthly')::int),
    'resets',(date_trunc('month',today::timestamp)+interval '1 month')::date,'simulation',true);
end $$;

drop function public.student_credit_operation(text,uuid,uuid,text,text,boolean);
create function public.student_credit_operation(
 writer text, student uuid, ticket uuid, action text, kind text, pro boolean, amount int default 1
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 today date := (clock_timestamp() at time zone 'UTC')::date;
 item nibloft_private.credit_operations;
 available int;
 totals jsonb;
begin
 if writer is null or length(writer)<>64 or not exists (
   select 1 from nibloft_private.credit_writer where digest=sha256(convert_to(writer,'UTF8'))
 ) then return jsonb_build_object('status','denied'); end if;
 if student is null or ticket is null or pro is null or action is null or action not in ('reserve','spend','release')
   or kind is null or kind not in ('chat','call','photo','speech') or amount is null or amount not between 1 and 1200
   or (kind in ('chat','photo') and amount<>1) or (kind='call' and amount>180)
   then return jsonb_build_object('status','invalid'); end if;
 -- Serialize concurrent devices on this student. A held ticket counts against the limit.
 perform 1 from nibloft_private.students where owner_id=student for update;
 if not found then return jsonb_build_object('status','invalid'); end if;
 if action='reserve' then
   -- Keep the lifetime trial across months and plan changes.
   delete from nibloft_private.credit_operations o where owner_id=student
     and day_utc<date_trunc('month',today::timestamp)::date
     and (o.subscription or o.kind in ('photo','chat') or o.state='released')
     and created_at < clock_timestamp()-interval '10 minutes';
   totals:=nibloft_private.meters(student,today);
   available:=case kind
     when 'chat' then case when pro then 40-(totals->>'used')::int else 20-(totals->>'monthly')::int end
     when 'photo' then (case when pro then 60 else 0 end)-(totals->>'photos')::int
     else case when pro then 1200-(totals->>'seconds')::int else 120-(totals->>'trial')::int end
   end;
   if available<1 or (kind<>'call' and available<amount) then return jsonb_build_object('status','exhausted'); end if;
   insert into nibloft_private.credit_operations(id,owner_id,day_utc,kind,state,units,subscription)
     values(ticket,student,today,kind,'held',least(amount,available),pro) on conflict do nothing;
   if not found then return jsonb_build_object('status','duplicate'); end if;
   return jsonb_build_object('status','ok','units',least(amount,available));
 end if;
 select * into item from nibloft_private.credit_operations o
   where o.id=ticket and o.owner_id=student and o.kind=student_credit_operation.kind;
 if not found then return jsonb_build_object('status','missing'); end if;
 if item.state='held' then
   update nibloft_private.credit_operations set state=case when action='spend' then 'spent' else 'released' end,
     units=case when action='spend' then least(item.units,amount) else 0 end where id=ticket;
 end if;
 return jsonb_build_object('status','ok');
end $$;
revoke all on function public.student_credit_operation(text,uuid,uuid,text,text,boolean,int) from public,authenticated;
grant execute on function public.student_credit_operation(text,uuid,uuid,text,text,boolean,int) to anon;
notify pgrst, 'reload schema';
