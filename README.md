# Nibloft

**A student companion for talking things through, planning a day and getting things done.** Meet Zippy, Folio and Inky, or try Lumi and Dash with preview Pro. You can talk about how you're feeling, organise a project, practise a subject or take a break together.

[All releases](https://github.com/Shivamsinghmer/Nibloft/releases) · [Run locally](#run-locally) · [High-level design](#high-level-design) · [Low-level design](#low-level-design) · [Developer guide](docs/architecture.md)

**v1.55.0 · Android ARM64 invited preview** · Built with Expo SDK 54, React Native and TypeScript. The repository also includes an iOS target and a separate [website and waitlist](landing/README.md). Android is the tested phone experience. Live calls, Clock integration and instant notification signals require native Android features.

<p align="center">
  <img width="29%" alt="Welcome to Nibloft with Zippy, Folio and Inky" src="docs/welcome.png" />
  <img width="29%" alt="Choosing Folio as a companion" src="docs/companions.png" />
  <img width="29%" alt="Checking in with Inky at home" src="docs/home.png" />
</p>

<sub>Earlier preview screens. The current layout changes with the student's stage.</sub>

**Explore** · [Student stages](#what-changes-with-the-student) · [Daily use](#everyday-features) · [Connected apps](#connected-apps-and-approvals) · [Memory and privacy](#memory-and-privacy) · [Troubleshooting](#when-something-goes-wrong) · [Code map](#find-the-code)

**Hear the voices** · [Meet all five on the website](https://nibloft.shivammer.me) · [Voice setup and phone results](docs/studio-voices.md) · [Preview plans](#free-and-pro-in-the-preview) · [Release readiness](docs/student-rollout.md)

## Explore the 1.55.0 preview

**On the website**, [tap the companions](https://nibloft.shivammer.me/#crew) to try all 25 scenes. Switch between English and Hindi to hear the same actions in either language. You can try Lumi and Dash here even without a Pro account. No sign-in or microphone is needed.

[Watch Campus stories](https://nibloft.shivammer.me/#stories) to see how three students use Nibloft. Each film runs for 1 minute 48 seconds and includes English captions.

| Story       | Companion | What the student wants to do                             |
| ----------- | --------- | -------------------------------------------------------- |
| Internals   | Inky      | Find the syllabus and plan the night before an exam.     |
| Placements  | Folio     | Practise an interview one question at a time.            |
| College day | Zippy     | Fit a lab deadline and a college fest into the same day. |

**In the app**, choose a room, tap your companion to play a scene or start a live conversation. [Connected actions](#connected-apps-and-approvals) show progress and pause for approval before making changes. [Preview plans](#free-and-pro-in-the-preview) track chat, voice and photos separately. Purchases are simulated.

**Free browser tools** · [Make a revision timetable](https://nibloft.shivammer.me/study-timetable-maker) · [Practise a placement interview](https://nibloft.shivammer.me/campus-placement-interview) · [Plan a college morning](https://nibloft.shivammer.me/college-day-planner) · [How Nibloft works](https://nibloft.shivammer.me/ai-companion-for-students)

## Try it in five minutes

**Google sign-in for invited adults.** Open **Settings → Continue with Google**. First sign-in keeps local notes and tasks, clears the open chat and requires reconnecting any preview integrations. Save your separate memory book recovery key before changing devices. The [student rollout guide](docs/student-rollout.md) explains permissions, reporting and deletion requests.

1. **Choose a language, education stage and companion.** Pick your school year where offered. In **Make it yours**, review morning briefings. You can change sound in **Settings → Preferences → Voice**. Eligible profiles can also connect apps and choose where to keep memories. You can come back through **Settings → Preferences → Make it yours**.
2. **Start on Home.** Tap the mascot or drag to turn it. Choose **Room** to preview a new background. Swipe up from the room to see today's dashboard and mood check-in. Try **Just listen** when you want to talk without being given a plan.
3. **Open My day.** Add “Prepare a five-minute talk” and set a reminder with the bell. Open the morning briefing to see how it fits around your other tasks.
4. **Try Study and Play.** Answer a practice question or make a flashcard, then try the daily matching game. Both work without a live connection.
5. **For a connected example**, ask “Search Gmail for rehearsal,” pick a result, then say “Turn that into a Google Task.” Check the account and title. Cancel to try the flow without creating anything.

The installed preview works over Wi-Fi or mobile data without a computer. Local features work without signing in. For live replies, an invited adult on a college, postgraduate or doctoral profile signs in and enables live access. The hosted service has retired shared codes. Keep private service keys on the server.

## Free and Pro in the preview

| Feature              | Free                                | Pro                                       |
| -------------------- | ----------------------------------- | ----------------------------------------- |
| Companions           | Zippy, Folio and Inky               | All five, including Lumi and Dash         |
| Rooms                | Sky loft, Treehouse and Moon lounge | All six, including Reef, Bloom and Aurora |
| Chat and AI planning | 20 credits per month                | 40 credits per day                        |
| Voice                | Two-minute trial once per account   | 20 minutes per month                      |
| Photo questions      | Unavailable                         | 60 per month                              |

Settings shows remaining balances and reset times in local time. Daily allowances reset at midnight UTC and monthly allowances reset on the first of each month at midnight UTC. A photo question uses one photo slot. Automatic Studio playback can also use voice time. Local activities remain available when an allowance runs out.

**No real charges.** The separate [Nibloft Test app](docs/revenuecat.md) uses simulated purchases. The [website](https://nibloft.shivammer.me) shows regional preview prices and a waitlist. Choosing a region changes the price preview. It does not purchase a subscription. Public Google Play checkout is still pending.

## What changes with the student

| Education stage                    | Experience                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Early years and primary            | Guided chat choices, simple prompts, playful interactions and practice with an adult where appropriate.                                  |
| Middle school                      | Typed local chat, subject practice, hints and flashcards.                                                                                |
| Secondary and senior secondary     | A quieter layout, school practice, flashcards and planning.                                                                              |
| College, postgraduate and doctoral | Project or research prompts, personal notes and flashcards. Eligible adults can opt into live chat, calls, memory and connected actions. |

The eight stages change the content and controls. Stage selection and the adult check are self-reported. They do **not** verify age. See [student safety and preview limits](SECURITY.md) before testing with students.

### Meet the companions

| Companion      | Personality                                                       | Listen                                                 |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| **Zippy**      | An energetic spark who turns a big task into a small challenge.   | [Zippy's introduction](landing/public/zippy-hello.wav) |
| **Folio**      | A curious storyteller who follows the details and asks questions. | [Folio's introduction](landing/public/folio-hello.wav) |
| **Inky**       | A gentle listener who leaves room to think.                       | [Inky's introduction](landing/public/inky-hello.wav)   |
| **Lumi** · Pro | A playful artist who invites you to imagine something new.        | [Lumi's introduction](landing/public/lumi-hello.wav)   |
| **Dash** · Pro | A sporty adventurer who likes a quick mission.                    | [Dash's introduction](landing/public/dash-hello.wav)   |

Tap the 3D companion on Home. Every tap advances to the next of five reactions, wherever you tap. Each scene lasts three seconds. Tap again to skip to the next one. The sixth tap starts the cycle again. Each companion keeps its place until the app restarts. Drag sideways to turn the model, swipe up to see the dashboard, or hold to open Play. Expressions change with the reply and mouth movements follow playback. The app uses a 2D fallback when 3D is unavailable. Switching companions prompts you to clear an active conversation.

[Preview the 25 Home scenes](docs/home-reactions.png). Each row shows one companion, in tap order.

| Companion | First tap           | Second               | Third          | Fourth          | Fifth               |
| --------- | ------------------- | -------------------- | -------------- | --------------- | ------------------- |
| Zippy     | Skateboard kickflip | Instant photo        | Archery        | Basketball shot | Trophy and confetti |
| Folio     | Stack books         | Track paw prints     | Bubbling flask | Paper planes    | Piano               |
| Inky      | Orbit Saturn        | Spot a shooting star | Rabbit trick   | Flying saucer   | DJ set              |
| Lumi      | Butterfly landing   | Grow a flower        | Blow bubbles   | Build a snowman | Shelter from rain   |
| Dash      | Rocket race         | Open treasure        | Hit a six      | Jetpack         | Race car            |

With **Sound** on, each tap plays the matching line as the character moves. Tapping again cancels the previous line. Tap the bubble’s speaker to replay just the audio. English and Hindi include 50 offline recordings in the five mascot voices. Other languages use the device voice when available. Home reactions use no voice minutes.

The props are bundled with the app. Rebuild just the prop models with `npm run models -- props` after editing `scripts/props.mjs`. The choreography is in [homeReactions.ts](src/three/homeReactions.ts). Reduced motion skips the animated scenes.

**Try the cartoon voices.** With live replies enabled, open **Settings → Preferences → Studio voices**. Review what gets shared before turning it on. This sends eligible spoken replies to Fish Audio and uses voice time. The five website introductions are prerecorded and free to play. See [how the audio works](docs/studio-voices.md).

### Language and voice coverage

- **Interface, text chat and spoken replies** offer 26 [language choices](src/data/languages.json) including English, Hindi and 24 international options. Hindi is the only Indian regional language. Some content and commands have narrower coverage. English has the most command examples. Hindi also supports common actions.
- **Read aloud** may use a bundled recording, a voice on the phone or generated speech. The Android app tries the device engine first for the 24 international choices on the default route. Some phones need a language pack. The server can supply a simpler voice for most missing languages. Filipino needs a device voice.
- **The microphone** records a short message for transcription in supported languages. You can edit the words before sending them to Chat.
- **Call** starts a live conversation in the native Android app for English and Hindi. It has separate consent. Speak over the mascot to interrupt. **Mute** stops sending your speech while the answer continues. A call ends after three minutes or when the app goes into the background.

## Everyday features

| Open         | What you can do                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**     | Check in about a feeling, hear a greeting, pick up a recent topic or open a briefing.                                                                                                                          |
| **Chat**     | Type, dictate, call or open tools with **+**. Eligible Pro users can attach a photo and ask a question. Review proposed actions, see progress and ask what happened.                                           |
| **My day**   | Add and complete tasks, change times, set reminders, prepare drafts and review unfinished work.                                                                                                                |
| **Play**     | Play each mascot's game or **Match the pairs**. The daily board changes by date. Track moves and your best result.                                                                                             |
| **Study**    | Practise with hints, work through stage-specific prompts or make flashcards. **Again** keeps a card due. **Got it** schedules it for tomorrow, then doubles the interval up to 30 days. You can undo a review. |
| **Settings** | Change the companion, stage, language, sound and motion. Manage memory, connections, alerts or **Start over**.                                                                                                 |

### Planning and notifications

**Local briefing.** Open the sunrise on Home or **My day → Plan my day**. Nibloft looks at unfinished tasks and reminders on this phone. It can suggest up to five blocks with five-minute gaps, ending by 9 pm. Change the length, delay the start or skip a suggestion before scheduling it. A local briefing does not read Google Calendar.

**Connected briefing.** Try “Every morning at eight, check my email, calendar and Slack and plan my day.” Review the time and sources in **Settings → Morning briefing**. The phone can prepare highlights and suggest review blocks around known meetings. You can opt into Home follow-ups in the memory book to revisit recent topics. A schedule can also prepare one ordered workflow. Open the notification to pick an item and approve each change. An optional afternoon check runs at 3 pm.

**Reminders.** The app uses local notifications with its own chime where the device permits it. Task alerts omit task titles. On Android, eligible standalone one-time reminders within the next day can also go to Clock as a timer or alarm. A clearly understood one-time reminder in a live call can save automatically. Say “Undo that reminder” within eight seconds, before Clock handoff. Once handed off, cancel the alarm or timer in Clock too. Daily and longer-range reminders use notifications.

**Important messages.** Turn on Gmail or Slack in **Settings → Important messages**. The phone checks for cues such as “urgent” or “deadline” and suggests tasks or events. A notification shows a count. Open it to review the suggestions. For faster checks on Android, install the source app, enable its notifications and grant Nibloft notification access. The listener uses the source app as a signal and fetches authorised data separately. Periodic checks remain available. Battery restrictions, missing source notifications and force-stop can delay or prevent delivery.

## Connected apps and approvals

On an eligible live profile, go to **Settings → Connected apps** before a call. **Connect · Google** covers the seven Google services below in one sign-in. Slack has its own sign-in. Choose a public channel and add Nibloft to it. Older installs may have individual or read-only Google connections. Reconnect to Google for the combined grant, then review scheduled sources again.

| Service         | Read                                                                      | Changes you can review                                                                     |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Gmail           | Search messages and open a selected preview.                              | Save a draft, reply or send plain text to one recipient. No attachments or reply-all.      |
| Google Calendar | List primary-calendar events for a date or the next week.                 | Create a private event or update an eligible future personal event.                        |
| Google Tasks    | List tasks in the default list.                                           | Create, rename, date, complete or reopen a task.                                           |
| Google Drive    | Find files by name. Finding a file does not grant access to its contents. | Create or edit supported text files and invite a named viewer to an eligible file.         |
| Google Docs     | Preview paragraphs on the first tab.                                      | Create, replace or append text and share.                                                  |
| Google Sheets   | Preview the first tab within A1–H20.                                      | Create a sheet, change an eligible cell or share. Formulas and merged cells are read-only. |
| Google Slides   | Preview supported slide text.                                             | Create a deck, edit text boxes or share.                                                   |
| Slack           | Read recent posts in the selected public channel.                         | Post or edit Nibloft's own eligible messages. No direct messages or private channels.      |

File edits and sharing require an eligible file you own that Google has authorised for Nibloft. The safest first test is a file you created through the app. See the [full guide with examples and setup](docs/connected-apps.md).

### What one approval means

Try “Search Gmail for lab notes and create a Google Task.” The first review shows both steps. With one matching subject, Nibloft can prepare the task without opening the email. With multiple matches it asks you to choose. Review the title, destination and date before saving. Expand **Checkpoints** in Chat to see the apps used, timings and any retries. A plan preview grants no permission on its own.

- **Read once** covers the lookup shown. **Allow for this chat** or **Allow for this call** can cover further supported lookups and selected previews for the listed accounts. Leaving that session, changing profiles or backgrounding the app ends the grant.
- **Scheduled reads** have separate switches. Sending selected text for AI drafting also has a separate review. A model-generated plan can suggest up to five steps with one initial source.
- **Every connected write needs a tap.** The mascot can ask for missing details aloud. Saying “yes” does not send an email, change a file or post to Slack. The activity view shows what the app has attempted and confirmed.
- **Cancellation stops the remaining steps.** Earlier approved changes stay in their apps. A provider receipt confirms a recorded operation. It cannot tell you whether someone opened a file or read an email.

### A complete example

> Read my email about the science fair, create a presentation from it and share it on Slack.

1. Nibloft shows a Gmail search. Approve the read and choose the right email. A follow-up such as “Use the second one” can refer to the current results.
2. Check the proposed slide titles and text. You can keep the source on the phone for a simple draft or approve using the displayed excerpt for AI drafting.
3. Tap **Create file**. Nibloft waits for Google to confirm the file and its contents before preparing the next step.
4. Review the exact channel and link. Tap **Send** to post. The link **does not change who can open the presentation**. Grant file access separately if needed.

## Memory and privacy

A conversation is the open thread. A memory is a short excerpt saved for later. A task is a separate item in My day. Clearing the thread leaves saved memories and tasks in place.

**Fresh installations start on this device.** To enable sync on an eligible profile, open **My memory book → Change devices**. Choose **Create key** for a new account or **Use my key** to recover an existing one. Save the key in a password manager. Anyone with it can access the account.

| What you want                | Where to go                                                               | What happens                                                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change where future notes go | **Settings → Memory & privacy** and the storage controls                  | Choose cloud or device separately for chat and voice call notes. Existing notes stay where they were. Switch back to see or delete them.                                                                       |
| Choose what gets remembered  | **Chat → + → My memory book**                                             | Manage automatic chat and call notes separately, save a short excerpt, search, delete or choose a note to continue.                                                                                            |
| Continue a call              | Select a saved call note and choose **Resume call**                       | The displayed exchange can help the next call. **Start fresh** leaves it out. In Chat you can share a selected call note for one reply.                                                                        |
| Move to a different phone    | **My memory book → Change devices**                                       | Authenticate to show the recovery key. Save it privately, wait for sync, then use it on the other phone with the same stage, language and companion. There is no email reset.                                  |
| Clear the open thread        | **Settings → Memory & privacy → Clear conversation** on eligible profiles | Clears the active conversation and live sharing. Saved excerpts, tasks and separate notes remain.                                                                                                              |
| Repeat onboarding            | **Settings → Start over → Erase and restart**                             | After confirmation, removes local chats, notes, tasks, connections, alerts and progress and signs out on this phone. Cloud copies, changes in other apps and Clock alarms remain. Save the recovery key first. |

**Device memory** keeps up to eight short entries per profile for up to 30 days, subject to a byte limit. **Cloud memory** can recover synced excerpts across devices. A new cloud notebook starts with both cloud options and automatic saving enabled. You can switch off automatic saving independently of storage location. Cloud notes remain until deleted. Signing out removes access on that phone.

Nibloft does not save a full call recording or full transcript in the memory book. A call with only commands or private content may produce no note. A saved exchange can contain up to 180 characters per speaker. A live provider still processes the audio or text you send and may retain it. Device-only storage does not make a live call local.

**Sharing with live chat is a separate choice.** When enabled, eligible chat text can be used to look up relevant notes and send up to two excerpts for the reply. Sharing a call excerpt requires an explicit choice. Once shared, context can remain in the current chat history. Clear the conversation to reset it.

## High-level design

This diagram shows **where work happens**. The phone owns the screens, local data, approvals and scheduling. The Node.js service handles live AI requests and helps the phone sign in to other apps. The memory service is separate.

```mermaid
flowchart TD
    Student["Student"] --> Phone["Nibloft mobile app"]
    Phone --> Local["Local tasks, activities and notes"]
    Phone --> OS["Phone microphone, Clock and notifications"]
    Phone <-->|"HTTPS and live audio"| API["Nibloft API on Railway"]
    Phone <-->|"Saved notes and search"| Cloud["Supabase Auth and memory service"]
    Cloud --> DB["PostgreSQL with pgvector"]
    API <-->|"Student sessions and usage"| DB
    API <-->|"Verify plan"| Billing["RevenueCat Test Store"]
    API <-->|"Chat, photos and speech recognition"| AI["AI services"]
    API <-->|"Opted-in reply text and audio"| Studio["Fish Audio"]
    API <-->|"Sign-in and token refresh"| Google["Google APIs"]
    Phone <-->|"Approved Google operations"| Google
    API <-->|"Selected channel operations"| Slack["Slack"]
```

There are three different kinds of access. A verified student session opens the live API. A memory key identifies a cloud notebook account. Google and Slack sign-in grants access to the connected account. None of these credentials replaces the other two.

The website has its own registration API. Joining the waitlist does not create a mobile memory account, pair a phone or connect a mailbox.

## Low-level design

This diagram shows **which parts of the app make a decision**. A hook is a small piece of React code that keeps track of a feature while it runs. Services do the underlying work, such as validating a time or fetching a file.

```mermaid
flowchart TD
    Root["App.tsx and useSessionState"] --> Chat["Chat and useChat"]
    Root --> Call["VoiceCall and startCall"]
    Chat --> Route["Check safety, intent and recent selections"]
    Call -->|"Final transcript"| Route
    Route -->|"Conversation"| Reply["Local reply or live API"]
    Route -->|"Missing detail"| Ask["Ask a question"]
    Ask -->|"Answer"| Route
    Route -->|"Action"| Draft["Build a plan or draft"]
    Draft --> Gate{"Which operation?"}
    Gate -->|"Local plan"| Day["Review in My day"]
    Gate -->|"Supported read"| Grant{"Current read permission?"}
    Grant -->|"Yes"| Run["Check account and run operation"]
    Grant -->|"No"| Review["Show exact request for approval"]
    Gate -->|"Connected write"| Review
    Review -->|"Approved"| Run
    Review -->|"Cancelled"| Stop["Stop remaining steps"]
    Run --> Check{"Result confirmed?"}
    Check -->|"Yes"| Done["Show receipt or prepare next review"]
    Check -->|"Uncertain write"| Verify["Ask student to check destination"]
```

A clear one-time call reminder has its own local undo path. The connected-write branch always waits for a tap. The AI can suggest a tool and draft words. The phone checks the proposal, holds the selected account and decides whether it may run.

### How a request moves between apps

```mermaid
sequenceDiagram
    actor S as Student
    participant N as Nibloft
    participant G as Google
    participant B as Nibloft API
    participant L as Slack
    S->>N: Turn a science fair email into slides and post the link
    N->>S: Check the plan and request read access if needed
    S->>N: Allow lookup
    N->>G: Search Gmail
    G-->>N: Matching messages
    S->>N: Choose a message and review its use
    N->>S: Show editable slides
    S->>N: Approve creation
    N->>G: Create the presentation and fill it
    alt File and content confirmed
        G-->>N: File ID and link
        N->>S: Show channel and exact post
        opt Student taps Send
            N->>B: Submit approved post
            B->>L: Post in the selected channel
            L-->>B: Channel and message ID
            B-->>N: Receipt
            N-->>S: Show result
        end
    else File outcome uncertain
        N-->>S: Check Drive before trying again
    end
```

This example uses a local draft from the selected excerpt. An AI-assisted draft adds a separate text-sharing review. The diagram omits initial sign-in and token refresh. See the [detailed design](docs/architecture.md) for the voice pipeline, account handoff, data structures, memory search, scheduling and failure recovery.

## When something goes wrong

| What you see                             | What to do                                                                                       | What Nibloft preserves                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| **No reply yet**                         | Edit the text or choose **Try again** after reconnecting.                                        | The unsent turn stays available. Reconnecting alone does not resend it.                           |
| **Call ended in the background**         | Return to Chat and start a new call when ready.                                                  | The microphone stops. The app waits for you to start it again.                                    |
| Sign-in cancelled or expired             | Start a new connection from Settings.                                                            | A cancelled sign-in does not perform the proposed action.                                         |
| A search fails or a result expires       | Retry the read and select a fresh result.                                                        | The review can keep the query. A one-time read may ask again.                                     |
| **Paused** while preparing My day drafts | Tap **Continue** and review the remaining tasks.                                                 | Completed drafts stay on their tasks. The next run skips tasks already done or carrying a result. |
| A write cannot be confirmed              | Check Gmail, Drive, Calendar, Tasks or Slack first.                                              | The app does not blindly resend. A partial presentation may already exist.                        |
| An alert is missing                      | Check phone permissions, source notifications, background restrictions and the selected account. | Open the briefing or important messages to check again. Reopen after force-stop.                  |

**What was checked on a phone.** During Android recovery testing, Chat kept a failed message, a Drive search recovered, and a call released the microphone on backgrounding. A local three-draft run resumed at the third item and preserved both completed drafts. This does not guarantee that a multi-app write can resume after a crash. Response time depends on the request and connection. Sub-second live replies are not guaranteed.

For the latest voice check, see the [Motorola results](docs/studio-voices.md#motorola-test-results). The tests separate the wait for a reply from interruptions during playback.

## Run locally

Use Node.js 24 and npm. From a fresh checkout, install both sets of dependencies. The API dependencies are needed for the full tests even if you start with local features.

```sh
git clone https://github.com/Shivamsinghmer/Nibloft.git
cd Nibloft
npm ci
npm ci --prefix server
npm start
```

Use a compatible Expo Go client for a limited UI preview. For the full Android experience, install Java 17 and the Android SDK and run `npm run android`. For local iOS development, use `npm run ios` on macOS with Xcode. Native plugin changes require a new native build.

| To enable                             | Setup                                                                                                                                                                                                                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local UI, planner, practice and games | No AI key needed. Use a fresh test profile. Eligible profiles can initialise a preview memory account independently of live chat.                                                                                                                   |
| Local live API                        | If absent, create `server/.env` from [the example](server/.env.example). Configure the model and speech credentials on the server. Run `npm run api` for loopback or `npm run phone` for Android USB forwarding. See [API setup](server/README.md). |
| Hosted live API                       | Deploy the [Dockerfile](Dockerfile), configure [student-only access](docs/student-rollout.md) on the server, expose HTTPS and WebSockets, check `GET /ready` and build with `EXPO_PUBLIC_NIBLOFT_API` set to your origin.                           |
| Connections                           | Configure the test OAuth clients and callbacks in the [integration guide](docs/connected-apps.md#developer-configuration). Keep client secrets on the API host.                                                                                     |
| Your own cloud memory                 | Use a dedicated Supabase project. Follow the [memory setup](docs/architecture.md#self-hosting-memory). Set both public Supabase values before building.                                                                                             |
| Website and waitlist                  | Follow the [separate landing project instructions](landing/README.md). The mobile app does not need this server to run.                                                                                                                             |

**Build defaults matter.** Development builds default to a loopback API. Release builds and memory configuration include preview defaults. Override them when testing against your own infrastructure. Anything prefixed with `EXPO_PUBLIC_` is visible in the app. Keep private keys, recovery codes and signing materials out of the repository.

### Checks and builds

```sh
npm run check
npm run bundle
npm ci --prefix landing
npm --prefix landing test
npm --prefix landing run build
npm --prefix landing run build:mascots
```

`check` runs formatting, strict TypeScript, app tests and API tests. Provider tests use simulated services. `bundle` exports Android and iOS JavaScript and assets to `dist/`. For a signed installable package, see [Building and testing](docs/building.md). The last four commands check the [website](landing/README.md) and build its [embeddable companions](landing/src/mascots/README.md). [Continuous integration](.github/workflows/checks.yml) also audits all three dependency trees.

## Find the code

| Area                                | Start here                                                                                                                                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launch, screens and shared controls | [Entry point](index.ts), [app shell](App.tsx), [navigation](src/screens/Router.tsx), [session](src/hooks/useSession.ts), [UI](src/ui.tsx)            |
| Conversations, tools and reviews    | [Chat](src/hooks/useChat.ts), [components](src/components), [service rules](src/services), [shared checks](supabase/functions/_shared/guardrails.ts) |
| Characters and translations         | [3D source](src/three), [models](assets/models), [assets](assets), [localised content](src/data), [audio processing](src/services/characterVoice.ts) |
| Server and storage                  | [Node API](server/index.cjs), [memory function](supabase/functions/memory/index.ts), [database migrations](supabase/migrations)                      |
| Native features and tests           | [Expo plugins](plugins), [app tests](tests), [API tests](server/tests), [build profiles](eas.json)                                                   |

Run `npm run models` to rebuild companion models. The original recorded clips use `npm run voice-cues`. The five English introductions have a [separate cue file and verification step](docs/studio-voices.md#updating-the-introductions). Review generated files before committing.

[Architecture and implementation](docs/architecture.md) · [Connected apps](docs/connected-apps.md) · [Agent walkthrough](docs/agent-design.md) · [Security and privacy](SECURITY.md) · [Credits](docs/credits.md)
