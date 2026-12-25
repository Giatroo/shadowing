/// <reference lib="dom" />

export interface Theme {
  id: string
  name: string
  scheme: 'light' | 'dark'
  bg: string
  /** Settings panel and popovers */
  surface: string
  text: string
  muted: string
  /** Thin borders */
  rule: string
  /** Words with several pronunciations */
  variant: string
  /** Words not in the dictionary */
  guess: string
}

/**
 * Colours come from each theme's official palette. Where a palette's own
 * secondary or accent colour falls short of WCAG AA on its background, the
 * nearest palette colour that passes, or a slightly adjusted shade, is used instead (see tests/themes.test.ts).
 */
export const THEMES: readonly Theme[] = [
  // Light
  { id: 'paper', name: 'Paper', scheme: 'light', bg: '#FAFAF8', surface: '#FFFFFF', text: '#1A1A1A', muted: '#66665F', rule: '#DDDBD4', variant: '#1F4FC7', guess: '#B45309' },
  { id: 'latte', name: 'Catppuccin Latte', scheme: 'light', bg: '#EFF1F5', surface: '#E6E9EF', text: '#4C4F69', muted: '#5C5F77', rule: '#BCC0CC', variant: '#1E66F5', guess: '#D20F39' },
  { id: 'gruvbox-light', name: 'Gruvbox Light', scheme: 'light', bg: '#FBF1C7', surface: '#F2E5BC', text: '#3C3836', muted: '#665C54', rule: '#D5C4A1', variant: '#076678', guess: '#AF3A03' },
  { id: 'solarized-light', name: 'Solarized Light', scheme: 'light', bg: '#FDF6E3', surface: '#EEE8D5', text: '#073642', muted: '#536870', rule: '#D3CBB7', variant: '#268BD2', guess: '#CB4B16' },
  { id: 'one-light', name: 'One Light', scheme: 'light', bg: '#FAFAFA', surface: '#F0F0F1', text: '#383A42', muted: '#696C77', rule: '#DBDBDC', variant: '#4078F2', guess: '#986801' },
  { id: 'rose-pine-dawn', name: 'Rosé Pine Dawn', scheme: 'light', bg: '#FAF4ED', surface: '#FFFAF3', text: '#575279', muted: '#6E6A86', rule: '#DFDAD9', variant: '#286983', guess: '#B4637A' },
  // Dark
  { id: 'mocha', name: 'Catppuccin Mocha', scheme: 'dark', bg: '#1E1E2E', surface: '#181825', text: '#CDD6F4', muted: '#A6ADC8', rule: '#45475A', variant: '#89B4FA', guess: '#FAB387' },
  { id: 'macchiato', name: 'Catppuccin Macchiato', scheme: 'dark', bg: '#24273A', surface: '#1E2030', text: '#CAD3F5', muted: '#A5ADCB', rule: '#494D64', variant: '#8AADF4', guess: '#F5A97F' },
  { id: 'frappe', name: 'Catppuccin Frappé', scheme: 'dark', bg: '#303446', surface: '#292C3C', text: '#C6D0F5', muted: '#A5ADCE', rule: '#51576D', variant: '#8CAAEE', guess: '#EF9F76' },
  { id: 'dracula', name: 'Dracula', scheme: 'dark', bg: '#282A36', surface: '#21222C', text: '#F8F8F2', muted: '#A4ADD3', rule: '#44475A', variant: '#BD93F9', guess: '#FFB86C' },
  { id: 'onedark', name: 'One Dark', scheme: 'dark', bg: '#282C34', surface: '#21252B', text: '#ABB2BF', muted: '#8E95A1', rule: '#3E4451', variant: '#61AFEF', guess: '#D19A66' },
  { id: 'gruvbox', name: 'Gruvbox Dark', scheme: 'dark', bg: '#282828', surface: '#1D2021', text: '#EBDBB2', muted: '#A89984', rule: '#504945', variant: '#83A598', guess: '#FE8019' },
  { id: 'solarized-dark', name: 'Solarized Dark', scheme: 'dark', bg: '#002B36', surface: '#00212B', text: '#93A1A1', muted: '#839496', rule: '#586E75', variant: '#268BD2', guess: '#CB4B16' },
  { id: 'nord', name: 'Nord', scheme: 'dark', bg: '#2E3440', surface: '#3B4252', text: '#ECEFF4', muted: '#D8DEE9', rule: '#4C566A', variant: '#88C0D0', guess: '#D08770' },
  { id: 'tokyo-night', name: 'Tokyo Night', scheme: 'dark', bg: '#1A1B26', surface: '#16161E', text: '#C0CAF5', muted: '#A9B1D6', rule: '#3B4261', variant: '#7AA2F7', guess: '#FF9E64' },
  { id: 'rose-pine', name: 'Rosé Pine', scheme: 'dark', bg: '#191724', surface: '#1F1D2E', text: '#E0DEF4', muted: '#908CAA', rule: '#403D52', variant: '#C4A7E7', guess: '#F6C177' },
  { id: 'everforest', name: 'Everforest Dark', scheme: 'dark', bg: '#2D353B', surface: '#232A2E', text: '#D3C6AA', muted: '#9DA9A0', rule: '#475258', variant: '#7FBBB3', guess: '#E69875' },
  { id: 'kanagawa', name: 'Kanagawa', scheme: 'dark', bg: '#1F1F28', surface: '#16161D', text: '#DCD7BA', muted: '#C8C093', rule: '#363646', variant: '#7E9CD8', guess: '#FFA066' },
]

export const DEFAULT_THEME = 'paper'

/** The theme with this id, or the default one when the id is unknown (e.g. a theme that was removed). */
export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!
}

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: string, b: string, share: number): string =>
  `#${channels(a).map((c, i) => Math.round(c + (channels(b)[i] - c) * share).toString(16).padStart(2, '0')).join('')}`

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two colours. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/**
 * A theme colour for small text: moved towards the text colour just far
 * enough to be readable (4.5:1) on the panels, which are the harder background.
 */
export function forSmallText(theme: Theme, key: 'variant' | 'guess' | 'muted'): string {
  const panel = mix(theme.bg, theme.text, 0.05)
  for (let share = 0; share < 1; share += 0.05) {
    const colour = mix(theme[key], theme.text, share)
    if (contrast(colour, panel) >= 4.5) return colour
  }
  return theme.text
}

/** The background of a pressed button: the line colour, faded until the text on it is readable. */
export function pressedBackground(theme: Theme): string {
  for (let share = 0; share < 1; share += 0.05) {
    const colour = mix(theme.rule, theme.bg, share)
    if (contrast(colour, theme.text) >= 4.5) return colour
  }
  return theme.bg
}

export function applyTheme(id: string): void {
  const theme = getTheme(id)
  const root = document.documentElement.style
  for (const key of ['bg', 'surface', 'text', 'muted', 'rule', 'variant', 'guess'] as const) {
    root.setProperty(`--${key}`, theme[key])
  }
  root.setProperty('--muted', forSmallText(theme, 'muted'))
  root.setProperty('--pressed', pressedBackground(theme))
  root.setProperty('--variant-text', forSmallText(theme, 'variant'))
  root.setProperty('--guess-text', forSmallText(theme, 'guess'))
  root.colorScheme = theme.scheme
  // Colours the browser bar on phones and the title bar of the installed app.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg)
}
