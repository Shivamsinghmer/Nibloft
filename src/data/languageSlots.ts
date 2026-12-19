// Profiles, memory books, translation tables and bundled voices use the original
// slots. Never reuse slots 3–12 when building the shorter language picker.
export const lastLanguageSlot = 36
export const languageSlot = (index: number) => (index <= 2 ? index : index + 10)
export const retiredLanguage = (slot: number) => Number.isInteger(slot) && slot >= 3 && slot <= 12
export const currentLanguage = (slot: number) => (slot === 3 ? 2 : retiredLanguage(slot) ? 1 : slot)
