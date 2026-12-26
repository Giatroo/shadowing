import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { loadRecording, play, setPlaybackRate } from '../audio.ts'
import { spokenLines, type Item } from '../content/lines.ts'
import type { Theme } from '../content/types.ts'
import { check, type Result } from '../dictation.ts'
import { shuffle } from '../quiz.ts'
import type { Settings } from '../settings.ts'
import { formatKey, withKey } from '../shortcuts.ts'
import { useShortcuts } from '../useShortcuts.ts'
import { getClip, wordAt } from '../voices.ts'
import { Marked, MarkedIpa } from './Marked.tsx'
import { SpeedSlider } from './SpeedSlider.tsx'
import { PlayIcon } from './icons.tsx'

interface Props {
  theme: Theme
  settings: Settings
  keysOn: boolean
  onChange: (change: Partial<Settings>) => void
}

const englishWords = (item: Item): string[] => item.english.map((word) => word.map((s) => s.text).join(''))

function summary({ said, typed, perfect }: Result): string {
  if (perfect) return 'Yes, every word.'
  if (!typed.length) return 'Here it is.'
  const right = said.filter((w) => w.right).length
  const extra = right === said.length ? ', but you wrote more than was said' : ''
  return `${right} of ${said.length} words right${extra}.`
}

/** The voice says a line that isn't shown; type it, then compare. A round goes through every line of the theme once. */
export function Dictation({ theme, settings, keysOn, onChange }: Props) {
  const lines = useMemo(() => spokenLines(theme), [theme])
  const [round, setRound] = useState(() => shuffle([...lines]))
  const [at, setAt] = useState(0)
  const [heard, setHeard] = useState(false)
  const [text, setText] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [score, setScore] = useState({ right: 0, done: 0 })
  const [seconds, setSeconds] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => setPlaybackRate(settings.rate), [settings.rate])

  const item = round[at]
  const last = at + 1 === round.length

  const say = async (line: Item) => {
    job.current?.abort()
    const mine = (job.current = new AbortController())
    setProblem('')
    try {
      const sound = await loadRecording(settings.voice, line.clip)
      mine.signal.throwIfAborted()
      setHeard(true)
      await play(sound, settings.rate, mine.signal, setSeconds)
    } catch (error) {
      if (mine.signal.aborted) return
      console.warn('Could not play the line', error)
      setProblem('This recording did not load. Check your connection and try again.')
    }
    setSeconds(null)
  }

  /** Plays the line and leaves the user in the box, ready to type. */
  const listen = () => {
    void say(item)
    input.current?.focus()
  }

  const answer = () => {
    if (!heard || result) return
    const checked = check(englishWords(item), text)
    // Drawn at once, so that the button is there to take the focus: Enter then goes on.
    flushSync(() => {
      setResult(checked)
      setScore((s) => ({ right: s.right + Number(checked.perfect), done: s.done + 1 }))
    })
    nextButton.current?.focus()
  }

  const next = () => {
    const following = last ? shuffle([...lines]) : round
    const place = last ? 0 : at + 1
    // Drawn at once: phones only open the keyboard for a box focused during the tap.
    flushSync(() => {
      if (last) {
        setRound(following)
        setScore({ right: 0, done: 0 })
      }
      setAt(place)
      setHeard(false)
      setText('')
      setResult(null)
      setSeconds(null)
    })
    void say(following[place])
    input.current?.focus()
  }

  const keys = useShortcuts(
    { ...settings.shortcuts, enabled: settings.shortcuts.enabled && keysOn },
    {
      playStop: () => (result ? next() : listen()),
      next: () => {
        if (result) next()
      },
      playVoice: listen,
    },
  )

  const spoken = result && seconds !== null ? wordAt(getClip(settings.voice, item.clip).words, seconds) : -1
  const message = problem || (result ? summary(result) : heard ? 'Type what you heard.' : '')
  return (
    <section className="quiz" aria-label="Dictation">
      <div className="quiz-head">
        <span>{at + 1} of {round.length}</span>
        {score.done > 0 && <span>{score.right} right out of {score.done}</span>}
      </div>
      <div className="quiz-ask">
        <button type="button" className="main-button" title={withKey('Play the line', keys.playVoice)} onClick={listen}>
          <PlayIcon />
          {heard ? 'Play again' : 'Play the line'}
        </button>
        <span role="status">{message}</span>
      </div>

      {result ? (
        <div className="dictation-answer">
          <p className="stage-english">
            {item.english.map((word, i) => (
              <span key={i} className={result.said[i].right || !result.typed.length ? undefined : 'is-missed'}><Marked segments={word} /></span>
            ))}
          </p>
          <p className="stage-ipa">
            {item.ipa.map((word, i) => <MarkedIpa key={i} segments={word} spoken={i === spoken} />)}
          </p>
          {!result.perfect && result.typed.length > 0 && (
            <p className="dictation-typed">
              You wrote: {result.typed.map((word, i) => <span key={i}>{i > 0 && ' '}{word.right ? word.text : <s>{word.text}</s>}</span>)}
            </p>
          )}
        </div>
      ) : (
        <form
          className="dictation-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim()) answer()
            else listen()
          }}
        >
          <input
            ref={input}
            type="text"
            aria-label="What you heard"
            value={text}
            // The browser must not finish or correct the words.
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !e.shiftKey) return
              e.preventDefault()
              listen()
            }}
          />
          {/* Not a submit button: Enter in the empty box plays the line, and must not give it away. */}
          <button type="button" className="text-button" disabled={!heard} onClick={answer}>{text.trim() ? 'Check' : 'Show the line'}</button>
        </form>
      )}

      <div className="dictation-foot">
        <SpeedSlider
          named
          rate={settings.rate}
          onChange={(rate) => onChange({ rate })}
          title={`Speed (${[keys.speedDown, keys.speedUp].filter(Boolean).map(formatKey).join(' / ') || 'no keys'})`}
        />
        {result ? (
          <button ref={nextButton} type="button" className="main-button" title={withKey(last ? 'New round' : 'Next', keys.next)} onClick={next}>{last ? 'New round' : 'Next'}</button>
        ) : (
          <span className="dictation-keys">Enter checks. Shift + Enter plays it again.</span>
        )}
      </div>
    </section>
  )
}
