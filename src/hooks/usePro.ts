import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { subscriptionStatus, studentOnly } from '../services/student'
import { useStudent } from '../components/StudentAccount'
type Entitlement = { owner: string; until: number }
const listeners = new Set<(v: Entitlement) => void>()
export function publishPlan(owner: string, active: { until: number } | null) {
  const until = active?.until ?? 0
  if (Number.isSafeInteger(until)) for (const listener of listeners) listener({ owner, until })
}
export function usePro(eligible: boolean) {
  const { account } = useStudent()
  const owner = eligible && studentOnly ? account?.owner : undefined
  const [grant, setGrant] = useState<Entitlement>()
  useEffect(() => {
    if (!owner) {
      setGrant(undefined)
      return
    }
    let generation = 0,
      disposed = false
    let timer: ReturnType<typeof setTimeout>
    function apply(value: Entitlement) {
      if (value.owner !== owner) return
      generation++
      clearTimeout(timer)
      setGrant(value)
      if (value.until > Date.now())
        timer = setTimeout(refresh, Math.min(2147483000, value.until - Date.now() + 350))
    }
    function refresh() {
      if (!owner || disposed) return
      const current = ++generation
      if (AppState.currentState === 'background') return
      subscriptionStatus(owner)
        .then((result) => {
          if (current === generation)
            apply({ owner, until: result.tier === 'paid' ? (result.active?.until ?? 0) : 0 })
        })
        .catch(() => {
          if (current === generation) {
            setGrant((v) => (v && v.until > Date.now() ? v : undefined))
            clearTimeout(timer)
            timer = setTimeout(refresh, 30000)
          }
        })
    }
    listeners.add(apply)
    refresh()
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh()
    })
    return () => {
      disposed = true
      generation++
      clearTimeout(timer)
      sub.remove()
      listeners.delete(apply)
    }
  }, [owner])
  return !!(owner && grant?.owner === owner && grant.until > Date.now())
}
