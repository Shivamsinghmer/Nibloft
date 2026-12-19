export type Meter = { limit: number; remaining: number }
export type Usage = { tier: 'free' | 'paid'; daily: number; remaining: number; voice?: Meter; media?: Meter }
export type StoreBalance = Usage & {
  simulation: boolean
  freeDaily?: number
  product?: string
  key: string
  id: string
  active: null | { until: number; renews: boolean }
  paidDaily: number
}

export function checkedBalance(value: StoreBalance, sandbox: boolean, play = false) {
  if (
    sandbox === play ||
    value?.simulation !== sandbox ||
    !(sandbox ? /^test_[a-zA-Z0-9_-]{12,100}$/ : /^goog_[a-zA-Z0-9_-]{12,100}$/).test(value.key) ||
    !(sandbox ? /^nb_test_[a-f0-9]{64}$/ : /^nb_play_[a-f0-9]{64}$/).test(value.id) ||
    (play && !/^[a-z0-9_.]{1,80}$/.test(value.product ?? '')) ||
    ![value.daily, value.paidDaily, value.remaining].every(Number.isSafeInteger) ||
    ((value.voice !== undefined || value.media !== undefined) &&
      ![value.voice, value.media].every(
        (m) =>
          m &&
          Number.isSafeInteger(m.limit) &&
          Number.isSafeInteger(m.remaining) &&
          m.remaining >= 0 &&
          m.remaining <= m.limit,
      )) ||
    value.daily < 1 ||
    value.paidDaily < value.daily ||
    value.remaining < 0 ||
    value.remaining > value.daily ||
    (value.active === null
      ? value.tier !== 'free'
      : value.tier !== 'paid' ||
        value.daily !== value.paidDaily ||
        !Number.isSafeInteger(value.active?.until) ||
        value.active.until <= Date.now() ||
        typeof value.active.renews !== 'boolean')
  )
    throw Error('Unverified test subscription')
  return value
}

export function eligiblePackage(pkg: {
  packageType: string
  product: { subscriptionPeriod: string | null; priceString: string }
}) {
  return (
    !!pkg.product.priceString &&
    ((pkg.packageType === 'MONTHLY' && pkg.product.subscriptionPeriod === 'P1M') ||
      (pkg.packageType === 'ANNUAL' && pkg.product.subscriptionPeriod === 'P1Y'))
  )
}

export function playPackage(pkg: import('react-native-purchases').PurchasesPackage, product?: string) {
  const option = pkg.product.defaultOption
  return (
    eligiblePackage(pkg) &&
    !!product &&
    pkg.product.identifier.split(':')[0] === product &&
    option?.isBasePlan === true &&
    !option.isPrepaid &&
    !option.installmentsInfo &&
    option.pricingPhases.length === 1 &&
    !pkg.product.introPrice
  )
}

export function nextReset(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
}
