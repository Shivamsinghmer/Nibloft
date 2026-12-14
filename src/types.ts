import type { Preferences } from './model'
export type CompanionFlow = {
  prefs: Preferences
  update: (delta: Partial<Preferences>) => void
  open: (v: string) => void
  speak: (i: number, scene: number) => void
}
