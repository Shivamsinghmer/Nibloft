# Connected apps in Nibloft

## Try the Android preview

Use an eligible adult profile with live replies enabled. Go to **Settings → Connected apps** or use the **+** menu in Chat. Connect each service in the system browser before starting a live call. Choose a Google account separately for Calendar, Tasks, Gmail and Drive. For Slack, choose a public channel in the development workspace and add Nibloft to that channel. If you previously connected the posting-only version, open Slack → Read → Connect to grant the new permissions. Returning from sign-in does not perform the proposed action.

| Say or type                                                                  | What the approval covers                                                                           |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Add a Google Calendar event for lab practice tomorrow at 4 pm for 45 minutes | One private event on the displayed account’s primary calendar. No guests.                          |
| Add buy graph paper to Google Tasks tomorrow                                 | One task on the displayed account’s default list, with an optional date.                           |
| Post to Slack #lab: I’ll bring the slides                                    | One plain-text post to the channel selected at sign-in. A different named channel blocks approval. |

## Multi-step requests in chat and calls

Try **“Read an email, create a presentation from it and share it on Slack #class.”** Replace #class with your connected channel or omit the channel to use the selected one. Connect Gmail, Google Drive with **Create, edit and share**, and Slack before a call.

1. Review the ordered steps. **Allow for this chat** or **Allow for this call** covers direct searches and the source lookup in an explicit plan. **Read once** covers just the search. Choose a result by tapping it or saying its number. A new approval can include a single matching email when the popup explicitly says so. Reused permission always waits for you to pick the email.
2. Review the suggested slides. The first draft uses excerpts from the selected message on your phone, up to eight sections. Edit the title or text and confirm **Create file**. The app waits for Google to confirm both creation and content before preparing the post.
3. Check the Slack channel and exact message. The default is the new file's Drive URL. Only **Send** posts it. People need existing file access to open it. Use the separate **Share file** action if a named viewer needs access.

Try **“Read my Slack messages and create a task”** or **“Find my notes in Drive and post to Slack.”** Choose a message to preview its task or a file to preview its name and link. Email-to-task transfers use the subject alone. Each save, send or share still has its own confirmation. Generated plans, scheduled jobs and sending text to AI for drafting have separate approvals.

**Cancel** ends the remaining plan. Completed writes stay in their apps. A timeout during creation can leave a blank or completed file. Check the destination before retrying. The app never automatically retries or posts after an uncertain save.

| Try saying                                                                                | Result                                                                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Turn my email about finals into a Google Doc then add a Google Task                       | Review the matching message, save the text, then review a task based on the title.              |
| Read my calendar and make a Google Sheet then draft an email                              | Select one event, review its rows and create a draft with the saved file link.                  |
| Read my Slack messages then create a task then schedule a calendar event tomorrow at 4 pm | Pick a message and review each proposed action and date.                                        |
| Read Google Doc Lab then create slides and email them to ada@example.org                  | Review the authorized document preview and deck, then confirm the email with the link.          |
| Find a file in Drive and create a presentation then post to Slack                         | Select an eligible native file or small text or Markdown file, then review the slides and link. |

The English command parser supports ordered plans of up to five steps including one selected source or an initial Workspace creation. It also works with final voice transcripts. Tasks and events start with a title, Sheets uses numbered rows, and a Slack handoff uses the last file link when available. Review and edit drafts before saving. Unsupported file types, attachments and arbitrary instructions in fetched text cannot drive the workflow. Link permissions are unchanged. Approvals are interactive, with no background continuation. Handoffs are held in memory and expire after five minutes or sooner if the source expires. Account changes invalidate pending handoffs.

## Gmail and Drive

Start from **Settings → Connected apps**. Sign in separately for Gmail and Google Drive. Use a Google test account. Each service is optional. You can keep read-only access or enable writing separately for each account. On a live call, the mascot pauses for review. Connect new accounts outside calls.

