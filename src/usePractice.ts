import { useCallback, useEffect, useRef, useState } from 'react'
import { closeMicrophone, openMicrophone, play, record, setPlaybackRate, SoundError, wait, type Sound } from './audio.ts'
import type { Item } from './content/lines.ts'
import type { Settings } from './settings.ts'
import type { Clip, VoiceId } from './voices.ts'

/** Where the voice comes from: the site's recordings, or Google for the user's own text. Keep it the same between renders. */
export interface Source {
  load: (voice: VoiceId, clip: string) => Promise<Sound>
  /** Length and word starts; `sound` is null until it has loaded. */
  clip: (voice: VoiceId, clip: string, sound: Sound | null) => Clip
}

/**
 * What is happening: the voice speaks, it is the user's turn, both speak, or
 * the voice and the user's take are played back to compare.
 */
export type Phase = 'idle' | 'voice' | 'you' | 'along' | 'backVoice' | 'backYou'

/** How long the user gets to repeat a clip, in seconds. */
export const turnSeconds = (clip: number, rate: number): number => Math.max(1.5, (clip / rate) * 1.25 + 0.5)

/** Runs the practice of a list of lines: play, wait or record, compare, repeat, move on. */
export function usePractice(items: readonly Item[], source: Source, settings: Settings) {
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [seconds, setSeconds] = useState(0)
  const [round, setRound] = useState(1)
  const [take, setTake] = useState<Sound | null>(null)
  const [problem, setProblem] = useState('')
  const job = useRef<AbortController | null>(null)
  // A running practice reads the settings as they are at each step.
  const latest = useRef(settings)
  useEffect(() => {
    latest.current = settings
    setPlaybackRate(settings.rate)
  })

  const { voice } = settings
  const [sound, setSound] = useState<{ clip: string; sound: Sound } | null>(null)
  useEffect(() => {
    let current = true
    source.load(voice, items[index].clip).then(
      (loaded) => current && setSound({ clip: items[index].clip, sound: loaded }),
      () => {}, // Playing it says so.
    )
    return () => {
      current = false
    }
  }, [voice, items, index, source])

  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => () => {
    if (take) URL.revokeObjectURL(take.url)
  }, [take])

  const stop = useCallback(() => job.current?.abort(), [])

  /** Runs `work` in place of whatever is running now, and tidies up when it ends or is stopped. */
  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    job.current?.abort()
    const mine = new AbortController()
    job.current = mine
    setProblem('')
    try {
      await work(mine.signal)
    } catch (error) {
      if (!mine.signal.aborted) {
        console.warn('Practice stopped', error)
        setProblem(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'The browser held the sound back. Press Play again.'
            : error instanceof SoundError ? error.message
            : 'This recording did not load. Check your connection and try again.',
        )
      }
    }
    if (job.current !== mine) return
    job.current = null
    setPhase('idle')
    setSeconds(0)
    setRound(1)
  }

  const sayVoice = async (name: Phase, clip: string, signal: AbortSignal) => {
    const loaded = await source.load(latest.current.voice, clip)
    signal.throwIfAborted()
    setSeconds(0)
    setPhase(name)
    await play(loaded, latest.current.rate, signal, setSeconds)
    return loaded
  }

  const playTake = async (sound: Sound, signal: AbortSignal) => {
    setSeconds(0)
    setPhase('backYou')
    await play(sound, 1, signal, setSeconds)
  }

  const turn = async (clip: string, microphone: MediaStream | null, signal: AbortSignal) => {
    const speak = async () => {
      if (latest.current.mode === 'along') {
        await sayVoice('along', clip, signal)
        // The user finishes a little after the voice.
        if (microphone) await wait(0.4, signal)
        return
      }
      const { seconds } = await source.load(latest.current.voice, clip)
      setSeconds(0)
      setPhase('you')
      await wait(turnSeconds(seconds, latest.current.rate), signal, setSeconds)
    }
    if (latest.current.mode === 'after') await sayVoice('voice', clip, signal)
    if (!microphone) return speak()
    const recorded = await record(microphone, speak)
    signal.throwIfAborted()
    setTake(recorded)
    await sayVoice('backVoice', clip, signal)
    await playTake(recorded, signal)
  }

  const begin = () =>
    run(async (signal) => {
      let microphone: MediaStream | null = null
      try {
        if (latest.current.record) {
          try {
            microphone = await openMicrophone(latest.current.mode === 'along')
          } catch (error) {
            console.warn('No microphone', error)
            setProblem('No microphone, so this round is not recorded. Allow it in the browser to hear yourself.')
          }
          signal.throwIfAborted()
        }
        for (let at = index; ; at++) {
          for (let n = 1; n <= latest.current.times; n++) {
            setRound(n)
            await turn(items[at].clip, microphone, signal)
          }
          if (!latest.current.moveOn || at + 1 >= items.length) return
          await wait(0.5, signal)
          setIndex(at + 1)
          setTake(null)
        }
      } finally {
        closeMicrophone(microphone)
      }
    })

  const goTo = (next: number) => {
    stop()
    setIndex((next + items.length) % items.length)
    setTake(null)
    setProblem('')
  }

  return {
    index,
    phase,
    seconds,
    round,
    take,
    problem,
    /** The current line's recording, once it has loaded */
    sound: sound?.clip === items[index].clip ? sound.sound : null,
    stop,
    goTo,
    toggle: () => (phase === 'idle' ? void begin() : stop()),
    playVoice: () => void run(async (signal) => void (await sayVoice('backVoice', items[index].clip, signal))),
    playTake: () => {
      if (take) void run((signal) => playTake(take, signal))
    },
    dropTake: () => {
      stop()
      setTake(null)
      setProblem('')
    },
  }
}
