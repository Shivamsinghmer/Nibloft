import { createContext, useContext } from 'react'
// A full sheet covers the scene, but its GL texture can stay mounted for the return.
// Keep the layout slot when a panel supplies its own companion.
export const SceneCovered = createContext<boolean | 'replace'>(false)
export const Theme = createContext({
  t: (text: string) => text,
  rtl: false,
  still: false,
  mature: false,
  lumi: false,
  dash: false,
})
export const useTheme = () => useContext(Theme)