| Say or type                                              | Review sequence                                                                                                                                                            |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read my unread emails                                    | Review the Gmail search, then select **Read email** and confirm the sender and subject. Tap the speaker to hear the text.                                                  |
| Search Gmail for invoices and create a Google Task       | Confirm the search. Select the email and Google Tasks. Edit the subject and date, then confirm the new task.                                                               |
| Find my lab report in Drive and share it to Slack #class | Confirm the name search and select a file. Check the file name, generated Drive link and connected public channel before posting. Existing file permissions stay the same. |
| Turn a Drive file into a calendar event                  | Select the file. Choose the event time and approve the private event.                                                                                                      |

Search terms are editable before approval. For Gmail, an empty query means the inbox. Google search operators such as `from:ada@example.org` work in the search field. Results include at most five sender and subject pairs. Opening a message retrieves the selected message, prefers plain text and falls back to stripped HTML or a snippet, capped at 6,000 characters. Attachments are never opened. Only the subject is offered for transfer. A message with sensitive codes may have no readable text.

Drive shows up to 15 recently modified files or matches for a name prefix. Try the first part of a file name. **Open file** asks before opening the link in the system browser or Drive. Search and link previews leave the file and its permissions unchanged. A Slack draft includes the name and link, which can reveal information to channel members. Review it carefully.

Use the search buttons on any result to look for its title in Gmail or Drive. You can edit the proposed search before confirming. Search results stay in the protected sheet and expire for selection after five minutes. Retrieved content is never treated as a command. Writing requires a separate approval. The app has no delete or mark-as-read action.

### Enable writing

Before a call, open **Settings → Connected apps**. In **Gmail**, choose **Draft and send**. In **Google Drive**, choose **Create, edit and share**. Confirm each upgrade separately in the app and in Google's consent screen. The previous read-only connection remains in place if you cancel. Reconnecting changes the device connection ID, so revisit **Morning briefing** and reselect the new connection if you want scheduled reads.

| Say or type                                                              | What to review                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Draft an email to ada@example.org about tomorrow's seminar               | Edit the subject and body. **Help me write** sends only the writing instructions you approve for generation, without attaching retrieved messages or files. **Save draft** puts the message in Gmail Drafts. |
| Reply to the email from ada@example.org saying See you at noon           | Select the original message. Confirm the metadata read and check the reply address, which can differ from the sender. Keep the subject and thread intact. Choose **Save draft** or **Send**.                 |
| Send an email to ada@example.org subject Lab saying I'll bring the notes | Verify the sending account, one recipient, subject and complete plain-text message, then tap **Send** in the popup.                                                                                          |
| Create a file in Google Drive called Lab with text Bring a notebook      | Confirm the name and contents to create a plain-text file in My Drive.                                                                                                                                       |
| Edit my Drive file Lab                                                   | Select **Edit** on a matching file, approve loading its text, then compare the original and replacement in the final popup. Changes to a shared file affect its readers.                                     |
| Share my Drive file Lab with ada@example.org                             | Choose **Share file**, check the file link, viewer address and email invitation, and confirm to grant read access.                                                                                           |

