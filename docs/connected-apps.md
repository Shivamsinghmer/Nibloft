# Connected apps in Nibloft

## Try the Android preview

Use an eligible adult profile with live replies enabled. Go to **Settings → Connected apps** or use the **+** menu in Chat. Connect each service in the system browser before starting a live call. Choose a Google account separately for Calendar and Tasks. For Slack, choose a public channel in the development workspace and add Nibloft to that channel. If you previously connected the posting-only version, open Slack → Read → Connect to grant the new permissions. Returning from sign-in does not perform the proposed action.

| Say or type                                                                  | What the approval covers                                                                           |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Add a Google Calendar event for lab practice tomorrow at 4 pm for 45 minutes | One private event on the displayed account’s primary calendar. No guests.                          |
| Add buy graph paper to Google Tasks tomorrow                                 | One task on the displayed account’s default list, with an optional date.                           |
| Post to Slack #lab: I’ll bring the slides                                    | One plain-text post to the channel selected at sign-in. A different named channel blocks approval. |

## Reading and editing

Try “What’s on my calendar tomorrow?”, “Complete lab report in Google Tasks” or “Edit my Slack post to Lab starts at four”. Name the service in an English command, or use **Connected apps → Read** in your language. Confirm the account and range in the read popup. The list stays in the protected sheet. Filter results or tap the speaker to hear a row using the phone’s speech engine. Pick **Edit** on the exact item, review any suggested changes and approve the before-and-after preview separately.

| Service         | Read scope per approval                                                                    | Changes                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Google Calendar | Up to 15 events on the primary calendar for the next seven days or one selected local date | Rename, reschedule or change the duration of a future personal event. Recurring, shared, locked and all-day events are read-only. |
| Google Tasks    | Up to 50 tasks from the default list, including completed tasks                            | Rename, set or clear a due date, complete or reopen                                                                               |
| Slack           | Up to 15 recent messages from the selected public channel                                  | Post and edit eligible plain-text posts made by Nibloft. Other people's messages are read-only.                                   |

If the list has changed, read it again. Selections expire after five minutes. Google updates send only the changed fields with a version check. For Slack, Nibloft checks the bot author and compares a fresh copy with the approved message immediately before editing. Slack has no atomic check in this flow, so a concurrent change between those two requests is still possible.

A call pauses for review. Edit the fields, then check the account, destination, time and text in the confirmation popup. Only the final tap sends the request. Saying “yes” cannot approve it. Closing the sheet leaves the draft in chat. Cancel dismisses it. If the app cannot verify a write, check the destination before trying again.

English commands support today, tomorrow, weekdays, ISO dates, and clocks such as 16:30 or 4 pm. The form is localized. A service name followed by a message or title works with other languages too. Set calendar times in the phone’s local zone. The default duration is 30 minutes. [Google Tasks stores a date without a time](https://developers.google.com/workspace/tasks/reference/rest/v1/tasks).

**Remove from device** forgets the local connection. Revoke access in [Google Account connections](https://myaccount.google.com/connections) or Slack workspace app management to invalidate a grant at the provider. Anyone using the same eligible Nibloft profile on an unlocked phone can access the connected actions. Disconnect before sharing the device.

## Developer configuration

Use a single hosted API instance with HTTPS, the existing preview access control, and the following server-only variables. Never use an Expo public variable for a secret.

- `CONNECT_ORIGIN` is the public HTTPS service origin without a trailing slash.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` belong to a [web application OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server). Register `<origin>/connect/callback/google`. Enable both APIs. In testing, add individual test users. Declare email, [calendar.events.owned](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), and [tasks](https://developers.google.com/workspace/tasks/reference/rest/v1/tasks/insert). Google’s grants allow broader changes than the actions implemented here. The app requests one service at a time.
- `SLACK_CLIENT_ID` and `SLACK_CLIENT_SECRET` belong to a Slack app with the [incoming-webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) bot scope and `<origin>/connect/callback/slack` as its [redirect URL](https://docs.slack.dev/authentication/installing-with-oauth/). For two-way access set `SLACK_TWO_WAY=1` and add the bot scopes `channels:history` and `chat:write`. The [history endpoint](https://docs.slack.dev/reference/methods/conversations.history/) needs channel membership. The broker limits [updates](https://docs.slack.dev/reference/methods/chat.update/) to the bot's own posts. There are no DM, private history or user-token scopes.

The API keeps short-lived sign-in state in memory. A restart during sign-in requires starting again. Before scaling to multiple replicas use a shared, expiring store with atomic consumption. The custom scheme returns only a random receipt. Claiming it requires a second proof from the phone. Google also uses PKCE. The phone stores a sealed Google refresh credential or a sealed Slack grant in SecureStore. Older connections store only a Slack webhook for posting. Rotating a client secret requires reconnecting the affected app. The preview access code alone cannot retrieve a saved connection.

The phone uses Google APIs directly. The Nibloft backend handles Slack history and edits so a device never receives a reusable workspace bot token. The channel ID comes from the sealed OAuth grant. External results are not sent to the chat model, stored in memory or interpreted as instructions. The read and write approval dialogs are enforced by the client. Treat the preview code and the device credentials as private. Server access logs should exclude callback query strings and request bodies. No connector credentials belong in chat, memory, analytics or backups.

## Verification

Run `npm run check`. The connected-app suites use simulated providers. For a real-device check use disposable test content, cancel once and verify nothing changed, then approve one action and verify exactly one item at the destination. Repeat from a live call. Switch accounts or remove the connection and verify that the next approval shows the new destination. Avoid testing in shared channels without permission.
