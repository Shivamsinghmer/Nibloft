-- Enrolment is separate from Supabase signup. Only administrators may invite
-- a verified Google address or suspend a student. No emails in the usage table.
create schema if not exists nibloft_private;
create table nibloft_private.student_invites (
  email_hash text primary key check (email_hash ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create table nibloft_private.students (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  google_subject text unique not null,
  email_hash text unique not null references nibloft_private.student_invites(email_hash),
  joined_at timestamptz not null default now(),
  suspended boolean not null default false,
  minute_start timestamptz,
  requests integer not null default 0,
  calls integer not null default 0
);
revoke all on nibloft_private.student_invites, nibloft_private.students from public, anon, authenticated;

-- PostgREST validates the JWT. Only a live session with a verified Google
-- identity may claim an invitation. Old memory logins must never qualify.
create function public.student_access(operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mail_hash text;
  subject text;
  bucket timestamptz := date_trunc('minute', clock_timestamp());
  student nibloft_private.students;
begin
  if uid is null or operation is null or operation not in ('login','request','call')
     or not exists(select 1 from auth.sessions s where s.id = (auth.jwt()->>'session_id')::uuid
       and s.user_id = uid and (s.not_after is null or s.not_after > now()))
     or not exists(select 1 from jsonb_array_elements(auth.jwt()->'amr') as claim
       where claim->>'method' in ('oauth','id_token')) then
    return jsonb_build_object('status','invalid');
  end if;
  select encode(sha256(convert_to(lower(i.identity_data->>'email'),'UTF8')),'hex'),
         i.identity_data->>'sub'
    into mail_hash,subject
    from auth.identities i join auth.users u on u.id = i.user_id
    where i.user_id = uid and i.provider = 'google'
      and i.identity_data->>'email_verified' = 'true'
      and lower(u.email) = lower(i.identity_data->>'email')
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now());
  if subject is null or not exists(select 1 from nibloft_private.student_invites
      where email_hash = mail_hash and enabled) then
    return jsonb_build_object('status','restricted');
  end if;
  if operation = 'login' then
    insert into nibloft_private.students (owner_id,google_subject,email_hash)
    values(uid,subject,mail_hash) on conflict do nothing;
  end if;
  select * into student from nibloft_private.students s where s.owner_id=uid
    and s.google_subject=subject and s.email_hash=mail_hash and not s.suspended for update;
  if not found then return jsonb_build_object('status','restricted'); end if;
  if student.minute_start is distinct from bucket then
    student.requests := 0;
    student.calls := 0;
  end if;
  if student.requests >= 40 or (operation='call' and student.calls >= 5) then
    return jsonb_build_object('status','limited');
  end if;
  update nibloft_private.students set minute_start=bucket, requests=student.requests+1,
    calls=student.calls + case when operation='call' then 1 else 0 end where owner_id=uid;
  return jsonb_build_object('status','ok','owner',uid);
end;
$$;
revoke all on function public.student_access(text) from public, anon;
grant execute on function public.student_access(text) to authenticated;
