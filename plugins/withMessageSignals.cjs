const { withMainApplication, withAndroidManifest, withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs/promises')
const path = require('node:path')

module.exports = function withMessageSignals(config) {
  config = withMainApplication(config, (mod) => {
    const anchor = 'PackageList(this).packages.apply {'
    const code = mod.modResults.contents
    if (!code.includes(anchor)) throw Error('Cannot locate Android packages')
    if (!code.includes('add(SignalPackage())'))
      mod.modResults.contents = code.replace(anchor, anchor + '\n              add(SignalPackage())')
    return mod
  })
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest
    const app = manifest.application[0]
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== '.MessageSignals')
    app.service.push({
      $: {
        'android:name': '.MessageSignals',
        'android:label': '@string/app_name',
        'android:exported': 'false',
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      },
      'intent-filter': [
        { action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] },
      ],
    })
    manifest.queries ??= [{}]
    const queries = manifest.queries[0]
    queries.package ??= []
    for (const pkg of ['com.google.android.gm', 'com.Slack']) {
      if (!queries.package.some((entry) => entry.$['android:name'] === pkg))
        queries.package.push({ $: { 'android:name': pkg } })
    }
    return mod
  })
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java/app/nibloft/companion')
      await fs.mkdir(dir, { recursive: true })
      await fs.copyFile(path.join(__dirname, 'MessageSignals.kt'), path.join(dir, 'MessageSignals.kt'))
      return mod
    },
  ])
}
