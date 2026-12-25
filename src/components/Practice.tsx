import { useMemo } from 'react'
import { itemsOf, type Item, type PracticeTab } from '../content/lines.ts'
import type { Theme } from '../content/types.ts'
import { MODES, type Mode, type Settings } from '../settings.ts'
import { formatKey, withKey } from '../shortcuts.ts'
import { turnSeconds, usePractice, type Phase } from '../usePractice.ts'
import { useShortcuts } from '../useShortcuts.ts'
import { getClip, voiceName, wordAt } from '../voices.ts'
import { Marked, MarkedIpa } from './Marked.tsx'
import { Segmented } from './Segmented.tsx'
import { SpeedSlider } from './SpeedSlider.tsx'
import { Track } from './Track.tsx'
import { NextIcon, PlayIcon, PreviousIcon, StopIcon } from './icons.tsx'

interface Props {
  theme: Theme
  tab: PracticeTab
  settings: Settings
  /** Off while a dialog is open, so its keys don't also act here */
  keysOn: boolean
  onChange: (change: Partial<Settings>) => void
}

const textOf = (item: Item, separator: string): string =>
  item.english.map((word) => word.map((s) => s.text).join('')).join(separator)

const STATUS: Record<Exclude<Phase, 'idle'>, string> = {
  voice: 'Listen',
  you: 'Your turn',
  along: 'Speak along',
  backVoice: 'Playing the voice',
  backYou: 'Playing your recording',
}

/** Practise the lines of one tab: hear a line, say it, and compare if recording is on. */
export function Practice({ theme, tab, settings, keysOn, onChange }: Props) {
  const items = useMemo(() => itemsOf(theme, tab), [theme, tab])
  const practice = usePractice(items, settings)
  const { index, phase, seconds, take, sound } = practice
  const item = items[index]
  const clip = getClip(practice.voice, item.clip)
  const idle = phase === 'idle'
  const voiceSpeaks = phase === 'voice' || phase === 'along' || phase === 'backVoice'
  const youSpeak = phase === 'you' || phase === 'along'

  const setMode = (mode: Mode) => {
    practice.dropTake()
    onChange({ mode })
  }
  const keys = useShortcuts(
    { ...settings.shortcuts, enabled: settings.shortcuts.enabled && keysOn },
    {
      playStop: practice.toggle,
      previous: () => practice.goTo(index - 1),
      next: () => practice.goTo(index + 1),
      playVoice: practice.playVoice,
      playYou: practice.playTake,
      toggleMode: () => setMode(settings.mode === 'after' ? 'along' : 'after'),
    },
  )

  // Both words of a pair light up one after the other in English too; elsewhere English and IPA words don't line up.
  const spoken = voiceSpeaks ? wordAt(clip.words, seconds) : -1
  const voiceProgress = voiceSpeaks ? seconds / clip.seconds : 0
  const youProgress =
    phase === 'you' ? seconds / turnSeconds(clip.seconds, settings.rate)
    : phase === 'along' ? voiceProgress
    : phase === 'backYou' && take ? seconds / take.seconds
    : 0

  const recording = settings.record && youSpeak
  const status = idle
    ? practice.problem ||
      (take ? 'Compare the two, or go again.' : settings.mode === 'after' ? 'Press Play, listen, then say it.' : 'Press Play and speak with the voice.')
    : STATUS[phase] + (recording && !practice.problem ? '. Recording…' : '')

  return (
    <div className="work">
      <nav className="lines" aria-label="Lines in this theme">
        {items.map((line, i) => (
          <button
            key={line.clip}
            type="button"
            aria-current={i === index}
            title={i === index ? 'Press again to play' : undefined}
            onClick={() => (i === index ? practice.toggle() : practice.goTo(i))}
          >
            {textOf(line, tab === 'pairs' ? ' · ' : ' ')}
          </button>
        ))}
      </nav>

      <section className="stage" aria-label="Practice">
        <div className="stage-text">
          <p className="stage-position">{index + 1} of {items.length} · {voiceName(practice.voice)}</p>
          <p className="stage-english">
            {item.english.map((word, i) => (
              <span key={i} className={tab === 'pairs' && i === spoken ? 'is-spoken' : undefined}><Marked segments={word} /></span>
            ))}
          </p>
          {settings.showIpa && (
            <p className="stage-ipa">
              {item.ipa.map((word, i) => <MarkedIpa key={i} segments={word} spoken={i === spoken} />)}
            </p>
          )}
        </div>

        <div className="tracks">
          <div className="tracks-head">
            <span role="status" className={`status-text${idle ? '' : ' is-on'}${youSpeak || phase === 'backYou' ? ' is-you' : ''}`}>{status}</span>
            {settings.times > 1 && <span className="round">Round {practice.round} of {settings.times}</span>}
          </div>
          <Track
            label="Voice"
            who="voice"
            bars={sound?.bars}
            progress={voiceProgress}
            play={{ label: 'Play the voice', title: withKey('Play the voice', keys.playVoice), disabled: false, run: practice.playVoice }}
          />
          <Track
            label="You"
            who="you"
            bars={take?.bars}
            progress={youProgress}
            play={{
              label: 'Play your recording',
              title: settings.record ? withKey('Play your recording', keys.playYou) : 'Turn on “Record me” to hear yourself',
              disabled: !take,
              run: practice.playTake,
            }}
          />
        </div>

        <footer className="stage-foot">
          <Segmented label="When to speak" options={MODES} value={settings.mode} title={withKey('When to speak', keys.toggleMode)} onChange={setMode} />
          <SpeedSlider
            named
            rate={settings.rate}
            onChange={(rate) => onChange({ rate })}
            title={`Speed (${[keys.speedDown, keys.speedUp].filter(Boolean).map(formatKey).join(' / ') || 'no keys'})`}
          />
          <div className="transport">
            <button type="button" className="icon-button" aria-label="Previous" title={withKey('Previous', keys.previous)} onClick={() => practice.goTo(index - 1)}>
              <PreviousIcon />
            </button>
            <button type="button" className="main-button" title={withKey(idle ? 'Play' : 'Stop', keys.playStop)} onClick={practice.toggle}>
              {idle ? <PlayIcon /> : <StopIcon />}
              {idle ? 'Play' : 'Stop'}
            </button>
            <button type="button" className="icon-button" aria-label="Next" title={withKey('Next', keys.next)} onClick={() => practice.goTo(index + 1)}>
              <NextIcon />
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}
