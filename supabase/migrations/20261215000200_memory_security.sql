begin;
create schema if not exists nibloft_private;
revoke all on schema nibloft_private from public, anon, authenticated;
grant usage on schema nibloft_private to authenticated;

-- A signed token may outlive the session that issued it. Apply this to REST
-- and the vector search RPC as well as to calls from the Edge Function.
create function nibloft_private.active_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
  ) and coalesce(auth.jwt()->>'is_anonymous','false') = 'false'
$$;
revoke all on function nibloft_private.active_session() from public, anon;
grant execute on function nibloft_private.active_session() to authenticated;
create policy require_active_session on public.mascot_notes as restrictive
  for all to authenticated using ((select nibloft_private.active_session()))
  with check ((select nibloft_private.active_session()));

-- A single counter row per account and operation. No query text or vectors
-- are copied into this table. Increment and test under the same row lock.
create table nibloft_private.usage (
  account uuid not null references auth.users on delete cascade,
  kind text not null check(kind in ('embed','insert')),
  window_start timestamptz not null,
  hits int not null,
  primary key(account,kind)
);
revoke all on nibloft_private.usage from public, anon, authenticated;
alter table nibloft_private.usage enable row level security;

create function nibloft_private.reserve(operation text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  used integer;
  started timestamptz := date_trunc('minute',clock_timestamp());
begin
  if not nibloft_private.active_session() then return false; end if;
  insert into nibloft_private.usage as u (account,kind,window_start,hits)
    values(auth.uid(),operation,started,1)
    on conflict (account,kind) do update set
      hits=case when u.window_start<started then 1 else least(61,u.hits+1) end,
      window_start=greatest(u.window_start,started)
    returning hits into used;
  return used <= case when operation='embed' then 40 else 30 end;
end
$$;
revoke all on function nibloft_private.reserve(text) from public, anon;
grant execute on function nibloft_private.reserve(text) to authenticated;
create function public.reserve_memory_embedding() returns boolean
language sql volatile security invoker set search_path = '' as $$
  select nibloft_private.reserve('embed')
$$;
revoke all on function public.reserve_memory_embedding() from public, anon;
grant execute on function public.reserve_memory_embedding() to authenticated;

create function nibloft_private.limit_notes() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.owner_id is distinct from auth.uid()
    or new.at > extract(epoch from now()+interval '1 day')*1000
    or new.body ~ '[[:cntrl:]]' or new.reply ~ '[[:cntrl:]]' then
    raise exception 'Invalid memory' using errcode = '22023';
  end if;
  if not nibloft_private.reserve('insert') then
    raise exception 'Memory rate limit' using errcode = 'P0001';
  end if;
  if (select count(*) from public.mascot_notes where owner_id=auth.uid()) >= 2000
    and not exists(select 1 from public.mascot_notes where owner_id=auth.uid() and scope=new.scope and at=new.at)
    then raise exception 'Memory capacity reached' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function nibloft_private.limit_notes() from public, anon, authenticated;
create trigger limit_notes before insert on public.mascot_notes
  for each row execute function nibloft_private.limit_notes();
commit;
