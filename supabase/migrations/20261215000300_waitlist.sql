-- The server enrolls a subscriber and schedules their first email in one row.
begin;
create table public.waitlist (
  position bigint primary key check (position > 0),
  email text unique not null check (email=lower(trim(email)) and length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  signup_form text not null check (signup_form in ('hero','loft','direct')),
  referral_source text check (referral_source ~ '^[a-z0-9_-]{1,64}$'),
  welcome_status text not null default 'pending'
    check (welcome_status in ('pending','sending','retry','accepted','needs_review')),
  request_id uuid unique not null default gen_random_uuid(),
  attempts integer not null default 0,
  first_attempt timestamptz,
  next_attempt timestamptz default now(),
  accepted_at timestamptz,
  resend_id text
);
create index waitlist_mail_due on public.waitlist(next_attempt) where next_attempt is not null;
alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
grant select, insert, update on public.waitlist to service_role;

create function public.join_nibloft_waitlist(address text, form_name text, source_tag text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  -- Serialize allocation so repeat signups never consume a place.
  perform pg_advisory_xact_lock(61105510257281);
  insert into public.waitlist(position,email,signup_form,referral_source)
  select coalesce(max(position),0)+1,lower(trim(address)),form_name,source_tag
  from public.waitlist on conflict (email) do nothing;
end;
$$;

create function public.claim_nibloft_welcome()
returns table(address text, message_key uuid, attempt integer)
language plpgsql security invoker set search_path = '' as $$
begin
  -- Expired or interrupted jobs must not send beyond Resend's deduplication window.
  update public.waitlist set welcome_status='needs_review',next_attempt=null
  where next_attempt<=now() and first_attempt <= now()-interval '23 hours';
  return query
    with job as (
      select w.position from public.waitlist w
      where w.next_attempt<=now()
      order by w.next_attempt,w.position limit 1 for update skip locked
    )
    update public.waitlist w set attempts=w.attempts+1, welcome_status='sending',
      first_attempt=coalesce(w.first_attempt,now()),next_attempt=now()+interval '90 seconds'
    from job where w.position=job.position
    returning w.email,w.request_id,w.attempts;
end;
$$;

create function public.finish_nibloft_welcome(message_key uuid, attempt integer, provider_id text)
returns void language sql security invoker set search_path = '' as $$
  update public.waitlist set
    welcome_status=case when provider_id is null then 'retry' else 'accepted' end,
    resend_id=provider_id,
    accepted_at=case when provider_id is not null then now() end,
    next_attempt=case when provider_id is null
      then now()+make_interval(secs=>least(3600,30*power(2,least(attempt-1,7)))) end
  where request_id=message_key and attempts=attempt and welcome_status='sending';
$$;

revoke execute on function public.join_nibloft_waitlist(text,text,text),
  public.claim_nibloft_welcome(), public.finish_nibloft_welcome(uuid,integer,text)
  from public, anon, authenticated;
grant execute on function public.join_nibloft_waitlist(text,text,text),
  public.claim_nibloft_welcome(), public.finish_nibloft_welcome(uuid,integer,text)
  to service_role;
notify pgrst,'reload schema';
commit;
