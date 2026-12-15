import type { MemoryItem } from './recall.ts'

export type StorageKind = 'chat' | 'calls'
export type Locations = Record<StorageKind, boolean>
export const deviceOnly: Locations = { chat: false, calls: false }
export const cloudDefault: Locations = { chat: true, calls: true }
export function readLocations(raw: string | null): Locations {
  if (raw === null) return cloudDefault
  const value = JSON.parse(raw)
  if (typeof value?.chat !== 'boolean' || typeof value?.calls !== 'boolean') throw Error('locations')
  return { chat: value.chat, calls: value.calls }
}
export function inCloud(item: MemoryItem, locations: Locations) {
  return item.call ? locations.calls : locations.chat
}
export function remoteKind(locations: Locations) {
  if (!locations.chat && !locations.calls) throw Error('Cloud is disabled')
  return locations.chat && locations.calls ? undefined : locations.calls
}
// Switching sources changes visibility. Never move notes across stores.
export function visibleNotes(
  locations: Locations,
  device: MemoryItem[],
  pending: MemoryItem[],
  synced: MemoryItem[],
) {
  const outbox = pending.filter((item) => inCloud(item, locations))
  return [
    ...device.filter((item) => !inCloud(item, locations)),
    ...outbox,
    ...synced.filter((item) => inCloud(item, locations) && !outbox.some((p) => p.at === item.at)),
  ].sort((a, b) => b.at - a.at)
}
export function withoutVisible(entries: MemoryItem[], locations: Locations, remote: boolean, at?: number) {
  return entries.filter((item) => inCloud(item, locations) !== remote || (at !== undefined && item.at !== at))
}
