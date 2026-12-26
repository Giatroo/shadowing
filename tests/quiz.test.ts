import { describe, expect, it } from 'vitest'
import { newRound } from '../src/quiz.ts'

describe('a quiz round', () => {
  it.each([1, 2, 3, 5, 8])('asks for both words of each of %i pairs once', (pairs) => {
    const asked = newRound(pairs).map((q) => `${q.pair}${q.said}`)
    expect(asked.toSorted()).toEqual(Array.from({ length: pairs }, (_, i) => [`${i}0`, `${i}1`]).flat())
  })

  it('never asks about the same pair twice in a row', () => {
    for (let n = 0; n < 200; n++) {
      const round = newRound(5)
      expect(round.some((q, i) => i > 0 && q.pair === round[i - 1].pair)).toBe(false)
    }
  })

  it('differs from one round to the next, in order and in sides', () => {
    const rounds = Array.from({ length: 20 }, () => newRound(5))
    expect(new Set(rounds.map((r) => r.map((q) => `${q.pair}${q.said}`).join())).size).toBeGreaterThan(15)
    expect(new Set(rounds.flat().map((q) => q.swapped)).size).toBe(2)
  })
})
