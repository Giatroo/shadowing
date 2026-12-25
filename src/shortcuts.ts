/**
 * Keyboard shortcuts: the actions, their default keys, and the pure logic for
 * matching key presses and rebinding. React wiring lives in useShortcuts.ts.
 */

export type ActionId =
  | 'playStop'
  | 'previous'
  | 'next'
  | 'playVoice'
  | 'playYou'
  | 'firstWord'
  | 'secondWord'
  | 'toggleMode'
  | 'toggleRecord'
  | 'toggleIpa'
  | 'speedUp'
  | 'speedDown'
  | 'home'
  | 'toggleSettings'
  | 'blur'
  | 'showHelp'

export const ACTIONS: readonly { id: ActionId; label: string }[] = [
  { id: 'playStop', label: 'Play or stop' },
  { id: 'previous', label: 'Previous line' },
  { id: 'next', label: 'Next line' },
  { id: 'playVoice', label: 'Play the voice' },
  { id: 'playYou', label: 'Play your recording' },
  { id: 'firstWord', label: 'Which word: the first' },
  { id: 'secondWord', label: 'Which word: the second' },
  { id: 'toggleMode', label: 'Repeat after / Speak along' },
  { id: 'toggleRecord', label: 'Record me' },
  { id: 'toggleIpa', label: 'Show or hide IPA' },
  { id: 'speedUp', label: 'Faster' },
  { id: 'speedDown', label: 'Slower' },
  { id: 'home', label: 'All themes' },
  { id: 'toggleSettings', label: 'Open or close settings' },
  { id: 'blur', label: 'Close' },
  { id: 'showHelp', label: 'Show keyboard shortcuts' },
]

/** Keys are KeyboardEvent.key values; single characters are lower case. '' means unbound. */
export type Bindings = Record<ActionId, string>

export const DEFAULT_BINDINGS: Bindings = {
  playStop: 'Enter',
  previous: 'ArrowLeft',
  next: 'ArrowRight',
  playVoice: 'v',
  playYou: 'y',
  firstWord: '1',
  secondWord: '2',
  toggleMode: 'm',
  toggleRecord: 'r',
  toggleIpa: 'i',
  speedUp: '+',
  speedDown: '-',
  home: 'h',
  toggleSettings: ',',
  blur: 'Escape',
  showHelp: '?',
}

export interface ShortcutSettings {
  enabled: boolean
  /** Keys the user changed; actions left out keep their default key. */
  bindings: Partial<Bindings>
}

export const DEFAULT_SHORTCUTS: ShortcutSettings = { enabled: true, bindings: {} }

export const RATES = [0.5, 0.75, 1, 1.25] as const

/** The speed one step faster (+1) or slower (-1) than `rate`, stopping at the ends. */
export const stepRate = (rate: number, step: 1 | -1): number => {
  const i = RATES.findIndex((r) => r === rate)
  if (i === -1) return 1
  return RATES[Math.max(0, Math.min(RATES.length - 1, i + step))]
}

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'OS', 'CapsLock', 'Fn', 'FnLock', 'Hyper', 'Super', 'NumLock', 'ScrollLock'])
const UNUSABLE = new Set(['Dead', 'Unidentified', 'Process', 'Tab'])

/** The key a press stands for, or null for presses that can't be shortcuts. */
export function normaliseKey(key: string): string | null {
  if (!key || MODIFIERS.has(key) || UNUSABLE.has(key)) return null
  return key.length === 1 ? key.toLowerCase() : key
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  Delete: 'Del',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
}

/** How a key is shown to people: "T", ",", "Enter", "Esc". */
export const formatKey = (key: string): string => KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)

/**
 * Every action's key: the user's choices over the defaults. Should a default
 * collide with a key the user picked, the default gives way and is unbound.
 */
export function resolveBindings(custom: Partial<Bindings> = {}): Bindings {
  const result = { ...DEFAULT_BINDINGS }
  const taken = new Set<string>()
  for (const action of Object.keys(custom) as ActionId[]) {
    if (!(action in DEFAULT_BINDINGS)) continue
    const key = custom[action] ?? ''
    result[action] = taken.has(key) ? '' : key
    if (key) taken.add(key)
  }
  for (const action of Object.keys(DEFAULT_BINDINGS) as ActionId[]) {
    if (action in custom) continue
    if (taken.has(result[action])) result[action] = ''
    else if (result[action]) taken.add(result[action])
  }
  return result
}

export const actionForKey = (bindings: Bindings, key: string): ActionId | undefined =>
  (Object.keys(bindings) as ActionId[]).find((a) => bindings[a] !== '' && bindings[a] === key)

/**
 * Give `action` the key `key`. If another action had that key, the two swap,
 * and `swapped` names it so the change can be pointed out.
 */
export function rebind(
  custom: Partial<Bindings>,
  action: ActionId,
  key: string,
): { bindings: Partial<Bindings>; swapped?: ActionId } {
  const current = resolveBindings(custom)
  const other = key ? actionForKey(current, key) : undefined
  if (other === action) return { bindings: custom }
  const next: Partial<Bindings> = { ...custom, [action]: key }
  if (other) next[other] = current[action]
  // Drop choices that are back to the default, so later changes to the defaults still reach them.
  for (const a of Object.keys(next) as ActionId[]) {
    if (next[a] !== DEFAULT_BINDINGS[a]) continue
    const rest = { ...next }
    delete rest[a]
    if (sameBindings(resolveBindings(rest), resolveBindings(next))) delete next[a]
  }
  return other ? { bindings: next, swapped: other } : { bindings: next }
}

const sameBindings = (a: Bindings, b: Bindings): boolean => (Object.keys(a) as ActionId[]).every((k) => a[k] === b[k])

/** Where keyboard focus is, as far as shortcuts care. */
export type FocusKind = 'editable' | 'slider' | 'control' | 'other'

export interface Press {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  repeat: boolean
  isComposing: boolean
}

/**
 * The action a key press triggers, if any. Presses with Ctrl, ⌘ or Alt are
 * left to the browser; while typing only Escape counts; a focused slider
 * keeps the arrow keys; and on a focused button Enter and Space press that button.
 */
export function matchShortcut(bindings: Bindings, press: Press, focus: FocusKind): ActionId | undefined {
  if (press.ctrlKey || press.metaKey || press.altKey || press.repeat || press.isComposing) return undefined
  const key = normaliseKey(press.key)
  if (!key) return undefined
  if (focus === 'editable' && key !== 'Escape') return undefined
  if (focus === 'slider' && key.startsWith('Arrow')) return undefined
  if (focus === 'control' && (key === 'Enter' || key === ' ')) return undefined
  return actionForKey(bindings, key)
}

/** A label with its key, for tooltips: "Settings (,)". */
export const withKey = (label: string, key: string | undefined): string => (key ? `${label} (${formatKey(key)})` : label)
