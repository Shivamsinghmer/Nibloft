import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
const uid = '11111111-1111-4111-8111-111111111111',
  sid = '22222222-2222-4222-8222-222222222222'
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
create table auth.identities(user_id uuid,provider text,identity_data jsonb);
create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id','${sid}', 'amr',jsonb_build_array(jsonb_build_object('method',current_setting('test.method'))))$$;
insert into auth.users values('${uid}','example@example.com',now(),null); insert into auth.sessions values('${sid}','${uid}',null);
insert into auth.identities values('${uid}','google','{"email":"example@example.com","email_verified":true,"sub":"subject"}');
set test.method='oauth';`)
// Freeze only the minute bucket so wall clock boundaries cannot reset this test.
await db.exec(
  fs
    .readFileSync('supabase/migrations/20261217000100_student_access.sql', 'utf8')
    .replace('clock_timestamp()', 'now()'),
)
await db.exec(fs.readFileSync('supabase/migrations/20261217000200_student_requests.sql', 'utf8'))
await db.exec(fs.readFileSync('supabase/migrations/20261218000100_student_test_credits.sql', 'utf8'))
await db.exec(fs.readFileSync('supabase/migrations/20261218000200_sandbox_allowances.sql', 'utf8'))
const credits = async (op = 'balance') =>
  (await db.query('select public.student_test_credits($1) as result', [op])).rows[0].result
const request = async (kind, excerpt = null) =>
  (await db.query('select public.student_request($1,$2) as r', [kind, excerpt])).rows[0].r.status
async function verify(op, status) {
  const { rows } = await db.query('select public.student_access($1) as r', [op])
  assert.equal(rows[0].r.status, status)
}
await db.exec('set role anon')
await assert.rejects(() => credits(), /permission denied/)
await assert.rejects(() => verify('login', 'ok'), /permission denied/)
await db.exec('set role authenticated')
await verify('login', 'restricted')
assert.equal(await request('deletion'), 'restricted')
await db.exec(
  "reset role;insert into nibloft_private.student_invites(email_hash) values(encode(sha256(convert_to('example@example.com','UTF8')),'hex'));set role authenticated;set test.method='password'",
)
await verify('login', 'invalid')
await db.exec("set test.method='oauth'")
await verify('request', 'restricted')
await db.exec('begin')
await verify('login', 'ok')
await verify('request', 'ok')
await db.exec(
  'reset role; update auth.identities set identity_data=identity_data||\'{"sub":"other"}\'::jsonb; set role authenticated',
)
await verify('request', 'restricted')
await db.exec(
  'reset role; update auth.identities set identity_data=identity_data||\'{"sub":"subject"}\'::jsonb; set role authenticated',
)
for (let i = 0; i < 5; i++) await verify('call', 'ok')
await verify('call', 'limited')
await db.exec('commit')
await assert.rejects(
  () => db.query("update nibloft_private.student_test_usage set tier='paid'"),
  /permission denied/,
)
assert.equal((await credits()).remaining, 20)
assert.equal((await credits('chat')).remaining, 19)
assert.equal((await credits('call')).remaining, 18)
assert.equal((await credits('paid')).status, 'invalid')
const other = '33333333-3333-4333-8333-333333333333'
const otherSession = '44444444-4444-4444-8444-444444444444'
await db.exec(`reset role;
insert into auth.users values('${other}','test2@example.org',now(),null);
insert into auth.sessions values('${otherSession}','${other}',null);
insert into auth.identities values('${other}','google','{"email":"test2@example.org","email_verified":true,"sub":"other-subject"}');
insert into nibloft_private.student_invites(email_hash) values(encode(sha256(convert_to('test2@example.org','UTF8')),'hex'));
create or replace function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.sid'), 'amr',jsonb_build_array(jsonb_build_object('method',current_setting('test.method'))))$$;
set test.uid='${other}'; set test.sid='${sid}';set role authenticated`)
await verify('login', 'invalid')
await db.exec(`set test.sid='${otherSession}'`)
await verify('login', 'ok')
assert.equal((await credits()).remaining, 20)
await db.exec(
  `reset role;update nibloft_private.student_test_usage set used=20 where owner_id='${other}';set role authenticated`,
)
const capped = await credits('chat')
assert.equal(capped.remaining, 0)
assert.equal(capped.used, 21)
assert.equal(capped.paid - capped.used, 179)
await db.exec(
  `reset role;update nibloft_private.student_test_usage set tier='paid',used=199 where owner_id='${other}';set role authenticated`,
)
assert.equal((await credits('chat')).remaining, 0)
assert.equal((await credits('chat')).remaining, 0)
await db.exec(
  `reset role;update nibloft_private.student_test_usage set day_utc=day_utc-1 where owner_id='${other}';set role authenticated`,
)
assert.equal((await credits()).remaining, 200)
await db.exec(`set test.uid='${uid}';set test.sid='${sid}'`)
assert.equal((await credits()).remaining, 18)
await assert.rejects(() => db.query('select * from nibloft_private.student_requests'), /permission denied/)
assert.equal(await request('deletion'), 'received')
assert.equal(await request('deletion'), 'received')
assert.equal(await request('report', 'example reply'), 'received')
await assert.rejects(() => request('deletion', 'unexpected'), /check constraint/)
await assert.rejects(() => request('report', 'x'.repeat(2001)), /check constraint/)
await db.exec('reset role')
const records = await db.query(
  'select owner_id,kind,excerpt from nibloft_private.student_requests order by kind',
)
assert.deepEqual(records.rows, [
  { owner_id: uid, kind: 'deletion', excerpt: null },
  { owner_id: uid, kind: 'report', excerpt: 'example reply' },
])
// Erasure of one disposable user must leave the other user's reports and quota intact.
await db.exec(fs.readFileSync('supabase/migrations/20261218000300_daily_enforcement.sql', 'utf8'))
const writer = 'd'.repeat(64)
await db.exec(`insert into nibloft_private.credit_writer(digest) values(sha256(convert_to('${writer}','UTF8')));
update nibloft_private.student_test_usage set used=19 where owner_id='${uid}';set role authenticated`)
assert.equal((await credits('chat')).status, 'invalid')
await assert.rejects(() => db.query("select public.student_credit_snapshot('call')"), /permission denied/)
await db.exec('reset role;set role anon')
const op = async (ticket, action = 'reserve', pro = false, secret = writer) =>
  (
    await db.query("select public.student_credit_operation($1,$2,$3,$4,'chat',$5) as result", [
      secret,
      uid,
      ticket,
      action,
      pro,
    ])
  ).rows[0].result.status
assert.equal(await op(sid, 'reserve', true, 'x'.repeat(64)), 'denied')
assert.deepEqual(await Promise.all([op(sid), op(otherSession)]), ['ok', 'exhausted'])
assert.equal(await op(sid, 'release'), 'ok')
assert.equal(await op(sid, 'release'), 'ok')
assert.equal(await op(sid), 'duplicate')
assert.equal(await op(otherSession), 'ok')
assert.equal(await op(otherSession, 'spend'), 'ok')
assert.equal(await op(otherSession, 'release'), 'ok')
assert.equal(await op(uid), 'exhausted')
assert.equal(await op(uid, 'reserve', true), 'ok')
await db.exec(
  `reset role;update nibloft_private.student_test_usage set used=199 where owner_id='${uid}';set role anon`,
)
assert.equal(await op(other, 'reserve', true), 'ok')
assert.equal(await op(crypto.randomUUID(), 'reserve', true), 'exhausted')
await db.exec(
  `reset role;update nibloft_private.student_test_usage set day_utc=day_utc-1 where owner_id='${uid}';set role anon`,
)
assert.equal(await op(crypto.randomUUID()), 'ok')
await db.exec('reset role')
assert.equal(
  (await db.query('select used from nibloft_private.student_test_usage where owner_id=$1', [uid])).rows[0]
    .used,
  1,
)
await db.exec(fs.readFileSync('supabase/migrations/20261218000400_plan_meters.sql', 'utf8'))
const issue = async (kind, amount, pro = false, ticket = crypto.randomUUID(), action = 'reserve') => {
  const row = (
    await db.query('select public.student_credit_operation($1,$2,$3,$4,$5,$6,$7) as result', [
      writer,
      uid,
      ticket,
      action,
      kind,
      pro,
      amount,
    ])
  ).rows[0].result
  return { ...row, ticket }
}
await db.exec('set role anon')
const trial = await issue('call', 180)
assert.equal(trial.units, 120)
assert.equal((await issue('call', 180)).status, 'exhausted')
assert.equal((await issue('call', 37, false, trial.ticket, 'spend')).status, 'ok')
await issue('call', 1, false, trial.ticket, 'release')
assert.equal((await issue('speech', 84)).status, 'exhausted')
assert.equal((await issue('photo', 1)).status, 'exhausted')
const refund = await issue('photo', 1, true)
await issue('photo', 1, true, refund.ticket, 'release')
for (let i = 0; i < 60; i++) assert.equal((await issue('photo', 1, true)).status, 'ok')
assert.equal((await issue('photo', 1, true)).status, 'exhausted')
for (let i = 0; i < 6; i++) assert.equal((await issue('call', 180, true)).units, 180)
assert.equal((await issue('call', 180, true)).units, 120)
assert.equal((await issue('speech', 1, true)).status, 'exhausted')
await db.exec('reset role; set role authenticated')
const snapshot = await credits()
assert.deepEqual(
  [snapshot.daily, snapshot.paid, snapshot.trial, snapshot.seconds, snapshot.photos],
  [20, 40, 37, 1200, 60],
)
await db.exec('reset role; set role anon')
for (let i = snapshot.monthly; i < 20; i++) assert.equal((await issue('chat', 1)).status, 'ok')
assert.equal((await issue('chat', 1)).status, 'exhausted')
for (let i = 20; i < 40; i++) assert.equal((await issue('chat', 1, true)).status, 'ok')
assert.equal((await issue('chat', 1, true)).status, 'exhausted')
// A new UTC day in the same month must only reset Pro chat.
await db.exec("reset role;update nibloft_private.credit_operations set day_utc='2026-02-12'")
const tomorrow = (await db.query("select nibloft_private.meters($1,date '2026-02-13') as totals", [uid]))
  .rows[0].totals
assert.deepEqual(tomorrow, { used: 0, monthly: 20, trial: 37, seconds: 1200, photos: 60 })
await db.exec(
  "update nibloft_private.credit_operations set day_utc=(clock_timestamp() at time zone 'UTC')::date",
)
await db.exec(
  'reset role;update nibloft_private.credit_operations set day_utc=day_utc-33;set role authenticated',
)
const reset = await credits()
assert.deepEqual([reset.remaining, reset.trial, reset.seconds, reset.photos], [20, 37, 0, 0])
await db.exec('reset role;set role anon')
assert.equal((await issue('call', 180)).units, 83)
await db.exec(`reset role;delete from auth.users where id='${uid}';set role authenticated`)
await verify('request', 'restricted')
await db.exec(`set test.uid='${other}';set test.sid='${otherSession}'`)
assert.equal((await credits()).remaining, 20)
await db.exec('reset role')
assert.equal((await db.query('select count(*)::int as n from nibloft_private.student_requests')).rows[0].n, 0)
assert.deepEqual((await db.query('select owner_id from nibloft_private.student_test_usage')).rows, [
  { owner_id: other },
])
await db.exec(
  "begin;update nibloft_private.students set requests=39,minute_start=date_trunc('minute',now());set role authenticated",
)
await verify('request', 'ok')
await verify('request', 'limited')
await db.exec('commit;reset role;update nibloft_private.students set suspended=true;set role authenticated')
await verify('request', 'restricted')
await db.exec('reset role;delete from auth.sessions;set role authenticated')
await verify('request', 'invalid')
assert.equal((await credits()).status, 'invalid')
assert.equal(await request('report', 'example'), 'invalid')
await db.exec('reset role; delete from auth.users')
for (const table of ['students', 'student_requests', 'student_test_usage']) {
  assert.equal((await db.query('select count(*)::int as n from nibloft_private.' + table)).rows[0].n, 0)
}
console.log('PostgreSQL access checks passed')
await db.close()
