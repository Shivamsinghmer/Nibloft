# Studio voices and live call testing

[App overview](../README.md) · [Architecture](architecture.md) · [Server setup](../server/README.md#studio-voices) · [Voice allowance](revenuecat.md#meter-enforcement)

## Choose how to listen

| Where                                   | What you hear                                                                                       | What it uses                                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [Website](https://nibloft.shivammer.me) | Five English introductions and 25 tap reactions in English and Hindi, with matching mouth movements | Downloads a WAV file. No microphone, account or voice minutes.                                                                           |
| App introduction                        | The English recording bundled with that app build, or a local clip for other scenes                 | No live synthesis. A website update cannot replace a file inside an installed APK.                                                       |
| Home reactions                          | Five scenes per companion with a matching line and mouth animation                                  | English and Hindi recordings are bundled. Other languages use available device speech. No live synthesis or voice minutes.               |
| Chat                                    | An automatic spoken reply when sound is on, or a reply you choose to read aloud                     | Device speech or generated audio. Studio playback can spend voice time in addition to a chat credit.                                     |
| Android call                            | An interactive, interruptible conversation                                                          | Microphone permission, call consent, a connection and remaining voice time. A call lasts up to three minutes or the remaining allowance. |

For an invited adult, select a college, postgraduate or doctoral profile, sign in with Google and enable live replies. Go to **Settings → Preferences**, enable **Voice** for automatic playback and review **Studio voices**. Switch Studio voices off there to return to the default route. Call consent and the phone's microphone permission are separate.

With Studio voices on, Fish Audio receives the text of eligible mascot replies for speech synthesis. A reply may include personal details. This step does not send the original microphone recording, a separate copy of the prompt, the memory book or the student's account details. Speech recognition and reply generation have their own processing steps. Choosing device storage for notes does not make a live call offline.

## Home reaction audio

Each Home tap starts a three-second scene. The app times the line to the action and drives the mouth from the recording. Muting stops scheduled lines and current playback. The speaker in the bubble replays the current line on demand. If a local speech engine is unavailable for another language, the bubble still displays the line.

The recordings live under `assets/voice/home`. Run `node scripts/reaction-voices.mjs` to rebuild the playback index and mouth cues from those files. The optional `--record` mode uses paid synthesis for missing clips only and needs the server environment. Never include API keys in the app bundle.

### Trying the same lines on the website

Open [the crew](https://nibloft.shivammer.me/#crew) and tap a companion. The language switch changes the tap lines and remembers the selection in that browser when storage is available. The **Hear** buttons always play English introductions. Turning off tap sounds silences the reactions. Changing languages or leaving the tab stops the active scene.

The [web player](../landing/src/reactions.js) reads the WAV files directly from the shared assets during the site build. Publish a new website build to replace those files online. Rebuild the native app separately to ship the updated recordings and timing. Use the [media checklist](../landing/README.md#checking-the-media) to compare the two.

## The five performances

| Companion | Direction                                                          | Access       |
| --------- | ------------------------------------------------------------------ | ------------ |
| Zippy     | A bright spark with a quick pitch lift and room between words      | Free and Pro |
| Folio     | A theatrical storyteller with rounded vowels and a downward accent | Free and Pro |
| Inky      | A gentle moon spirit with gradual changes in pitch                 | Free and Pro |
| Lumi      | An airy, curious voice with a light upward lilt                    | Pro          |
| Dash      | A punchy, boyish dragon with a slightly lower starting pitch       | Pro          |

Lumi shares Inky's base profile slot and Dash shares Zippy's. The app sends a separate companion selection so the server can check Pro and pick the correct private voice. The default or fallback route may sound different. The app has 26 language choices. Live calls are available in English and Hindi.

## How a reply becomes speech

1. [Voice selection](../src/services/api.ts) supplies the profile, Studio preference and optional Pro companion. The server validates the session and usage allowance. [Studio routing](../server/studio.cjs) checks the stage, language, selected companion and reply. Swahili currently skips Studio synthesis.
2. [Spoken text](../src/services/spokenText.ts) handles headings such as “STEP 1”. The server strips user-supplied tag delimiters and adds a short acting cue from [the cast settings](../server/cartoon.cjs) when it fits. This affects speech only. The app displays the original reply.
3. The provider returns mono audio at 24 kHz. One filter follows syllable energy throughout the reply. Its position and any split sample carry across packets. The filter finishes once, after the last packet, so an uneven network boundary does not restart the sound.
4. [Chat playback](../src/hooks/useSpeech.ts) prepares a complete audio file. [Live playback](../src/services/call.ts) can start from small blocks while more audio arrives. [The decoder](../src/services/callStream.ts) converts the live stream to 16 kHz. Both paths skip the phone's extra pitch change when the server marks the audio as Studio.
5. If Studio is unavailable before the first audio block, the existing speech path can take over. An interrupted stream should stop without replaying a sentence the student already heard. The timing log alone cannot identify the voice provider used for a particular turn.

For deployment, configure the server key, the five voice IDs and the feature flag in the [API instructions](../server/README.md#studio-voices). Keep secrets and private IDs out of the app and site. Change the server flag to disable dynamic Studio synthesis. This leaves the bundled and website audio unchanged.

## Motorola test results

The December 19, 2026 check used Nibloft Test **1.55.0 (82)** on a Motorola Edge 70 Fusion. The tester enabled Studio voices and used one simulated monthly Pro upgrade for Lumi and Dash. No money changed hands. Zippy was restored afterward.

**Initial pass, before the cartoon adjustment.** Chat delay is the approximate time from Send to Android starting playback. Call delay is the app's estimate from the end of speech to the first played reply. Neither is a microphone measurement of sound arriving at the listener's ear.

| Companion | Chat start | Call reply starts, in order |
| --------- | ---------- | --------------------------- |
| Zippy     | 5.9 s      | 1.19 s, 0.68 s, 1.50 s      |
| Folio     | 4.3 s      | 3.31 s, 0.92 s              |
| Inky      | 5.7 s      | 4.11 s                      |
| Lumi      | 6.1 s      | 1.99 s, 0.74 s, 1.73 s      |
| Dash      | 4.2 s      | 1.84 s, 0.80 s, 1.42 s      |

The tester reported clear playback for all five in both modes. Folio's first call ended before any audio played. The table includes the successful retry. The tester replayed Lumi's chat manually. Android reported no chat buffer underruns in the initial playback checks. The call playback loop reported zero rebuffer events, but the low-queue threshold was disabled. These observations cannot rule out occasional audible glitches.

**Follow-up.** Zippy's chat started in about 3.6 seconds. The follow-up call recorded 1.23, 1.05 and 2.27 seconds. The final pacing update lengthened Zippy's introduction from 3.61 to 3.88 seconds. The call overlapped deployment, so it cannot confirm the final speed. The five published recordings matched the local files. Simulated streams exercised the five audio paths with uneven packets. A full five-voice phone retest after tuning is still pending. **Consistent sub-second responses remain an open goal.**

## Repeat the phone check

1. Use a disposable test conversation. Record the build, network, language, profile, remaining voice time and output device. Switching companions can clear the active chat. Only simulate purchases in **Nibloft Test**.
2. Use the same short question for each chat. Measure from Send to playback, including the wait for text and synthesis. Note retries and manual replays separately.
3. In **Chat → Call**, tap **Call**, wait for **Listening** and ask a short question. Repeat with a brief mid-sentence pause. Try speaking over a longer answer. Check that mute stops microphone forwarding while playback continues. End the call.
4. Record silence, interruptions, pronunciation, changes of voice and delays separately. Keep unanswered turns in the test notes even if they produce no timing event. Avoid recording audio, transcripts or student details.
5. Repeat on another network before drawing conclusions. Check the remaining balances and restore the original companion.

For a recent sample on one authorized Android device, run this from the repository root. USB debugging is only needed for diagnostics.

```sh
adb logcat -d -t 500 -s NibloftTiming:D '*:S' | npm run --silent call:timing
```

The [timing script](../scripts/call-timing.mjs) reads event names and milliseconds. It reports counts, medians, the 95th percentile and how many measured replies started under one second. A recent log window can include earlier calls or miss an event. Isolate each run before comparing mascots. A run with no measured reply exits with a failure status.

- **recognition** measures the wait for recognized words.
- **socket** or **http** measures when streamed audio first reached the phone.
- **reply** estimates when playback reached speech. Use this value for the call goal.
- **interrupt**, **failed**, **empty** and **superseded** help explain interrupted or missing replies.

The first three measurements share a starting point. Adding them would count some of the same time twice.

## Updating the introductions

Keep the unprocessed masters separately. Start from a clean recording each time to avoid stacking earlier effects. Use the [cast scripts](../server/voice-cast.json) for the words and check them against the recording.

1. Save each finished mono, 16-bit, 24 kHz WAV as `landing/public/<name>-hello.wav` using the lowercase companion name.
2. Pass its decoded samples and sample rate to [analyzeVoice](../src/services/articulation.ts). Store the base64-encoded cue bytes with the matching text in [duo-voice.json](../landing/src/duo-voice.json). The root `voice-cues` script handles the separate MP3 library.
3. Update the audio URL version in [crew.js](../landing/src/crew.js) or [duo.js](../landing/src/duo.js) for the clips that changed. Play each clip, stop it, switch companions and check the mouth animation.
4. Run the checks below after installing dependencies. Deploy the site for browser playback. Build a new APK for changed bundled introductions. Server-side voice adjustments alone work on an existing Studio-capable build.

```sh
npm run test:api
npm test
npm --prefix landing test
npm --prefix landing run build
```
