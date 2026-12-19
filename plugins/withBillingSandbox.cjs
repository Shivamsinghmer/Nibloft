const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins')

// This variant has its own Android storage, launcher label, and OAuth callback.
// It never replaces a student's normal Nibloft install.
module.exports = function withBillingSandbox(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application[0]
    app.$['android:label'] = '${nibloftLabel}'
    for (const activity of app.activity ?? [])
      for (const filter of activity['intent-filter'] ?? [])
        for (const data of filter.data ?? [])
          if (data.$['android:scheme'] === 'nibloft') data.$['android:scheme'] = '${nibloftScheme}'
    return mod
  })
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('nibloftScheme'))
      mod.modResults.contents += `
android {
    defaultConfig {
        manifestPlaceholders += [nibloftLabel: "@string/app_name", nibloftScheme: "nibloft"]
    }
    buildTypes {
        sandbox {
            initWith release
            applicationIdSuffix ".sandbox"
            matchingFallbacks = ['release']
            signingConfig signingConfigs.debug
            manifestPlaceholders += [nibloftLabel: "Nibloft Test", nibloftScheme: "niblofttest"]
        }
    }
}
`
    return mod
  })
}
