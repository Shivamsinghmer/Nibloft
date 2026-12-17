# Nibloft preview security

## Reporting a problem

Use GitHub private vulnerability reporting if available, or contact the maintainer privately. Include the app version, platform, expected behavior, and a reproduction using fictional data. Keep private keys, access codes, audio and student conversations out of reports and public issues.

## Student privacy and controls

- Fresh onboarding starts with device storage. The storage controls in **Settings → Memory & privacy** chooses a separate destination for chat and call notes. Switching storage does not transfer or delete existing notes, or change what a live provider receives. To remove notes in a previous location, switch back and delete them there.
- On eligible college and higher profiles, new cloud notebooks save selected short notes automatically. **Chat → + → My memory book** has separate switches for chat and call notes. Sign out to stop cloud sync. Sign-out clears the stored credential on that phone. Signing out while offline cannot revoke the remote session immediately.
- A sync key grants access to the account on another device. Keep it in a password manager. **Show key** requests device authentication, and the memory and access screens request OS capture protection. The device owner and anyone who knows its unlock code may still have access. On devices without a screen lock, set one before trying to reveal a key.
- Database access requires a valid user session. PostgreSQL checks ownership and session membership for reading, writing and deleting notes. Account limits are 40 embedding requests and 30 insert attempts per minute, with up to 2,000 stored notes per account. The app shows sync errors and keeps only a small local queue. Delete older notes if the account fills.
- The database stores text and embeddings readable by administrators. Notes are not end-to-end encrypted. General preferences, planner tasks and handwritten notes still use local AsyncStorage. Android app backup is disabled. Keep sensitive details off shared devices. Check the OS lock-screen setting for notification previews.
- Sharing a note with live chat and resuming a specific call require separate user choices. The current hosted live call sends detected speech through the Nibloft API to a speech provider before the app receives a final transcript. Provider retention rules apply. A transcript filter can stop further playback or actions but cannot retract audio already sent or heard.
- Education stage and the live-chat adult confirmation are self-reported. Recognized underage disclosures disable live features and cloud memory for the current session. This is not verified age assurance. Short safety filters miss some paraphrases and languages and may block benign content. This preview is unsuitable for unsupervised sensitive use.

## Operational checks

Use Node 24 and run `npm ci`, `npm ci --prefix server`, `npm audit`, `npm audit --prefix server`, `npm run check`, and `npm run bundle`. The CI workflow checks both lockfiles and fails on high or critical advisories. The install script adapts pinned Expo and Metro build tooling to updated dependency APIs. Recheck those adapters and a fresh Android prebuild when upgrading. The Android audio bridge in [the native audio plugin](plugins/sarvam-audio) contains the MIT-licensed native portions of the voice SDK 0.0.42 with Nibloft's playback counters. Review upstream security changes separately.

Apply the ordered database migrations before deploying the memory function. The function authenticates against Supabase Auth before running inference. Preserve the restricted private schema and [row-level security policies](https://supabase.com/docs/guides/database/postgres/row-level-security). Access checks include the [session ID](https://supabase.com/docs/guides/auth/sessions) so a completed server-side sign-out takes effect before a token expires. Never use a service-role key in the mobile app.

## Before wider distribution

The Railway preview still uses a shared access code with per-process limits. Move to per-user entitlements, centralized quotas and monitoring before public service access. Add verified age and guardian flows appropriate for intended audiences, review international data handling and retention, and test safety behavior with native speakers. Commission an independent assessment before treating this as production-ready. Dependency and source scans do not establish that all vulnerabilities or secrets have been found.
