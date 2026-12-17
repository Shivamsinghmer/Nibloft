# Nibloft

Nibloft is a student companion for Android and iOS. Choose Zippy, Folio or Inky, check in about your day, plan a task, play a short game or work through a study prompt.

<p align="center">
  <img width="29%" alt="Nibloft welcome screen with the three companions" src="docs/welcome.png" />
  <img width="29%" alt="Companion picker showing Folio in the library" src="docs/companions.png" />
  <img width="29%" alt="Inky’s home screen with mood check-in" src="docs/home.png" />
</p>

See [security and privacy controls](SECURITY.md) for preview limits, student safety, and release checks.

## Interactive companions

Drag the 3D characters to turn them and tap for a signature gesture. Chat keeps the companion visible during speech. In eligible profiles, try “Remind me to stretch in 10 minutes”, or open **Plan my day** to create a task list. [See the agent walkthrough and interaction review](docs/agent-design.md).

## Plan with my apps

With live replies enabled, try “Help me prepare a pitch deck about solar power and share it on Slack” in Chat or a live call. You can also open **Connected apps → Plan with my apps**. Review the request, then choose **Plan with my apps** to prepare editable drafts.

- The planner receives the displayed goal and the names of available integrations. Nibloft masks email addresses, channel tags and web links before planning. Check the preview for other private information.
- A plan can include one initial source lookup and up to five steps in total. Select which result to use. You can keep the excerpt on the device or approve using the displayed text for AI drafting.
- In Chat or a live call, ask “Show my calendar”, “Search Gmail for rehearsal” or “Find Google Slides for rehearsal”. **Read once** covers the current lookup only. **Allow for this chat** or **Allow for this call** covers searches and selected previews across the accounts shown, including Google Calendar, Tasks, Gmail, Drive, Docs, Sheets, Slides and the connected Slack channel. Files must already be accessible to Nibloft. Add Nibloft to the Slack channel first.
- Each call and foreground chat has its own permission. Leaving Chat, clearing it, starting or ending a call, changing profile or putting Nibloft in the background ends that permission. If you name the source and destination in a multi-step request, the search and selected source can use that permission. Try “Read my Slack messages and create a task”. Generated plans, scheduled jobs, opening external links and using source text for AI drafting keep their own reviews. Every connected-app write requires a tap. Posting a link keeps the file’s permissions.
- For new items, Nibloft checks the returned record in Google or the Slack post receipt. This confirms the provider's record. It cannot tell whether someone opened the email or file. If a result is uncertain, check the destination before trying again. Cancelling leaves earlier approved steps in place.

## Actions in Chat

Tap **+** beside the message box to open a tool without leaving Chat. Review the day, set a reminder, check in, play a game, study, change companions or open settings. Available tools depend on the profile. Closing a tool returns to the conversation. Changing the language, stage or companion asks before clearing an active chat.

Try typing **Plan my day** for today's agenda or **Set my morning briefing for 7:30 am** to preview a recurring alert. On a college or higher profile, try **Remind me to bring lunch in 10 minutes**, **Mark bring lunch done** or **Remember that I like chess**. Review the details in the popup. Close it to keep the proposal in this chat or tap **Cancel** to decline a plan. A saved plan appears with its progress and a delete button.

The picker uses your selected app language. Local command recognition covers English, selected Hindi phrases and translated tool labels. The same commands work in reviewed voice transcripts. Live calls can now open these same tools for review.

## Actions during a call

With a college or higher profile and live replies enabled, choose **Chat → Call** on Android. Try “Folio, remind me to stretch in ten minutes”, “Mark stretch done”, “Remember that I like chess” or “Set my morning briefing for seven thirty am”. Use **+** during the call for the full picker. English commands have the widest coverage. Selected Hindi and Hinglish phrases work too.

- Speak over the mascot to interrupt a reply or a clarification. A spoken answer can fill a missing detail. Approvals pause microphone transmission and require a tap. A clear one-time reminder can save automatically. Say “Undo that reminder” within eight seconds, before the Clock handoff. After handoff, cancel the timer or alarm separately in Clock.
- During an Android call the app uses an authenticated speech connection. It sends detected speech with a short lead-in to the voice service, which may retain audio and transcripts. During a clarification the app accepts one answer for up to 20 seconds. The three-minute limit still applies. Backgrounding, switching profile or leaving live mode ends the call.
- For ordinary conversation, the live connection can prepare a spoken answer using the final transcript and up to five previous exchanges in this call. A pause can start preparation early. The phone discards superseded answers and checks commands and safety before playback. The live connection has no tools or saved notes. Only final transcripts reach the action handler.
- A dropped connection can fall back to transcription of the current speech clip. If the live answer fails before playback, the phone can request it over HTTPS. It does not replay partially spoken answers. Resuming a selected note uses the separate HTTPS path. Response time varies with the network, language and request.

