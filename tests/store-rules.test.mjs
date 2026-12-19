import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkedBalance, eligiblePackage, nextReset, playPackage } from '../src/services/storeRules.ts'
test('Google Play requires a matching, ordinary recurring base plan and an isolated key', () => {
  const key = 'goog_abcdefghijklmnop'
  const plan = {
    simulation: false,
    product: 'nibloft_pro',
    key,
    id: 'nb_play_' + 'a'.repeat(64),
    tier: 'free',
    daily: 20,
    remaining: 20,
    paidDaily: 200,
    active: null,
  }
  assert.equal(checkedBalance(plan, false, true), plan)
  assert.throws(() => checkedBalance(plan, true))
  assert.throws(() => checkedBalance({ ...plan, key: 'test_abcdefghijklmnop' }, false, true))
  const base = { isBasePlan: true, pricingPhases: [{}], isPrepaid: false }
  const offer = {
    packageType: 'MONTHLY',
    product: {
      identifier: 'nibloft_pro:monthly',
      subscriptionPeriod: 'P1M',
      priceString: '$5.99',
      defaultOption: base,
    },
  }
  assert.equal(playPackage(offer, plan.product), true)
  assert.equal(playPackage(offer, 'other'), false)
  for (const change of [
    { isPrepaid: true },
    { isBasePlan: false },
    { pricingPhases: [{}, {}] },
    { installmentsInfo: {} },
  ]) {
    offer.product.defaultOption = { ...base, ...change }
    assert.equal(playPackage(offer, plan.product), false)
  }
  assert.equal(nextReset(new Date('2026-12-31T23:59:59Z')).toISOString(), '2027-01-01T00:00:00.000Z')
})
test('test store is isolated from normal installations and live SDK keys', () => {
  const balance = {
    key: 'test_abcdefghijklmnop',
    id: 'nb_test_' + '1'.repeat(64),
    tier: 'free',
    daily: 20,
    paidDaily: 200,
    remaining: 19,
    simulation: true,
    active: null,
  }
  assert.equal(checkedBalance(balance, true), balance)
  assert.throws(() => checkedBalance(balance, false))
  for (const change of [
    { key: 'goog_live' },
    { tier: 'paid' },
    { id: 'student' },
    { remaining: 21 },
    { simulation: false },
  ])
    assert.throws(() => checkedBalance({ ...balance, ...change }, true))
})
test('test plan labels must match the priced subscription period', () => {
  const plan = (packageType, subscriptionPeriod, priceString = '1') =>
    eligiblePackage({ packageType, product: { subscriptionPeriod, priceString } })
  assert.ok(plan('MONTHLY', 'P1M'))
  assert.ok(plan('ANNUAL', 'P1Y'))
  assert.equal(plan('ANNUAL', 'P1M'), false)
  assert.equal(plan('MONTHLY', 'P1M', ''), false)
  assert.equal(plan('LIFETIME', null), false)
})
