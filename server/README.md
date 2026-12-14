# Local companion API

The Expo app starts in offline mode. This optional Node.js service adds live replies for adult profiles. It listens on the local computer at `127.0.0.1:8295`. It has no account system or production authentication. Keep it on loopback.

## Run locally

1. From the repository root, run `npm ci --prefix server`.
2. Set `SARVAM_API_KEY`, `OPENAI_API_KEY` or both in the server process environment. Sarvam handles supported regional choices. The international route uses OpenAI. The server can also run without keys for a health check.
3. Run `npm run api` in that terminal. Open [the health endpoint](http://127.0.0.1:8295/health) to see which providers are configured.
4. For an Android emulator or USB-connected development device, run `adb reverse tcp:8295 tcp:8295`. In the project root, create `.env.local` containing only `EXPO_PUBLIC_NIBLOFT_API=http://127.0.0.1:8295`. Restart the Expo development server in a separate terminal.
5. Choose a college or higher stage, open Settings and select **Live replies**. Confirm adult status before sending messages.

Do not put provider keys in the app, in any `EXPO_PUBLIC_` variable or in Git. The development URL is for a local debug session. A standalone app would need a separately secured HTTPS service and a new build configured for that endpoint.

## Routes

| Route         | Purpose                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `GET /health` | Provider availability flags                                                  |
| `POST /chat`  | Validate the request, compose companion instructions and return a text reply |
| `POST /speak` | Stream provider speech audio for API development                             |
| `WS /listen`  | Transcription transport for API development                                  |

The native UI uses `/chat` only. Requests must use the local origin and JSON content type. Server tests exercise origin and stage checks, message limits, language routing and audio transport with mock services. Run them with `npm run test:api` from the repository root.
