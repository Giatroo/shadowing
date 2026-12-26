import { describe, expect, it } from 'vitest'
import { toBars } from '../src/audio.ts'
import { parseRoute, toHash } from '../src/route.ts'
import { turnSeconds } from '../src/usePractice.ts'
import { wordAt } from '../src/voices.ts'

describe('routes', () => {
  it('reads and writes the address', () => {
    const route = { theme: 'pool-pull', tab: 'twisters' } as const
    expect(parseRoute(toHash(route))).toEqual(route)
    expect(parseRoute('')).toBeNull()
  })

  it('falls back for unknown themes, themes to come, and unknown tabs', () => {
    expect(parseRoute('#/nonsense/words')).toBeNull()
    expect(parseRoute('#/schwa/sentences')).toBeNull()
    expect(parseRoute('#/pool-pull/nonsense')).toEqual({ theme: 'pool-pull', tab: 'sentences' })
    expect(parseRoute('#/linking-r')).toEqual({ theme: 'linking-r', tab: 'phrases' })
  })
})

describe('timing', () => {
  it('finds the word being said', () => {
    expect(wordAt([0.1, 0.5, 0.9], 0)).toBe(-1)
    expect(wordAt([0.1, 0.5, 0.9], 0.5)).toBe(1)
    expect(wordAt([0.1, 0.5, 0.9], 3)).toBe(2)
  })

  it('gives longer turns for longer lines and slower speeds', () => {
    expect(turnSeconds(0.5, 1)).toBe(1.5)
    expect(turnSeconds(2, 1)).toBe(3)
    expect(turnSeconds(2, 0.5)).toBe(5.5)
  })
})

describe('toBars', () => {
  it('scales the loudest stretch to 1', () => {
    expect(toBars(new Float32Array([0.1, -0.2, 0.4, 0]), 2)).toEqual([0.5, 1].map((n) => expect.closeTo(n)))
    expect(toBars(new Float32Array(4), 2)).toEqual([0, 0])
  })
})
