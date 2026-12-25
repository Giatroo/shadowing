import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BINDINGS,
  formatKey,
  matchShortcut,
  stepRate,
  normaliseKey,
  rebind,
  resolveBindings,
  withKey,
  type Press,
} from '../src/shortcuts.ts'

const press = (key: string, extra: Partial<Press> = {}): Press => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  isComposing: false,
  ...extra,
})

const defaults = resolveBindings()

describe('matchShortcut', () => {
  it('matches the default keys', () => {
    expect(matchShortcut(defaults, press(','), 'other')).toBe('toggleSettings')
    expect(matchShortcut(defaults, press('m'), 'other')).toBe('toggleMode')
    expect(matchShortcut(defaults, press('Enter'), 'other')).toBe('playStop')
    expect(matchShortcut(defaults, press('Escape'), 'other')).toBe('blur')
    expect(matchShortcut(defaults, press('?', {}), 'other')).toBe('showHelp')
  })

  it('ignores letter case, so Shift+M still works', () => {
    expect(matchShortcut(defaults, press('M'), 'other')).toBe('toggleMode')
  })

  it('leaves Ctrl, ⌘ and Alt presses to the browser', () => {
    expect(matchShortcut(defaults, press('c', { ctrlKey: true }), 'other')).toBeUndefined()
    expect(matchShortcut(defaults, press('c', { metaKey: true }), 'other')).toBeUndefined()
    expect(matchShortcut(defaults, press('m', { altKey: true }), 'other')).toBeUndefined()
  })

  it('only lets Escape through while typing', () => {
    expect(matchShortcut(defaults, press('m'), 'editable')).toBeUndefined()
    expect(matchShortcut(defaults, press('Enter'), 'editable')).toBeUndefined()
    expect(matchShortcut(defaults, press('Delete'), 'editable')).toBeUndefined()
    expect(matchShortcut(defaults, press('Escape'), 'editable')).toBe('blur')
  })

  it('leaves Enter and Space to a focused button', () => {
    expect(matchShortcut(defaults, press('Enter'), 'control')).toBeUndefined()
    expect(matchShortcut(defaults, press('m'), 'control')).toBe('toggleMode')
  })

  it('leaves the arrow keys to a focused slider', () => {
    expect(matchShortcut(defaults, press('ArrowRight'), 'slider')).toBeUndefined()
    expect(matchShortcut(defaults, press('ArrowRight'), 'other')).toBe('next')
    expect(matchShortcut(defaults, press('m'), 'slider')).toBe('toggleMode')
  })

  it('ignores held-down repeats, IME composition and lone modifiers', () => {
    expect(matchShortcut(defaults, press('m', { repeat: true }), 'other')).toBeUndefined()
    expect(matchShortcut(defaults, press('m', { isComposing: true }), 'other')).toBeUndefined()
    expect(matchShortcut(defaults, press('Shift'), 'other')).toBeUndefined()
  })

  it('never matches an unbound action', () => {
    const bindings = resolveBindings({ toggleMode: '' })
    expect(matchShortcut(bindings, press('m'), 'other')).toBeUndefined()
  })
})

describe('normaliseKey and formatKey', () => {
  it('normalises keys', () => {
    expect(normaliseKey('A')).toBe('a')
    expect(normaliseKey('Enter')).toBe('Enter')
    expect(normaliseKey('Control')).toBeNull()
    expect(normaliseKey('Tab')).toBeNull()
    expect(normaliseKey('Dead')).toBeNull()
  })

  it('shows keys readably', () => {
    expect(formatKey('t')).toBe('T')
    expect(formatKey(',')).toBe(',')
    expect(formatKey(' ')).toBe('Space')
    expect(formatKey('Escape')).toBe('Esc')
    expect(withKey('Settings', ',')).toBe('Settings (,)')
    expect(withKey('Settings', '')).toBe('Settings')
  })
})

describe('resolveBindings', () => {
  it('fills in defaults', () => {
    expect(resolveBindings({})).toEqual(DEFAULT_BINDINGS)
    expect(resolveBindings({ toggleMode: 'u' }).toggleMode).toBe('u')
  })

  it('unbinds a default that clashes with a chosen key', () => {
    const b = resolveBindings({ toggleMode: ',' })
    expect(b.toggleMode).toBe(',')
    expect(b.toggleSettings).toBe('')
  })

  it('ignores unknown actions from old saved settings', () => {
    expect(resolveBindings({ nonsense: 'x' } as never)).toEqual(DEFAULT_BINDINGS)
  })
})

describe('rebind', () => {
  it('gives an action a free key', () => {
    const { bindings, swapped } = rebind({}, 'toggleMode', 'u')
    expect(bindings).toEqual({ toggleMode: 'u' })
    expect(swapped).toBeUndefined()
  })

  it('swaps keys when the new key is taken', () => {
    const { bindings, swapped } = rebind({}, 'toggleMode', ',')
    expect(swapped).toBe('toggleSettings')
    const b = resolveBindings(bindings)
    expect(b.toggleMode).toBe(',')
    expect(b.toggleSettings).toBe('m')
  })

  it('forgets a choice that is back to the default', () => {
    const first = rebind({}, 'toggleMode', 'u').bindings
    expect(rebind(first, 'toggleMode', 'm').bindings).toEqual({})
  })

  it('swapping back restores the defaults', () => {
    const first = rebind({}, 'toggleMode', ',').bindings
    expect(rebind(first, 'toggleMode', 'm').bindings).toEqual({})
  })

  it('can remove a key', () => {
    const b = resolveBindings(rebind({}, 'playVoice', '').bindings)
    expect(b.playVoice).toBe('')
  })

  it('leaves things alone when the key is already the action’s', () => {
    expect(rebind({}, 'toggleMode', 'm')).toEqual({ bindings: {} })
  })
})

describe('stepRate', () => {
  it('steps through 0.5× to 1.25× and stops at the ends', () => {
    expect(stepRate(1, 1)).toBe(1.25)
    expect(stepRate(1.25, 1)).toBe(1.25)
    expect(stepRate(0.75, -1)).toBe(0.5)
    expect(stepRate(0.5, -1)).toBe(0.5)
    expect(stepRate(2, 1)).toBe(1)
  })
})
