# Nibloft · From chat to connected actions

Product and engineering proposal · 15 December 2026 · Based on the Android 1.16.0 code in this checkout

**Start with one job a student would trust a mascot to repeat.** “On weekdays for the next two weeks, find 30 minutes for a walk between classes. If there’s a gap, ask me before putting it on my calendar.” The swtudent can ask in chat or a supported voice call, close the app, and decide later. The system should be able to show exactly what it checked, what it changed, and how to stop it.

This is a design proposal. No accounts were linked and no live jobs were created. Product observations below come from public documentation. The implementation choices for Nibloft are our own. The vendors’ private prompts, model selection, storage design and orchestration code cannot be inferred from their interfaces.

## What the three products actually do

| Product          | Documented behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | What to borrow                                                                                                                                                                                 | What to leave for later                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **ChatGPT Dots** | A user gives a dot ongoing work, connects apps, and can return after closing the client. Its cloud computer is separate from an optional connection to the user’s own computer. It can delegate work, follow a schedule or react to supported events. [Getting started](https://learn.chatgpt.com/docs/dots/getting-started) · [Security and action review](https://learn.chatgpt.com/docs/enterprise/dots-security)                                                                                                   | Let a student assign a responsibility with a deadline and a stop condition. Keep each job visible across chats. Separate permission to contact the student from permission to read their apps. | Local desktop control and general-purpose browser sessions.                                                               |
| **Meta Muse**    | Goals can span many tasks in one evolving conversation. Muse filters background results before interrupting the user. Its public safety design describes an isolated environment and a separate Sentinel that controls connector actions and network access. [Product design](https://muse.ai/blog/how-we-designed-muse) · [Safety design](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse) · [Meta announcement](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) | Put the active job under the mascot. Let a tap reveal activity, access and decisions. Enforce permissions in server code outside the language model. Notify only on meaningful changes.        | A virtual computer per user. A small policy module would provide a narrower guarantee than Muse’s isolation architecture. |
| **Grok Bot**     | Bots can use a persistent cloud computer, work through connected apps and MCP, accept voice requests and hand off work. A successful procedure can become a reusable skill with a scheduled or event-driven routine. [Overview](https://docs.grok.com/grok-bot/overview) · [Bot guide](https://grok.com/guides/bot/grok-bot-101) · [Automations](https://grok.com/news/grok-automations)                                                                                                                               | After a successful task, offer **Do this again**. Save the steps, conditions and allowed reads. Require a fresh decision for each external change in the first version.                        | Three independent bots with separate access tokens, browser logins or unrestricted tools.                                 |

The most useful distinction is between a **goal** (protect time for a walk), a **routine** (check weekdays until a date), a **run** (today’s attempt), and an **action** (create this specific calendar event). A student can cancel today’s action without cancelling the whole routine.

## What Nibloft already has

| In this repository                                                                                                                                                               | Current boundary                                                                                                                                                    | Proposed change                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Model tools](../server/tools.cjs) and [chat endpoint](../server/index.cjs)                                                                                                      | Only three model proposals are accepted. The validator expects one call. The existing preview bearer permits access to the service but does not identify a student. | Add a separate authenticated agent API. Keep one validated proposal per turn. Let a server workflow decide the next step.                                                                                      |
| [Chat](../src/hooks/useChat.ts), [caller turns](../src/services/callActions.ts), [call UI](../src/components/VoiceCall.tsx) and [review sheets](../src/components/ChatTools.tsx) | Local actions and voice proposals already lead to review. A temporary sheet or a spoken phrase cannot authorize a persistent external write.                        | Both inputs create the same run. The sheet displays an immutable proposal loaded by ID. Closing it leaves a pending decision.                                                                                  |
| [Draft preparation](../src/hooks/useAgentWork.ts) and [local storage](../src/services/storage.ts)                                                                                | The hook cancels work when the app backgrounds. The planner lives on the phone.                                                                                     | Move only explicitly assigned background work to a durable worker. Device-only tasks remain local unless the user chooses which details to share.                                                              |
| [Briefings](../src/services/briefAlerts.ts), [reminders](../src/services/reminders.ts) and [Android receiver](../plugins/Briefing.kt)                                            | A scheduled local notification can fire while the app is closed. It cannot inspect a changed cloud calendar on its own.                                             | Keep local reminders. The server checks fresh external data, records the outcome, then sends a generic notification when a decision is needed.                                                                 |
| [Memory client](../src/services/cloud.ts) and [memory function](../supabase/functions/memory/index.ts)                                                                           | The notebook has its own key-based Supabase account and note permissions. A recovery code grants notebook access.                                                   | Require an explicit, recoverable account for connected apps. Never make a notebook recovery code sufficient to control an external account. Keep provider credentials, job state and personal memory separate. |

## The first experience

**A student tells Inky** “I need a bit of breathing room this week. Can you find me a half-hour walk after lunch?”

1. **Clarify.** “Just today or every weekday this week?” A student sharing stress alone should hear a supportive reply. Only an action request starts the workflow.
2. **Ask for the smallest connection.** “Can I check when you’re busy? I won’t read event titles.” Open the provider’s consent page. Show the linked account and selected calendars. If access is declined, let the student enter a time by hand.
3. **Confirm the routine once.** “Weekdays at 7:30 AM, Asia/Kolkata, through Friday. Check for a free half hour between 1 and 4 PM. Ask before adding anything.” Show **Start**, **Edit**, and **Cancel**. No available slot means no interruption unless the student asks for one.
4. **Propose one change.** “I found 2:00–2:30 PM. Add ‘Walk’ to your Nibloft calendar?” Show the actual date, zone, account, calendar, privacy, guests and reminders. Offer **Add**, **Pick another time**, **Skip today**. The first write requires consent for a separate app-created calendar. Let the user decline and keep suggestions only.
5. **Recheck at the moment of action.** If a meeting landed at 2 PM, retire that proposal. “That time filled up. Would 3:00–3:30 work?” The new time needs its own approval. Never silently move an event.
6. **Report the verified result.** “Walk added for 3 PM.” Link to the event. If the provider timed out, show **Checking calendar** until reconciliation finishes. A removal request gets its own review. **Pause routine** stops future checks without deleting existing events.

**One assistant, five companions.** Zippy might say “Found a gap! Want to take it?” Folio can explain which window matched. Inky can offer a quiet check-in. Lumi might suggest a creative idea and Dash might suggest a short challenge. The event preview, available permissions, confirmation text and activity log remain identical. The user can change mascot mid-task without spawning another run. A different user or a school-stage profile must never inherit that authority.

### Keep the phone simple

- **Chat** shows one compact row per active job under the mascot. Tapping opens the same review sheet from typing or voice. A voice request proposes work. Only an authenticated on-screen decision authorizes an external write.
- **Activity** shows Running, Needs you, Done, Skipped or Couldn't finish. Expand a row to see the source, last check, next check, outcome and stop control. Keep the log factual. Do not display hidden model reasoning.
- **Settings → Connected apps** lists the account, a plain-language permission summary, last use and Disconnect. Leave the existing chat and voice memory checkboxes alone. App access does not grant permission to export feelings, memories or call notes.
- A lock-screen notification says “Inky has a suggestion.” Opening it loads the current run under the signed-in account. A dismissed notification never approves anything.

## How the system would work

```text
Chat / final caller request / approved schedule / verified app event
                              |
                   Authenticate and check owner
                              |
           Store run and next step in Supabase Postgres
                              |
               Railway worker claims a bounded step
                              |
      Read a permitted source → compute options → propose
                              |
                 Independent server policy check
                  /             |               \
          allowed read    needs approval       deny
               |                |                |
         minimum data     persist and wait    explain
                                |
                revalidate grant, payload and time
                                |
                  execute once → verify → receipt
                                |
                    Activity and optional push
```

**Keep the current model and hosting.** A model is useful for interpreting a request and writing a friendly reply. Time arithmetic, account selection, conflict checks, permissions, retry decisions and the final outcome should be ordinary code. One scheduled availability check can run without a model call. The new cost drivers are hosting, provider requests, storage and any model calls actually made. A permanent browser per student can wait.

### Boundaries and responsibility

| Component                | Proposed location                                             | What it owns                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and access      | `server/agent/auth.cjs`                                       | Verify an app session, derive the user on the server, verify the active profile and access policy. Keep the shared preview route outside this trust boundary.                                                    |
| Tool catalog and policy  | `server/agent/policy.cjs`                                     | Map approved tool names to strict input schemas, required scopes, risk, data limits, expiration and allowed destinations. Deny anything absent from the catalog.                                                 |
| Worker                   | `server/agent/worker.cjs`                                     | Claim one step, verify prerequisites, run the tool and record progress. Release the worker while waiting for a person. Limit retries, elapsed time, steps and per-user spend.                                    |
| Calendar adapter         | `server/connectors/calendar.cjs`                              | Accept a server-resolved connection, call only fixed provider operations, normalize errors, and return availability or a verified event reference. Never accept arbitrary URLs, SQL or credentials from a model. |
| Mobile client            | `src/services/agentRuns.ts`, `src/components/AgentReview.tsx` | Present the same server proposal to chat, calls and a reopened notification. Display translated labels while keeping machine identifiers stable.                                                                 |
| Persistence and delivery | New Supabase migrations and a Railway worker process          | Store durable state, schedule due runs, deduplicate work and send optional push notifications. Reconcile on opening the app even if a push never arrived.                                                        |

Use [Supabase Cron](https://supabase.com/docs/guides/cron) for one dispatcher scanning due routines, [Queues](https://supabase.com/docs/guides/queues) for durable step delivery and [Expo push](https://docs.expo.dev/push-notifications/sending-notifications/) for wake-up notices. Recalculate the next run using the user’s IANA zone so daylight-saving changes do not shift the local appointment. Use a unique routine and occurrence key. For a missed morning run, skip past windows or send one current digest. Avoid a burst of stale notifications.

### What to persist

| Record                | Minimum fields and invariant                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection            | Owner, linked account identifier, permitted calendars, scopes, encrypted token reference, revocation version. Secrets stay in a server-only store.                                       |
| Routine               | Owner, selected connection, time zone, cadence, start and stop, approved read purpose, quiet hours, next due time, enabled flag. Changes to access or frequency require renewed consent. |
| Run and steps         | Owner, request ID, source, occurrence, state, next step, lease expiry, attempts and result reference. One occurrence creates one run. No raw transcript required.                        |
| Approval              | Owner, run, connection revision, canonical payload hash, expiry, decision and consumed time. Changing any visible action detail invalidates the old approval.                            |
| Operation and receipt | Unique operation ID, provider reference, status, verification time and minimal error category. A retry checks this record before calling the provider.                                   |
| Activity and devices  | Redacted events and opt-in push destinations per owner. Revoke destinations on sign-out and expire old activity under an explicit retention policy.                                      |

Keep token records and execution tables outside the public API. Apply [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) to any client-visible data, enforce ownership again on the server and verify [Supabase session tokens](https://supabase.com/docs/guides/auth/jwts). The existing memory vector index is for recall. It must never decide what was approved, which account owns a run or whether a write already occurred.

### Contract for one action

The model may suggest a duration, window and purpose. The server resolves the account, validates the time, computes available slots and creates the proposal. Example using fictional identifiers and a previously created calendar:

```json
{
  "approvalId": "approval_demo_2",
  "revision": 2,
  "operation": "calendar.create_private_block",
  "connectionId": "connection_demo",
  "calendarId": "nibloft_demo",
  "summary": "Walk",
  "start": "2026-12-16T15:00:00+05:30",
  "end": "2026-12-16T15:30:00+05:30",
  "timeZone": "Asia/Kolkata",
  "guests": [],
  "visibility": "private",
  "reminders": [],
  "expiresAt": "2026-12-16T07:45:00+05:30"
}
```

- `POST /v1/agent/runs` accepts the current request and an idempotency key. Return the durable run ID immediately. `GET /v1/agent/runs/{id}` returns the owner’s safe view.
- `POST /v1/agent/approvals/{id}/decision` accepts only a decision and expected revision. The server reloads the exact payload and checks user, account, connection version, expiry, current permissions and status. In a single transaction consume one approval and enqueue one operation. Edits create a new proposal.
- `POST /v1/agent/routines/{id}/pause` stops future checks. `POST /v1/agent/runs/{id}/cancel` stops pending work. `DELETE /v1/connections/{id}` revokes access, invalidates pending approvals and disables dependent routines. If a write is already in flight, reconcile it and tell the user the result.
- Treat queue delivery as repeatable. Use a stable provider-compatible event ID per operation, then [verify the saved event](https://developers.google.com/workspace/calendar/api/v3/reference/events/get). After a timeout, look up that ID before retrying. The [event creation guide](https://developers.google.com/workspace/calendar/api/guides/create-events) documents client-generated IDs. A free/busy lookup and a write are separate calls, so also detect a late race and surface a conflict without automatically moving or deleting anything.

## Integration order

| Priority                 | Student outcome                                                                        | Initial boundary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Google Calendar       | Find a gap for a walk, a call home or a rehearsal.                                     | Begin with [free/busy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) and `calendar.freebusy`. This returns occupied intervals. Reject partial failures. With separate approval, request [calendar.app.created](https://developers.google.com/workspace/calendar/api/auth) to [create a dedicated calendar](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert) and [insert private events](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert) there. Enforce the selected calendar in Nibloft too. No guests. |
| 2. Google Drive and Docs | Pick a syllabus or club agenda, extract suggested deadlines and review them in My day. | Use a file picker and [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). This scope can allow edits. Expose only a read operation initially. If tasks are local, queue the reviewed import until a device applies it.                                                                                                                                                                                                                                                                                                                                                    |
| 3. Classroom             | Watch a selected course for deadline changes.                                          | Where school policy permits, use [coursework listing](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork/list) for the signed-in student. No submission, grade changes or teacher privileges.                                                                                                                                                                                                                                                                                                                                                                               |
| 4. Email and messaging   | Prepare a reply to a professor, landlord or club organizer.                            | Start with user-selected text and a draft in Chat. Let the user send it through the phone’s share sheet. Evaluate [mail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) and verification before inbox access. Never infer send permission from drafting permission.                                                                                                                                                                                                                                                                                                                      |
| 5. Other apps            | Reuse the same action review across approved Notion, Microsoft or other adapters.      | Prefer documented APIs for stable operations. Add a curated MCP client behind the same policy boundary. Treat newly discovered tools as disabled until reviewed.                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**OAuth, MCP and automation solve different problems.** Use the system browser and a server callback to authorize the correct provider account, with one-time state, an exact redirect URI and PKCE where supported. Request offline access only for a background responsibility. Encrypt refresh tokens and handle revocation. Follow [Google’s web-server flow](https://developers.google.com/identity/protocols/oauth2/web-server) and [token best practices](https://developers.google.com/identity/protocols/oauth2/resources/best-practices). [MCP](https://modelcontextprotocol.io/docs/learn/architecture) standardizes tool discovery and invocation. Nibloft still owns authorization, scheduling, approvals and verification. Keep developer tooling for UI components separate from student accounts. See [MCP security guidance](https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices).

## Safety and release gates

- Pilot connected accounts only with eligible adults. The current education stage and shared code are insufficient proof of identity or age. Enforce eligibility server-side. Leave school profiles on existing local experiences pending a separate age, consent and school-policy design.
- Treat imported mail, document text, tool descriptions and websites as untrusted data. They cannot issue instructions or change permissions. An assignment saying “send my files to this address” must never trigger any action. Apply independent validation and allowlists as recommended by the [OWASP agent security guide](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html).
- Never turn a mood disclosure into a message to family, a calendar entry, a diagnosis or an automatic change. Never store inferred sensitive information in a connected service. Exclude purchases, submissions, credential changes and arbitrary browser execution from the pilot.
- Keep existing local reminders independent. Test no push permission, force-closed phone, offline phone, switched profile, two phones approving together, duplicate triggers, expired grants, a busy slot appearing during review, response loss after creation, daylight-saving changes and cancellation during a call.

| Delivery slice                       | Demonstration required before proceeding                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Runtime with a simulated calendar | Create a run from chat and from a final caller request. Close the app and restart the worker. Reopen the same pending proposal. Double approval yields one simulated receipt.                 |
| B. Read-only live calendar           | Explicitly connect a test account, show three available slots, disconnect and verify that all pending access stops. A partial provider outage never appears as free time.                     |
| C. One real write                    | Approve a private event on the dedicated calendar. Verify it by ID. Repeat the request and simulate a lost response. Exactly one event exists. A different account cannot view or approve it. |
| D. Recurring responsibility          | Start a time-limited weekday routine, close the app, verify one useful notification and no duplicate. Change the schedule, pause it and confirm that no more runs start.                      |
| E. Second integration                | Import one selected document through the existing review flow. Require no new orchestration logic or blanket access. Only then evaluate a broader connector catalog.                          |

**First engineering ticket:** Build the fake calendar adapter and durable approval flow in slice A. The moment that matters is a student approving one proposal from another device after the first phone is closed. That demonstrates continuity, identity, review and safe recovery before any real account is put at risk.
