import fs from 'node:fs'
import { resolve } from 'node:path'
const { expo } = JSON.parse(fs.readFileSync('app.json', 'utf8'))
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const env = process.env
const pending = []
function check(ok, area) {
  if (!ok) pending.push(area)
}
check(
  expo.version === pkg.version && Number.isInteger(expo.android.versionCode),
  'Align app and package versions.',
)
check(expo.android.allowBackup === false, 'Disable Android cloud backup of local data.')
check(
  expo.android.package === 'app.nibloft.companion' &&
    !Object.entries(env).some(([name, value]) => name.startsWith('EXPO_PUBLIC_') && /^test_/.test(value)),
  'Exclude the internal billing sandbox and Test Store keys from distribution.',
)
check(
  env.EXPO_PUBLIC_STUDENT_LOGIN === '1' && env.EXPO_PUBLIC_STUDENT_ONLY === '1',
  'Enable student login and disable preview codes for the build.',
)
const origin = env.EXPO_PUBLIC_NIBLOFT_API || 'https://nibloft-api-production.up.railway.app'
let ready
if (/^https:\/\/[a-z0-9.-]+$/i.test(origin)) {
  try {
    const response = await fetch(origin + '/ready', { redirect: 'error', signal: AbortSignal.timeout(6000) })
    if (response.ok) ready = await response.json()
  } catch {}
}
check(
  ready?.service === 'nibloft' && ready.studentAccess === 'required',
  'Verify the target backend requires student authentication.',
)
const file = process.argv[2]
let evidence = {}
if (file) {
  try {
    evidence = JSON.parse(fs.readFileSync(resolve(file), 'utf8'))
  } catch {
    pending.push('Provide a readable evidence JSON file.')
  }
}
check(
  evidence?.version === expo.version && evidence?.versionCode === expo.android.versionCode,
  'Supply review evidence for this exact Android version.',
)
for (const field of ['privacy', 'support', 'deletion'])
  check(
    /^https:\/\/[^\s/]+\/\S+$/i.test(evidence?.[field] ?? ''),
    'Supply a public HTTPS page for ' + field + '.',
  )
for (const field of [
  'androidBundle',
  'signingReview',
  'accountIsolation',
  'deletionTest',
  'safetyReview',
  'integrationReview',
  'deviceMatrix',
  'closedBeta',
  'dataSafety',
  'rollback',
]) {
  const ref = evidence?.[field]
  check(typeof ref === 'string' && ref.trim().length > 5, 'Missing review reference for ' + field + '.')
}
if (pending.length) {
  console.error('Public Android release blocked')
  for (const issue of pending) console.error('- ' + issue)
  process.exitCode = 1
} else console.log('Preflight complete. Verify the referenced evidence manually before submission.')
