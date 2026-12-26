import { getTheme, TAB_NAMES, tabsOf, type Tab } from '../content/lines.ts'
import type { Settings } from '../settings.ts'
import { Dictation } from './Dictation.tsx'
import { Practice } from './Practice.tsx'
import { Quiz } from './Quiz.tsx'
import { Segmented } from './Segmented.tsx'

interface Props {
  id: string
  tab: Tab
  settings: Settings
  keysOn: boolean
  onTab: (tab: Tab) => void
  onChange: (change: Partial<Settings>) => void
}

/** One theme: how to make the sound, and its tabs. */
export function ThemePage({ id, tab, settings, keysOn, onTab, onChange }: Props) {
  const theme = getTheme(id)!
  return (
    <main className="theme-page">
      <div className="theme-head">
        <a className="text-link" href="#/">All themes</a>
        <h1>
          {theme.ipa && <span className="theme-ipa">{theme.ipa}</span>}
          <span>{theme.name}</span>
        </h1>
        <p>{theme.tip}</p>
      </div>
      <div className="tabs">
        <Segmented label="What to practise" options={tabsOf(theme).map((t) => ({ id: t, name: TAB_NAMES[t] }))} value={tab} onChange={onTab} />
      </div>
      {/* Keyed, so another tab or theme starts afresh and stops what was playing. */}
      {tab === 'quiz' ? (
        <Quiz key={id} theme={theme} settings={settings} keysOn={keysOn} />
      ) : tab === 'dictation' ? (
        <Dictation key={id} theme={theme} settings={settings} keysOn={keysOn} onChange={onChange} />
      ) : (
        <Practice key={`${id}/${tab}`} theme={theme} tab={tab} settings={settings} keysOn={keysOn} onChange={onChange} />
      )}
    </main>
  )
}
