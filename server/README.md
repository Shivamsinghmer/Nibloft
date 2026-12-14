# Nibloft phone preview

Nibloft uses [Sarvam 105B Conversations](https://docs.sarvam.ai/api/token-factory/chat-completions) for English, Hinglish and the Indian language choices. The same server key enables [Saaras v4 transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) and [Bulbul v4 Flash speech](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/streaming-api/http-stream). A separate OpenAI key is optional for international languages.

## Try it on Android

Use the v1.2.0 preview for live calls. The v1.1.0 preview supports text and recorded messages. Both work offline until you choose to connect.

1. On your computer, install Node.js 24 and Android Platform Tools. Open the repository root and run `npm ci --prefix server`.
2. Copy [server/.env.example](.env.example) to `server/.env` if it does not exist. Set `SARVAM_API_KEY` for chat and spoken replies. To use a separate key for audio transcription, set `SARVAM_STT_API_KEY` as well. If left empty, both transcription routes use the main key. Never include provider credentials in `EXPO_PUBLIC_` variables or the mobile build.
3. Connect your phone by USB, enable USB debugging and authorize your own computer. Run `adb devices` to confirm that one Android device is connected.
4. From the repository root, run `npm run phone`. Keep the terminal and USB connection open. Restart the command after changing the key.
5. Open the app, choose English, Hindi, Hinglish or another regional language and select a college, postgraduate or doctoral profile. In **Settings → Live replies**, check the provider name and confirm adult status. The app starts a fresh conversation.
6. Send a short message. With sound on, the app requests a spoken version of the reply. The speaker button requests a replay. A speech error can fall back to a device voice.
7. With an empty composer, tap the microphone. Confirm, record up to 30 seconds, tap Stop and then the arrow to send audio to Sarvam for transcription. Edit the transcript before sending it as a chat message. Cancel before upload to discard the clip. International voice input can use keyboard dictation.
8. Choose **Return to offline replies** or exit the app to disconnect. Press Ctrl+C to stop the phone server. Disable USB debugging after testing if you no longer need it.

The local server binds to `127.0.0.1:8295`. The phone helper uses `adb reverse` to reach it without exposing it on your Wi-Fi network. No mobile environment file is needed. The command exits if there is no key or forwarding fails. If another process already owns that port, stop that process or check `adb reverse --list` for an existing mapping.

## Live mascot calls on Android

Create a separate English and Hindi voice agent for each companion in [Sarvam Voice Agents](https://indus.sarvam.ai/samvaad/build/my-agents). Choose distinct greetings, voices and prompts, then commit each version. Use **Deploy with code → Agents SDK** to find the organization, workspace, app IDs and versions. No phone number or campaign is needed.

In the private server environment file, set `SARVAM_AGENT_API_KEY` to the Voice Agents workspace key. Keep the model API key in `SARVAM_API_KEY`. Set `SARVAM_AGENT_ORG_ID`, `SARVAM_AGENT_WORKSPACE_ID` and each mascot slot from the example file. Each slot uses `app-id@version`. Restart the phone server.

In an adult live chat, select English, Hindi, Hinglish or Auto and tap **Call** in the header. Confirm live streaming and grant microphone permission. Wait for the greeting to finish. Tap **End call** to disconnect. Calls also end after three minutes or when the app goes into the background. Expo Go and iOS do not include this Android call feature.

The phone receives a temporary signed WebSocket URL and streams microphone audio directly to Sarvam. The app sends a random per-call identifier and initial language. It sends no chat history or memory notes. The hosted agent handles the call independently from chat. Sarvam may retain audio and transcripts and charge for usage. Use test data only.

## Data flow and limits

- Local replies do not need the API. In a live session the app sends the current text, up to five earlier live exchanges, language, stage, companion and listening preference. A local-only safety response does not enter later live history.
- Voice input sends the clip to the API for transcription only after confirmation. The transcript becomes a draft. Speech synthesis sends the assistant reply to the selected provider. Provider usage can consume credits.
- The server does not log message bodies or save audio files. The app uses temporary device files for voice and attempts to remove them after use. Review the provider’s own data handling before entering sensitive information.
- The health check reports configured providers. It does not validate keys, quotas or availability. Live mode stays off if the selected provider has no key. Switching profile, companion or language requires fresh consent.

## API development

Use `npm run api` without ADB to run the loopback service, then open [the health endpoint](http://127.0.0.1:8295/health). The test suite uses simulated providers. Run `npm run test:api` from the project root.

| Route                 | Purpose                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `GET /health`         | Availability flags and configured Sarvam model                                            |
| `POST /chat`          | Validate the request, apply the companion and language instructions, and generate a reply |
| `POST /speak`         | Stream the reply as mono 24 kHz PCM for native playback                                   |
| `POST /transcribe`    | Convert a short M4A voice message to an editable draft                                    |
| `POST /agent-session` | Issue a temporary Sarvam call URL for the selected mascot                                 |
| `WS /listen`          | Streaming transcription adapter for development                                           |

Only use this prototype with trusted devices. The application checks origin and profile settings but has no production user authentication. Keep the service on loopback. A public deployment requires authenticated HTTPS, consent controls, rate limits and separate security review. `EXPO_PUBLIC_NIBLOFT_API` is a build-time override for a compatible service URL.
