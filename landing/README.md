# Nibloft website and waitlist

[Nibloft's public website](https://nibloft.shivammer.me) introduces the app, compares preview plans and collects waitlist signups. It uses Lenis for desktop wheel input, Motion for transitions, the shared WebGL renderer for the companions and Supabase Postgres for signups. Public voice playback needs no AI credentials or phone connection.

The Free crew shows Zippy, Folio and Inky. The Pro section displays Lumi and Dash side by side on desktop and mobile. Drag either character to rotate, tap for one of five voiced scenes, or select **Hear Lumi** or **Hear Dash**. Playing one voice stops the other. Each companion has a prerecorded English introduction and timed mouth movements. [Updating the introductions](../docs/studio-voices.md#updating-the-introductions) explains the shared audio files and checks. The [price preview](../src/data/preview-prices.json) changes by region. Joining the waitlist does not buy Pro or grant an invitation.

## Run the built bundle

Use Node 24 or later. Supply the server settings listed below. From the extracted folder run `node server.mjs` and open [the site](http://127.0.0.1:4173). Keep the server modules and the built `dist` folder together. No dependency installation is needed for the built bundle.

## Develop from the Nibloft repository

In the `landing` directory run the following.

```sh
npm ci
npm run dev
```

The source build imports models and voice clips from `../assets`, and the renderer and articulation code from `../src`. Run `npm test` to check registration, mail delivery, search metadata, mascots and films and `npm run build` followed by `npm start` for the production server. The dev server and production server both implement `POST /api/waitlist`. Serving the built folder alone will disable registration.

## Search and student resources

Three [student tools](https://nibloft.shivammer.me/#student-tools), an app guide and three watch pages are generated at build time. See [Search, discovery and waitlist reporting](../docs/search.md) for the research, Search Console property, tests, conversion report and maintenance checklist. The interactive forms run locally in the browser.

## Checking the media

From `landing/`, run `npm test`, `npm run build` and then `npm run build:mascots`. The second build creates the [standalone web component](src/mascots/README.md) in `dist/mascots/`. Run `npm start` and open the local site. Check a narrow phone layout and a desktop layout.

1. Tap each of the five companions six times, letting each action finish. Compare the first five with the [scene sheet](../docs/home-reactions.png). The sixth should repeat the first. Switch languages and repeat. A fast second tap should cut off the old line. With sounds off, check that the text still appears.
2. Check that a drag rotates the model and that **Hear** plays the introduction. Pause animation and try a tap again. The line should still be available. The [tap player](src/reactions.js) shares assets with the app. It does not require a voice API key.
3. Open [Campus stories](http://127.0.0.1:4173/#stories). Play Internals with Inky, Placements with Folio and College day with Zippy. Each film runs for 1 minute 48 seconds in a 4:5 frame. Enable English captions, seek to the middle, close the player and check that audio stops. Then use **Watch film** to check the original landscape reveal.

Each [campus film](public/campus) has a matching MP4, JPG poster and WebVTT caption file. Keep the same base name across all three files and the card's `data-film` value in [index.html](index.html). The [shared player](src/films.js) loads the chosen source only when opened. The original reveal uses `/film.mp4` and `/film.vtt`. Update the visible runtime and accessible label when replacing a film.

## Vercel deployment

Production runs at [nibloft.shivammer.me](https://nibloft.shivammer.me). The Vercel project builds `landing/` from the main branch of Shivamsinghmer/Nibloft. Keep access to files outside the root directory enabled for shared 3D models, audio, animations and renderer code. A clean deployment uses Node 24, `npm ci`, `npm run build` and the `dist` output. Only the production environment has live signup credentials.

The Vercel project holds the sensitive production variables `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `MAIL_FROM` and a randomly generated `CRON_SECRET`. Never use Vite client variables for these.

The signup function saves the address before returning success. It processes queued emails in the background and retries a transient error after 31 seconds. Later signups and a protected daily cron at 08:00 UTC also check for outstanding messages. During prolonged outages or low traffic, check for rows marked `needs_review` after the 23-hour retry window. The IP rate limit is per running function instance.

## Standalone Node hosting

- Run one Node instance with `node server.mjs`. Set `HOST=0.0.0.0` for a container behind an HTTPS proxy. The default host is loopback and the default `PORT` is 4173.
- Use `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the server environment or an ignored `landing/.env`. For a fresh project, apply `20261215000300_waitlist.sql` once using the Supabase SQL Editor. The Nibloft project already has this schema. Keep the key on the server.
- For isolated browser tests only, set `WAITLIST_DB=:memory:` to skip both external services. This mode discards all registrations on shutdown.
- Set `TRUST_PROXY=1` only when direct access is blocked and the proxy supplies a trustworthy final client IP in `X-Forwarded-For`. The limit is 15 attempts per minute per IP.
- The server saves one normalized email and UTC signup timestamp per address. It returns the same response for repeat signups. Only new registrations queue a welcome message. There is no public subscriber list. In Supabase Table Editor, open `public.waitlist` to see position, normalized email, signup time, form, referral source, welcome status and Resend ID. A short source label comes from a valid `utm_source` or a recognised search or answer service. The signup request omits the full referring URL.
- Before public launch, confirm the parental signup wording, rights to the supplied media and a way for subscribers to request removal. Set up the launch mailing separately.

## Interaction notes

The preview, FAQ, loft copy and footer use scroll-linked React Motion divs. Each follows its own position in the viewport. Focusing an action reveals it immediately. Reduced motion and the pause control keep every block fully visible.

Tap any 3D companion in the meadow, chapters, Pro section or loft. Each companion cycles through five [Home scenes](../docs/home-reactions.png). The EN / हिन्दी control selects one of two local recordings for each scene. The tap sound switch also mutes reactions. With animation paused, the caption and voice still work. The Hear buttons play the original English introductions. Drag horizontally or use the arrow keys to turn the model. Scroll, use the chapter controls or open `/#crew` for individual introductions. Open [the interactive preview](https://nibloft.shivammer.me/#peek), choose Inky for presentation practice, Folio for a writing session or Zippy for a game, then select a time and approve a sample reminder. This simulation runs in the browser. It never creates a calendar event or schedules a notification. The FAQ uses an accordion and the footer links back to each section. The [Campus stories](https://nibloft.shivammer.me/#stories) section includes Internals, Placements and College Day. The new 4:5 films and the original 16:9 reveal share one player. The browser loads a video only after selection. All four have English captions.

Motion staggers the header, headline, form, companions and scroll cue as the meadow appears. A wheel, tap or key skips the sequence. Deep links and reduced motion bypass it. Touch scrolling stays native.

The animation toggle respects the operating system's reduced-motion setting. WebP portraits substitute for 3D models when WebGL is unavailable. Character assets are shared with Nibloft, and the voice timing data in `public/cues.json` matches the included clips. The companion tabs, FAQ answers and signup check use transitions.dev animations. Package and font licenses are in `licenses.txt` in the compiled site.

## Email delivery

Set `RESEND_API_KEY` and `MAIL_FROM` (or `RESEND_FROM`) on the server and restart. The sender must use a verified domain. In this repository the server can also read these two settings from `landing/.env` or `../server/.env`. Keep credentials private. The downloadable bundle includes only an example configuration.

Both forms save the new address and queue its welcome in one Postgres transaction. Repeat signups get the same response and no extra email. A worker sends a plain-text signup confirmation without images, links or attachments. Gmail chooses the inbox category for each recipient. If credentials are missing, new registrations remain queued until configured. In-memory test servers skip real delivery. Existing subscribers are never enrolled retroactively.

The queue retries transient failures with a stable [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) for up to 23 hours. Check unresolved entries privately with `SELECT count(*) FROM public.waitlist WHERE accepted_at IS NULL AND next_attempt IS NULL`. Provider acceptance is recorded separately from inbox delivery. Check the Resend dashboard for delivery and bounce events.

## Sound effects

The landing page uses the Soft and Playful packs from `@web-kits/audio`. Clicks and taps on empty space play a soft tap. Controls can play their own sounds instead. The meadow and footer controls share one browser preference for effects. Voice samples and the reveal film have independent controls. Regenerate the sounds from the landing directory with `npx @web-kits/audio add --patch soft -y` and `npx @web-kits/audio add --patch playful -y`.

## Mascot scenes

The site lazy-loads the light canvas build of lottie-web and the art for each scene. The three character introductions keep the app's voice and 3D controls. Each illustration can also be replayed from its chapter. The task preview, FAQ, signup and footer respond to visitor actions.

The choreography in `src/scene-art.js` adds new vector layers to the app's character animations and the Nibloft campus ride. From this folder, run `node tools/export-scenes.mjs` for twelve standalone transparent JSON files in `.data/animations`. Each runs for four seconds at 30 fps. An optional folder path selects a different output directory.
