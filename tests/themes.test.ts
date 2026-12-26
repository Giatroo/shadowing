import { describe, expect, it } from 'vitest'
import { contrast, DEFAULT_THEME, forSmallText, getTheme, pressedBackground, THEMES } from '../src/themes.ts'

describe('themes', () => {
  it('have unique ids and valid colours', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length)
    for (const t of THEMES) {
      for (const key of ['bg', 'surface', 'text', 'muted', 'rule', 'variant', 'guess'] as const) {
        expect(t[key], `${t.name} ${key}`).toMatch(/^#[0-9A-F]{6}$/i)
      }
    }
  })

  it('keep the ids that saved settings may hold', () => {
    for (const id of ['paper', 'latte', 'mocha', 'onedark', 'gruvbox', 'nord']) expect(getTheme(id).id).toBe(id)
  })

  it('fall back to the default theme for an unknown id', () => {
    expect(getTheme('no-such-theme').id).toBe(DEFAULT_THEME)
  })

  it('label their light or dark scheme correctly', () => {
    for (const t of THEMES) expect(contrast(t.bg, '#000000') > contrast(t.bg, '#FFFFFF') ? 'light' : 'dark', t.name).toBe(t.scheme)
  })

  describe.each(THEMES.map((t) => [t.name, t] as const))('%s meets WCAG AA', (_name, t) => {
    it.each([
      ['text', 'bg', 4.5],
      ['text', 'surface', 4.5],
      ['muted', 'bg', 4.5],
      ['muted', 'surface', 4.5],
      ['variant', 'bg', 3],
      ['guess', 'bg', 3],
    ] as const)('%s on %s ≥ %s', (fg, bg, min) => {
      expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min)
    })

    it.each(['variant', 'guess', 'muted'] as const)('%s made readable as small text and behind the filled button', (key) => {
      expect(contrast(forSmallText(t, key), t.bg)).toBeGreaterThanOrEqual(4.5)
    })
  })

  it.each(THEMES.map((t) => [t.name, t] as const))('%s keeps pressed buttons readable', (_name, t) => {
    expect(contrast(pressedBackground(t), t.text)).toBeGreaterThanOrEqual(4.5)
  })

  it('leave a colour alone where it is readable already', () => {
    expect(forSmallText(getTheme('paper'), 'variant')).toBe('#1f4fc7')
  })
})
