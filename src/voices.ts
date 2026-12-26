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
}

const clips = CLIPS as Record<string, Record<VoiceId, Clip>>

export const getClip = (voice: VoiceId, clip: string): Clip => clips[clip][voice]
export const voiceName = (id: VoiceId): string => VOICES.find((v) => v.id === id)?.name ?? id

/** The word being said `seconds` into the clip. */
export const wordAt = (words: readonly number[], seconds: number): number => words.findLastIndex((start) => start <= seconds)
