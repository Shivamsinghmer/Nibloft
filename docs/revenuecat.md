# Testing subscriptions in Nibloft

Use **Nibloft Test** on Android. This internal app has separate storage and a separate sign-in callback. Signing in with the same invited student account uses the same account balances as the regular app. Only the test app can initiate simulated purchases. The preview server enforces the verified plan for the account across devices. No money changes hands.

## Current test plans

| Allowance            | Free             | Pro                     |
| -------------------- | ---------------- | ----------------------- |
| Chat and AI planning | 20 per month     | 40 per day              |
| Voice                | 120 seconds once | 1,200 seconds per month |
| Photo questions      | Unavailable      | 60 per month            |

Daily and monthly resets follow UTC. Settings converts the next reset to local time. Restoring an entitlement does not reset usage. The monthly and yearly offers use the same Pro limits. The [regional price list](../src/data/preview-prices.json) supplies the test app and website. It supports India, the US, the UK, the euro area and the UAE.

## Phone check

1. Finish setup with an eligible adult account. Sign in with Google. Live chat, notification access and connected apps are optional.
2. In Settings, check the chat, voice and photo balances. Select **Explore Pro**. Change the region and billing period. Indian preview prices are ₹249 monthly or ₹2,499 yearly. Test Store receipt amounts may differ from preview prices. The region selector changes only the preview.
3. Choose a plan, check the full price and tap **Try Pro** under **Test Store · No real charges**. In the Test Store dialog choose cancel, failure or success. Stop if you ever see a card entry or real payment screen.
4. On success the backend verifies the subscription. If one chat credit was used today and none earlier this month, a balance of 19/20 becomes 39/40. Reopen Settings to refresh, or tap **Restore purchases** to recheck on a new test installation. An expired or refunded subscription reverts to the free allowance and preserves today's usage. On a network error, refresh before retrying a purchase.

## Historical Android test results before separate meters

On December 18, 2026, Nibloft Test v1.51.0 on a Motorola Edge 70 Fusion showed both monthly and yearly offers. The tester chose monthly in the Test Store. No money changed hands.

| Check                                                | Result on the phone                                                                                                                 |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Restore after an earlier subscription expired        | The plan stayed Free at 19/20. The app reported no active subscription.                                                             |
| Simulate a successful monthly purchase               | Pro activated at 199/200. The first credit used that day carried over.                                                              |
| Send one live chat request                           | The mascot replied and the balance fell to 198/200.                                                                                 |
| Fully stop and reopen the test app                   | The account stayed signed in and Pro still showed 198/200.                                                                          |
| Restore the active purchase on the same installation | Pro stayed at 198/200. RevenueCat showed the same purchase and expiration times. Supabase showed two credits used and none on hold. |

The first simulated renewal preserved both credits used. On v1.51.0 the restore button showed a spinner without confirming success. An unsuccessful search for an active subscription hid both offers until the user tapped **Try again**. The v1.52.0 update adds a confirmation and keeps offers available. A fresh-install restore, the yearly purchase and Google Play checkout still need device testing.

## Pro features in the current preview

- A verified upgrade triggers a short confetti burst. Reduced motion skips it. Reopening the plan or restoring a purchase should never replay it.
- Use Home → Room to preview Reef, Bloom and Aurora. An active subscription allows saving the choice per companion.
- Pick Lumi or Dash under Change companion. Each has an original 3D model, text personality and room choice. Lumi shares Inky’s profile slot and Dash shares Zippy’s. Both have distinct [Studio voices](studio-voices.md). Default playback may use the base voice. Switching companions asks before clearing an active chat.
- In a live adult chat, use **+ → Add a photo** to select one image on Android. The test build also offers a generated sample. Review the attachment, add a question or pick an editable shortcut, then send. The picker limits source files to 16 MiB, resizes and re-encodes them as JPEG without location metadata. The original file stays on the device.
- Sending forwards a compressed image and the question to the AI service. A successful photo response uses one photo slot. The server rechecks Pro, disallows remote URLs, and keeps tools, memories and conversation history out of the request. The photo is excluded from notebook sync. The app only retains a small number of recent image previews in the open chat. Do not send sensitive photos. Review provider retention and the privacy notice before public release.

Disposable database tests cover the final Free and Pro credits, rejection above the limit, duplicate requests, failed requests and a simulated UTC day change. No one exhausted the phone account or changed the device clock.

## Configuration

The hosted service needs student-only authentication, test credits, the public Test Store SDK key in `REVENUECAT_TEST_KEY` and the exact entitlement identifier in `REVENUECAT_ENTITLEMENT`. The current catalog uses `nibloft_pro` with monthly and yearly subscriptions in the default offering. Attach both products to the entitlement. Apply `20261218000200_sandbox_allowances.sql` after the original test-credit migration.