## Memory storage

Go to **Settings → Save to cloud**. Check **Chat memory** or **Voice call memory** to use cloud storage for that kind of note. Uncheck it to save on this device. Both start checked for connected adult profiles. Each device remembers its choices across companions and languages. A change selects which notes to save, show and recall. Previous notes stay in their original location. Switch back to see or delete them. Device notes share an encrypted, size-limited book of up to eight entries for 30 days per profile. A mixed or device-only book searches locally. These choices do not change live chat or call processing.

## Cloud memory

On a college, postgraduate or doctoral profile, open **Chat → + → My memory book → Change devices**. A private cloud account is created automatically. Choose **Show key**, authenticate on the device and store the entire key in a password manager. It hides after 30 seconds or when the app goes into the background. On a new phone, sign out of its automatically created account, then choose **Use my key**. Save that phone’s key first if you want to keep access to any notes already there. Accounts stay separate. A phone already signed in from version 1.11 needs its original saved key. Match the stage, language and companion to open the same notebook. Signing in or out clears the active chat. Anyone with the key can access the account. There is no email address or key reset.

- **What syncs** — new saved chat excerpts and short voice call notes. Auto-save starts on for new cloud notebooks. Switch chat and call saving off separately in the memory book. Sign out to stay in device-only mode, including after a restart. Existing settings are preserved when present. Existing device-only notes stay separate and reappear on sign-out. Audio, full transcripts, handwritten notes, tasks, access codes and provider preferences are excluded. Cloud notes stay until deleted. Avoid saving sensitive details.
- **Recall** — search the cloud book by meaning, select **Keep chatting** or choose a call note to resume it. A search sends the query to Supabase. Live sharing can also send eligible chat text to Supabase for semantic lookup and up to two matching notes to the selected provider. Call excerpts still require explicit approval to share. Relevance can vary by language.
- **Sync** — refresh in the memory book, on foreground or automatically every two minutes while active. The device keeps a small SecureStore queue of pending saves subject to the local eight-note, 30-day and byte limits. Wait for sync before switching phones. On a failed connection, retry. Only the synced copy survives a reinstall. Delete one entry or all entries in the current notebook while connected. Sign out on shared devices. Other devices see deletions on refresh.
- **Storage** — Supabase Auth uses a generated alias and password derived from separate parts of the key. The app keeps the refresh token and sync key in SecureStore. Signing out removes both from this phone. PostgreSQL row-level security restricts access to the account. Notes are readable by database administrators. The Edge Function validates the user with Auth and runs gte-small, storing 384-dimensional embeddings alongside the text in pgvector. No separate embedding API key is needed.

### Self-hosting memory

