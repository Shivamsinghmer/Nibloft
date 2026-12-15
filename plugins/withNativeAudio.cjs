const { withMainApplication, withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs/promises')
const path = require('node:path')

// Only the Android audio bridge from the MIT-licensed Sarvam SDK 0.0.42
// is used. Its Node desktop recorder, speaker and JS client aren't needed.
// The vendored playback clock includes Nibloft's played/skipped frame counters.
module.exports = function withNativeAudio(config) {
  config = withMainApplication(config, (mod) => {
    const marker = 'PackageList(this).packages.apply {'
    const register = 'add(com.sarvamconvaisdk.SarvamAudioSessionPackage())'
    const code = mod.modResults.contents
    if (!code.includes(marker)) throw Error('Missing Android package list')
    if (!code.includes(register))
      mod.modResults.contents = code.replace(marker, marker + '\n              ' + register)
    return mod
  })
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const source = path.join(__dirname, 'sarvam-audio')
      const dest = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java/com/sarvamconvaisdk')
      await fs.mkdir(dest, { recursive: true })
      for (const file of await fs.readdir(source)) {
        if (file.endsWith('.kt')) await fs.copyFile(path.join(source, file), path.join(dest, file))
      }
      return mod
    },
  ])
}
