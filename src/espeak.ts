/**
 * Best-guess British pronunciations for words missing from the dictionary, from
 * eSpeak NG compiled to WebAssembly (GPL-3.0). The engine (about 18 MB) is
 * downloaded only the first time a missing word appears.
 */
import { parseUkIpa } from './core/ipa-uk.ts'
import { renderIpa } from './core/phonemes.ts'

/** Turn eSpeak's IPA into our notation; keep the raw text if it uses a symbol we don't map. */
function normaliseGuess(raw: string): string {
  try {
    return renderIpa(parseUkIpa(raw, { unstressedAshIsSchwa: true }))
  } catch {
    return raw.replace(/\u200d|\u0361/g, '')
  }
}

async function run(input: string): Promise<string[]> {
  const { default: ESpeakNg } = await import('espeak-ng')
  const espeak = await ESpeakNg({ arguments: ['--phonout', 'out', '--sep=', '-q', '-b=1', '--ipa=3', '-v', 'en-gb', input] })
  return espeak.FS.readFile('out', { encoding: 'utf8' }).split('\n').map((l) => l.trim()).filter(Boolean)
}

/**
 * Guess every word in one run of the engine, one word per sentence so each
 * comes back on its own line. If the lines don't match up, guess one by one.
 */
export async function guessPronunciations(words: readonly string[]): Promise<Record<string, string>> {
  const clean = words.map((w) => w.replace(/[^A-Za-z'’-]/g, ''))
  if (clean.length === 0) return {}
  let lines = await run(clean.join('. '))
  if (lines.length !== clean.length) lines = await Promise.all(clean.map(async (w) => (await run(w)).join(' ')))
  return Object.fromEntries(words.flatMap((word, i) => (lines[i] ? [[word, normaliseGuess(lines[i])]] : [])))
}
