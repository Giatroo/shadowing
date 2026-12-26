/** Turns the user's text into lines, loading what that takes: the dictionary, the sentence tagger and, for unknown words, eSpeak NG. */
import type { Dictionary } from './core/transcribe.ts'
import { missingWords, splitLines, toLine, type OwnLine } from './own.ts'

// To Phonetics' own dictionary, so a correction there counts here too. The live site is on the same address.
const DICTIONARY = 'https://giatroo.github.io/to-phonetics/dict/uk.json'

let dictionary: Promise<Dictionary> | undefined

export function loadDictionary(): Promise<Dictionary> {
  if (!dictionary) {
    dictionary = fetch(DICTIONARY).then((response) => {
      if (!response.ok) throw new Error(`Dictionary: HTTP ${response.status}`)
      return response.json() as Promise<Dictionary>
    })
    dictionary.catch(() => (dictionary = undefined))
  }
  return dictionary
}

/** What makes the IPA better but is not needed for it. */
const optional = <T>(work: Promise<T>): Promise<T | undefined> =>
  work.catch((error: unknown) => {
    console.warn('Carrying on without', error)
    return undefined
  })

export async function prepare(text: string): Promise<OwnLine[]> {
  const lines = splitLines(text)
  const [dict, tagger] = await Promise.all([loadDictionary(), optional(import('./core/tagger.ts').then((m) => m.tag))])
  const missing = missingWords(lines, dict)
  const guesses = missing.length ? await optional(import('./espeak.ts').then((m) => m.guessPronunciations(missing))) : undefined
  return lines.map((line) => toLine(line, dict, guesses, tagger))
}
