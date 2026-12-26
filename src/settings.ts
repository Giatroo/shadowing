import { useEffect, useState } from 'react'
import { DEFAULT_FONTS, normaliseFonts, type FontSettings } from './fonts.ts'
import { DEFAULT_SHORTCUTS, type ShortcutSettings } from './shortcuts.ts'
import { DEFAULT_THEME } from './themes.ts'
import { VOICES, type VoiceId } from './voices.ts'

export type Mode = 'after' | 'along'

export interface Settings {
  /** Speak after the voice, or together with it */
  mode: Mode
  /** Record the user and play the take back after the voice */
  record: boolean
  showIpa: boolean
  /** Go to the next line when one is done */
  moveOn: boolean
  /** How often each line is practised */
  times: number
  rate: number
  voice: VoiceId
  /** Practice themes pinned to the top of the home page, by id */
  pinned: string[]
  theme: string
  /** Fonts of the interface, the English text and the IPA, and how the text is set */
  fonts: FontSettings
  /** Keyboard shortcuts: on or off, and keys the user changed */
  shortcuts: ShortcutSettings
  /** Settings sections the user folded away, by id */
  folded: string[]
}

export const MODES: readonly { id: Mode; name: string }[] = [
  { id: 'after', name: 'Repeat after' },
  { id: 'along', name: 'Speak along' },
]

export const MAX_TIMES = 10

export const DEFAULT_SETTINGS: Settings = {
  mode: 'after',
  record: false,
  showIpa: true,
  moveOn: false,
  times: 1,
  rate: 1,
  voice: 'erinome',
  pinned: ['cot-caught', 'pool-pull', 'long-ah'],
  theme: DEFAULT_THEME,
  fonts: DEFAULT_FONTS,
  shortcuts: DEFAULT_SHORTCUTS,
  folded: [],
}

const STORAGE_KEY = 'shadowing:settings'

/** The first voices, and the ones that took their place */
const VOICE_BEFORE: Record<string, VoiceId> = { emma: 'erinome', fable: 'algenib' }

const strings = (value: unknown, fallback: string[]): string[] =>
  Array.isArray(value) ? value.filter((v) => typeof v === 'string') : fallback

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      voice: VOICES.find((v) => v.id === (VOICE_BEFORE[saved.voice ?? ''] ?? saved.voice))?.id ?? DEFAULT_SETTINGS.voice,
      pinned: strings(saved.pinned, DEFAULT_SETTINGS.pinned),
      fonts: normaliseFonts(saved.fonts),
      shortcuts: { ...DEFAULT_SHORTCUTS, ...saved.shortcuts, bindings: { ...saved.shortcuts?.bindings } },
      folded: strings(saved.folded, []),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Settings kept in localStorage, so they survive a reload. */
export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, setSettings] = useState<Settings>(load)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Storage can be unavailable (private mode, sandboxed frames); settings then last for this visit only.
    }
  }, [settings])
  return [settings, (change) => setSettings((s) => ({ ...s, ...change }))]
}
