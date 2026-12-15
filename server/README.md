# Nibloft phone preview

## Agent requests

Eligible regional clients send device local time with normal chat to enable the [tool schemas](tools.cjs). A plan request can force a structured proposal. Listen mode and legacy requests remain text-only. The phone validates proposals again before showing a review card. An approved drafting request uses think mode and sends one title with up to five prior title and draft pairs. The server has no access to device notifications or local storage. [Read the walkthrough](../docs/agent-design.md).

The default Android build uses the existing chat account for all 36 languages. The app explicitly requests the same provider for international chat. Older clients that selected a different provider are never silently redirected. On the authenticated health endpoint, `multilingualChat` indicates support through the primary account. The separate `international` flag reports whether the optional second account is configured. For that alternative, set `OPENAI_API_KEY` on the server and build the app with `EXPO_PUBLIC_NIBLOFT_WORLD_PROVIDER=openai`.

International replies use Android speech synthesis followed by local mascot audio processing. If the device cannot render a language, Nibloft can render the reply with eSpeak NG on the server. This requires the Docker image or a local installation of eSpeak NG 1.52 or later on the server PATH. Filipino needs a voice on the device. No new speech provider key is required. The voice engine may download speech data for a selected language. Live calls and microphone transcription remain limited to the regional options specified below.

## Hosted Android preview

Version 1.16.0 uses an HTTPS backend over Wi-Fi or mobile data. The signed APK works offline without a code. For a college or higher profile, tap **Chat → microphone** or **Settings → Live replies**. Enter the private preview code once and confirm adult eligibility to connect. The app stores the verified code using Expo SecureStore. After approval, eligible profiles reconnect automatically to that provider on launch. Existing verified regional preview codes are recognized. A revoked code requires pairing again. The code does not replace microphone permission or call consent. Never paste a provider key in the app.

The microphone adds an editable transcript to the draft. **Call** is available in a native Android build for English, Hindi and Hinglish. In offline mode either control opens Live replies. After connecting, tap it again. The app applies separate pitch and tone settings to the three mascots on the device. Live audio processing affects the companion's output only.

### Host your own preview

1. Deploy the root Dockerfile using a private build context consisting of the Dockerfile, .dockerignore, server package files and CJS sources, src/data/languages.json and supabase/functions/\_shared/guardrails.ts. Keep all environment files outside the upload.
2. In the host's secret settings configure the regional service variables described below and a random `NIBLOFT_ACCESS_TOKEN` (generate with `openssl rand -hex 16`). The Docker image sets `NIBLOFT_HOSTED=1`. Route HTTPS to `PORT` and check `GET /ready`. The authenticated health check and all paid routes require the access code as a bearer token. The local transcription socket is disabled.
3. Set `EXPO_PUBLIC_NIBLOFT_API` to your HTTPS origin at build time. Keep all credentials server-side. Only share the preview code privately with testers. Rotate the server token to revoke access. A single shared code and per-process limit of 60 requests per minute and five concurrent requests are for private testing. Before a wider rollout, add per-user authentication, quotas and revocation.

## Local USB development

Use a development build or the v1.2.0 preview for local live calls. The v1.1.0 preview supports text and recorded messages. Both work offline until you choose to connect.

1. On your computer, install Node.js 24 and Android Platform Tools. Open the repository root and run `npm ci --prefix server`.
2. Copy [server/.env.example](.env.example) to `server/.env` if it does not exist. Set `SARVAM_API_KEY` for chat and spoken replies. To use a separate key for audio transcription, set `SARVAM_STT_API_KEY` as well. If left empty, both transcription routes use the main key. Never include provider credentials in `EXPO_PUBLIC_` variables or the mobile build.
3. Connect your phone by USB, enable USB debugging and authorize your own computer. Run `adb devices` to confirm that one Android device is connected.
4. From the repository root, run `npm run phone`. Keep the terminal and USB connection open. Restart the command after changing the key.
5. Open the app, choose English, Hindi, Hinglish or another regional language and select a college, postgraduate or doctoral profile. In **Settings → Live replies**, check your language and confirm adult status. The app starts a fresh conversation.
6. Send a short message. With sound on, the app requests a spoken version of the reply. The speaker button requests a replay. A speech error can fall back to a device voice.
7. With an empty composer, tap the microphone. Confirm, record up to 30 seconds, tap Stop and then the arrow to send audio to the transcription provider. Edit the transcript before sending it as a chat message. Cancel before upload to discard the clip. International voice input can use keyboard dictation.
8. Choose **Return to offline replies** to stop automatic reconnection. Press Ctrl+C to stop the phone server. Disable USB debugging after testing if you no longer need it.

