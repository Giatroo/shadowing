import { useEffect, useMemo, useRef, useState } from 'react'
import { unlockSound } from '../audio.ts'
import { useGoogleKey } from '../google-key.ts'
import { loadGoogle } from '../google-speech.ts'
import { estimateWords, MAX_CHARS, swapWord, toItem, toRequest, type OwnLine } from '../own.ts'
import { setOwnText, useOwnText } from '../own-text.ts'
import { loadDictionary, prepare } from '../prepare.ts'
import type { Settings } from '../settings.ts'
import type { Source } from '../usePractice.ts'
import { GoogleKeyField } from './GoogleKeyField.tsx'
import { Practice } from './Practice.tsx'

interface Props {
  settings: Settings
  keysOn: boolean
  onChange: (change: Partial<Settings>) => void
}

/** Type or paste any text, then practise it line by line with Google's voices. */
export function OwnText({ settings, keysOn, onChange }: Props) {
  const key = useGoogleKey()
  const text = useOwnText()
  /** The lines being practised, and the text they came from: other text, sent by a link, ends the practice. */
  const [prepared, setPrepared] = useState<{ text: string; lines: OwnLine[] } | null>(null)
  const lines = prepared?.text === text ? prepared.lines : null
  const [preparing, setPreparing] = useState(false)
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // Fetched while the user types, so that Practise answers at once.
  useEffect(() => void loadDictionary().catch(() => {}), [])

  const start = async () => {
    // Google answers after the tap, and phones only let a tap start sound.
    unlockSound()
    setPreparing(true)
    setProblem('')
    try {
      setPrepared({ text, lines: await prepare(text) })
      heading.current?.focus()
    } catch (error) {
      console.warn('Could not prepare the text', error)
      setProblem('The dictionary did not load. Check your connection and try again.')
    } finally {
      setPreparing(false)
    }
  }
  const edit = () => {
    setPrepared(null)
    requestAnimationFrame(() => input.current?.focus())
  }

  const items = useMemo(() => (lines ?? []).map(toItem), [lines])
  const source = useMemo((): Source => {
    const byClip = new Map(items.map((item, i) => [item.clip, lines![i]]))
    return {
      load: (voice, clip) => loadGoogle(toRequest(byClip.get(clip)!, voice), key),
      clip: (_, clip, sound) =>
        // Until the sound is here its length isn't known, and nothing can be played.
        sound ? { seconds: sound.seconds, words: estimateWords(byClip.get(clip)!.text, sound) } : { seconds: Infinity, words: [] },
    }
  }, [items, lines, key])

  const practising = lines !== null && lines.length > 0 && key !== ''
  return (
    <main className="theme-page own">
      <div className="theme-head">
        <a className="text-link" href="#/">All themes</a>
        <h1 ref={heading} tabIndex={-1}>Your own text</h1>
        <p>
          {practising
            ? 'A word with a dotted line can be said in another way: press it to change it. The voice says what the IPA shows.'
            : 'Type or paste anything in English. Each sentence becomes a line to practise. Start a new line to split a long one.'}
        </p>
      </div>
      {practising ? (
        <>
          <button type="button" className="text-button own-edit" onClick={edit}>Edit text</button>
          <Practice
            name="your text"
            items={items}
            source={source}
            settings={settings}
            keysOn={keysOn}
            onChange={onChange}
            onSwap={(line, word) => setPrepared({ text, lines: lines.map((l, i) => (i === line ? swapWord(l, word) : l)) })}
          />
        </>
      ) : (
        <div className="own-form">
          <label htmlFor="own-text">English</label>
          <textarea
            id="own-text"
            ref={input}
            value={text}
            maxLength={MAX_CHARS}
            placeholder="Type or paste English…"
            spellCheck
            onChange={(e) => setOwnText(e.target.value)}
          />
          {!key && <GoogleKeyField />}
          <div className="own-foot">
            <span>{text.length.toLocaleString('en-GB')} / {MAX_CHARS.toLocaleString('en-GB')}</span>
            <span role="status">{problem}</span>
            <button type="button" className="main-button" disabled={!key || preparing || !/[\p{L}\p{N}]/u.test(text)} onClick={() => void start()}>
              {preparing ? 'Preparing…' : 'Practise'}
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
