import { useMemo } from 'react'
import { loadRecording } from '../audio.ts'
import { getTheme, itemsOf, TAB_NAMES, tabsOf, type Tab } from '../content/lines.ts'
import type { Settings } from '../settings.ts'
import type { Source } from '../usePractice.ts'
import { getClip } from '../voices.ts'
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

const RECORDINGS: Source = { load: loadRecording, clip: getClip }

/** One theme: how to make the sound, and its tabs. */
export function ThemePage({ id, tab, settings, keysOn, onTab, onChange }: Props) {
  const theme = getTheme(id)!
  const items = useMemo(() => (tab === 'quiz' || tab === 'dictation' ? [] : itemsOf(theme, tab)), [theme, tab])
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
        <Practice key={`${id}/${tab}`} name="this theme" items={items} source={RECORDINGS} pairs={tab === 'pairs'} settings={settings} keysOn={keysOn} onChange={onChange} />
      )}
    </main>
  )
}
