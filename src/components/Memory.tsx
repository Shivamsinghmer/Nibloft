import { RecallSettings } from './Recollections'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { Alert } from '../services/dialogs'
import { TextInput, View } from 'react-native'
import { useSession } from '../hooks/useSession'
import { Action, Txt, sub, styles as s } from '../ui'

// A student writes the note. It is never added to provider history in the background.
export function Memory({ setup = false }: { setup?: boolean } = {}) {
  const { t, lang, who, level, name, write, go, open, draft, waiting } = useSession()
  const key = ['nibloft.note.v1', level, lang, who].join('.')
  const [note, edit] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let mounted = true
    AsyncStorage.getItem(key)
      .then((value) => {
        if (mounted) {
          setSaved(value || '')
          edit(value || '')
        }
      })
      .catch(() => {
        if (mounted) Alert.alert(t('Could not save changes.'))
      })
    return () => {
      mounted = false
    }
  }, [key])
  async function save(value: string) {
    if (busy || saved === null) return
    setBusy(true)
    try {
      if (value) await AsyncStorage.setItem(key, value)
      else await AsyncStorage.removeItem(key)
      open('')
    } catch {
      Alert.alert(t('Could not save changes.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Txt font="Bold">
        {name} · {t('My memory book')}
      </Txt>
      {setup ? <Txt color={sub}>{t('Remember on this device')}</Txt> : <RecallSettings />}
      <View style={s.card}>
        <TextInput
          accessibilityLabel={t('My memory book')}
          editable={saved !== null && !busy}
          multiline
          maxLength={180}
          style={[s.input, { flex: 0, minHeight: 90 }]}
          value={note}
          onChangeText={edit}
          placeholderTextColor={sub}
          placeholder={t('What would you like to remember?')}
        />
        <Txt size={13} color={sub}>
          {note.length} / 180
        </Txt>
      </View>
      <Action
        icon="check"
        disabled={busy || saved === null || !note.trim() || saved === note.trim()}
        text={t('Save')}
        onPress={() => save(note.trim())}
      />
      {!!saved && !setup && (
        <>
          <Action
            soft
            icon="chat"
            text={t('Edit') + ' · ' + t('Chat')}
            disabled={busy || waiting || !!draft.trim() || note !== saved}
            onPress={() => {
              write(saved)
              go('chat')
            }}
          />
          <Action
            soft
            icon="delete"
            text={t('Delete')}
            disabled={busy}
            onPress={() =>
              Alert.alert(t('Delete') + '?', t('My memory book'), [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Delete'), style: 'destructive', onPress: () => void save('') },
              ])
            }
          />
        </>
      )}
    </>
  )
}
