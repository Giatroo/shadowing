/** [English, IPA], with the sounds to notice marked as [x] and {x}. */
export type Line = readonly [english: string, ipa: string]

export interface Theme {
  id: string
  /** The sounds, each in slashes: "/ɒ/ · /ɔː/". Empty for themes about spelling or connected speech. */
  ipa: string
  name: string
  examples: string
  /** How to make the sound. A theme without lines shows as "Soon". */
  tip?: string
  /** Words that differ in one sound; [word, IPA] twice */
  pairs?: readonly (readonly [Line, Line])[]
  phrases?: readonly Line[]
  sentences?: readonly Line[]
  twisters?: readonly Line[]
}

export interface ThemeGroup {
  name: string
  themes: readonly Theme[]
}
