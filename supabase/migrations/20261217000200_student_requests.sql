-- Support staff review this private queue. Only an authenticated, enrolled
-- student can submit. No API role has direct read or update access.
create table nibloft_private.student_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references nibloft_private.students(owner_id) on delete cascade,
  kind text not null check (kind in ('report','deletion')),
  excerpt text,
  submitted_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (case when kind='deletion' then excerpt is null
              else excerpt is not null and length(btrim(excerpt)) between 1 and 2000 end)
);
revoke all on nibloft_private.student_requests from public, anon, authenticated;
create index student_request_history on nibloft_private.student_requests(owner_id,submitted_at);
create unique index one_pending_deletion on nibloft_private.student_requests(owner_id)
  where kind='deletion' and resolved_at is null;

create function public.student_request(kind text, excerpt text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  access_result jsonb := public.student_access('request');
  uid uuid := auth.uid();
begin
  if access_result->>'status' is distinct from 'ok' then return access_result; end if;
  if kind='report' and (select count(*) from nibloft_private.student_requests r
      where r.owner_id=uid and r.kind='report' and r.submitted_at > now()-interval '1 day') >= 20 then
    return jsonb_build_object('status','limited');
  end if;
  insert into nibloft_private.student_requests(owner_id,kind,excerpt)
    values(uid,kind,excerpt) on conflict do nothing;
  return jsonb_build_object('status','received');
end;
$$;
revoke all on function public.student_request(text,text) from public, anon;
grant execute on function public.student_request(text,text) to authenticated;
