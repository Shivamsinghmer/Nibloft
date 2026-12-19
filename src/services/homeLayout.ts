// Keep the speech bubble and mascot together while the lower sheet comes up.
// Viewport excludes the bottom navigation and includes the top safe inset.
export function homeLayout(
  width: number,
  viewport: number,
  header: number,
  bubble: number,
  compact: number,
  rtl = false,
) {
  const row = Math.max(compact, 168)
  const folded = header + row + 14
  const expanded = Math.max(viewport, folded + 112, header + bubble + 242)
  const distance = expanded - folded
  const top = header + bubble
  const floor = expanded - 86
  const large = Math.min(440, width * 0.98, floor - top)
  const center = (top + floor) / 2
  const shiftX = (Math.min(610, width) / 2 - 12 - compact / 2) * (rtl ? -1 : 1)
  return { expanded, folded, distance, large, center, shiftX, shiftY: header + row / 2 - center, row }
}

// A short deliberate pull is enough to cross the gap between the two views.
// Longer pages keep their normal scrolling once the dashboard is fully shown.
export function homeStop(start: number, end: number, distance: number) {
  if (end >= distance || end <= 0) return
  if (start > distance + 2) return end > distance / 2 ? distance : 0
  const threshold = Math.min(40, distance * 0.25)
  if (end - start >= threshold) return distance
  if (start - end >= threshold) return 0
  return end > distance / 2 ? distance : 0
}
