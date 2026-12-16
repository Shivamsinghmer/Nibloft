import { useEffect, useState } from 'react'
import { Alert } from '../services/dialogs'
import { AppState, TextInput, View } from 'react-native'
import { authenticateAsync } from 'expo-local-authentication'
import { containsSecret, unsafeInstruction } from '../../supabase/functions/_shared/guardrails'
import { getRandomBytesAsync } from 'expo-crypto'
import { useSession } from '../hooks/useSession'
import keyLabels from '../data/key-labels.json'
import { formatKey } from '../services/cloud'
import { Action, Round, Row, Tap, Txt, styles as s, sub, purple } from '../ui'

function SavedKey() {
  const {
    recall: { cloud },
    lang,
    t,
  } = useSession()
  const [revealed, display] = useState('')
  const [available, allow] = useState(true)
  useEffect(() => {
    if (!revealed) return
    const hide = () => display('')
    const timer = setTimeout(hide, 30000)
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') hide()
    })
    return () => {
      clearTimeout(timer)
      listener.remove()
    }
  }, [revealed])
  if (!available) return null
  if (revealed)
    return (
      <View style={{ gap: 10 }}>
        <Txt
          selectable
          center
          font="Bold"
          size={16}
          style={{ writingDirection: 'ltr', letterSpacing: 0.6 }}
          color={purple}
        >
          {revealed}
        </Txt>
        <Action soft icon="close" text={t('Close')} onPress={() => display('')} />
      </View>
    )
  const reveal = async () => {
    try {
      const auth = await authenticateAsync({
        promptMessage: keyLabels[lang - 1] ?? keyLabels[0],
        cancelLabel: t('Cancel'),
        biometricsSecurityLevel: 'strong',
        disableDeviceFallback: false,
      })
      if (!auth.success) {
        if (!['user_cancel', 'system_cancel', 'app_cancel'].includes(auth.error))
          Alert.alert(
            cloud.copy[0],
            lang === 2
              ? 'फ़ोन का स्क्रीन लॉक सेट करें और दोबारा कोशिश करें।'
              : 'Unlock with your device PIN or biometrics to show this key. Set a screen lock first if needed.',
          )
        return
      }
      const code = await cloud.reveal()
      if (code && AppState.currentState === 'active') display(code)
      if (!code) {
        allow(false)
        Alert.alert(cloud.copy[0], cloud.copy[5])
      }
    } catch {
      Alert.alert(t('Could not save changes.'))
    }
  }
  return <Action soft icon="key" text={keyLabels[lang - 1] ?? keyLabels[0]} onPress={() => void reveal()} />
}
export function CloudMemory() {
  const { recall, t, clearChat, inCall, waiting } = useSession()
  const { cloud } = recall
  const [title, create, useKey, logout, , hint] = cloud.copy
  const [open, expand] = useState(false)
  const [key, edit] = useState('')
  const [generated, show] = useState(false)
  const [input, enter] = useState(false)
  useEffect(() => {
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'background') reset()
    })
    return () => listener.remove()
  }, [])
  const busy = cloud.busy || inCall || waiting
  function reset() {
    edit('')
    show(false)
    enter(false)
  }
  function error() {
    Alert.alert(title, t('Couldn’t connect. Try again.'))
  }
  async function change(code?: string) {
    if (busy) return
    if (await cloud.change(code, generated)) {
      clearChat()
      reset()
      expand(false)
    } else error()
  }
  const failed = cloud.blocked || cloud.syncError
  return (
    <>
      <Row
        icon="cloud"
        title={recall.storage.labels[5]}
        subtext={failed ? t('Couldn’t connect. Try again.') : undefined}
        onPress={() => {
          if (busy) return
          reset()
          expand(!open)
        }}
      />
      {(open || cloud.blocked || (!cloud.connected && !cloud.busy)) && (
        <View style={[s.card, { gap: 12, padding: 15 }]}>
          <Txt size={14} color={sub}>
            {hint}
          </Txt>
          {cloud.connected || cloud.blocked ? (
            <>
              {cloud.connected && !busy && <SavedKey key={cloud.account} />}
              {(cloud.blocked || cloud.syncError) && (
                <Action
                  soft
                  text={t('Try again')}
                  icon="refresh"
                  disabled={busy}
                  onPress={cloud.blocked ? cloud.retry : cloud.reload}
                />
              )}
              {!!cloud.unsent && (
                <Txt color={sub}>
                  {t('Remember on this device')} · {cloud.unsent}
                </Txt>
              )}
              <Action
                soft
                icon="close"
                text={logout}
                disabled={busy || cloud.syncing}
                onPress={() =>
                  Alert.alert(logout + '?', hint + '\n\n' + t('Clear conversation'), [
                    { text: t('Cancel') },
                    { text: logout, onPress: () => void change() },
                  ])
                }
              />
            </>
          ) : !input ? (
            <>
              <Action
                text={create}
                icon="key"
                disabled={busy}
                onPress={() =>
                  void getRandomBytesAsync(32)
                    .then((bytes) => {
                      edit(formatKey(bytes))
                      show(true)
                      enter(true)
                    })
                    .catch(error)
                }
              />
              <Action soft text={useKey} icon="cloud" disabled={busy} onPress={() => enter(true)} />
            </>
          ) : (
            <>
              {generated ? (
                <Txt
                  selectable
                  center
                  font="Bold"
                  size={16}
                  style={{ writingDirection: 'ltr', letterSpacing: 0.6 }}
                  color={purple}
                >
                  {key}
                </Txt>
              ) : (
                <TextInput
                  accessibilityLabel={useKey}
                  value={key}
                  editable={!busy}
                  onChangeText={edit}
                  autoCapitalize="characters"
                  secureTextEntry
                  autoCorrect={false}
                  autoComplete="off"
                  placeholder={useKey}
                  placeholderTextColor={sub}
                  maxLength={60}
                  style={[s.input, { flex: 0 }]}
                />
              )}
              <Action
                text={generated ? t('Save') + ' · ' + title : useKey}
                icon="check"
                disabled={busy || key.replace(/[-\s]/g, '').length !== 32}
                onPress={() =>
                  Alert.alert(generated ? create : useKey, hint + '\n\n' + t('Clear conversation'), [
                    { text: t('Cancel') },
                    { text: t('On'), onPress: () => void change(key) },
                  ])
                }
              />
              <Tap onPress={reset} disabled={busy}>
                <Txt color={sub}>{t('Cancel')}</Txt>
              </Tap>
            </>
          )}
        </View>
      )}
    </>
  )
}

