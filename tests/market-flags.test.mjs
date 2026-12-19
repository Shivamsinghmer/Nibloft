import test from 'node:test'
import assert from 'node:assert/strict'
import { marketFlag } from '../src/services/marketFlags.ts'
import prices from '../src/data/preview-prices.json' with { type: 'json' }
test('the five price previews use distinct local flags with no embedded resources', () => {
  const artwork = Object.keys(prices).map((code) => marketFlag(code))
  assert.equal(new Set(artwork).size, 5)
  assert.deepEqual(prices.IN, ['₹249', '₹2,499'])
  for (const svg of artwork) {
    assert.match(svg, /viewBox="0 0 90 60"/)
    assert.doesNotMatch(svg, /NaN|undefined|href=|<image|<script/)
  }
})
