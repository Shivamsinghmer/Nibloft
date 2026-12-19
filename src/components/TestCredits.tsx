import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Linking, View } from 'react-native'
import { publishPlan } from '../hooks/usePro'
import type { PurchasesPackage } from 'react-native-purchases'
import { billingSandbox, googlePlay } from '../services/buildChannel'
import { PlanUsage } from './PlanUsage'
import { PlanScreen } from './PlanScreen'
import { nextReset } from '../services/storeRules'
import { subscriptionStatus, readTestCredits } from '../services/student'
import { checkPlan, storeAction } from '../services/purchases'
import type { StoreBalance } from '../services/storeRules'
import { Tap, Txt, Icon, purple, useTheme } from '../ui'

type Balance = Awaited<ReturnType<typeof readTestCredits>> | StoreBalance
export function TestCredits({ owner, eligible, who }: { owner: string; eligible: boolean; who: number }) {
  const checkout = eligible && (billingSandbox || googlePlay)
  const [opened, open] = useState(false)
  const [attempt, retry] = useState(0)
  const { t } = useTheme()
  const [credits, show] = useState<Balance | null>()
  const [options, setOptions] = useState<PurchasesPackage[]>([])
  const [notice, setNotice] = useState('')
  const [celebrate, win] = useState(false)
  const [working, setWorking] = useState(false)
  const lock = useRef(false)
  const plan = checkout && credits && 'simulation' in credits ? credits : null
  const refresh = () => retry((n) => n + 1)
  useEffect(() => {
    let active = true

    const job = checkout ? checkPlan(owner) : eligible ? subscriptionStatus(owner) : readTestCredits(owner)
    job
      .then((value) => {
        if (active) {
          show(value)
          if (eligible && value && 'active' in value) publishPlan(owner, value.active)
        }
      })
      .catch(() => {
        if (active) show(null)
      })
    return () => {
      active = false
    }
  }, [owner, attempt, checkout, eligible])
  useEffect(() => {
    if (!eligible) return
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !lock.current) refresh()
    })
    const until = Math.min(plan?.active?.until ?? Infinity, nextReset().getTime())
    const timer = until
      ? setTimeout(
          () => {
            if (!lock.current) refresh()
          },
          Math.min(2147483647, Math.max(1000, until - Date.now() + 500)),
        )
      : undefined
    return () => {
      sub.remove()
      clearTimeout(timer)
    }
  }, [eligible, plan, attempt])
  async function run(action: 'list' | 'restore' | 'manage' | PurchasesPackage) {
    if (lock.current || !plan) return
    lock.current = true
    setWorking(true)
    setNotice('')
    try {
      if (action === 'manage') {
        if (googlePlay && plan.active)
          await Linking.openURL(
            'https://play.google.com/store/account/subscriptions?package=app.nibloft.companion&sku=' +
              encodeURIComponent(plan.product ?? ''),
          )
        return
      }
      const { balance, packages } = await storeAction(owner, action)
      show(balance)
      publishPlan(owner, balance.active)
      if (action !== 'restore' || balance.active) setOptions(packages)
      if (action === 'restore')
        setNotice(balance.active ? 'Purchase restored. Pro is active.' : 'No active subscription found.')
      if (typeof action === 'object' && balance.active) {
        win(true)
        setNotice('Welcome to Pro!')
      }
    } catch (error) {
      const failure = error as { userCancelled?: boolean; code?: string }
      if (failure?.userCancelled || failure?.code === '1') setNotice('Purchase cancelled.')
      else if (failure?.code === '20') {
        setOptions([])
        setNotice('Payment pending. Check Google Play before trying again.')
      } else {
        setOptions([])
        setNotice(
          action === 'list'
            ? 'Plans unavailable. Try again.'
            : 'Could not verify. Refresh before trying again.',
        )
        if (action === 'manage') setNotice('Open Google Play to manage your subscription.')
      }
    } finally {
      lock.current = false
      setWorking(false)
    }
  }
  if (credits === undefined)
    return <ActivityIndicator accessibilityLabel={t('Usage')} color={purple} style={{ height: 96 }} />
  if (!credits)
    return (
      <Tap style={{ minHeight: 48, justifyContent: 'center' }} onPress={refresh}>
        <Txt color={purple}>
          {t('Usage')} · {t('Try again')}
        </Txt>
      </Tap>
    )
  const pro = credits.tier === 'paid'
  return (
    <View style={{ backgroundColor: '#F2EEFF', borderRadius: 20, padding: 16, gap: 9 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Icon n="bolt" size={19} color={purple} />
        <Txt style={{ flex: 1 }} font="Bold" size={16}>
          {pro ? 'Nibloft Pro' : t('Free')}
        </Txt>
        <Txt font="Bold" color={purple} size={14}>
          {t('Remaining')}
        </Txt>
      </View>
      <PlanUsage usage={credits} />
      {plan && (
        <Tap
          id="test-plans"
          disabled={working}
          style={{
            backgroundColor: pro ? 'white' : purple,
            borderRadius: 15,
            minHeight: 48,
            paddingHorizontal: 12,
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'row',
            gap: 8,
          }}
          onPress={() => {
            setNotice('')
            win(false)
            open(true)
            if (!plan.active) void run('list')
          }}
        >
          <Icon n="shine" size={17} color={pro ? purple : '#FFDF88'} />
          <Txt color={pro ? purple : 'white'} font="Bold" size={15} style={{ marginStart: 8 }}>
            {t(pro ? 'View plan' : 'Explore Pro')}
          </Txt>
        </Tap>
      )}
      {opened && plan && (
        <PlanScreen
          celebrate={celebrate}
          who={who}
          plan={plan}
          options={options}
          busy={working}
          notice={notice}
          close={() => open(false)}
          run={run}
        />
      )}
    </View>
  )
}
