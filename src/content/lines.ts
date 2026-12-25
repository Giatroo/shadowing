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
  ipa: Segment[][]
}

export type PracticeTab = 'pairs' | 'phrases' | 'sentences' | 'twisters'
export type Tab = PracticeTab | 'quiz'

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

/** A quiz word is heard inside "Say …": a voice says single words less clearly. */
export const quizClip = (word: Line): string => `say-${clipId(word[0])}`

export const TAB_NAMES: Record<Tab, string> = {
  pairs: 'Words',
  phrases: 'Phrases',
  sentences: 'Sentences',
  twisters: 'Twisters',
  quiz: 'Which word?',
}

export function tabsOf(theme: Theme): Tab[] {
  const tabs = (['pairs', 'phrases', 'sentences', 'twisters'] as const).filter((t) => theme[t]?.length)
  return theme.pairs?.length ? [...tabs, 'quiz'] : tabs
}

/** What the voice has to record: every line, every pair and every quiz word. */
export function recordings(): { clip: string; text: string; ipa: string }[] {
  const all = new Map<string, { clip: string; text: string; ipa: string }>()
  const add = (clip: string, text: string, ipa: string) => {
    const known = all.get(clip)
    if (known && known.ipa !== ipa) throw new Error(`Two lines share the recording ${clip}: /${known.ipa}/ and /${ipa}/`)
    all.set(clip, { clip, text, ipa })
  }
  for (const theme of THEMES) {
    for (const tab of ['phrases', 'sentences', 'twisters'] as const) {
      for (const [english, ipa] of theme[tab] ?? []) add(clipId(english), plain(english), plain(ipa))
    }
    for (const [a, b] of theme.pairs ?? []) {
      add(pairItem([a, b]).clip, `${a[0]}, ${b[0]}.`, `${a[1]}, ${b[1]}.`)
      for (const word of [a, b]) add(quizClip(word), `Say ${word[0]}.`, `seɪ ${word[1]}.`)
    }
  }
  return [...all.values()]
}
