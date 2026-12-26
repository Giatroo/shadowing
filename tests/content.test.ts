import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { clipId, getTheme, isReady, itemsOf, parseLine, plain, recordings, tabsOf, THEMES } from '../src/content/lines.ts'
import CLIPS from '../src/content/clips.json' with { type: 'json' }

const ready = THEMES.filter(isReady)
const linesOf = (id: string) => {
  const t = getTheme(id)!
  return [...(t.phrases ?? []), ...(t.sentences ?? []), ...(t.twisters ?? []), ...(t.pairs ?? []).flat()]
}
const count = (line: string, bracket: string) => line.split(bracket).length - 1
const connected = new Set(['linking-r', 'intrusive-r', 'joining', 'weak-forms', 'dropped-sounds', 'changing-sounds'])

describe('parsing', () => {
  it('splits a line into words and marked segments', () => {
    expect(parseLine('T[o]m c{augh}t')).toEqual([
      [{ text: 'T', mark: 0 }, { text: 'o', mark: 1 }, { text: 'm', mark: 0 }],
      [{ text: 'c', mark: 0 }, { text: 'augh', mark: 2 }, { text: 't', mark: 0 }],
    ])
  })

  it('names recordings after their line', () => {
    expect(clipId('I’ll b[e] there.')).toBe('ill-be-there')
  })
})

describe('themes', () => {
  it('has 31 themes, all ready, with unique ids', () => {
    expect(THEMES).toHaveLength(31)
    expect(ready).toHaveLength(31)
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(31)
  })

  it.each(ready.map((t) => [t.id, t] as const))('%s has a tip, at least six sentences, and phrases or twisters', (_id, t) => {
    expect(t.tip).toBeTruthy()
    expect(t.sentences!.length).toBeGreaterThanOrEqual(6)
    expect(t.phrases ?? t.twisters).toBeTruthy()
    expect(tabsOf(t).includes('quiz')).toBe(Boolean(t.pairs))
  })

  it('marks something in every line, and closes every mark', () => {
    for (const t of ready) {
      for (const [english, ipa] of [...(t.phrases ?? []), ...(t.sentences ?? []), ...(t.twisters ?? [])]) {
        expect(english, english).toMatch(/[[{]/)
        for (const text of [english, ipa]) {
          expect(count(text, '['), text).toBe(count(text, ']'))
          expect(count(text, '{'), text).toBe(count(text, '}'))
        }
      }
    }
  })

  it('marks as many letters as sounds, where one stands for the other', () => {
    for (const t of ready.filter((t) => !connected.has(t.id) && t.id !== 'silent-letters')) {
      for (const [english, ipa] of linesOf(t.id)) {
        expect(count(english, '['), english).toBe(count(ipa, '['))
        expect(count(english, '{'), english).toBe(count(ipa, '{'))
      }
    }
  })

  it('writes IPA in one notation', () => {
    for (const t of ready) {
      for (const [english, ipa] of linesOf(t.id)) {
        expect(plain(ipa), english).toMatch(/^[abdefhijklmnprstuvwzæðŋɑɒɔəɜɡɪʃʊʌʒθˈˌː‿ .,?!]+$/)
      }
    }
  })
})

describe('recordings', () => {
  it('has a file in both voices, and a start time for every word', () => {
    const clips = CLIPS as Record<string, Record<string, { seconds: number; words: number[] }>>
    for (const { clip, ipa } of recordings()) {
      for (const voice of ['erinome', 'algenib']) {
        expect(existsSync(new URL(`../public/audio/${voice}/${clip}.mp3`, import.meta.url)), `${voice}/${clip}`).toBe(true)
        const { words, seconds } = clips[clip][voice]
        expect(words, clip).toHaveLength(ipa.split(' ').length)
        expect(words.toSorted((a, b) => a - b), clip).toEqual(words)
        expect(words.at(-1)!, clip).toBeLessThan(seconds)
      }
    }
  })

  it('gives pairs both words', () => {
    const [first] = itemsOf(getTheme('cot-caught')!, 'pairs')
    expect(first.clip).toBe('pair-not-nought')
    expect(first.ipa).toHaveLength(2)
  })
})