export function CloudSearch({ filter }: { filter: (times?: number[]) => void }) {
  const {
    recall: { cloud, storage, book },
    t,
  } = useSession()
  const [text, edit] = useState('')
  const [busy, wait] = useState(false)
  const label = cloud.copy[4]
  async function search() {
    if (busy || !cloud.notebook || text.trim().length < 2) return
    if (containsSecret(text) || unsafeInstruction(text)) {
      Alert.alert(cloud.copy[0], cloud.copy[5])
      return
    }
    wait(true)
    try {
      // A mixed or device-only book never sends a search query to the cloud.
      if (!storage.locations.chat || !storage.locations.calls) {
        const q = text.trim().normalize('NFKC').toLowerCase()
        filter(
          book.entries
            .filter((e) => [e.text, e.reply].some((v) => v?.normalize('NFKC').toLowerCase().includes(q)))
            .map((e) => e.at),
        )
      } else filter((await cloud.notebook.search(text.trim())).map((e) => e.at))
    } catch {
      Alert.alert(t('Couldn’t connect. Try again.'))
    } finally {
      wait(false)
    }
  }
  return (
    <View style={s.between}>
      <TextInput
        style={s.input}
        editable={!busy}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={sub}
        value={text}
        onChangeText={(v) => {
          edit(v)
          filter()
        }}
        maxLength={180}
        returnKeyType="search"
        onSubmitEditing={() => void search()}
      />
      {!!text && (
        <Round
          icon="close"
          size={36}
          label={t('Cancel')}
          onPress={() => {
            if (!busy) {
              edit('')
              filter()
            }
          }}
        />
      )}
      <Round icon="search" size={40} label={busy ? t('Connecting') : label} onPress={() => void search()} />
    </View>
  )
}
