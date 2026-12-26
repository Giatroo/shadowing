import { describe, expect, it } from 'vitest'
import { getTheme, isReady, spokenLines, THEMES } from '../src/content/lines.ts'
import { check } from '../src/dictation.ts'

const words = (line: string) => line.split(' ')
const missed = (line: string, typed: string) => check(words(line), typed).said.filter((w) => !w.right).map((w) => w.text)
const wrong = (line: string, typed: string) => check(words(line), typed).typed.filter((w) => !w.right).map((w) => w.text)

describe('checking a dictation', () => {
  it('ignores capitals, punctuation and spacing', () => {
    for (const typed of ['its hard dont you think', '  IT’S hard; don\'t you think!! ']) {
      expect(check(words('It’s hard, don’t you think?'), typed).perfect, typed).toBe(true)
    }
    expect(check(words('Fill the big teacup.'), 'fill the big tea cup').perfect).toBe(true)
    expect(check(words('The thirty-three thieves.'), 'the thirty three thieves').perfect).toBe(true)
  })

  it('takes words that sound the same, and other spellings', () => {
    expect(check(words('The knight knew the knot was wrong.'), 'the night new the not was wrong').perfect).toBe(true)
    expect(check(words('Eight neighbours came to stay.'), '8 neighbors came too stay').perfect).toBe(true)
  })

  it('still tells the theme’s sounds apart', () => {
    expect(missed('Tom caught the wrong ball.', 'tom cot the wrong ball')).toEqual(['caught'])
    expect(missed('These sheep fit on the ship.', 'these ship fit on the ship')).toEqual(['sheep'])
  })

  it('names a missing word without spoiling the ones after it', () => {
    expect(missed('A cup of tea for me.', 'a cup tea for me')).toEqual(['of'])
    expect(wrong('A cup of tea for me.', 'a cup tea for me')).toEqual([])
  })

  it('names words that were not said', () => {
    const line = 'We can go at ten.'
    expect(missed(line, 'we can not go at ten')).toEqual([])
    expect(wrong(line, 'we can not go at ten')).toEqual(['not'])
    expect(check(words(line), 'we can not go at ten').perfect).toBe(false)
  })

  it('counts nothing as right when nothing was typed', () => {
    const result = check(words('A cup of tea.'), ' ')
    expect(result.said.every((w) => !w.right)).toBe(true)
    expect(result.perfect).toBe(false)
  })

  it('takes every line of every theme as it is written', () => {
    for (const theme of THEMES.filter(isReady)) {
      for (const { english } of spokenLines(theme)) {
        const line = english.map((word) => word.map((s) => s.text).join(''))
        expect(check(line, line.join(' ')).perfect, line.join(' ')).toBe(true)
      }
    }
  })

  it('asks for phrases, sentences and twisters', () => {
    const theme = getTheme('linking-r')!
    expect(spokenLines(theme)).toHaveLength(theme.phrases!.length + theme.sentences!.length)
  })
})
