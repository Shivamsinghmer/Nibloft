import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

test('screens, controls and translations use companion branding', () => {
  for (const dir of ['src/screens', 'src/components', 'src/data']) {
    for (const file of readdirSync(dir, { recursive: true })) {
      if (!/\.(tsx?|json)$/.test(file)) continue
      const path = join(dir, file)
      const contents = readFileSync(path, 'utf8')
      assert.doesNotMatch(contents, /sarvam|सर्वम/iu, path)
    }
  }
})
