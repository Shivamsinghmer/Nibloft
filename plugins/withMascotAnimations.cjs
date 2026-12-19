const { withDangerousMod } = require('expo/config-plugins')
const path = require('node:path')
const fs = require('node:fs/promises')

// Android Lottie caches compositions by asset name. Skip JS serialization on every mount.
module.exports = function withMascotAnimations(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const source = path.join(mod.modRequest.projectRoot, 'assets/lottie')
      const target = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/assets/mascots')
      await fs.mkdir(target, { recursive: true })
      for (const name of await fs.readdir(source)) {
        if (name.endsWith('.json')) await fs.copyFile(path.join(source, name), path.join(target, name))
      }
      return mod
    },
  ])
}
