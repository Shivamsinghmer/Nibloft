# Nibloft phone preview

## Agent requests

Eligible regional clients send device local time with normal chat to enable the [tool schemas](tools.cjs). A plan request can force a structured proposal. Listen mode and legacy requests remain text-only. The phone validates proposals again before showing a review card. An approved drafting request uses think mode and sends one title with up to five prior title and draft pairs. The server has no access to device notifications or local storage. [Read the walkthrough](../docs/agent-design.md).

The default Android build uses the existing chat account for all 36 languages. The app explicitly requests the same provider for international chat. Older clients that selected a different provider are never silently redirected. On the authenticated health endpoint, `multilingualChat` indicates support through the primary account. The separate `international` flag reports whether the optional second account is configured. For that alternative, set `OPENAI_API_KEY` on the server and build the app with `EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER=openai`.

International replies use Android speech synthesis followed by local mascot audio processing. If the device cannot render a language, Nibloft can render the reply with eSpeak NG on the server. This requires the Docker image or a local installation of eSpeak NG 1.52 or later on the server PATH. Filipino needs a voice on the device. No new speech provider key is required. The voice engine may download speech data for a selected language. Live calls and microphone transcription remain limited to the regional options specified below.

## Hosted Android preview

The Android preview uses an HTTPS backend over Wi-Fi or mobile data. The signed APK works offline without a code. For a college or higher profile, tap **Chat → microphone** or **Settings → Preferences → Live replies**. Enter the private preview code once and confirm adult eligibility to connect. The app stores the verified code using Expo SecureStore. After approval, eligible profiles reconnect automatically to that provider on launch. Existing verified regional preview codes are recognized. A revoked code requires pairing again. The code does not replace microphone permission or call consent. Never paste a provider key in the app.

The microphone adds an editable transcript to the draft. **Call** is available in a native Android build for English, Hindi and Hinglish. In offline mode either control opens Live replies. After connecting, tap it again. The app applies separate pitch and tone settings to the three mascots on the device. Live audio processing affects the companion's output only.

### Host your own preview

1. Deploy the root Dockerfile using a private build context consisting of the Dockerfile, .dockerignore, server package files and CJS sources, `src/data/languages.json`, `src/services/spokenText.ts` and `supabase/functions/_shared/guardrails.ts`. Keep all environment files outside the upload.
2. In the host's secret settings configure the regional service variables described below and a random `NIBLOFT_ACCESS_TOKEN` (generate with `openssl rand -hex 16`). The Docker image sets `NIBLOFT_HOSTED=1`. Route HTTPS to `PORT` and check `GET /ready`. The authenticated health check and all paid routes require the access code as a bearer token. The local transcription socket is disabled.
3. Set `EXPO_PUBLIC_NIBLOFT_API` to your HTTPS origin at build time. Keep all credentials server-side. Only share the preview code privately with testers. Rotate the server token to revoke access. A single shared code and per-process limit of 60 requests per minute and five concurrent requests are for private testing. Before a wider rollout, add per-user authentication, quotas and revocation.

## Local USB development

Use a development build for USB testing. The signed hosted preview connects to its configured HTTPS origin. USB forwarding alone does not change that origin.

1. On your computer, install Node.js 24 and Android Platform Tools. Open the repository root and run `npm ci --prefix server`.
2. Copy [server/.env.example](.env.example) to `server/.env` if it does not exist. Set `SARVAM_API_KEY` for chat and spoken replies. To use a separate key for audio transcription, set `SARVAM_STT_API_KEY` as well. If left empty, both transcription routes use the main key. Never include provider credentials in `EXPO_PUBLIC_` variables or the mobile build.
3. Connect your phone by USB, enable USB debugging and authorize your own computer. Run `adb devices` to confirm that one Android device is connected.
4. From the repository root, run `npm run phone`. Keep the terminal and USB connection open. Restart the command after changing the key.
5. Open the app, choose English, Hindi, Hinglish or another regional language and select a college, postgraduate or doctoral profile. In **Settings → Preferences → Live replies**, check your language and confirm adult status. The app starts a fresh conversation.
6. Send a short message. With sound on, the app requests a spoken version of the reply. The speaker button requests a replay. A speech error can fall back to a device voice.
7. With an empty composer, tap the microphone. Confirm, record up to 30 seconds, tap Stop and then the arrow to send audio to the transcription provider. Edit the transcript before sending it as a chat message. Cancel before upload to discard the clip. International voice input can use keyboard dictation.
8. Choose **Return to offline replies** to stop automatic reconnection. Press Ctrl+C to stop the phone server. Disable USB debugging after testing if you no longer need it.

