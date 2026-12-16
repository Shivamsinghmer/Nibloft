import { Image, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import logos from '../data/app-logos.json'

const files = {
  tasks: require('../../assets/integrations/tasks.png'),
  docs: require('../../assets/integrations/docs.png'),
  sheets: require('../../assets/integrations/sheets.png'),
  slides: require('../../assets/integrations/slides.png'),
}
export type Mark = keyof typeof logos | keyof typeof files
export const googleApps: Mark[] = ['gmail', 'calendar', 'tasks', 'drive', 'docs', 'sheets', 'slides']
const names: Record<Mark, string> = {
  google: 'Google',
  gmail: 'Gmail',
  calendar: 'Google Calendar',
  tasks: 'Google Tasks',
  drive: 'Google Drive',
  slack: 'Slack',
  docs: 'Google Docs',
  sheets: 'Google Sheets',
  slides: 'Google Slides',
}
export function marksIn(text: string) {
  const found = ([...googleApps, 'slack'] as Mark[]).filter((k) => text.includes(names[k]))
  if (text.includes('Google') && !found.some((k) => names[k].startsWith('Google'))) found.unshift('google')
  return found
}
export function AppMark({ name, size = 22 }: { name: Mark; size?: number }) {
  return (
    <View
      accessible={false}
      style={{
        height: size + 10,
        width: size + 10,
        borderRadius: (size + 10) * 0.34,
        backgroundColor: 'white',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {name in files ? (
        <Image
          accessible={false}
          source={files[name as keyof typeof files]}
          resizeMode="contain"
          style={{ width: size, height: size }}
        />
      ) : (
        <SvgXml xml={logos[name as keyof typeof logos]} width={size} height={size} />
      )}
    </View>
  )
}
export function AppMarks({
  names,
  size = 18,
  overlap = 6,
}: {
  names: Mark[]
  size?: number
  overlap?: number
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, flexWrap: 'wrap' }}>
      {names.map((name, i) => (
        <View key={name + i} style={{ marginStart: i ? -overlap : 0 }}>
          <AppMark name={name} size={size} />
        </View>
      ))}
    </View>
  )
}
