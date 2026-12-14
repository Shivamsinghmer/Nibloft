'use strict'
// Start only a loopback server. Android reaches it through an authorized USB connection.
const { execFileSync } = require('node:child_process')
const server = require('./index.cjs')
const key = process.env.SARVAM_API_KEY?.trim()
if (!key) {
  console.error('Set SARVAM_API_KEY in server/.env before starting phone mode.')
  process.exitCode = 1
} else {
  const port = 8295
  const address = 'tcp:' + port
  const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 10000 }).trim()
  const app = server(key, fetch, undefined, process.env.OPENAI_API_KEY?.trim())
  app.on('error', () => {
    console.error('Cannot start the phone API. Check whether port 8295 is already in use.')
    process.exitCode = 1
  })
  app.listen(port, '127.0.0.1', () => {
    try {
      const serial = adb('get-serialno')
      if (!serial || serial === 'unknown') throw Error('Device unavailable')
      adb('-s', serial, 'reverse', '--no-rebind', address, address)
      console.log('USB connection ready. Keep this window open. In Nibloft, choose Settings → Live replies.')
      function close() {
        try {
          adb('-s', serial, 'reverse', '--remove', address)
        } catch {}
        app.close()
        app.closeAllConnections()
        process.exit()
      }
      process.once('SIGINT', close)
      process.once('SIGTERM', close)
    } catch {
      console.error(
        'Connect one authorized Android device and check adb devices. Check for an existing port 8295 mapping with adb reverse --list.',
      )
      app.close()
      process.exitCode = 1
    }
  })
}
