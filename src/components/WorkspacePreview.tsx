import { scrolling } from './Motion'
import React, { useState } from 'react'
import { View, ScrollView } from 'react-native'
import { useSession } from '../hooks/useSession'
import type { GoogleWork } from '../services/googleWrites'
import { selectedPart, type Block } from '../services/workspace'
import { Round, Tap, Txt, purple, sub, styles as s } from '../ui'

export function WorkspacePreview({
  work,
  set,
  busy,
}: {
  work: GoogleWork
  set: (w: GoogleWork) => void
  busy: boolean
}) {
  const { t, say, stop } = useSession()
  const blocks = work.preview!.blocks
  const grid = work.format === 'sheets'
  const editing = work.kind === 'edit'
  const parts = blocks.filter((b) => !b.add)
  const part = selectedPart(work)
  const size = grid ? 5 : 4
  const [page, go] = useState(
    Math.floor(
      (part?.row ?? (part?.add ? Math.max(parts.length - 1, 0) : Math.max(work.focus ?? 0, 0))) / size,
    ),
  )
  const [playing, play] = useState(false)
  const pages = grid ? 4 : Math.max(1, Math.ceil(parts.length / size))
  const first = page * size
  const shown = grid
    ? parts.filter((b) => b.row! >= first && b.row! < first + size)
    : parts.slice(first, first + size)
  const read = part && !part.add ? [part] : shown
  const words = read
    .filter((b) => b.text)
    .map((b) => (grid ? b.label + ' ' : '') + b.text)
    .join('. ')
  const halt = () => {
    stop()
    play(false)
  }
  function listen() {
    halt()
    if (playing) return
    play(true)
    const chars = Array.from(words)
    function next() {
      if (chars.length) say(chars.splice(0, 1600).join(''), 5, next)
      else play(false)
    }
    next()
  }
  function choose(b?: Block) {
    halt()
    set({ ...work, focus: b ? blocks.indexOf(b) : -1, body: editing && b && !b.locked ? b.text : '' })
  }
  const turn = (next: number) => {
    choose()
    go(next)
  }
  const append = blocks.find((b) => b.add)
  function tile(b: Block) {
    const active = part === b
    const color = active ? 'white' : purple
    return (
      <Tap
        key={b.label}
        disabled={busy}
        onPress={() => choose(active ? undefined : b)}
        style={{
          padding: 10,
          gap: 4,
          borderRadius: 12,
          backgroundColor: active ? purple : b.locked ? '#E3DFEE' : 'white',
          width: grid ? 106 : undefined,
        }}
      >
        <Txt color={color} font="Bold" size={13}>
          {b.label}
          {editing && b.locked ? ' · ' + t('Read only') : ''}
        </Txt>
        <Txt size={15} color={active ? 'white' : undefined} numberOfLines={grid ? 1 : active ? undefined : 3}>
          {b.text || '—'}
        </Txt>
      </Tap>
    )
  }
  return (
    <>
      <View style={s.between}>
        <Round
          size={38}
          label={t('Back')}
          icon="back"
          disabled={busy || page === 0}
          onPress={() => turn(page - 1)}
        />
        <Txt font="Bold" color={purple}>
          {page + 1} / {pages}
          {work.preview?.limited ? ' …' : ''}
        </Txt>
        <Round
          size={38}
          label={t('Next')}
          icon="next"
          disabled={busy || page + 1 >= pages}
          onPress={() => turn(page + 1)}
        />
        <Round
          size={38}
          label={t(playing ? 'Stop' : 'Read aloud')}
          icon={playing ? 'stop' : 'hear'}
          disabled={busy || !words}
          onPress={listen}
        />
        {editing && append && (
          <Round size={38} label={t('Add')} icon="plus" disabled={busy} onPress={() => choose(append)} />
        )}
      </View>
      {grid ? (
        <ScrollView {...scrolling} horizontal nestedScrollEnabled>
          <View style={{ gap: 5 }}>
            {Array.from({ length: size }, (_, r) => (
              <View key={r} style={{ flexDirection: 'row', gap: 5 }}>
                {Array.from({ length: 8 }, (_, c) => {
                  const b = shown.find((x) => x.row === first + r && x.col === c)
                  return b ? tile(b) : <View key={c} style={{ width: 106 }} />
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : shown.length ? (
        shown.map(tile)
      ) : (
        <Txt color={sub}>{t('No results')}</Txt>
      )}
      {grid && part && <Txt>{part.label + ' · ' + (part.text || '—')}</Txt>}
    </>
  )
}
