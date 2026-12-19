# How Nibloft works

[Back to the README](../README.md) · [High-level diagram](../README.md#high-level-design) · [Action flow](../README.md#low-level-design) · [Connected app setup](connected-apps.md) · [Voices](studio-voices.md) · [Subscriptions](revenuecat.md)

This guide follows the code in the **1.55.0 Android preview**. It explains how to follow a request through the app, where to change the behaviour and what to check if something fails. Examples use fictional data.

## High-level design

### The pieces that run separately

| Piece                   | Where it runs                                                                                                       | What it owns                                                                                                       | What happens if unavailable                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Mobile app              | Expo and React Native on the phone                                                                                  | Screens, current conversation, local tools, reviews, tasks, games and companion rendering                          | Saved local state is loaded at the next launch. The open conversation is temporary.                                 |
| Native Android features | Android modules installed by [Expo plugins](../plugins)                                                             | Audio capture and playback, echo control, text-to-speech, notification signals, briefing alarms and Clock requests | The app hides unsupported controls or falls back where possible. A JavaScript reload cannot install native modules. |
| Nibloft API             | [Node.js service](../server/index.cjs) in the root [Docker image](../Dockerfile), hosted on Railway for the preview | Validates requests, contacts AI services, handles sign-in and brokers Slack operations                             | Local activities remain available. Failed live messages wait for user action.                                       |
| Memory                  | Supabase Auth, an Edge Function and PostgreSQL                                                                      | Separate user sessions, saved excerpts and similarity search                                                       | Pending eligible saves have a small local queue. Wait for sync before changing phones.                              |
| Google and Slack        | Connected accounts                                                                                                  | Authoritative copies of messages, events, tasks and files                                                          | A failed response can leave the result unknown. Check the destination before retrying a change.                     |
| Website                 | [Separate web project](../landing/README.md) and registration API                                                   | Public introduction, character previews and waitlist                                                               | Mobile sessions, calls and tasks are independent of website registration.                                           |

### Identity, access and allowances

A student signs in through Google for an invited Supabase account. Connected apps have their own permissions. The memory book uses a separate recovery key. [Student rollout](student-rollout.md#account-flow) describes what happens on sign-in, sign-out and device changes.

```mermaid
flowchart LR
    Phone["Mobile app"] -->|"Student session"| API["Nibloft API"]
    API -->|"Check invitation and session"| Auth["Supabase Auth and student records"]
    Phone -->|"Simulate a purchase"| Store["RevenueCat Test Store"]
    API -->|"Check entitlement for student"| Store
    API -->|"Reserve and settle usage"| Meters["PostgreSQL usage counters"]
    API -->|"Approved request"| Work["Chat, photo or speech service"]
    Work -->|"Result"| API
    API -->|"Reply or limit message"| Phone
```

[Student validation](../server/students.cjs) checks the caller. [Billing](../server/billing.cjs) looks up the plan using a server-derived customer identity. The phone cannot grant itself Pro. The server reserves the relevant allowance before a metered request and settles the reservation when work ends. A failed request normally releases its hold. A crash during settlement may need reconciliation. [The meter guide](revenuecat.md#meter-enforcement) describes the reset periods and recovery limits.

A photo question uses a separate route. [The photo handler](../server/photo.cjs) takes a compressed image and a question from an eligible Pro account. It excludes chat history, memory and tool calls. Sending the image uses a photo slot. Reading a reply aloud can use voice time.

### Why the phone coordinates actions

Suppose someone says “Use the second one.” The phone has the ordered list they actually saw, the account that supplied it and an expiry time. The language model can help interpret the request, but it does not have to guess an email ID. The same phone can show the exact recipient, slide text or meeting time before submitting it.

The preview has **no always-running cloud worker for student automations**. Android can wake the app for permitted work. The API helps with live requests and authentication. Schedules, pending reviews and device notification permissions live on the phone. Syncing a notebook to a second phone does not recreate the first phone's schedules.

## Low-level design

### 1. Startup and screen ownership

```mermaid
flowchart TD
    Boot["index.ts registers background handlers"] --> Shell["App.tsx"]
    Shell --> Reset{"Unfinished confirmed reset?"}
    Reset -->|"Yes"| Clean["Finish clearing local state"]
    Clean --> Load["Load preferences and tasks"]
    Reset -->|"No"| Load
    Load --> Session["useSessionState"]
    Session --> Ready{"Profile ready?"}
    Ready -->|"No"| Intro["Language, stage and companion"]
    Intro --> Setup["Make it yours"]
    Ready -->|"Setup requested"| Setup
    Setup --> Main["Home, Chat, My day, Play and Study"]
    Ready -->|"Yes"| Main
    Main --> Panel["Settings, reviews and other sheets"]
    Panel --> Main
```

- [index.ts](../index.ts) imports the daily and important-message workers before registering the app. This lets the operating system invoke registered jobs independently of an open screen.
- [App.tsx](../App.tsx) loads fonts, applies safe areas, handles restricted screens and supplies the session and theme. It requests screen-capture protection before mounting sensitive sheets.
- [useSessionState](../src/hooks/useSession.ts) connects chat, memory, speech, planner, work and briefing hooks. It keeps the current screen separate from the open panel, so closing a review can return to Chat.
- [Router](../src/screens/Router.tsx) selects onboarding, optional setup, the five main destinations or a game. The quieter theme starts at stage index 3. Adult features start at index 5 and have additional access checks.
- [language.ts](../src/services/language.ts) resolves text from [local catalogues](../src/data) and supplies the locale and reading direction. The phone also respects reduced motion and the app's animation switch.

### 2. What the app stores

These are simplified views of real types. Optional fields appear only when a feature needs them.

| Record                                          | Important fields                                                               | How it is used                                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Preferences](../src/model.ts)                  | `lang`, `who`, `level`, `year`, `sound`, `paused`, `ready`, `setup`, `routine` | Restores the selected student experience and local routine.                                                                                                 |
| [Task](../src/model.ts)                         | `id`, `name`, `done`, `due`, `daily`, `alarm`, `clock`, `run`, `result`        | A shared `run` groups tasks into a plan. Each item has its own completion state. A `result` means a draft exists. Only `done` marks the real task complete. |
| [Message](../src/model.ts)                      | `text`, `mine`, `remote`, `motion`, `action`                                   | Displays a turn, animates the character and links a review or receipt to that turn.                                                                         |
| [Plan and Action](../src/services/actions.ts)   | Plan ID, steps and status, or a tool proposal                                  | Keeps a proposed action separate from a saved, dismissed or removed plan.                                                                                   |
| [Connected draft](../src/services/connected.ts) | App, lookup, selected item, text, Google operation or workflow                 | Describes the current request. The execution path rechecks the account and selection.                                                                       |
| [MemoryItem](../src/services/recall.ts)         | `text`, `at`, optional `call` and `reply`                                      | A short saved excerpt. The notebook is scoped to stage, language and companion.                                                                             |
| [Card](../src/services/activities.ts)           | `id`, `front`, `back`, `due`, `interval`                                       | A flashcard uses local calendar days for its next review.                                                                                                   |

**Storage boundaries**

| Location                        | Examples                                                                                                                             | Lifetime                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| React state and references      | Open chat, current call history, selected app results, read approvals                                                                | Session-bound. Selections also expire.                            |
| AsyncStorage                    | Profile and tasks in `nibloft.mobile.v1`, independent notes, study work, flashcards and daily matching scores                        | Local across restarts. This is ordinary, unencrypted app storage. |
| Expo SecureStore                | Student refresh token, consent marker, sealed connection handles, memory session and key, device book, pending saves and alert state | Device-specific. Different controls remove different records.     |
| Supabase                        | Synced excerpt text, timestamps, scope and vectors                                                                                   | Kept until deleted. Administrators can read stored text.          |
| External apps and Android Clock | Posted messages, created files, calendar changes, alarms and timers                                                                  | Controlled by the destination even after a local reset.           |

[storage.ts](../src/services/storage.ts) serialises profile writes. [useActivity](../src/hooks/useActivity.ts) manages saved activity state. A pair board uses the local day, number of pairs and round as a repeatable seed. Early years gets three pairs, primary and middle school get six, and later stages get eight.

### 3. From a typed message to a reply

1. [useChat.send](../src/hooks/useChat.ts) checks input and the current session. Local rules recognise common commands, follow-ups, safety cases and explicit memory requests. Quick choices remain available to the youngest students.
2. [taskFollowUp.ts](../src/services/taskFollowUp.ts) can relate “Move it to six” to a recent local task. [appFollowUp.ts](../src/services/appFollowUp.ts) can relate “the first one” to an unexpired connected result. An ambiguous selection needs clarification.
3. A local command opens a tool or prepares a review. Ordinary offline chat uses [local response rules](../src/model.ts). A live request uses the [API client](../src/services/api.ts). Up to five completed exchanges from the live session can be included. An eligible memory lookup can add up to two excerpts when sharing is enabled.
4. The server validates stage, language, input and history. [messages.cjs](../server/messages.cjs) sets the companion's style, language, listening preference and boundaries. [Shared rules](../supabase/functions/_shared/guardrails.ts) check for sensitive and unsafe content. They are limited filters and can miss context.
5. The app checks the returned text and parses proposed actions. [AgentCard](../src/components/AgentCard.tsx) presents work. [actionReply.ts](../src/services/actionReply.ts) turns confirmed outcomes into a reply. “Did it work?” refers to what actually finished.
6. On timeout, cancellation or disconnection, [recovery.ts](../src/services/recovery.ts) selects feedback. The user can edit, retry or dismiss the failed turn. Stale responses are ignored. Reconnecting the service does not submit an unsent message.

### 4. Voice, interruption and facial animation

```mermaid
sequenceDiagram
    actor S as Student
    participant P as Android phone
    participant A as Live API
    participant V as Speech and AI services
    S->>P: Start call and grant microphone access
    P->>A: Open authenticated live connection
    S->>P: Speak
    P->>A: Detected speech frames
    A->>V: Recognise speech
    V-->>A: Partial and final words
    A-->>P: Final transcript
    alt Local command or clarification
        P->>P: Discard speculative reply and route action
        P-->>S: Ask for missing detail or show review
    else Ordinary conversation
        A->>V: Generate a reply
        V-->>A: Reply text
        A->>A: Check reply and voice eligibility
        alt Studio enabled and eligible
            A->>V: Request selected voice with acting cue
            V-->>A: Speech audio
            A->>A: Shape the voice across audio chunks
        else Default route
            A->>V: Request default speech
            V-->>A: Speech audio
        end
        A-->>P: Checked text, audio and voice mode
        P-->>S: Play audio and animate face
        opt Student interrupts
            S->>P: Start speaking
            P->>P: Stop queued playback and reset animation
            P->>A: Cancel obsolete turn
        end
    end
```

The sequence shows the normal decision points. Some work overlaps in time.

- **Capture.** [VoiceCall](../src/components/VoiceCall.tsx) starts [call.ts](../src/services/call.ts). Android opens the microphone and speaker in communication mode. The phone keeps a short lead-in so the first sound is less likely to be lost. Mute stops speech forwarding. A clarification can listen for one answer for up to 20 seconds. An approval pauses microphone transmission.
- **Recognition.** [liveInput.ts](../src/services/liveInput.ts) groups audio into turns. [live.cjs](../server/live.cjs) can prepare text from a late partial transcript. A partial transcript cannot authorise an action. The phone can merge a continuation or reject a superseded answer.
- **Conversation.** [live-reply.cjs](../server/live-reply.cjs) handles eligible conversation without tools. [live-speech.cjs](../server/live-speech.cjs) reuses the speech connection within a call. Approved saved context uses a separate HTTPS path. Some short greetings and fixed prompts play locally.
- **Studio voices.** [studio.cjs](../server/studio.cjs) checks consent flags, profile, language, content and the Pro selection. [cartoon.cjs](../server/cartoon.cjs) applies the companion's acting cue and shapes audio across the entire reply. Requests for an unsupported voice can use the existing route. See [Studio voices and live call testing](studio-voices.md).
- **Playback.** [callStream.ts](../src/services/callStream.ts) checks framing and converts 24 kHz samples to 16 kHz for Android. [spokenText.ts](../src/services/spokenText.ts) adjusts headings for speech. The app skips [local pitch processing](../src/services/characterVoice.ts) for audio marked as Studio. [articulation.ts](../src/services/articulation.ts) drives mouth movement from audio or timing cues. [ModelView](../src/components/ModelView.tsx) renders the character.
- **Recovery.** An unavailable live connection can fall back to uploading the current short speech clip for transcription. A failed live answer can fall back to HTTPS before playback has progressed. A partially heard answer is not replayed from the beginning. Backgrounding ends the call and releases the microphone. Returning shows a new-call option.
- **Measurement.** Recognition time, arrival of audio and the start of playback are separate events measured from the end of speech. They overlap. Do not add them together. The Android timing log records event names and milliseconds, without the spoken text.

#### A tap on Home or the website

1. The [shared scene code](../src/three/homeReactions.ts) tracks the next action for each companion. After five taps on one companion the cycle returns to its first action. Each scene defines a prop, movement, spoken line and timing.
2. The app loads bundled props and uses the [recording index](../src/data/reactionClips.ts) for English and Hindi. For other languages it can read the translated line with the phone's speech engine. The text remains visible when audio is unavailable.
3. The [website player](../landing/src/reactions.js) uses the same scene definitions. It fetches the selected recording on demand and uses [articulation analysis](../src/services/articulation.ts) to time the mouth movements. A missing prop leaves the character visible. A late recording is skipped if it would play past the end of the action.
4. A new tap interrupts the previous line. These reactions work independently of live speech synthesis, account sign-in and the voice allowance. Opening a [film](../landing/src/films.js) stops mascot speech and hands playback to the browser's video controls.

### 5. Connecting Google and Slack

OAuth is the sign-in flow that lets a student give Nibloft specific access without entering a Google or Slack password in Nibloft. The [phone account service](../src/services/accounts.ts) and [server connection handler](../server/connections.cjs) split the work.

```mermaid
sequenceDiagram
    participant P as Phone
    participant B as Sign-in handler
    participant W as Browser and provider
    P->>P: Create random verifier and hash it
    P->>B: Start with provider and hash
    B-->>P: Sign-in URL and temporary state
    P->>W: Open sign-in and review permissions
    W->>B: Return authorisation code and state
    B-->>W: Offer a one-time receipt
    W-->>P: Open app with receipt
    P->>B: Claim using state, receipt and original verifier
    B->>W: Exchange code and check grant
    B-->>P: Return account label and protected handle
    P->>P: Save handle in SecureStore
```

The server keeps pending sign-ins in memory for five minutes. After the callback, the receipt lasts 90 seconds. Restarting that process loses pending sign-ins. Keep a single instance for this design or implement shared, expiring state before scaling it.

A handle is a provider grant encrypted and bound to the signed-in student, application and account label using AES-256-GCM. The API derives its key from server-side configuration. It can open the handle when the phone asks to use the connection. Rotating the associated client secret can require users to reconnect.

- **Google.** One new grant covers Calendar, Tasks, Gmail and Drive, including the supported Docs, Sheets and Slides operations. The phone obtains a short-lived Google access token through the API and calls Google directly. Older individual handles can still be read until a successful upgrade. Removing Google on the device clears the combined and older handles.
- **Slack.** The API opens the protected grant and [checks the selected channel and bot](../server/slack.cjs). For two-way connections the phone requests channel operations through the API. The bot must belong to that public channel.
- **Disconnecting.** Removing the phone's connection is separate from revoking the grant in Google or Slack. Renewed connections get new local IDs. Review scheduled sources after reconnecting.

### 6. Planning, approvals and results

| Step                     | Code                                                                                                                                       | Decision                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recognise the goal       | [chatTools](../src/services/chatTools.ts), [callActions](../src/services/callActions.ts)                                                   | Does the request match a known action, a follow-up or ordinary conversation?                                                                                                    |
| Propose an ordered route | [workflows](../src/services/workflows.ts), [agentPlans](../src/services/agentPlans.ts), [server plan rules](../server/app-plan.cjs)        | Direct commands use local rules. For a generated plan, mask addresses, links and channel tags and send the reviewed goal with available services. Require a supported sequence. |
| Check read access        | [sessionReads](../src/services/sessionReads.ts), [guidedReview](../src/services/guidedReview.ts)                                           | A current grant can cover eligible explicit lookups and selected previews. It cannot sign in, start a schedule, approve a generated plan or authorise a write.                  |
| Fill missing details     | [ConnectedApps](../src/components/ConnectedApps.tsx), [GoogleEditor](../src/components/GoogleEditor.tsx)                                   | Show the selected source, exact target, time, recipient or editable content. Ask rather than guessing ambiguous details.                                                        |
| Run the approved step    | [executeApproved](../src/services/accounts.ts), [connected](../src/services/connected.ts), [googleWrites](../src/services/googleWrites.ts) | Recheck current account IDs, expiry, workflow position, target format and channel. Refuse stale selections. Use provider version checks where available.                        |
| Verify and continue      | [WorkActivity](../src/components/WorkActivity.tsx), [actionReply](../src/services/actionReply.ts)                                          | Record confirmed results. Pass the confirmed link or title to the next review. Stop on cancellation, stale data or an uncertain outcome.                                        |

**Example of a partial failure.** Google creates the empty Slides file and the connection drops before Nibloft can confirm the text. The student may already own a file. Nibloft asks them to check Drive. Automatically repeating creation could produce a duplicate, and posting the link could send an empty deck.

**Why local drafts can resume.** [useAgentWork](../src/hooks/useAgentWork.ts) groups tasks by run and processes the reviewed titles one at a time. After each response, it checks that the task is still current and saves the result on that task. On interruption, the controller cancels outstanding work. Continue recomputes the unfinished tasks and requests approval for those only. This is separate from a provider write.

```mermaid
flowchart LR
    Review["Review three tasks"] --> A["Save draft 1"]
    A --> B["Save draft 2"]
    B --> Pause["Background or timeout"]
    Pause --> Remaining["Filter unfinished tasks"]
    Remaining --> Approve["Review task 3"]
    Approve --> C["Save draft 3"]
```

Deleting the run updates its linked chat card to **Removed** only after the planner reports success. Completed work in external apps is outside this deletion.

### 7. How memory search works

On first setup, [Onboarding](../src/screens/Onboarding.tsx) sets `deviceFirst`. [useCloudAccount](../src/hooks/useCloudAccount.ts) can restore an existing session. New profiles wait for the student to create or recover a key. Older eligible profiles without that flag can follow the earlier automatic account flow.

The [memory settings](../src/hooks/useMemoryLocations.ts) choose destinations independently for chat and call excerpts. The [recall hook](../src/hooks/useRecall.ts) combines the visible entries for the active notebook. Switching destinations changes what the app can show and save. There is no automatic migration.

```mermaid
flowchart TD
    Note["Eligible short excerpt"] --> Choice{"Destination for this type?"}
    Choice -->|"Device"| Local["SecureStore book"]
    Choice -->|"Cloud"| Pending["Small pending-save queue"]
    Pending --> Edge["Memory Edge Function"]
    Search["Cloud search query"] --> Edge
    Edge --> Auth["Validate user, scope and quota"]
    Auth --> Embed["Convert text to 384 numbers"]
    Embed --> Save["Save note and vector"]
    Embed --> Match["Find similar notes"]
    Save --> DB["PostgreSQL and pgvector"]
    DB --> Match
    Match --> Book["Visible notes in the app"]
    Local --> Book
```

A vector is a list of numbers representing the meaning of text. Looking up “talk in class” can bring back a related note about a presentation, even if the exact words differ. The match can be wrong, especially across languages. Manual search in a mixed or device-only book uses the visible entries locally. Manual search in a fully cloud-backed book sends the query to the memory function.

1. [cloud.ts](../src/services/cloud.ts) uses a recovery key to access a generated account and stores session material in secure device storage. A notebook scope combines education stage, language and mascot. For example, `5.1.1` represents College, English and Folio within that account.
2. The [memory function](../supabase/functions/memory/index.ts) checks the user token with Auth, validates inputs and reserves an embedding request. The built-in `gte-small` model creates 384 values. There is no separate vector database server.
3. Saves write text and the vector to `mascot_notes`. Semantic search uses `recall_notes`. The app also uses the database API to list or delete notes under the user's session. [Database policies](../supabase/migrations) restrict access by owner and session. This is not end-to-end encryption.
4. The active book can refresh on foregrounding, manually and every two minutes while active. The local book and pending queue are bounded by time, entry count and bytes. A pending copy can be lost if the app is erased before sync.
5. Cloud sync excludes full chat history, recordings, tasks, handwritten notes, app connections and notification settings. Keep the recovery key private. To move devices, save any existing key on the second phone before signing out there.

### Self-hosting memory

1. Create a dedicated Supabase project. Review [config.toml](../supabase/config.toml) and `supabase config diff` before applying settings. The generated alias flow uses `memory.invalid` and disables email confirmation. Keep it separate from ordinary email sign-in.
2. Apply [the note schema](../supabase/migrations/20261215000100_mascot_memory.sql) and then [the access policies](../supabase/migrations/20261215000200_memory_security.sql). The later waitlist migration serves the website.
3. Deploy the [memory function](../supabase/functions/memory/index.ts) and configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` together. Never include a service-role key in a mobile build.
4. Test with fictional notes. Check a second account cannot list the first account's entries, then verify the original recovery key on a second device. Confirm deletion after refresh.

### 8. Schedules, notifications and recovery

| Mechanism                                                                                        | Trigger                                                           | What can happen while the app is closed                                                                                                                    |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Task reminders](../src/services/reminders.ts) and [Clock rules](../src/services/deviceClock.ts) | The user schedules a reminder                                     | Local notifications can fire. A supported Android handoff can create a separate timer or alarm.                                                            |
| [Briefing alarms](../plugins/Briefing.kt)                                                        | Saved morning time and optional afternoon check                   | Android uses local counts and times. It can restore alarms after reboot or clock changes. iOS uses recurring notifications with a general prompt.          |
| [Daily checks](../src/services/dailyChecks.ts)                                                   | Approved routine, background opportunity or foreground catch-up   | Read selected accounts and prepare a digest. [Scheduled plans](../src/services/scheduledPlans.ts) can propose review blocks. A review still needs the app. |
| [Important messages](../src/services/messageMonitor.ts)                                          | Periodic worker or [Android signal](../plugins/MessageSignals.kt) | Check enabled Gmail or Slack sources, prepare short suggestions and notify the student.                                                                    |

Both background workers request a **15-minute minimum interval**. The operating system chooses the actual time. Android's optional listener can start a check earlier when a supported source posts a notification. The listener filters by app and profile. It does not parse the notification body for the summary. The device then reads the authorised account and [selects relevant sentences locally](../src/services/importantMessages.ts). A single source can retain up to six suggestions for 24 hours.

A daily plan can propose a 30-minute block per nonempty source around known conflicts. Results older than one hour need a new read before approval. A scheduled workflow remembers a route and source choices, not a permanent instruction to send messages. The phone must have the right account, permissions and a working connection.

**Start over** is a separate recovery process. [deviceReset.ts](../src/services/deviceReset.ts) records a pending reset, waits for queued local writes, stops alerts and workers, forgets credentials, clears app-owned data and removes the marker last. If interrupted, [ResetBoundary](../src/components/ResetBoundary.tsx) can finish that previously confirmed reset before normal use.

### 9. API reference

The mobile client is in [api.ts](../src/services/api.ts). The HTTP entry point is [server/index.cjs](../server/index.cjs). The invited preview requires a verified student session for protected HTTP routes and live calls. Shared preview codes are retired. The readiness probe is public. Sign-in initiation and provider callbacks have separate checks.

| Route                                                            | Purpose                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /ready`                                                     | Hosted readiness probe. It does not test AI credits, a real answer or connected accounts.   |
| `GET /health`                                                    | Returns configured capabilities to an authenticated student.                                |
| `POST /student`                                                  | Start student sign-in or claim the browser result using the original verifier.              |
| `POST /billing/balance`                                          | Fetch the authenticated student's plan and usage.                                           |
| `POST /billing/test` and `POST /billing/play`                    | Get billing status for the configured store. Only the Test Store is enabled in the preview. |
| `POST /chat`                                                     | Text replies, planning, draft preparation and the HTTP fallback for streamed call answers.  |
| `POST /photo`                                                    | Ask a question about a single reviewed image on Pro.                                        |
| `POST /transcribe`                                               | Convert an approved recording or fallback speech clip to text.                              |
| `POST /speak`                                                    | Return speech audio for a checked reply.                                                    |
| `WebSocket /live`                                                | Hosted Android call turns, recognition and optional conversational audio.                   |
| `POST /connect`                                                  | Hosted sign-in start, receipt claim, Google token refresh and Slack operations.             |
| `GET /connect/callback/google` and `GET /connect/callback/slack` | Browser return paths for pending authorisations.                                            |
| `POST /agent-session`                                            | Legacy interface. Returns 404 for signed-in student sessions.                               |
| `WebSocket /listen`                                              | Local transcription interface, disabled on the hosted service.                              |

### 10. Verification checklist

Run `npm run check` and `npm run bundle` from the repository root. Use [the build guide](building.md) for device preparation. Tests under [tests](../tests) cover app rules and [server/tests](../server/tests) simulate upstream services. The following manual checks cover behaviour that mocks cannot establish.

| Try with a test profile                                          | Expected result                                                                                                       |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Lose the network during chat and reconnect                       | The failed text is still editable. A retry sends it once.                                                             |
| Background a call and return                                     | Android stops the microphone. A new call requires a deliberate start.                                                 |
| Say “step one,” then ask for “PDF”                               | Common headings sound like words. Abbreviations remain distinct. Test all five voices on the actual speaker.          |
| Interrupt a story, mute and unmute                               | Old audio stops on interruption. While muted the mascot can finish speaking. New input works after unmute.            |
| Read Gmail then Slides in the same granted session               | A covered read can reuse consent. A draft or send still asks for a tap. A new session asks for read permission again. |
| Interrupt a three-item draft run after item two                  | Continue offers only the third title. The first two results remain unchanged.                                         |
| Simulate losing the response after a write in a test environment | An uncertain outcome prompts a destination check and prevents automatic duplicate writes.                             |
| Cancel Start over                                                | No profile or local storage changes. Test confirmed reset only on a disposable profile.                               |

The invitation requirement, in-process limits, device-dependent scheduling, self-declared age and language coverage are important deployment limits. Review [SECURITY.md](../SECURITY.md) before broader distribution.
