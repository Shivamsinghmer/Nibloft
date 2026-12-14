const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins')
const path = require('node:path')
const fs = require('node:fs/promises')

// The USB preview uses a port forwarded to the computer by adb reverse.
// All other network traffic still requires TLS.
module.exports = function withLocalApi(config) {
  config = withAndroidManifest(config, (mod) => {
    // A previous offline-only prebuild explicitly removed this permission.
    const permission = mod.modResults.manifest['uses-permission']?.find(
      (item) => item.$['android:name'] === 'android.permission.RECORD_AUDIO',
    )
    if (permission?.$['tools:node'] === 'remove') delete permission.$['tools:node']
    const app = mod.modResults.manifest.application[0].$
    app['android:networkSecurityConfig'] = '@xml/nibloft_network'
    return mod
  })
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const dest = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      await fs.mkdir(dest, { recursive: true })
      await fs.writeFile(
        path.join(dest, 'nibloft_network.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`,
      )
      return mod
    },
  ])
}
