import CLIPS from './content/clips.json' with { type: 'json' }

export type VoiceId = 'emma' | 'fable'

export const VOICES: readonly { id: VoiceId; name: string }[] = [
  { id: 'emma', name: 'Emma' },
  { id: 'fable', name: 'Fable' },
]

interface Clip {
  seconds: number
  /** When each IPA word starts, in seconds */
  words: number[]
  /** The automatic checks doubted this recording. */
  flagged?: boolean
}

const clips = CLIPS as Record<string, Record<VoiceId, Clip>>

export const getClip = (voice: VoiceId, clip: string): Clip => clips[clip][voice]
export const voiceName = (id: VoiceId): string => VOICES.find((v) => v.id === id)?.name ?? id

/**
 * The voice that says these clips: the chosen one, unless one of its
 * recordings is doubtful and the other voice has good ones. Clips heard side
 * by side go in together, so the voice never gives an answer away.
 */
export function pickVoice(chosen: VoiceId, names: readonly string[]): VoiceId {
  const good = (voice: VoiceId) => names.every((name) => !clips[name]?.[voice]?.flagged)
  if (good(chosen)) return chosen
  return VOICES.find((v) => good(v.id))?.id ?? chosen
}

/** The word being said `seconds` into the clip. */
export const wordAt = (words: readonly number[], seconds: number): number => words.findLastIndex((start) => start <= seconds)
