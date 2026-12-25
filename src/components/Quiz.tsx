import { useEffect, useRef, useState } from 'react'
import { loadRecording, play } from '../audio.ts'
import { quizClip } from '../content/lines.ts'
import type { Line, Theme } from '../content/types.ts'
import type { Settings } from '../settings.ts'
import { withKey } from '../shortcuts.ts'
import { useShortcuts } from '../useShortcuts.ts'
import { pickVoice } from '../voices.ts'
import { PlayIcon } from './icons.tsx'

interface Props {
  theme: Theme
  settings: Settings
  keysOn: boolean
}

const coin = (): 0 | 1 => (Math.random() < 0.5 ? 0 : 1)

/** The voice says one word of a pair; pick the one you heard. */
export function Quiz({ theme, settings, keysOn }: Props) {
  const pairs = theme.pairs ?? []
  const [at, setAt] = useState(0)
  const [said, setSaid] = useState(coin)
  const [heard, setHeard] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState({ right: 0, done: 0 })
  const [problem, setProblem] = useState('')
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])

  const pair = pairs[at % pairs.length]
  const answered = picked !== null

  const say = async (words: readonly [Line, Line], which: number) => {
    job.current?.abort()
    const mine = (job.current = new AbortController())
    setProblem('')
    try {
      const clips = words.map(quizClip)
      const sound = await loadRecording(pickVoice(settings.voice, clips), clips[which])
      setHeard(true)
      await play(sound, settings.rate, mine.signal)
    } catch (error) {
      if (mine.signal.aborted) return
      console.warn('Could not play the word', error)
      setProblem('This recording did not load. Check your connection and try again.')
    }
  }

  const pick = (which: number) => {
    if (!pair[which] || !heard) return
    if (answered) return void say(pair, which)
    setPicked(which)
    setScore((s) => ({ right: s.right + Number(which === said), done: s.done + 1 }))
  }
  const next = () => {
    const target = coin()
    setAt(at + 1)
    setSaid(target)
    setPicked(null)
    setHeard(false)
    void say(pairs[(at + 1) % pairs.length], target)
  }

  const keys = useShortcuts(
    { ...settings.shortcuts, enabled: settings.shortcuts.enabled && keysOn },
    {
      playStop: () => (answered ? next() : void say(pair, said)),
      next: () => {
        if (answered) next()
      },
      playVoice: () => void say(pair, said),
      firstWord: () => pick(0),
      secondWord: () => pick(1),
    },
  )

  const message = problem || (answered ? `${picked === said ? 'Yes, it was' : 'Not this time. It was'} ${pair[said][0]}.` : heard ? 'Which word did you hear?' : '')
  return (
    <section className="quiz" aria-label="Which word?">
      <div className="quiz-head">
        <span>Pair {(at % pairs.length) + 1} of {pairs.length}</span>
        {score.done > 0 && <span>{score.right} right out of {score.done}</span>}
      </div>
      <div className="quiz-ask">
        <button type="button" className="main-button" title={withKey('Play the word', keys.playVoice)} onClick={() => void say(pair, said)}>
          <PlayIcon />
          Play the word
        </button>
        <span role="status">{message}</span>
      </div>
      <div className="quiz-words">
        {pair.map(([word, ipa], i) => (
          <button
            key={word}
            type="button"
            className={answered && i === said ? 'is-said' : answered && i === picked ? 'is-wrong' : undefined}
            disabled={!heard}
            title={withKey(answered ? 'Hear it again' : word, i ? keys.secondWord : keys.firstWord)}
            onClick={() => pick(i)}
          >
            <span className="quiz-word">{word}</span>
            {(settings.showIpa || answered) && <span className="quiz-ipa">/{ipa}/</span>}
            <span className="quiz-note">{answered ? (i === said ? 'This one was said' : i === picked ? 'You picked this' : '') : ''}</span>
          </button>
        ))}
      </div>
      <div className="quiz-foot">
        <span>{answered ? 'Press either word to hear it again.' : 'Only one of the two is said.'}</span>
        <button type="button" className="text-button" disabled={!answered} onClick={next}>Next pair</button>
      </div>
    </section>
  )
}
