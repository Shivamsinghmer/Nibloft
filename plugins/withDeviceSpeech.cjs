const { withMainApplication, withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs/promises')
const path = require('node:path')

module.exports = function withDeviceSpeech(config) {
  config = withMainApplication(config, (mod) => {
    const anchor = 'PackageList(this).packages.apply {'
    const code = mod.modResults.contents
    if (!code.includes(anchor)) throw Error('Cannot find React package list')
    if (!code.includes('add(DeviceSpeechPackage())'))
      mod.modResults.contents = code.replace(anchor, anchor + '\n      add(DeviceSpeechPackage())')
    return mod
  })
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const dest = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/java/app/nibloft/companion')
      await fs.mkdir(dest, { recursive: true })
      for (const file of ['DeviceSpeechPackage.kt', 'DeviceVoice.java', 'ChatPhoto.kt'])
        await fs.copyFile(path.join(__dirname, file), path.join(dest, file))
      return mod
    },
  ])
}
