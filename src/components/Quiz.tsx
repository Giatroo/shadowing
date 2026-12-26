import { useEffect, useRef, useState } from 'react'
import { loadRecording, play } from '../audio.ts'
import { wordClip } from '../content/lines.ts'
import type { Line, Theme } from '../content/types.ts'
import { newRound } from '../quiz.ts'
import type { Settings } from '../settings.ts'
import { withKey } from '../shortcuts.ts'
import { useShortcuts } from '../useShortcuts.ts'
import { PlayIcon } from './icons.tsx'

interface Props {
  theme: Theme
  settings: Settings
  keysOn: boolean
}

const NO_PAIRS: NonNullable<Theme['pairs']> = []

/** The voice says one word of a pair; pick the one you heard. A round asks for both words of every pair. */
export function Quiz({ theme, settings, keysOn }: Props) {
  const pairs = theme.pairs ?? NO_PAIRS
  const [round, setRound] = useState(() => newRound(pairs.length))
  const [at, setAt] = useState(0)
  const [heard, setHeard] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState({ right: 0, done: 0 })
  const [problem, setProblem] = useState('')
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])

  /** The two words as they stand on the page, and which of them is said */
  const ask = ({ pair, said, swapped }: (typeof round)[number]) => {
    const [a, b] = pairs[pair]
    return swapped ? { words: [b, a] as const, said: 1 - said } : { words: [a, b] as const, said }
  }
  const { words: pair, said } = ask(round[at])
  const answered = picked !== null
  const last = at + 1 === round.length

  const say = async (words: readonly [Line, Line], which: number) => {
    job.current?.abort()
    const mine = (job.current = new AbortController())
    setProblem('')
    try {
      const sound = await loadRecording(settings.voice, wordClip(words[which]))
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
    const questions = last ? newRound(pairs.length) : round
    const following = last ? 0 : at + 1
    if (last) {
      setRound(questions)
      setScore({ right: 0, done: 0 })
    }
    setAt(following)
    setPicked(null)
    setHeard(false)
    const question = ask(questions[following])
    void say(question.words, question.said)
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
        <span>{at + 1} of {round.length}</span>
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
        <button type="button" className="text-button" disabled={!answered} onClick={next}>{last ? 'New round' : 'Next'}</button>
      </div>
    </section>
  )
}