Only an authenticated request with an empty JSON object can access `POST /billing/test`. The server derives a stable pseudonym from the student's ID, reads that customer's subscription directly from RevenueCat and checks identity, sandbox store, entitlement, product, expiration and refund status. It returns only a public test SDK key, pseudonym, plan status and counters. No email, chat or voice content is sent in the subscription lookup. Opening the sandbox balance can create a RevenueCat test customer. An exhausted meter blocks requests for that resource. Local features stay available.

## Building for a connected ARM64 phone

From the project directory in PowerShell, run the following commands.

```powershell
npm ci
npx expo prebuild --platform android --no-install
$env:NODE_ENV = 'production'
Set-Location android
.\gradlew.bat :app:assembleSandbox -PreactNativeArchitectures=arm64-v8a
```

The internal APK uses `app.nibloft.companion.sandbox`, the `niblofttest` scheme and the Android debug signing key. Only this application ID can use the SDK's internal release-mode Test Store option. Never publish the sandbox APK. See [RevenueCat Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store).

## Meter enforcement

Apply 20261218000300_daily_enforcement.sql after the allowance migration. Provision an independent random 32-byte hex STUDENT_CREDIT_WRITER in Railway. Store only the SHA-256 digest of the UTF-8 hex string in nibloft_private.credit_writer.digest. Enable STUDENT_CREDIT_ENFORCEMENT=1 and BILLING_MODE=test. Never put the writer in an app or a public variable. The original student RPC now permits balance reads only.

After daily enforcement apply `20261218000400_plan_meters.sql`. The server verifies the subscription before reserving usage, with a cache of up to 60 seconds bounded by expiry. A balance lookup forces a fresh check. A row lock serializes reservations per student. Duplicate settlement is harmless. Failed requests release their holds. The legacy daily field represents the chat limit for the current plan. See chatPeriod for the reset cycle.

Calls reserve up to 180 seconds or the remaining voice budget. Silent calls release their hold. Accepted calls use elapsed seconds from the relay becoming ready until disconnect, rounded up. A socket-bound token covers in-call fallbacks. Outside a socket, dictation uses clip duration and cloud playback estimates 400 characters per minute. A standalone streamed voice fallback currently reserves 15 seconds. With Studio voices off, automatic reading prefers local playback. With Studio voices on, spoken chat replies can consume voice time as well as the original chat credit. Unsettled holds after a server crash may need manual reconciliation.

Test billing remains isolated from live checkout. Pricing previews come from `src/data/preview-prices.json`. Real store builds must always display the store's localized amount.

Reservations contain a random ticket, student ID, operation type, time and status. Older tickets are pruned on the student's next reservation after midnight UTC. A process crash or prolonged database outage can leave a held credit until reset. Inspect held operations before adjusting usage. Never retry a purchase to repair a balance. These counters are not a financial ledger.

## Google Play setup

The Android app uses RevenueCat's React Native SDK and its Google Play Billing client. The normal package is app.nibloft.companion. The sandbox has a separate application ID and cannot use Play keys.

1. Enroll a developer account and create the matching Play Console app. Upload a correctly signed AAB to internal testing. Configure license testers, the payment profile and required disclosures.
2. Create a subscription with ID nibloft_pro and standard monthly and yearly auto-renewing base plans. Set prices, territories and activation in Play Console. The current screen filters out trials, prepaid plans, installments and other special offers.
3. [Connect Google Play credentials to RevenueCat](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials) and [import both base plans](https://www.revenuecat.com/docs/getting-started/entitlements/android-products). Attach them to the Pro entitlement and the current monthly and annual offering packages. Keep service account JSON out of this repository and the app.
4. Use a separate staging backend. Configure the public goog\_ SDK key as REVENUECAT_PLAY_KEY, PLAY_PRODUCT_ID=nibloft_pro, REVENUECAT_ENTITLEMENT, BILLING_MODE=play and daily enforcement. Build with EXPO_PUBLIC_GOOGLE_PLAY_BILLING=1. Without the flag and matching backend, Play checkout stays disabled. Test Store and Play identities are separate.
5. Follow [Play's testing instructions](https://developer.android.com/google/play/billing/test). Production verification rejects sandbox receipts. Verify real store testing in an isolated environment before enabling production. Review pending purchases, restores, renewal, refund, cancellation, grace period and user transfer rules. Never assume an internal track by itself prevents charges.

Before accepting real payments, complete legal and tax setup, store review, verified lifecycle notifications and reconciliation. No public launch or real charges are enabled by this preview.
