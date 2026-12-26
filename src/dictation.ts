/** Checking what someone typed against the line that was said. */

/**
 * Words that sound the same in British English, and spellings of one word.
 * Dictation trains the ear, so any of a group is right for any other.
 */
const ALIKE = `
  ann anne|aunt arent|be bee|beach beech|bear bare|beer bier|blue blew|board bored|bough bow|boy buoy|bread bred
  by buy bye|carl karl|caught court|centre center|charlie charley|clare claire clair|dear deer|dough doe|draw drawer
  eight ate|eye i aye|eyes ayes|fair fare|farther father|fauns fawns|fir fur|flour flower|flours flowers|for four fore|great grate
  grey gray|guest guessed|hair hare|hairs hares|hear here|high hi|him hymn|hole whole|horse hoarse|hour our|in inn|joe jo|john jon
  knead need|kneaded needed|knew new|knight night|knot not|know no|knows nose noes|law lore|laura lora|luke luc|made maid|male mail
  meat meet|might mite|minor miner|missed mist|morning mourning|neighbour neighbor|neighbours neighbors|none nun|ok okay
  one won|packed pact|pair pear pare|passed past|paul pall|pause paws|pea pee|peace piece|pier peer|place plaice|plain plane
  plough plow|ploughed plowed|ploughman plowman|poor pour paw pore|poured pawed|rain reign rein|read red|right write rite
  ring wring|ringing wringing|road rode rowed|rose rows|rough ruff|sauce source|saw sore soar|sea see|seas sees seize|sell cell|sells cells
  sent cent scent|shore sure|size sighs|sold soled|sole soul|some sum|son sun|stair stare|stairs stares|stalk stork|stalks storks
  steel steal|sunday sundae|tail tale|tea tee|team teem|their there theyre|threw through|throne thrown|tie thai|to too two|tire tyre
  tired tyred|travelled traveled|travelling traveling|wait weight|warn worn|way weigh whey|wear where ware|weather whether
  week weak|which witch|while wile|whine wine|whys wise|wood would|woollen woolen|your youre yore|zoe zoey|zoes zoeys
`

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ')

/** Each word → the first of its group */
const SAME = new Map(ALIKE.trim().split(/[|\n]/).flatMap((group) => {
  const words = group.trim().split(' ')
  return words.map((word) => [word, words[0]] as const)
}))

/** Small letters and digits only: "Don’t" → "dont" */
const bare = (word: string): string => word.toLowerCase().replace(/[^\p{L}\d]/gu, '')

/** What is compared: small letters and digits only, and one spelling for words that sound alike. */
export function sound(word: string): string {
  const letters = bare(word)
  const spelled = NUMBERS[Number(letters || NaN)] ?? letters
  return SAME.get(spelled) ?? spelled
}

/** The words of a text. Hyphens and dashes split words, as spaces do. */
const wordsOf = (text: string): string[] => text.split(/[\s\-–—]+/).filter((word) => sound(word))

export interface Word {
  text: string
  right: boolean
}

export interface Result {
  /** The words that were said, as given; right when they were typed */
  said: Word[]
  /** The words that were typed; right when they were said */
  typed: Word[]
  /** Everything was typed, and nothing else */
  perfect: boolean
}

/**
 * Lines the typed words up with the ones that were said, keeping as many as
 * possible in order, so that one missing word doesn't spoil the rest.
 */
export function check(said: readonly string[], text: string): Result {
  const typed = wordsOf(text)
  // A said word such as "thirty-three" counts as its parts, and is right when all of them are.
  const parts = said.flatMap((word, of) => wordsOf(word).map((part) => ({ of, sound: sound(part) })))
  const given = typed.map(sound)
  // "tea cup" for "teacup": the ear got it all.
  if (typed.map(bare).join('') === said.map(bare).join('')) {
    return { said: said.map((t) => ({ text: t, right: true })), typed: typed.map((t) => ({ text: t, right: true })), perfect: true }
  }

  // common[i][j]: how many words the ends of both lists, from i and j on, share in order
  const common = Array.from({ length: parts.length + 1 }, () => new Array<number>(given.length + 1).fill(0))
  for (let i = parts.length - 1; i >= 0; i--) {
    for (let j = given.length - 1; j >= 0; j--) {
      common[i][j] = parts[i].sound === given[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const missed = new Set<number>()
  const typedRight = given.map(() => false)
  let j = 0
  parts.forEach((part, i) => {
    while (j < given.length && part.sound !== given[j] && common[i][j + 1] === common[i][j]) j++
    if (j < given.length && part.sound === given[j]) typedRight[j++] = true
    else missed.add(part.of)
  })
  return {
    said: said.map((t, i) => ({ text: t, right: !missed.has(i) })),
    typed: typed.map((t, i) => ({ text: t, right: typedRight[i] })),
    perfect: missed.size === 0 && typedRight.every(Boolean),
  }
}
