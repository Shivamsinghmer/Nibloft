const {
  withMainActivity,
  withMainApplication,
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins')
const fs = require('node:fs/promises')
const path = require('node:path')
const { sun } = require('../src/data/hugeicons.json')

module.exports = function withBriefing(config) {
  config = withMainApplication(config, (mod) => {
    const anchor = 'PackageList(this).packages.apply {'
    const code = mod.modResults.contents
    if (!code.includes(anchor)) throw Error('Cannot find React package list for Nibloft')
    if (!code.includes('add(BriefPackage())'))
      mod.modResults.contents = code.replace(anchor, anchor + '\n              add(BriefPackage())')
    return mod
  })
  // Android can recreate the previous launcher activity before dispatching a
  // notification tap. Keep that new intent available until JS has hydrated.
  config = withMainActivity(config, (mod) => {
    const code = mod.modResults.contents
    const anchor = 'override fun onCreate('
    if (!code.includes(anchor)) throw Error('Cannot locate the Nibloft activity')
    if (!code.includes('setIntent(intent)')) {
      if (code.includes('override fun onNewIntent(')) throw Error('Merge the existing intent handler')
      mod.modResults.contents = code.replace(
        anchor,
        `override fun onNewIntent(intent: android.content.Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }

  ` + anchor,
      )
    }
    return mod
  })
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest
    const app = manifest.application[0]
    app.receiver = (app.receiver || []).filter((r) => r.$['android:name'] !== '.BriefReceiver')
    app.receiver.push({
      $: { 'android:name': '.BriefReceiver', 'android:exported': 'false' },
      'intent-filter': [
        {
          action: ['BOOT_COMPLETED', 'TIME_SET', 'TIMEZONE_CHANGED', 'MY_PACKAGE_REPLACED'].map((action) => ({
            $: { 'android:name': 'android.intent.action.' + action },
          })),
        },
      ],
    })
    return mod
  })
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const root = path.join(mod.modRequest.platformProjectRoot, 'app/src/main')
      const dest = path.join(root, 'java/app/nibloft/companion')
      await fs.mkdir(dest, { recursive: true })
      await fs.copyFile(path.join(__dirname, 'Briefing.kt'), path.join(dest, 'Briefing.kt'))
      await fs.copyFile(path.join(__dirname, 'DeviceClock.kt'), path.join(dest, 'DeviceClock.kt'))
      const drawable = path.join(root, 'res/drawable')
      await fs.mkdir(drawable, { recursive: true })
      const paths = Array.from(sun.matchAll(/ d="([^"]+)"/g), (m) => m[1]).join(' ')
      if (!paths) throw Error('Missing notification icon')
      await fs.writeFile(
        path.join(drawable, 'ic_brief.xml'),
        '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:strokeWidth="2" android:strokeLineCap="round" android:strokeColor="#ffffffff" android:pathData="' +
          paths +
          '"/></vector>',
      )
      return mod
    },
  ])
}
