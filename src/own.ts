/** The user's own text as lines to practise: pure helpers that split it, transcribe it and swap pronunciations. */
import type { Item } from './content/lines.ts'
import { googleRequest, GOOGLE_VOICES, type GoogleRequest } from './core/google.ts'
import { estimateTiming } from './core/reading.ts'
import { CITATION, lookup, normaliseKey, transcribe, type Dictionary, type Result } from './core/transcribe.ts'
import type { Tagger } from './core/context.ts'
import type { VoiceId } from './voices.ts'

export const MAX_CHARS = 5000

export interface OwnWord {
  /** As typed, with its punctuation */
  english: string
  /** Empty when there is none to show, as for 1999: the voice then reads it its own way. */
  ipa: string
  /** The punctuation shown after the IPA */
  tail: string
  /** Every way the word can be said */
  ways: string[]
  /** Its place in the results, for a word that can be swapped */
  result: number
}

export interface OwnLine {
  text: string
  results: Result[]
  words: OwnWord[]
}

/** As the themes write IPA: weak forms, and r linked before a vowel */
const SPEECH = { ...CITATION, weakForms: true, linkingR: true }

const TITLE = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|vs)\.$/

/** One line per sentence. A new line in the text always starts a new one. */
export function splitLines(text: string): string[] {
  const segmenter = new Intl.Segmenter('en-GB', { granularity: 'sentence' })
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    for (const { segment } of segmenter.segment(paragraph)) {
      const sentence = segment.replace(/\s+/g, ' ').trim()
      // "Dr. Smith" is no end of a sentence, and neither is a stray mark.
      if (lines.length && (TITLE.test(lines.at(-1)!) || !/[\p{L}\p{N}]/u.test(sentence))) lines[lines.length - 1] = `${lines.at(-1)} ${sentence}`.trim()
      else if (sentence) lines.push(sentence)
    }
    return lines.filter((line) => /[\p{L}\p{N}]/u.test(line))
  })
}

/** In capitals these are not the small words they look like. */
const CAPITALS: Record<string, string> = { US: 'ˌjuːˈes', IT: 'ˌaɪˈtiː', WHO: 'ˌdʌbəljuːeɪtʃˈəʊ' }

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '))
/** Said in full at the end of a phrase: "Yes, I can." */
const FULL_AT_END = words('to of for from at can was were have has had do does some than as are am them her must shall us your you that')
const HAVE = words('have has had')
const AFTER_MAIN_HAVE = words('a an the my your his her its our their some any no this these to')
const AFTER_LINKING_THAT = words('i you he she it we they the there this these my your his her its our their a an')

/** The dictionary's full form of a small word: the one without a schwa, the longest if there are several. */
const fullForm = (key: string, dict: Dictionary): string | undefined =>
  lookup(key, dict).variants.filter((v) => !/ə(?!ʊ)/.test(v)).toSorted((a, b) => b.length - a.length)[0]

/** Small words that carry weight where they stand keep their full form, which plain weak-form rules miss. */
function strengthen(results: Result[], dict: Dictionary): void {
  results.forEach((r, i) => {
    if (r.kind !== 'word' || !(FULL_AT_END.has(r.key) || r.key === 'used')) return
    const following = results[i + 2]
    const next = /^ +$/.test(results[i + 1]?.text ?? '') && following?.kind === 'word' ? following.key : ''
    if (r.key === 'used') {
      if (next === 'to') r.ipa = 'juːst'
      return
    }
    const full =
      !next ||
      // I have a dog, but: I have seen it
      (HAVE.has(r.key) && AFTER_MAIN_HAVE.has(next)) ||
      // that dog, but: I know that he came
      (r.key === 'that' && (i === 0 || !AFTER_LINKING_THAT.has(next)))
    if (full) r.ipa = fullForm(r.key, dict) ?? r.ipa
  })
}

/** Words of the text the dictionary doesn't have, to be guessed. */
export function missingWords(lines: readonly string[], dict: Dictionary): string[] {
  const missing = lines.flatMap((line) => transcribe(line, dict, 'uk')).filter((r) => r.kind === 'word' && r.status === 'missing')
  return [...new Set(missing.map((r) => normaliseKey(r.text)))]
}