Use a dedicated Supabase project. The supplied config disables email confirmation for generated aliases at `memory.invalid`. Do not apply it to a project with real email accounts. Review `supabase config diff`, apply `supabase/config.toml`, run the migrations in order under `supabase/migrations` and deploy the `memory` Edge Function. Its handler checks the access token against Supabase Auth before running inference and uses the caller’s JWT for database access. Set both `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for your build. Use only the publishable key in the app. The default build points to the Nibloft preview project.

## Continue a voice call

After an eligible live call, review one short exchange. Edit the note, remove the companion’s reply, save it or skip it. Nibloft stores no audio or full call transcript. A call with only tool commands, private turns or short acknowledgements may leave no note. In **Chat → + → My memory book**, you can separately opt into automatic call notes or delete them. This starts on for new cloud notebooks and off in device-only mode.

- **Chat** shows a recent call card when a new conversation opens. Select a note, then tap **Share with AI for my next reply** before sending a follow-up. This choice covers the selected note for one request. Later replies can still use the current conversation history. Clear the chat to reset that history.
- **Call** previews the latest call note, or the older call you selected in the memory book. Choose **Start fresh** to leave saved context out or **Resume call** to use the displayed exchange. During a resumed call, the voice provider still receives live audio. The app sends the selected context, current turn and up to five preceding exchanges in this call through Nibloft to the AI provider and synthesizes spoken replies in the mascot voice. This can add latency. The same action popups stay available.
- In device-only mode, saved call notes share the existing eight-entry, 30-day secure memory book and byte budget. Short exchanges can contain up to 180 characters per speaker. This feature cannot recover calls made before saving was available.

## Morning briefings and day planning

Tap the sunrise on **Home** or **My day → Plan my day** for an on-device briefing. Tap **Read aloud** for device speech. Completed tasks and future one-time reminders are left out. The briefing shows overdue work, fixed reminders, and up to five suggested blocks for tasks with no time. When enabled, the current companion’s memory check-in can also appear here.

Choose a block length, delay the start or skip individual suggestions. The planner keeps five minutes free between blocks and finishes suggestions by 9 pm. It has no access to your calendar. Tap **Set a reminder** to schedule the displayed suggestions against the existing tasks. Use each task’s bell to change or remove an alert.

In **Settings → Morning briefing**, choose a local time from 4 am to 11:45 am, optionally add a 3 pm check-in, then enable notifications. Delivery starts at the next selected time. **Test alert** requests a sample in one minute. The off control stops the daily routine and any pending sample or snooze. Existing task alarms stay in place.

- The Android APK computes the pending count at delivery using only counts, reminder times and localized labels. The 3 pm check-in skips days without open work. Notifications open the briefing and can be snoozed for 20 minutes. The scheduler restores its alarms after reboot or clock changes. Android can delay [inexact alarms](https://developer.android.com/develop/background-work/services/alarms), especially during power saving. Reopen the app after a force-stop.
- iOS uses recurring local notifications with a general prompt. The optional afternoon alert is scheduled when the last saved task list has unfinished work. Tap through for the current plan.
- The routine belongs to the local planner and follows the selected mascot and language. It starts off. Closing the app does not keep a microphone, AI chat or server job running. No titles or memories are included in scheduled alerts.

## Remember a conversation

On a college, postgraduate or doctoral profile, open **Chat → + → My memory book**. New cloud notebooks automatically save eligible short notes. Home suggestions and sharing with a live AI provider start off.

- **Automatic saving** keeps short personal statements such as “I have a job interview tomorrow”. You can also tap the bookmark beside an eligible message and confirm **Save**. Ask “What do you remember about my interview?” to see matching words on your device.
- **Home follow-ups** bring back a recent topic with a question or practice suggestion. Tap the card to continue, prepare a plan or review a reminder for 9 am tomorrow. Close it to skip the rest of the day. A reminder needs your approval before it can send a notification.
- **Live sharing** appears during a live text chat. If you enable it, a reply can use up to two matching excerpts. It switches off when you clear chat, change profiles, disconnect or restart. Choosing a memory for a plan copies it into an editable message that you can send yourself.

In device-only mode, each companion, education stage and language has a separate collection on this device. The app keeps up to eight excerpts of 180 characters each in Expo SecureStore, subject to a byte limit. It filters out entries older than 30 days on access. Home looks back seven days. The filters use local phrases and can miss details, especially in other languages. Avoid sensitive information. Full transcripts are excluded from saved memory. An approved call note or an explicit memory request can save an excerpt. A reviewed microphone message counts as text when you send it.

**Clear conversation** removes the current chat. To forget saved excerpts, delete one or all in **My memory book**. Deletion also clears the current chat and live sharing. Saved plans and the separate handwritten note are managed independently. Anyone using the same phone and profile can see the collection.

## Try it locally

Use Node.js 24, npm and an Expo Go client compatible with Expo SDK 54. The mobile app works without an account or API keys.

```sh
git clone https://github.com/Shivamsinghmer/Nibloft.git
cd Nibloft
npm ci
npm start
```

Scan the development QR code on the same network or press **a** to open an Android emulator. With native SDKs installed, use `npm run android` for a local Android build or `npm run ios` on macOS.

Try selecting a mood, using **Just listen**, then playing another companion’s game. Return to Chat to continue the same conversation. In **My day**, add a task and tap its bell to schedule a local reminder.

## Rotate your companion

On Home, swipe across the mascot for a full turn and drag vertically to tilt it. Tap to say hello or hold to open the game. The individual onboarding preview, Chat scene and call screen also use local 3D models. Small icons, the group scene and games keep the original animations.

The [GLB models](assets/models) include separate eyes, hand and body geometry. Run `npm run models` to rebuild the assets from [the procedural shapes](src/three/companions.ts). The mobile renderer uses Expo GL with vertex colors and baked shading. Its fallback is the existing 2D animation.

## Features and limits

- **Companions** have 15 animations, three mini-games and 324 prerecorded greeting and reply clips across 36 language choices. Offline read-aloud lines use speech voices installed on the device.
- **Chat** uses local examples and phrase matching by default. The two youngest stages have guided replies. Optional live text chat requires a [hosted or local API](server/README.md), a college or higher profile and adult confirmation.
- **Study** has eight stages from early years through doctoral research, with grade-specific questions and project prompts. Translations and phrasing still need review by native speakers.
- **Reminders** use device notifications. Permission is requested when scheduling one. Alerts omit task names. Delivery depends on Android or iOS notification settings and power management.

The Android preview offers 36 language choices for text and spoken replies. Select a language in Settings, then type in Chat. Turn on sound for automatic playback or tap **Read aloud** on an individual message. Zippy, Folio and Inky each have a different pace and sound. Live chat requires a connection and the usual adult approval.

For the 24 international choices, Android tries its speech engine first. Some voices require a language pack. When Android has no matching voice, the backend can synthesize most languages, including Persian, with a more robotic sound. Filipino relies on the device voice. Pronunciation and fluency can vary. Microphone transcription and live calls keep their existing, narrower language coverage.

The [Android preview](server/README.md) works over Wi-Fi or mobile data with a private access code. The code is saved in secure storage after the first successful connection. After an adult enables live replies, the app reconnects on launch and keeps the choice across companion and language changes for the same provider. New providers need separate approval. During an outage, chat can answer locally and automatically retries the connection without replaying messages. Choose **Settings → Return to offline replies** to stay offline across restarts. The preview adds live chat, editable voice transcripts and spoken replies. The microphone button records a short message for review. **Call** connects to a dedicated voice agent for the current mascot and streams live audio without transcript review. This option requires a native Android build, separate agent configuration and fresh consent. The voice provider may retain audio and transcripts. This is a development project. Adult status is self-declared. The companion cannot provide emergency care.

## Data on the device

Preferences, saved plan drafts, tasks and optional handwritten notes use local, unencrypted AsyncStorage. Each adult-stage note is scoped to the selected stage, companion and language. You can copy a note into the composer for review or delete it. The app never includes it in chat automatically. Chat messages and study drafts live in memory. Switching a profile’s language, stage or companion clears the current conversation. When live chat is enabled, the API forwards the current message and up to ten recent messages with the language, stage and companion instructions to the selected provider. An approved recording goes to the transcription service. The resulting draft stays on the device until you send it to chat. Keep private information out of messages and voice recordings.

## Code guide

| Location                                                      | Responsibility                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------- |
| [App.tsx](App.tsx)                                            | Fonts, safe areas, session, navigation and sheets                   |
| [src/screens](src/screens)                                    | Onboarding, home, chat, planning, games, study and settings         |
| [src/components](src/components) and [src/ui.tsx](src/ui.tsx) | Shared controls, mascot rendering, motion and styling               |
| [src/hooks](src/hooks)                                        | Session, conversations, audio and task updates                      |
| [src/services](src/services)                                  | Storage, local notifications, language selection and the API client |
| [src/model.ts](src/model.ts) and [src/data](src/data)         | App rules, types and localized catalog content                      |
| [assets](assets) and [src/assets.ts](src/assets.ts)           | Artwork, Lottie files, audio and static Metro asset references      |
| [server](server)                                              | Optional Node.js API and simulated provider tests                   |
| [plugins](plugins)                                            | Expo configuration for shorter Windows native build paths           |

## Development checks

Install the API dependencies once for the complete test suite. Tests use simulated providers and need no keys.

```sh
npm ci --prefix server
npm run check
npm run bundle
```

`npm run check` runs formatting checks, strict TypeScript, app tests and API tests. Use `npm run format` to apply formatting. The bundle command exports Android and iOS assets to `dist/`. For installation packages and a device test checklist, see [Building and testing](docs/building.md).

See [Credits](docs/credits.md) for third-party notices and asset origins.
