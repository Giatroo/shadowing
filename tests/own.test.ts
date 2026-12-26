import { describe, expect, it } from 'vitest'
import type { Dictionary } from '../src/core/transcribe.ts'
import { estimateWords, missingWords, splitLines, swapWord, toItem, toLine, toRequest } from '../src/own.ts'
import { textInHash } from '../src/own-text.ts'

const DICT: Dictionary = {
  a: ['ə', 'eɪ'], and: ['ənd', 'ænd'], brother: ['ˈbrʌðə'], can: ['kən', 'kæn'], dog: ['dɒɡ'], either: ['ˈaɪðə', 'ˈiːðə'], have: ['həv', 'hæv'],
  he: ['hiː'], i: ['aɪ'], is: ['ɪz'], it: ['ɪt'], look: ['lʊk'], at: ['ət', 'æt'], or: ['ɔː'], said: ['sed'], seen: ['siːn'], that: ['ðət', 'ðæt'],
  the: ['ðə', 'ði'], to: ['tə', 'tuː'], us: ['ʌs'], used: ['juːzd'], yes: ['jes'],
}
const ipa = (text: string) => toLine(text, DICT).words.map((w) => w.ipa + w.tail).join(' ')

describe('splitting text into lines', () => {
  it('makes a line of every sentence and every new line', () => {
    expect(splitLines('I see. Do you?  Yes!\n\nOne,\ntwo')).toEqual(['I see.', 'Do you?', 'Yes!', 'One,', 'two'])
  })

  it('keeps titles, decimals and stray marks in their sentence', () => {
    expect(splitLines('Dr. Smith paid 3.50 for it. Mr. Bean did not.')).toEqual(['Dr. Smith paid 3.50 for it.', 'Mr. Bean did not.'])
    expect(splitLines(' \n — \n')).toEqual([])
  })
})

describe('IPA of the user’s text', () => {
  it('uses weak forms, and full ones where the word carries weight', () => {
    expect(ipa('Yes, I can.')).toBe('jes, aɪ kæn.')
    expect(ipa('I have a dog')).toBe('aɪ hæv ə dɒɡ')
    expect(ipa('I have seen it')).toBe('aɪ həv siːn ɪt')
    expect(ipa('look at that')).toBe('lʊk ət ðæt')
    expect(ipa('I said that he can look')).toBe('aɪ sed ðət hiː kən lʊk')
    expect(ipa('I used to look')).toBe('aɪ juːst tə lʊk')
  })

  it('links r before a vowel', () => {
    expect(ipa('brother is')).toBe('ˈbrʌðər ɪz')
    expect(ipa('brother said')).toBe('ˈbrʌðə sed')
  })

  it('tells US from us', () => {
    expect(ipa('the US and us')).toBe('ðə ˌjuːˈes ən ʌs')
  })

  it('shows numbers without IPA and leaves them to the voice', () => {
    const line = toLine('Look at 3pm — it is 1999', DICT)
    expect(line.words.map((w) => w.english)).toEqual(['Look', 'at', '3pm —', 'it', 'is', '1999'])
    expect(line.words.map((w) => w.ipa !== '')).toEqual([true, true, false, true, true, false])
    expect(toRequest(line, 'erinome').input.customPronunciations?.pronunciations.map((p) => p.phrase)).toEqual(['look', 'at', 'it', 'is'])
  })

  it('finds the words to guess, once each', () => {
    expect(missingWords(['Zog is a zog'], DICT)).toEqual(['zog'])
    expect(toLine('Zog is', DICT, { zog: 'zɒɡ' }).words[0].ipa).toBe('zɒɡ')
  })
})

describe('saying a word another way', () => {
  it('swaps that word only, and the voice follows', () => {
    const line = toLine('either a brother is', DICT)
    const swapped = swapWord(line, 0)
    expect(swapped.words.map((w) => w.ipa)).toEqual(['ˈiːðər', 'ə', 'ˈbrʌðər', 'ɪz'])
    expect(swapWord(swapped, 0)).toEqual(line)
    expect(toRequest(swapped, 'algenib').input.customPronunciations?.pronunciations[0].pronunciation).toBe('ˈiːðəɹ')
    expect(toItem(line, 0).swaps).toEqual([true, true, false, false])
    expect(toItem(swapped, 0).clip).not.toBe(toItem(line, 0).clip)
  })
})

it('places the words where the sound is, not in the silence round it', () => {
  const bars = [0, 0, 1, 1, 1, 1, 1, 1, 0, 0]
  const at = estimateWords('one two', { seconds: 10, bars })
  expect(at[0]).toBe(2)
  expect(at[1]).toBe(5)
})

it('reads text sent by a link, and ignores a broken one', () => {
  expect(textInHash(`#text=${encodeURIComponent('Is it 100%?\nYes & no')}`)).toBe('Is it 100%?\nYes & no')
  expect(textInHash('#text=%E0%A4%A')).toBeNull()
  expect(textInHash('#/own')).toBeNull()
})