The local server binds to `127.0.0.1:8295`. The phone helper uses `adb reverse` to reach it without exposing it on your Wi-Fi network. No mobile environment file is needed. The command exits if there is no key or forwarding fails. If another process already owns that port, stop that process or check `adb reverse --list` for an existing mapping.

## Live mascot calls on Android

Create a separate English and Hindi voice agent for each companion in [the voice agent dashboard](https://indus.sarvam.ai/samvaad/build/my-agents). Choose distinct greetings, voices and prompts, then commit each version. Use **Deploy with code → Agents SDK** to find the organization, workspace, app IDs and versions. No phone number or campaign is needed.

In the private server environment file, set `SARVAM_AGENT_API_KEY` to the Voice Agents workspace key. Keep the model API key in `SARVAM_API_KEY`. Set `SARVAM_AGENT_ORG_ID`, `SARVAM_AGENT_WORKSPACE_ID` and each mascot slot from the example file. Each slot uses `app-id@version`. Restart the phone server.

In an adult live chat, select English, Hindi, Hinglish or Auto and tap **Call** in the header. Confirm live streaming and grant microphone permission. Wait for the greeting to finish. Tap **End call** to disconnect. Calls also end after three minutes or when the app goes into the background. Expo Go and iOS do not include this Android call feature.

The phone receives a temporary signed WebSocket URL and streams microphone audio directly to the voice provider. The app sends a random per-call identifier and initial language. It sends no chat history or memory notes. The hosted agent handles the call independently from chat. The provider may retain audio and transcripts and charge for usage. Use test data only.

## Data flow and limits

- Local replies do not need the API. In a live session the app sends the current text, up to five earlier live exchanges, language, stage, companion and listening preference. A local-only safety response does not enter later live history. If a student separately enables memory sharing during this session, normal chat may also send up to two earlier excerpts of at most 180 characters each in `memories`. The API validates these as quoted user data. Listen mode, task drafting and voice calls do not use this field. The server does not maintain a memory database.
- Voice input sends the clip to the API for transcription only after confirmation. The transcript becomes a draft. Speech synthesis sends the assistant reply to the selected provider. Provider usage can consume credits.
- The server does not log message bodies or save audio files. The app uses temporary device files for voice and attempts to remove them after use. Review the provider’s own data handling before entering sensitive information.
- The health check reports configured providers. It does not validate keys, quotas or availability. Live mode stays off if the selected provider has no key. Switching profile, companion or language requires fresh consent.

## API development

Use `npm run api` without ADB to run the loopback service, then open [the health endpoint](http://127.0.0.1:8295/health). The test suite uses simulated providers. Run `npm run test:api` from the project root.

| Route                 | Purpose                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `GET /health`         | Availability flags and configured regional model                                          |
| `POST /chat`          | Validate the request, apply the companion and language instructions, and generate a reply |
| `POST /speak`         | Stream the reply as mono 24 kHz PCM for native playback                                   |
| `POST /transcribe`    | Convert a short M4A voice message to an editable draft                                    |
| `POST /agent-session` | Issue a temporary voice call URL for the selected mascot                                  |
| `WS /listen`          | Streaming transcription adapter for development                                           |

Only use this preview with trusted devices. Keep the unauthenticated development server on loopback. The hosted mode uses a private access code and does not provide individual user accounts. `EXPO_PUBLIC_NIBLOFT_API` is a build-time override for a compatible service URL.
