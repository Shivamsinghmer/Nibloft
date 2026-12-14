import languageRows from './languages.json'
import studyContent from './study.json'

// Each question and project has a fixed shape in the shared content files.
// Keep the tuple layout here so screens can use the data without local casts.
export type Question = [prompt: string, options: string[], answer: number, explanation: string, hint: string]
type Stage = [name: string, description: string, icon: string, subjects: string[]]
type Project = [
  name: string,
  description: string,
  title: string,
  instructions: string,
  fields: string[],
  hint: string,
  followUp: string,
]
type StudyContent = {
  classes: string[][]
  routes: Stage[]
  schoolTasks: Record<number, Question[]>
  projects: Project[][]
}
type LanguageRow = [
  locale: string,
  english: string,
  display: string,
  script: string,
  examples: string[] | null,
  provider?: 'world',
]
export const study = studyContent as unknown as StudyContent
// Index zero is reserved for automatic detection on the API. Mobile choices start at one.
export const languages = languageRows as LanguageRow[]