export function toLine(text: string, dict: Dictionary, guesses: Readonly<Record<string, string>> = {}, tagger?: Tagger): OwnLine {
  const results = transcribe(text, dict, 'uk', SPEECH, {}, guesses, { tagger })
  strengthen(results, dict)
  if (/\p{Ll}/u.test(text)) {
    results.forEach((r, i) => {
      if (r.kind !== 'word' || !(r.text in CAPITALS)) return
      r.ipa = CAPITALS[r.text]
      // The US, not thee US: the abbreviation may start with another kind of sound than the word.
      const before = results[i - 2]
      if (before?.kind === 'word' && before.key === 'the') before.ipa = /^[ˈˌ]?[jd]/.test(r.ipa) ? 'ðə' : 'ði'
    })
  }

  let offset = 0
  const starts = results.map((r) => (offset += r.text.length) - r.text.length)
  const line: OwnLine = { text, results, words: [] }
  let before = ''
  for (const { 0: chunk, index } of text.matchAll(/\S+/g)) {
    // A dash on its own goes with the word before it.
    if (!/[\p{L}\p{N}]/u.test(chunk)) {
      const last = line.words.at(-1)
      if (last) last.english += ` ${chunk}`
      else before = `${chunk} `
      continue
    }
    const inside = results.flatMap((r, i) => (r.kind === 'word' && starts[i] >= index && starts[i] < index + chunk.length ? [i] : []))
    // Part of a number (3pm, 1990s), or a word nobody could guess: the voice decides.
    const known = inside.length > 0 && !/\p{N}/u.test(chunk) && inside.every((i) => results[i].ipa)
    if (!known) for (const i of inside) results[i].ipa = ''
    const only = known && inside.length === 1 ? inside[0] : -1
    line.words.push({
      english: before + chunk,
      ipa: known ? inside.map((i) => results[i].ipa).join(' ') : '',
      tail: /([.,?!;:…]*)[^\p{L}\p{N}.,?!;:…]*$/u.exec(chunk)![1],
      ways: only < 0 ? [] : waysToSay(results[only], dict),
      result: only,
    })
    before = ''
  }
  return line
}

function waysToSay(word: Result, dict: Dictionary): string[] {
  if (word.text in CAPITALS && word.ipa === CAPITALS[word.text]) return [word.ipa]
  // An r that links to the next word links whichever way this one is said.
  const linked = word.ipa.endsWith('r')
  const variants = lookup(word.text, dict).variants.map((v) => (linked && /(ə|ɑː|ɔː|ɜː)$/.test(v) ? `${v}r` : v))
  return [...new Set([word.ipa, ...variants])]
}

/** The line with one word said in its next way. */
export function swapWord(line: OwnLine, at: number): OwnLine {
  const word = line.words[at]
  const ipa = word.ways[(word.ways.indexOf(word.ipa) + 1) % word.ways.length]
  return {
    ...line,
    results: line.results.map((r, i) => (i === word.result ? { ...r, ipa } : r)),
    words: line.words.map((w, i) => (i === at ? { ...w, ipa } : w)),
  }
}

export const toItem = (line: OwnLine, n: number): Item => ({
  // Names the recording, so it changes with what is said.
  clip: `${n} ${line.words.map((w) => w.ipa || w.english).join(' ')}`,
  english: line.words.map((w) => [{ text: w.english, mark: 0 }]),
  ipa: line.words.map((w) => (w.ipa ? [{ text: w.ipa + w.tail, mark: 0 }] : [])),
  swaps: line.words.map((w) => w.ways.length > 1),
})

export const toRequest = (line: OwnLine, voice: VoiceId): GoogleRequest =>
  googleRequest(line.results, 'uk', GOOGLE_VOICES.find((v) => v.name.toLowerCase() === voice)!)

/**
 * When each word starts, in seconds. Google doesn't say, so this shares out the
 * time in which the drawing of the sound shows speech, by the length of the words.
 */
export function estimateWords(text: string, sound: { seconds: number; bars: readonly number[] }): number[] {
  const { words, total } = estimateTiming(text)
  const loud = (bar: number) => bar > 0.06
  const bar = sound.seconds / sound.bars.length
  const from = Math.max(0, sound.bars.findIndex(loud)) * bar
  const to = (sound.bars.findLastIndex(loud) + 1 || sound.bars.length) * bar
  return words.map((w) => from + (w.at / total) * (to - from))
}