The local server binds to `127.0.0.1:8295`. The phone helper uses `adb reverse` to reach it without exposing it on your Wi-Fi network. No mobile environment file is needed. The command exits if there is no key or forwarding fails. If another process already owns that port, stop that process or check `adb reverse --list` for an existing mapping.

## Live mascot calls on Android

Use a native Android build and an eligible adult live profile. Select English, Hindi, Hinglish or Auto where available, open **Chat → Call** and confirm microphone access. Tap **End call** to disconnect. Calls also end after three minutes or when the app goes into the background. Expo Go and iOS do not include the Android call engine.

The current [call controller](../src/services/call.ts) opens an authenticated WebSocket at `/live` on the hosted API. Configure transcription, chat and speech on the server and allow WebSocket upgrades at the HTTPS origin. The local loopback build uses HTTP for recorded turns. The hosted path can fall back to `/transcribe` and `/chat` if streaming is unavailable.

Ordinary conversation can include up to five recent exchanges. A selected call excerpt uses a separate approved HTTPS request. The phone handles tools and approval dialogs. Providers may retain audio and transcripts and charge for usage. See the [voice sequence](../docs/architecture.md#4-voice-interruption-and-facial-animation).

The older `/agent-session` interface remains available for clients using signed agent URLs. Its optional workspace and versioned mascot settings are in [the example environment file](.env.example). The current Android controller does not call this endpoint.

## Data flow and limits

- Local replies do not need the API. In a live session the app sends the current text, up to five earlier live exchanges, language, stage, companion and listening preference. A local-only safety response does not enter later live history. If a student separately enables memory sharing during this session, normal chat may also send up to two earlier excerpts of at most 180 characters each in `memories`. The API validates these as quoted user data. Listen mode and task drafting exclude these notes. A resumed call can include approved context on the HTTP path. The mobile app syncs its notebook with Supabase separately.
- Voice input sends the clip to the API for transcription only after confirmation. The transcript becomes a draft. Speech synthesis sends the assistant reply to the selected provider. Provider usage can consume credits.
- The server does not log message bodies or save audio files. The app uses temporary device files for voice and attempts to remove them after use. Review the provider’s own data handling before entering sensitive information.
- The health check reports configured providers. It does not validate keys, quotas or availability. Live mode stays off if the selected provider has no key. Live access is checked against the current profile and provider. A different provider requires separate approval.

## API development

Use `npm run api` without ADB to run the loopback service, then open [the health endpoint](http://127.0.0.1:8295/health). The test suite uses simulated providers. Run `npm run test:api` from the project root.

| Route                                                            | Purpose                                                                                   |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /health`                                                    | Availability flags and configured regional model                                          |
| `POST /chat`                                                     | Validate the request, apply the companion and language instructions, and generate a reply |
| `POST /speak`                                                    | Stream the reply as mono 24 kHz PCM for native playback                                   |
| `POST /transcribe`                                               | Convert a short M4A voice message to an editable draft                                    |
| `GET /ready`                                                     | Hosted public readiness check                                                             |
| `WS /live`                                                       | Hosted call transcription and conversational replies                                      |
| `POST /connect`                                                  | Hosted Google and Slack sign-in, token refresh and Slack actions                          |
| `GET /connect/callback/google` and `GET /connect/callback/slack` | Complete a pending browser sign-in                                                        |
| `POST /agent-session`                                            | Issue a temporary voice call URL for the selected mascot                                  |
| `WS /listen`                                                     | Streaming transcription adapter for development                                           |

Only use this preview with trusted devices. Keep the unauthenticated development server on loopback. The hosted mode uses a private access code and does not provide individual user accounts. `EXPO_PUBLIC_NIBLOFT_API` is a build-time override for a compatible service URL.
