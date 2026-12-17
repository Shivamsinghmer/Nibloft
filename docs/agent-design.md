# How Nibloft helps with a goal

Imagine a student saying “I’m nervous about tomorrow’s presentation.” Start by listening. If they choose **Plan my day** and ask for a practice session, offer an editable set of steps. With permission, prepare a first draft of their opening, likely questions and a rehearsal checklist. Leave the student in charge of deciding when they have practised.

## Approvals inside Chat

The **+** menu and recognized requests share one set of native sheets. Each plan stays in the conversation as a tappable card. Closing the sheet leaves the original proposal available for review. Approving saves the reviewed steps, and cancelling retires the proposal. A task edit looks up the local task by ID. A missing or ambiguous name opens the planner for manual selection. Switching profiles, erasing a conversation and enabling online chat retain separate confirmation flows.

The [Tool Call Card](https://www.affectui.com/components/tool-call-card) informed the compact status row. The public [Approval Card](https://www.affectui.com/components/approval-card), [Permission Request](https://www.affectui.com/components/permission-request) and [Agent Plan](https://www.affectui.com/components/agent-plan) previews informed the decision and review flows. These are custom React Native controls. There is no web registry, Pro source or MCP dependency in the app.

## Follow up on a task

After saving a single task in My day, try “Move it to six PM” in chat or a call. “Push it back by ten minutes” shifts the existing time. “Move it to six” leaves the time open for clarification. Confirm the proposed time in the review. “Mark it done” completes the task after review. “Cancel that reminder” removes the Nibloft alert and keeps the task. If an alarm or timer already reached Android Clock, cancel the old one in Clock too.

An implicit reference uses the last saved single task or time change for up to ten minutes. Recurring tasks and multi-step plans need an explicit selection. You can also say “Move the task Read chapter one to seven PM” for a unique open task. The review checks the task ID, name, due time and alert before applying a change. Follow-ups target local tasks in My day. Connected apps keep their own approval flows.

## Pick up a conversation

In **My memory book**, enable **Suggest follow-ups on Home**. Save “I have a guitar recital tomorrow” in a chat or call. Add “Prepare guitar recital” to My day with a reminder for tomorrow. Home and the morning briefing can show the task with an invitation to revisit the saved conversation. Tap it to review the note and change the reminder or mark the task done. Dismissing the suggestion hides check-ins for the rest of the local day.

The device compares words in visible notes from the last seven days with tasks saved under the same memory profile. It prioritizes the nearest deadline within the next 48 hours, includes items overdue by up to 24 hours and can also suggest an unscheduled task. It skips ambiguous matches and completed tasks. The local task stores a digest of the profile key. Tasks from earlier versions lack that identifier and remain available in My day. Matching requires no new network request. Chat can also answer a short “What next?” after recalling one note. Voice excerpts still need explicit sharing before use in live replies.

## Follow up across connected apps

In an eligible live session, approve a lookup in Chat or a call. **Next · Chat** or **Next · Voice** selects one result. The numbered Next button keeps the filtered list in its displayed order. Use “the second one” to choose a specific result. When several are possible, the mascot asks which one. During a call, you can also speak the follow-up when the results appear.

| Previous step                    | Follow-up to try                                                                           | Approval                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Select a Gmail message           | “Draft a reply saying I can help.”                                                         | Check the thread and recipient, then review the draft.                                       |
| Save a Gmail draft               | “Send it.”                                                                                 | Review the recipient, subject and body. A change to the draft in Gmail invalidates the send. |
| Select an email                  | “Turn it into a presentation and share it on Slack.”                                       | Review reading the body, creating the deck and posting the link separately.                  |
| Select a personal Calendar event | “Move it to tomorrow at six PM.”                                                           | Check the original event and the proposed time.                                              |
| Select a Google task             | “Mark it done.”                                                                            | Review the change to the existing task.                                                      |
| Select a Slack post              | “Turn it into a task.”                                                                     | Review the proposed Google task. Only eligible posts from Nibloft can be edited.             |
| Select or create a file          | “Change paragraph 2 to Welcome”, “Set cell B4 to 18” or “Change slide 2 title to Results.” | Read the file version, then review the selected change.                                      |
| Select a Drive file              | “Share it with alex@example.org” or “Post it on Slack.”                                    | An invitation grants viewer access. Posting a link preserves existing permissions.           |

These English shortcuts use a temporary in-memory reference. It lasts up to five minutes and clears on a topic or profile change. A shared link can refer to two things. “Edit the message to say …” targets the Slack post. “Share the document with …” targets the linked file. A saved mail draft keeps the reviewed content in memory for the send preview. The conversation card holds service names and status only. Follow-up matching never submits provider results to the model or memory book. Actions reuse account checks, version checks where available and review dialogs. A tap on an explicit approval is always required for writes.

## Try the Android preview

1. With a college or higher profile, open **Chat**. Try “Remind me to stretch every day at 8 am” or “Show my tasks”. These English examples work locally. For a local list, tap **Plan my day** and separate short tasks with semicolons.
2. To have your companion break a goal down, enable live chat with an eligible adult profile, select a supported language and use **Plan my day**. Try “Help me prepare for my first job interview”. Review up to six steps, adjust titles, remove steps or change alerts. Choose **Add to My day** to save. Dismissing the proposal leaves the planner untouched.
3. For the saved group, **Prepare drafts** asks permission to send the outstanding titles to the AI provider. The app requests one short draft or checklist at a time. Each request can include earlier titles and generated results from the same run. Tap **Stop** or background the app to pause. Start again to prepare remaining work. Completed drafts appear in **Your notes**. Check off the actual tasks yourself.
4. Review the local date and time before approving a reminder. The operating system delivers scheduled notifications with permission. Daily alerts repeat until the task is checked off or deleted. The trash button on the group removes the whole plan and its drafts after confirmation.

The app stores saved tasks and drafts in unencrypted local storage across profiles. Avoid sensitive details on a shared phone. The planner, private notes and device calendar are never automatically attached to a model request. Typed chat and reviewed microphone transcripts can request actions. Android voice calls use the same review flow. Only caller turns can propose actions. Partial transcripts, recent duplicates, mascot replies and spoken confirmations are ignored. The active call is mounted independently of the review sheet, which mutes outbound speech and can be closed without approving anything. Local action cards are excluded from provider chat history. Complex plan requests use the existing validated proposal endpoint with empty history and, only in a resumed call, the user-selected note. A fresh call uses direct agent responses. Resumed calls use the selected exchange as quoted background for text responses and voice synthesis. The text response path cannot trigger tool execution. See [call continuity](../README.md#continue-a-voice-call). See the project README for supported account connections and background checks.

## Interaction decisions

I grouped the 103 listings in [Affect UI’s agent catalog](https://www.affectui.com/category/agents) by their main purpose on a phone. Positions count from the first listing in the December 2026 review. These are design references. The Expo components are implemented locally.

| Theme                                        | Listings | Catalog positions                                                                                  | Design decision                                                                                                        |
| -------------------------------------------- | -------: | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Plans, checkpoints and comparing progress    |        9 | 2, 4, 24, 26, 27, 36, 51, 77, 88                                                                   | Show editable steps and the next open task. Keep saved results when drafting stops.                                    |
| Permission and review                        |       15 | 14, 31, 37, 38, 39, 42, 52, 55, 60, 65, 68, 75, 84, 98, 100                                        | Require approval for a plan and a separate decision before sharing titles for drafting. Offer correction or dismissal. |
| Activity, scheduled work and voice           |       13 | 1, 18, 21, 25, 34, 40, 83, 87, 89, 90, 91, 99, 103                                                 | Keep the companion, progress, stop button and next task in view. Use local reminders.                                  |
| Context and provenance                       |       12 | 9, 41, 43, 47, 48, 49, 63, 71, 72, 78, 80, 93                                                      | Keep notes and task results on device. Don’t pull private notes into chat.                                             |
| Collaboration, routing and multiple attempts |       26 | 3, 5, 6, 7, 8, 11, 12, 13, 16, 19, 20, 22, 23, 28, 35, 44, 46, 58, 62, 66, 67, 69, 73, 74, 85, 101 | Keep one selected companion. Defer parallel agents and handoffs until a real task needs them.                          |
| Workflows, reasoning and research            |       13 | 29, 30, 53, 54, 56, 57, 61, 64, 76, 81, 82, 86, 92                                                 | Limit execution to known app actions and a sequential drafting loop. No autonomous research or arbitrary workflows.    |
| Diagnostics, security, usage and cost        |       15 | 10, 15, 17, 32, 33, 45, 50, 59, 70, 79, 94, 95, 96, 97, 102                                        | Keep operational monitoring outside the student interface.                                                             |

[ChatGPT dots](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/) informed the visible activity and results. [Grok Bot routines](https://docs.grok.com/grok-bot/routine-triggers) informed explicit schedules. [Muse](https://about.fb.com/news/2026/11/muse-is-rolling-out-to-more-people-around-the-world-muse-does-the-work-you-stay-in-control/) informed the approval step. A future background worker would need its own permissions, durable job state and a way to revoke access.

## Character performance

Tap Zippy for a wave, Folio for a peek and Inky for a spin. Drag to turn them. Conversation cues select a listening, concerned, happy, curious or tired expression using local text and emoji rules. A listening request takes priority. Expressions can misread ambiguous messages.

For recordings and synthesized speech, 25 ms windows of sound control mouth opening and shape. Android calls follow the native playback position. Interruptions clear the performance. System speech uses an approximation based on words. Rebuild the native client after changing the playback plugin. To regenerate the models or bundled speech cues, run `npm run models` or `npm run voice-cues` with FFmpeg available.
