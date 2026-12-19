import {
  Message01Icon,
  Image02Icon,
  UserGroupIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
  RefreshIcon,
  CheckmarkCircle02Icon,
  ArrowUp02Icon,
  ArrowRight02Icon,
  ArrowLeft02Icon,
  ArrowDown02Icon,
  Mail01Icon,
  PlayIcon,
  PauseIcon,
  Cancel01Icon,
  LockKeyholeIcon,
  Tick02Icon,
  StarsIcon,
  BookOpen01Icon,
  FavouriteIcon,
  VoiceIcon,
  Moon02Icon,
  FlashIcon,
} from '@hugeicons/core-free-icons'

const glyphs = {
  Message01Icon,
  Image02Icon,
  UserGroupIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
  RefreshIcon,
  CheckmarkCircle02Icon,
  ArrowUp02Icon,
  ArrowRight02Icon,
  ArrowLeft02Icon,
  ArrowDown02Icon,
  Mail01Icon,
  PlayIcon,
  PauseIcon,
  Cancel01Icon,
  LockKeyholeIcon,
  Tick02Icon,
  StarsIcon,
  BookOpen01Icon,
  FavouriteIcon,
  VoiceIcon,
  Moon02Icon,
  FlashIcon,
}

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('fill', 'none')
  svg.classList.add('icon')
  for (const [shape, attrs] of glyphs[name + 'Icon']) {
    const el = document.createElementNS(svg.namespaceURI, shape)
    for (const [key, value] of Object.entries(attrs)) {
      if (key !== 'key')
        el.setAttribute(
          key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()),
          value,
        )
    }
    svg.append(el)
  }
  return svg.outerHTML
}
