# Nibloft

Nibloft is a student companion for Android and iOS. Choose Zippy, Folio or Inky, check in about your day, plan a task, play a short game or work through a study prompt.

<p align="center">
  <img width="29%" alt="Nibloft welcome screen with the three companions" src="docs/welcome.png" />
  <img width="29%" alt="Companion picker showing Folio in the library" src="docs/companions.png" />
  <img width="29%" alt="Inky’s home screen with mood check-in" src="docs/home.png" />
</p>

## Interactive companions

Drag the 3D characters to turn them and tap for a signature gesture. Chat keeps the companion visible during speech. In eligible profiles, try “Remind me to stretch in 10 minutes”, or open **Plan my day** to create a task list. [See the agent walkthrough and interaction review](docs/agent-design.md).

## Remember a conversation

On a college, postgraduate or doctoral profile, open **Chat → My memory book**. The three options are independent and start off.

- **Automatic saving** keeps short personal statements such as “I have a job interview tomorrow”. You can also tap the bookmark beside an eligible message and confirm **Save**. Ask “What do you remember about my interview?” to see matching words on your device.
- **Home follow-ups** bring back a recent topic with a question or practice suggestion. Tap the card to continue, prepare a plan or review a reminder for 9 am tomorrow. Close it to skip the rest of the day. A reminder needs your approval before it can send a notification.
- **Live sharing** appears during a live text chat. If you enable it, a reply can use up to two matching excerpts. It switches off when you clear chat, change profiles, disconnect or restart. Choosing a memory for a plan copies it into an editable message that you can send yourself.

Each companion, education stage and language has a separate collection on this device. The app keeps up to eight excerpts of 180 characters each in Expo SecureStore, subject to a byte limit. It filters out entries older than 30 days on access. Home looks back seven days. The filters use local phrases and can miss details, especially in other languages. Avoid sensitive information. Full chat transcripts and direct voice calls are excluded from saved memory. A reviewed microphone message counts as text when you send it.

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

The [Android preview](server/README.md) works over Wi-Fi or mobile data with a private access code. The code is saved in secure storage after the first successful connection. The app starts offline and asks before connecting. The preview adds **Sarvam 105B Conversations**, editable Saaras voice transcripts and Bulbul spoken replies. The microphone button records a short message for review. **Call** connects to a dedicated Sarvam agent for the current mascot and streams live audio without transcript review. This option requires a native Android build, separate agent configuration and fresh consent. Sarvam may retain audio and transcripts. This is a development project. Adult status is self-declared. The companion cannot provide emergency care.

## Data on the device

Preferences, saved plan drafts, tasks and optional Memory book notes use local, unencrypted AsyncStorage. Each adult-stage note is scoped to the selected stage, companion and language. You can copy a note into the composer for review or delete it. The app never includes it in chat automatically. Chat messages and study drafts live in memory. Switching a profile’s language, stage or companion clears the current conversation. When live chat is enabled, the API forwards the current message and up to ten recent messages with the language, stage and companion instructions to the selected provider. An approved recording goes to Sarvam for transcription. The resulting draft stays on the device until you send it to chat. Keep private information out of messages and voice recordings.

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