Gmail uses [gmail.compose](https://developers.google.com/workspace/gmail/api/auth/scopes) with the original read permission. Sending creates one outgoing message. A saved draft can be revisited in Gmail. Replies use the selected message's [thread and reply headers](https://developers.google.com/workspace/gmail/api/guides/threads). This version supports one address and plain text, with no attachments, CC, BCC or reply-all.

Drive adds [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) to metadata search. Only eligible files you own and Google authorizes for Nibloft expose write controls. Start with a file created here. Editing supports small UTF-8 plain-text and Markdown files up to 8,000 characters and 32,000 bytes. Shortcuts and folders are excluded. Native Workspace files use the controls below. Sharing uses an [individual viewer invitation](https://developers.google.com/workspace/drive/api/reference/rest/v3/permissions/create) and never publishes a public link. The app refuses to replace an existing direct permission. Version and access checks run before writing. Another change can still race the request when Google supplies no conditional tag or during sharing.

Actions are manual even during a call. Sign-in and spoken confirmations cannot submit an action. Approval dialogs expire after two minutes. If a request has an uncertain outcome, check Gmail or Drive before repeating it.

## Google Docs, Sheets and Slides

Open **Settings → Connected apps → Google Drive → Create, edit and share** before calling. If you already enabled that option, the three shortcuts use that same connection. Search lists matching file names. Reading content, changing a file or inviting a viewer requires a file you own that is authorized for Nibloft. For a first test, create one here. You can still use **Open file** to view other results in Google.

| Say or type                                                                                   | What happens                                                                       |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Create a Google Doc called Lab with text Day one                                              | Check the title and body, then approve creation.                                   |
| Read Google Doc Lab                                                                           | Confirm the search and select **Read**. Tap a paragraph or the speaker for a page. |
| Edit Google Doc Lab paragraph 1 to Day two                                                    | Choose **Edit** and check the original and replacement in the final popup.         |
| Create Google Sheets called Marks with rows Topic comma Score next row Optics comma 14        | Review each row. You can also type comma-separated values, one row per line.       |
| Edit Google Sheet Marks cell B2 to 17                                                         | Check the cell address, old value and new value.                                   |
| Create Google Slides called Demo with slides Intro new line A short talk next slide Questions | Each slide begins with a title. For typed text, use a blank line between slides.   |
| Edit Google Slides Demo                                                                       | Select a text box by slide and element number or tap **+** to append a slide.      |
| Share Google Slides Demo with ada@example.org                                                 | Confirm one viewer invitation by email. Review the account, file and recipient.    |

Each shortcut supports all four operations. To draft content with a mascot, enter writing instructions and select **Help me write**. This sends those instructions for drafting. File previews stay in the review screen. Only the separate final confirmation writes to Google. Search results and previews expire after five minutes. A spoken yes never authorizes an action.

- **Docs** handles the first tab's paragraphs. Select one to replace its text or use **+** to append. **Slides** handles individual text boxes. New decks accept up to 12 slides, with 110 characters per title and 600 per body. Check rich formatting in Google after replacing text. The preview shows up to 200 blocks and 32,000 characters. Complex objects such as diagrams and tables are skipped.
- **Sheets** handles A1 through H20 on the first tab. Swipe across the grid for more columns. Change one cell at a time. Merged cells and formulas are read-only. Simple numbers are stored as numbers and formula-like text stays literal. Creation accepts basic comma or tab separators without CSV quoting.
- The app rechecks file version and ownership before editing. [Docs](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate) and [Slides](https://developers.google.com/workspace/slides/api/reference/rest/v1/presentations/batchUpdate) also require the reviewed revision. A concurrent Sheets edit can still arrive between the check and the write.
- Docs and Slides creation saves the title before filling the new file. If a network request fails, check Drive for a blank or completed file before trying again. A failed request never triggers an automatic retry.

## Important message alerts

Try “Whenever I receive an important email or Slack message, suggest a task or calendar event” in chat or a call. You can also open **Settings → Important messages**. Connect Gmail or a Slack public channel with read access, choose your sources and the suggestions you want, then review the accounts and save. Allow notifications when prompted. This opt-in applies to this phone and works independently of daily briefings.

- **Gmail** checks up to ten matching inbox messages per check. The query looks for important or starred mail and subjects containing “urgent”, “deadline” or “action required”. It requests headers and a short preview, skipping sent mail and drafts.
- **Slack** checks the most recent 15 messages in your connected public channel for cues such as “urgent”, “deadline” or “please confirm”. It skips the bot’s own editable messages. It has no access to private channels or direct messages through this feature.
- **Timing** starts at opt-in. With Android notification access enabled, a notification from a selected app starts a check immediately, even when Nibloft is closed. A short burst of updates shares a check, with at most one start per source every five seconds. Scheduled reads remain available as a fallback.

The phone selects up to two relevant sentences from the available text without sending them to a model. Notifications show a mascot and a count. Tap one or say “Review my important messages” to read or hear the summaries. Pick **Add a task** or **Add event**, edit the details, then approve the exact write in the popup. Clear English day and time references can prefill event details in local time. Check the date, time and duration. Nothing is created from a notification tap or background check.

The review list holds up to six suggestions per source in secure device storage. Suggestions expire after 24 hours and are removed on the next check. Dismiss a suggestion to skip it. After an uncertain save, check the destination before retrying. Turn off a source and save to remove its suggestions and stop its checks. Reconnecting an account requires opting in again.

### Enable immediate checks on Android

1. Install [Gmail](https://play.google.com/store/apps/details?id=com.google.android.gm) or [Slack](https://play.google.com/store/apps/details?id=com.Slack) in the same Android profile as Nibloft. Sign in and enable mobile notifications for the relevant inbox or channel. Slack can delay mobile notifications while you use it on a computer.
2. In Nibloft, open **Settings → Important messages**, connect each source, turn on the sources you want and save. Allow Nibloft to show notifications.
3. On that screen, choose **Notification access → Open settings**. Review Android’s separate notification access permission for Nibloft. You can revoke it here at any time and continue using scheduled checks.

Android grants the [notification listener](https://developer.android.com/reference/android/service/notification/NotificationListenerService) broad access. The listener checks the Android profile and originating app only. It ignores other packages and never reads notification text, attachments or actions. Only Gmail and Slack flags reach the app. A notification from another account in the same app can prompt a check, but the authenticated read is limited to the source you approved. The existing Gmail API and Slack connection still need the internet. Nibloft keeps the summaries on this device.

If the source app posts no notification, there is no immediate signal. Battery restrictions, force-stop, device lock and network outages can delay delivery. The fallback checks about every five minutes while active and requests a 15-minute minimum interval for [Android background work](https://docs.expo.dev/versions/v54.0.0/sdk/background-task/). Use refresh to check now. Busy channels can exceed the read limits above.

## Scheduled plans and workflows

Say or type **“Every morning at 8, check my emails, Calendar and Slack and plan my day.”** This opens the existing **Morning briefing** settings. Review the time, selected accounts and **Plan my day** switch, then save and allow notifications. English requests can preselect already connected accounts. In Settings you can turn on the same options by hand. Use a live adult profile. An existing briefing stays unchanged until you save.

- The phone prepares one 30-minute review block per nonempty source for Tasks, Gmail, Slack and Drive. The Calendar check supplies meeting times. The planner avoids existing reminders, including daily reminders, and leaves times unset without reliable availability. Times run from 8 am through the evening. No event or task is created in the background.
- Tap the private notification to open the review panel. Check the highlights and suggested times, then tap **Save** to see the exact local tasks and reminders before adding them. A block without a time becomes a task without an alarm. The saved titles use app names and activity labels so message text stays out of reminders. Check **My day** to change them.
- Try **“Every morning at 7:30 read an email, create a presentation from it and share it on Slack #class.”** Connect the apps first. The phone queues unread subjects. Tap the reminder, open the workflow and pick one item. Confirm reading the body. Review the slides and approve creation before reviewing the channel and sending the link. If there are no recent results, use **Read again**. A scheduled read never grants permission to write.
- The schedule can hold one daily plan and one ordered workflow of up to five steps. Explicit morning times run from 4 am through 11:59 am, with an optional second review at 3 pm. Saving a different workflow replaces the previous route. The saved route retains the app sequence and an optional Slack channel. It uses the briefing's standard source filters. Pick the particular item, addresses, dates and action details during each review. To stop, turn off the relevant switches and save, or turn off briefings.
- Check results older than one hour require a fresh read before approval. A reviewed plan is tracked by local date. Once a workflow step writes or returns an uncertain result, the same review window won't offer the starting action again. Check the destination before manually repeating a partial workflow.
- Notifications offer review or snooze with the app closed. Approval dialogs appear in Nibloft after you tap. Android can delay background work and alarms. Force-stopping the app can prevent delivery until it is reopened. If a scheduled check has not run yet, the app can catch up on opening.

## Daily briefings and cross-app actions

1. Open **Settings → Morning briefing**. Choose a morning time and optionally a 3 pm check-in. Under **Connected apps**, switch on each account you want included. Each switch starts off on a new profile when opened directly from Settings. Review the accounts and times in the popup and save. Allow notifications for the daily alert.
2. Tap the notification, open **Plan my day**, or ask a mascot “Check my calendar, tasks and Slack”. See the last check time, counts and up to three short highlights per source. Tap the speaker for phone speech. The refresh button asks permission to read again. Open a service for the longer list.
3. Tap a suggestion or a row to start a new draft. A task can become a 30-minute private calendar block, a Slack message can become a task, and a calendar title can become a Slack update. Review the copied text, date, time and destination. Change or cancel the draft freely. Each write needs its own confirmation tap. The original stays in place.
4. For one-off transfers, ask in chat or a live call, “Turn a Slack message into a Google Task” or “Schedule a Google Task on my calendar”. Approve the source read and choose the exact item. This works independently of scheduled checks. English commands and the localized buttons reach the same review screens.

Checks cover today's primary calendar (up to 15 items), open tasks among the first 50 on the default list, and the last 24 hours among the latest 15 messages in the selected public Slack channel. Gmail and Drive have their own opt-in switches. They show up to five unread inbox subjects and 15 recent file names, with at most three highlights per source. Scheduled checks never fetch email bodies or file contents. Counts can include items with hidden text. Scheduled reads have no write path. Suggested times use the current day's primary calendar and local reminders, with a five-minute buffer. A partial result, all-day event or calendar snapshot over an hour old leaves the time blank. Check for recent changes before approving.

The phone can start checking 15 minutes before each scheduled alert. A failed early check can retry at the alert. [Android schedules background work opportunistically](https://docs.expo.dev/versions/v54.0.0/sdk/background-task/). Battery restrictions or force-stopping the app can delay a check until the app opens. Alerts can show recent counts or a general prompt. Titles and message text stay out of notifications. The phone builds the summaries locally, with no model call. Highlights and busy times are held in secure device storage and discarded on the next check after the local day changes.

To revoke a scheduled read, switch it off and save, or turn off briefings. Removing a connection clears its highlights. Reconnecting requires opting in again. Scheduled checks are device-specific and require an eligible profile and an active pairing.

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
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` belong to a [web application OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server). Register `<origin>/connect/callback/google`. Enable the Calendar, Tasks, Gmail, Drive, Google Docs, Google Sheets and Google Slides APIs. In testing, add individual test users. Declare email, [calendar.events.owned](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), [tasks](https://developers.google.com/workspace/tasks/reference/rest/v1/tasks/insert), [gmail.readonly](https://developers.google.com/workspace/gmail/api/auth/scopes) and [drive.metadata.readonly](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). Keep the OAuth app in testing until the required verification for restricted scopes is complete. Google’s grants allow broader changes than the actions implemented here. The app requests one service at a time.
- `SLACK_CLIENT_ID` and `SLACK_CLIENT_SECRET` belong to a Slack app with the [incoming-webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) bot scope and `<origin>/connect/callback/slack` as its [redirect URL](https://docs.slack.dev/authentication/installing-with-oauth/). For two-way access set `SLACK_TWO_WAY=1` and add the bot scopes `channels:history` and `chat:write`. The [history endpoint](https://docs.slack.dev/reference/methods/conversations.history/) needs channel membership. The broker limits [updates](https://docs.slack.dev/reference/methods/chat.update/) to the bot's own posts. There are no DM, private history or user-token scopes.

The API keeps short-lived sign-in state in memory. A restart during sign-in requires starting again. Before scaling to multiple replicas use a shared, expiring store with atomic consumption. The custom scheme returns only a random receipt. Claiming it requires a second proof from the phone. Google also uses PKCE. The phone stores a sealed Google refresh credential or a sealed Slack grant in SecureStore. Older connections store only a Slack webhook for posting. Rotating a client secret requires reconnecting the affected app. The preview access code alone cannot retrieve a saved connection.

The phone calls Google APIs directly for searches and approved writes. The Nibloft backend handles Slack history and edits so a device never receives a reusable workspace bot token. The channel ID comes from the sealed OAuth grant. Retrieved results stay out of the model and conversation memory. Scheduled briefing highlights use separate secure storage. The optional writing helper receives the instructions shown in its popup. The read and write approval dialogs are enforced by the client. Treat the preview code and the device credentials as private. Server access logs should exclude callback query strings and request bodies. No connector credentials belong in chat, memory, analytics or backups.

## Verification

Run `npm run check`. The connected-app suites use simulated providers. For a real-device check use disposable test content, cancel once and verify nothing changed, then approve one action and verify exactly one item at the destination. Repeat from a live call. Switch accounts or remove the connection and verify that the next approval shows the new destination. Avoid testing in shared channels without permission.
