import { GROUPS } from './themes.ts'
import type { Line, Theme } from './types.ts'

/** A stretch of text; `mark` is 1 or 2 when it carries the theme's first or second sound. */
export interface Segment {
  text: string
  mark: 0 | 1 | 2
}

/** One thing to say: its words in English and IPA, and the id of its recording. */
export interface Item {
  clip: string
  english: Segment[][]
  /** A word without IPA is empty; only the user's own text has those. */
  ipa: Segment[][]
  /** Which words can be said in another way, in the user's own text */
  swaps?: boolean[]
}

export type PracticeTab = 'pairs' | 'phrases' | 'sentences' | 'twisters'
export type Tab = PracticeTab | 'quiz' | 'dictation'

export const THEMES: readonly Theme[] = GROUPS.flatMap((g) => g.themes)
export const getTheme = (id: string): Theme | undefined => THEMES.find((t) => t.id === id)
export const isReady = (theme: Theme): boolean => Boolean(theme.sentences?.length)

/** "wr[o]ng" → wr, o (mark 1), ng */
export function parseWord(word: string): Segment[] {
  const segments: Segment[] = []
  for (const [part] of word.matchAll(/\[[^\]]*\]|\{[^}]*\}|[^[{]+/g)) {
    if (part[0] === '[') segments.push({ text: part.slice(1, -1), mark: 1 })
    else if (part[0] === '{') segments.push({ text: part.slice(1, -1), mark: 2 })
    else segments.push({ text: part, mark: 0 })
  }
  return segments
}

export const parseLine = (line: string): Segment[][] => line.split(' ').map(parseWord)
export const plain = (line: string): string => line.replace(/[[\]{}]/g, '')

/** File name of a recording: "I’ll be there." → "ill-be-there" */
export const clipId = (english: string): string =>
  plain(english)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '')

const lineItem = ([english, ipa]: Line): Item => ({ clip: clipId(english), english: parseLine(english), ipa: parseLine(ipa) })

/** Both words of a pair, said one after the other. */
const pairItem = ([a, b]: readonly [Line, Line]): Item => ({
  clip: `pair-${clipId(a[0])}-${clipId(b[0])}`,
  english: [[{ text: a[0], mark: 1 }], [{ text: b[0], mark: 2 }]],
  ipa: [[{ text: a[1], mark: 1 }], [{ text: b[1], mark: 2 }]],
})

export function itemsOf(theme: Theme, tab: PracticeTab): Item[] {
  return tab === 'pairs' ? (theme.pairs ?? []).map(pairItem) : (theme[tab] ?? []).map(lineItem)
}

/** Every phrase, sentence and twister, for dictation. */
export const spokenLines = (theme: Theme): Item[] => (['phrases', 'sentences', 'twisters'] as const).flatMap((tab) => itemsOf(theme, tab))

export const wordClip = (word: Line): string => `word-${clipId(word[0])}`

export const TAB_NAMES: Record<Tab, string> = {
  pairs: 'Words',
  phrases: 'Phrases',
  sentences: 'Sentences',
  twisters: 'Twisters',
  quiz: 'Which word?',
  dictation: 'Dictation',
}

export function tabsOf(theme: Theme): Tab[] {
  const tabs = (['pairs', 'phrases', 'sentences', 'twisters'] as const).filter((t) => theme[t]?.length)
  return theme.pairs?.length ? [...tabs, 'quiz', 'dictation'] : [...tabs, 'dictation']
}

export interface Recording {
  clip: string
  text: string
  ipa: string
  /** A pair is joined from the recordings of its two words. */
  parts?: string[]
}

/** What the voice has to record: every line, every word of a pair, and the pairs. */
export function recordings(): Recording[] {
  const all = new Map<string, Recording>()
  const add = (recording: Recording) => {
    const known = all.get(recording.clip)
    if (known && known.ipa !== recording.ipa) throw new Error(`Two lines share the recording ${known.clip}: /${known.ipa}/ and /${recording.ipa}/`)
    all.set(recording.clip, recording)
  }
  for (const theme of THEMES) {
    for (const tab of ['phrases', 'sentences', 'twisters'] as const) {
      for (const [english, ipa] of theme[tab] ?? []) add({ clip: clipId(english), text: plain(english), ipa: plain(ipa) })
    }
    for (const pair of theme.pairs ?? []) {
      for (const word of pair) add({ clip: wordClip(word), text: `${word[0]}.`, ipa: `${word[1]}.` })
      const [a, b] = pair
      add({ clip: pairItem(pair).clip, text: `${a[0]}, ${b[0]}.`, ipa: `${a[1]}, ${b[1]}.`, parts: pair.map(wordClip) })
    }
  }
  return [...all.values()]
}
