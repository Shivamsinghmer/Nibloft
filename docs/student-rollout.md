# Student accounts and release readiness

The Android v1.55.0 test build and the hosted service use student-only access for live features. Students can use local features without signing in. Only invited adults can use live chat and calls. Google sign-in, connected app grants and the memory recovery key serve separate purposes. Preview access codes are retired on the hosted service.

## Preview allowances

Free includes 20 chat or AI planning credits a month and a one-time 120-second voice trial per account. Pro includes 40 chat credits a day, 1,200 voice seconds and 60 photo questions a month. A photo question only uses a photo slot. The [Nibloft Test build](revenuecat.md) simulates purchases. Local tools stay available if a balance reaches zero.

Daily resets happen at midnight UTC. Monthly resets happen on the first day at midnight UTC. An upgrade counts today's chat requests toward the Pro daily limit. Returning to Free resumes the remaining monthly Free balance and trial. Restoring a plan never refills a meter.

## Verified in the invited preview

- Nibloft Test 1.55.0 (82) was installed over 1.54.4 on a Motorola Edge 70 Fusion. All five companions played in chat and live calls with Studio voices enabled. A simulated Pro upgrade unlocked Lumi and Dash. See the [measurement notes and remaining checks](studio-voices.md#motorola-test-results).
- Google sign-in on one Android phone reached the hosted callback and enrolled one invited account. The signed-in Settings panel retrieved the simulated credit balance.
- On the Motorola, updating v1.50.0 to v1.50.1 preserved the signed-in account across the app restart. One fresh live chat prompt received a correct answer. Settings changed from 20/20 to 19/20 free test credits and the hosted usage count increased from zero to one. This check did not use the microphone or connected apps.
- Two disposable PostgreSQL accounts exercised session ownership, independent usage, rollover, suspension and record cleanup. Mock providers tested cross-account Google and Slack denial.
- After switching Railway to required access, HTTP rejected both anonymous and preview credentials with 401. The live relay rejected both with 403. The preview credential was removed from the service configuration.
- Store submission, public enrollment, a paid plan and a human review service are outside this preview.

## Release checklist

| Phase                 | Available in the invited preview                                                                                           | Required before a public release                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1. Accounts           | Google login, Supabase sessions, invitation checks, sign-out and an owner lock on this installation                        | Repeat with two real Google accounts on separate devices and verify session rotation across them                             |
| 2. Privacy and safety | Review a chat or last voice excerpt before reporting it, request account deletion and detect more explicit age disclosures | Staff the review queue, publish support and deletion pages, verify full erasure, address all languages and age groups        |
| 3. Operations         | Per-student minute limits, bounded verification requests, service-wide request limits                                      | Monitor failures and costs, set spending alerts, load-test, practise rollback and plan shared infrastructure                 |
| 4. Integrations       | Separate Google identity from Workspace permission, bind Google and Slack credentials to the signed-in user                | Complete provider reviews, test revocation and install in a second workspace with consent                                    |
| 5. Voice and actions  | Authenticated calls, write approvals, optional Studio voices and Android timing summaries                                  | Test pauses, noisy rooms, interruption, dropped connections and task retries on real phones                                  |
| 6. Experience         | Settings and setup account controls, sign-out recovery, report confirmation and errors                                     | Test a screen reader, large type, right-to-left layouts and translate new English screens                                    |
| 7. Beta               | Automated mobile, API and in-memory PostgreSQL checks and a phone test plan                                                | Run an invited beta across devices, networks and accounts and record results                                                 |
| 8. Distribution       | A read-only Android preflight that exits with an error when release evidence is missing                                    | Verify a signed App Bundle, policy disclosures, store assets, closed testing and staged rollout                              |
| 9. Subscriptions      | Separate chat, voice and photo allowances with simulated upgrades and restore                                              | [Finish store setup](revenuecat.md#google-play-setup), verify purchase lifecycles and reconcile usage before charging anyone |

## Account flow

1. An eligible adult selects **Continue with Google**. The phone creates a fresh random verifier. Only its SHA-256 challenge goes to the start endpoint.
2. The browser requests identity, profile and email. Gmail, Calendar, Drive, Tasks and Slack remain disconnected until a separate grant. The backend keeps a short-lived state and nonce. The app link carries a one-use receipt. The phone proves it started the request with the original verifier.
3. The server exchanges the authorization code with Google. Supabase verifies the identity token and nonce. The database checks the session, verified Google identity, invitation and suspension status. The student ID is the Supabase user ID. An Auth user record alone grants no AI access.
4. The phone holds the access token in memory. SecureStore keeps the rotating refresh token, email, origin and account ID. The live consent preference stores an identifier. Live replies still require explicit adult consent.
5. Hosted requests and new call sockets check access with Supabase. Connected grants are encrypted with the owner in the authenticated data. Sign-in from a preview clears the active chat and local connection handles. Reconnect apps and review schedules. A local disconnect does not revoke a grant at the provider.
6. Sign-out disables live pairing and locks this installation to the same Google ID. Remote session revocation is best effort when offline. The relay rechecks signed-in sessions every 30 seconds and closes a call on failed verification. A short interval can elapse before a revocation is detected. Local notes and tasks remain on the device. **Start over** requires confirmation and clears device data. A memory book created with a recovery key still needs that separate key on a new device. No existing notebook is silently transferred.

## Operator setup for a private test

Use a test project first. Keep privileged keys, invitation addresses and review excerpts out of Git and logs. On a hosted project run migrations through the approved database change process. Apply these files in order after existing migrations.

- [Student access](../supabase/migrations/20261217000100_student_access.sql)
- [Private support queue](../supabase/migrations/20261217000200_student_requests.sql)
- [Initial test counters](../supabase/migrations/20261218000100_student_test_credits.sql)
- [Sandbox allowances](../supabase/migrations/20261218000200_sandbox_allowances.sql)
- [Server enforcement](../supabase/migrations/20261218000300_daily_enforcement.sql)
- [Separate plan meters](../supabase/migrations/20261218000400_plan_meters.sql)

Follow [meter enforcement](revenuecat.md#meter-enforcement) to configure the private writer and Test Store. The initial test counter alone does not enforce the current limits. For Studio voices, see [server configuration](../server/README.md#studio-voices).

Keep the private schema outside the exposed Data API schemas. Enable Google in Supabase Auth with the same web client ID as the backend and leave nonce checking enabled. The existing browser callback is `CONNECT_ORIGIN/connect/callback/google`. Review the [Supabase Google sign-in guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [session lifecycle](https://supabase.com/docs/guides/auth/sessions). Confirm Google test users and authorized redirects in the test project.

For an approved invitation, bind the address to parameter $1 using an administrator connection. Only the lowercase address digest is stored in the invitation table. Treat the digest as personal data.

```sql
insert into nibloft_private.student_invites(email_hash)
values (encode(sha256(convert_to(lower(trim($1)), 'UTF8')), 'hex'))
on conflict (email_hash) do update set enabled = true;
```

Use the hosted API configuration in [server/.env.example](../server/.env.example). Set `NIBLOFT_HOSTED=1`, `STUDENT_SUPABASE_URL`, `STUDENT_SUPABASE_PUBLISHABLE_KEY`, `CONNECT_ORIGIN`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Use the matching project URL and publishable key on mobile. No service-role key is needed. Build with `EXPO_PUBLIC_STUDENT_LOGIN=1`. For this private simulation, set `STUDENT_TEST_CREDITS=1` on the API. Both credit recording and balance reads use the student request budget.

Use `STUDENT_ONLY=1` on the server and both `EXPO_PUBLIC_STUDENT_ONLY=1` and `EXPO_PUBLIC_STUDENT_LOGIN=1` on mobile. Remove the old credential from the hosted environment. Confirm that /ready reports required student access, /health rejects an unauthenticated request and preview tokens fail for HTTP and calls. The readiness response describes configuration only. It cannot prove Google login succeeds.

The database allows 40 authorizations per student per fixed minute, including five call starts. Login, reports and deletion requests also use that budget. A call start is distinct from a voice turn. Spending can still exceed a budget. The server limits concurrent verification and work per process. Keep one instance during this test because pending OAuth receipts and shared traffic counters are held in memory.

## Safety and support operations

Students can report a remote chat reply or the last voice response while it remains available in the foreground. The review screen shows up to 2,000 characters. Submission sends the excerpt and associates it with the authenticated account. A student can submit 20 reports in 24 hours. Do not copy message text into general telemetry. Explicit age phrases are signals only. They cannot verify age or replace a youth safety program.

Inspect pending requests in a restricted administrator session. This query excludes message content.

```sql
select id, owner_id, kind, submitted_at
from nibloft_private.student_requests
where resolved_at is null
order by submitted_at;
```

A deletion request creates one pending entry. It does not delete data. Before beta, assign an operator, review access and retention, validate the requester's identity and provide an independent support route for people who cannot log in. Test revocation, deletion of the Auth account, removal of invitations and handling of linked services and backups with disposable accounts. The student record and queue rows cascade on Auth user deletion. Recovery-key notebooks are separate accounts. Never guess ownership or ask for a student's recovery key. Provide a verified route to delete those notebooks too.

## Verification and rollback

Run `npm run check` and `npm run bundle -- --max-workers 2`. The PostgreSQL test supplies simulated Auth tables and claims. The OAuth test uses simulated providers. Neither proves a live sign-in.

- Use two test phones and two approved accounts. Cancel sign-in, retry, confirm the email, close and reopen the app and wait for token rotation. Check that consent stays off until explicitly granted.
- Sign out while offline. Restart. A different Google identity must fail to open the first student's local space. Try a suspended account, a revoked session and an expired receipt. Verify no paid request goes through.
- With disposable test data, approve one read and cancel every write in Chat and Call. Interrupt the connection after a completed step. Check the provider before retrying an uncertain write. Verify an old account's background jobs cannot resume under a different owner.
- Check reporting, duplicate deletion requests, large fonts, recovery after a failed save, notification privacy and the reset warning. Use a disposable profile for destructive tests.
- For a fresh test window on an authorized Android phone, run `adb logcat -d -t 500 -s NibloftTiming:D '*:S' | node scripts/call-timing.mjs` after the call and check the sample count, or pipe a filtered saved test log into the script. Count questions separately. Playback timings measure from detected speech end to the first observed playing reply. Missing replies cannot be inferred from timing samples alone.
- On failure, pause invitations, suspend affected students and stop new operations. Roll back to the last tested authenticated API and client pair. Avoid reopening shared access to a public build. Preserve the private tables and outstanding requests.

Run `npm run release:check -- path/to/private-evidence.json` before submission. The file must identify `version`, numeric `versionCode`, public page URLs for `privacy`, `support` and `deletion`, and review references for `androidBundle`, `signingReview`, `accountIsolation`, `deletionTest`, `safetyReview`, `integrationReview`, `deviceMatrix`, `closedBeta`, `dataSafety` and `rollback`. This is a manual preflight. It checks for references and the live configuration flag. A reviewer must still inspect the referenced evidence. It does not upload a build or modify the store.
