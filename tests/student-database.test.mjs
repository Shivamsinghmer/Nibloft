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
const request = async (kind, excerpt = null) =>
  (await db.query('select public.student_request($1,$2) as r', [kind, excerpt])).rows[0].r.status
async function verify(op, status) {
  const { rows } = await db.query('select public.student_access($1) as r', [op])
  assert.equal(rows[0].r.status, status)
}
await db.exec('set role anon')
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
await db.exec('reset role;update nibloft_private.students set suspended=true;set role authenticated')
await verify('request', 'restricted')
await db.exec('reset role;delete from auth.sessions;set role authenticated')
await verify('request', 'invalid')
assert.equal(await request('report', 'example'), 'invalid')
await db.exec('reset role; delete from auth.users')
for (const table of ['students', 'student_requests']) {
  assert.equal((await db.query('select count(*)::int as n from nibloft_private.' + table)).rows[0].n, 0)
}
console.log('PostgreSQL access checks passed')
await db.close()
