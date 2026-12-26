export interface Question {
  /** Which pair, by its place in the theme */
  pair: number
  /** Which of its words is said */
  said: 0 | 1
  /** Whether the second word stands on the left */
  swapped: boolean
}

/** Puts the list in a random order, in place. */
export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/**
 * One round: every pair twice, once for each of its words, in a random order
 * and with the words on random sides. A pair never follows itself, or the
 * second answer would be given away.
 */
export function newRound(pairs: number, random: () => number = Math.random): Question[] {
  const all = Array.from({ length: pairs * 2 }, (_, i): Question => ({ pair: i >> 1, said: i % 2 ? 1 : 0, swapped: random() < 0.5 }))
  for (;;) {
    shuffle(all, random)
    if (pairs < 3 || all.every((q, i) => i === 0 || q.pair !== all[i - 1].pair)) return all
  }
}
