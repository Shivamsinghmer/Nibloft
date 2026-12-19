# Building and testing Nibloft

The Expo configuration in `app.json` and the plugin in `plugins/` define the native projects. Generated Android and iOS folders stay out of version control. Run `npm ci` before building. The regular app identifier is `app.nibloft.companion`. The [Nibloft Test build](revenuecat.md#building-for-a-connected-arm64-phone) uses `app.nibloft.companion.sandbox` and installs alongside it. The tested Android preview is 1.55.0, version code 82. Check [app.json](../app.json) before building.

## Android preview

With Java 17 and the Android SDK installed, generate the native project with `npx expo prebuild --platform android`. On Windows, run the following in PowerShell from the project root.

```powershell
Set-Location android
$env:NODE_ENV = "production"
.\gradlew.bat :app:assembleRelease --max-workers=3 "-PreactNativeArchitectures=arm64-v8a" "-Pexpo.useLegacyPackaging=true"
```

The APK is written to `android/app/build/outputs/apk/release/`. The command targets 64-bit ARM phones. The default generated project uses development signing. Keep a private signing key outside the repository if you need to distribute updates. Android requires the same signing certificate to update an existing installation.

The EAS preview profile in [eas.json](../eas.json) is another way to generate an internal APK. It requires an Expo account and credentials. For iOS local development use `npm run ios` with Xcode on macOS.

## Checking voice and website changes

Use Node 24. After `npm ci` at the repository root, run these commands from the same folder.

```sh
npm ci --prefix server
npm ci --prefix landing
npm run check
npm --prefix landing test
npm --prefix landing run build
npm --prefix landing run build:mascots
npm run bundle -- --max-workers 2
```

The 1.55.0 preview passed 307 app tests, 68 API tests and 23 website tests. The [GitHub workflow](../.github/workflows/checks.yml) also runs dependency audits. The website build writes `landing/dist/`. Run the separate mascot build second because it writes inside that folder. The Expo export writes `dist/` at the root. It checks bundling for both platforms without installing a native app.

The app and site share the [reaction scenes](../src/three/homeReactions.ts). After changing props, run `npm run models -- props`. After replacing a Home recording, run `node scripts/reaction-voices.mjs` to regenerate the app's index and mouth cues. Both commands use local files. Review the generated changes and repeat the checks above. See the [website checklist](../landing/README.md#checking-the-media) for testing the player and voices in a browser.

Use the [phone checklist and timing command](studio-voices.md#repeat-the-phone-check) for live audio. The website, backend and bundled audio ship independently. Rebuild the app after changing an introduction WAV or its mouth cues.

## Measuring motion on an Android phone

With the release build open on one USB phone, run `node scripts/frame-timing.mjs 15` and repeat a short navigation sequence for 15 seconds. Record the first run and the repeat separately. Use the same device, refresh mode, profile, route and window length for comparisons. The script reads Nibloft's Android frame counters without resetting them or collecting screen contents.

Android reports missed frame deadlines at the current refresh rate. The 95th percentile, maximum and number over 32 ms are estimates from histogram buckets. These describe Android UI frames. They do not measure finger-to-response latency or every frame rendered inside the 3D surface.

## Regenerating the bundled artwork

The release uses the checked-in assets. These optional steps are only needed when changing the underlying artwork.

- Run `python scripts/icon-font.py` with Python 3.11, fonttools 4.69.1 and skia-pathops 0.9.2 to rebuild the Android outline font and its matching code table from Hugeicons. Keep the font and code table together.
- Run `node scripts/scene-previews.cjs` with jsdom 26.1.0, lottie-web 5.13.0 and @resvg/resvg-js 2.6.2 available to Node. It renders the idle mascot poses and the landscape backgrounds. The original Lottie and GL assets are still used for animated scenes.

## Device checklist

- Start offline, select a language and try the three Free introductions in English. With test Pro active, also check Lumi and Dash. Verify the corresponding rooms and reduced motion.
- Choose a stage and check guided and typed chat behavior.
- Switch tabs and confirm that chat and study drafts stay available during the session.
- Schedule an alert, background the app and check that the notification opens My day. Try completing another task before its reminder fires.
- Restart the app. Verify that tasks, preferences and any saved Memory book note remain while the conversation has cleared.
- Try a right-to-left language, large text, sound off and reduced motion.
- Test live replies separately with a configured provider and an adult test profile.
