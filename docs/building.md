# Building and testing Nibloft

The Expo configuration in `app.json` and the plugin in `plugins/` define the native projects. Generated Android and iOS folders stay out of version control. Run `npm ci` before building. The app identifier is `app.nibloft.companion`.

## Android preview

With Java 17 and the Android SDK installed, generate the native project with `npx expo prebuild --platform android`. On Windows, run the following in PowerShell from the project root.

```powershell
Set-Location android
$env:NODE_ENV = "production"
.\gradlew.bat :app:assembleRelease --max-workers=3 "-PreactNativeArchitectures=arm64-v8a" "-Pexpo.useLegacyPackaging=true"
```

The APK is written to `android/app/build/outputs/apk/release/`. The command targets 64-bit ARM phones. The default generated project uses development signing. Keep a private signing key outside the repository if you need to distribute updates. Android requires the same signing certificate to update an existing installation.

The EAS preview profile in [eas.json](../eas.json) is another way to generate an internal APK. It requires an Expo account and credentials. For iOS local development use `npm run ios` with Xcode on macOS.

## Device checklist

- Start offline, select a language and try the three companion voices.
- Choose a stage and check guided and typed chat behavior.
- Switch tabs and confirm that chat and study drafts stay available during the session.
- Schedule an alert, background the app and check that the notification opens My day. Try completing another task before its reminder fires.
- Restart the app. Verify that tasks, preferences and any saved Memory book note remain while the conversation has cleared.
- Try a right-to-left language, large text, sound off and reduced motion.
- Test live replies separately with a configured provider and an adult test profile.
