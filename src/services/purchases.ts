import type { PurchasesPackage } from 'react-native-purchases'
import { student, subscriptionStatus } from './student'
import { billingSandbox, googlePlay } from './buildChannel'
import { checkedBalance, eligiblePackage, playPackage } from './storeRules'

export async function checkPlan(owner: string) {
  return checkedBalance(await subscriptionStatus(owner), billingSandbox, googlePlay)
}

// Serialize native operations across screen remounts and identity switches.
// Never create an anonymous purchaser or use an email as the store identity.
let busy = false
let configuredKey = ''
export async function storeAction(owner: string, action: 'list' | 'restore' | PurchasesPackage) {
  if (busy || (!billingSandbox && !googlePlay)) throw Error('unavailable')
  busy = true
  try {
    const balance = await checkPlan(owner)
    if (balance.active && action !== 'restore') return { balance, packages: [] }
    const Store = require('react-native-purchases').default as typeof import('react-native-purchases').default
    if (!(await Store.isConfigured())) {
      Store.configure({
        apiKey: balance.key,
        appUserID: balance.id,
        automaticDeviceIdentifierCollectionEnabled: false,
        diagnosticsEnabled: false,
        shouldShowInAppMessagesAutomatically: false,
        iamEnabled: false,
        // Only the separate .sandbox Android binary can enter this function.
        ...(billingSandbox ? { dangerousSettings: { forceAllowTestStoreInReleaseBuilds: true } } : {}),
      })
      configuredKey = balance.key
    }
    if (configuredKey !== balance.key) throw Error('restart')
    if ((await Store.getAppUserID()) !== balance.id) await Store.logIn(balance.id)
    async function confirmOwner() {
      const session = await student.read()
      if (!session?.refresh || session.owner !== owner || (await Store.getAppUserID()) !== balance.id)
        throw Error('account')
    }
    await confirmOwner()
    const eligible = (item: PurchasesPackage) =>
      googlePlay ? playPackage(item, balance.product) : eligiblePackage(item)
    if (action === 'list') {
      const packages = (await Store.getOfferings()).current?.availablePackages.filter(eligible) ?? []
      if (!packages.length) throw Error('unavailable')
      return { balance, packages }
    }
    if (action === 'restore') await Store.restorePurchases()
    else {
      if (!eligible(action)) throw Error('unavailable')
      await Store.purchasePackage(action)
    }
    await confirmOwner()
    // A native success is never permission to upgrade. Retry reads only.
    for (const delay of [0, 800, 1800]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
      const verified = await checkPlan(owner)
      if (verified.active || action === 'restore') return { balance: verified, packages: [] }
    }
    throw Error('pending')
  } finally {
    busy = false
  }
}
