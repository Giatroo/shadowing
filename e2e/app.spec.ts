import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const main = (page: Page, name: 'Play' | 'Stop') => page.getByRole('button', { name, exact: true })
/** Opens a practice tab and waits until it takes key presses. */
const open = async (page: Page, address: string) => {
  await page.goto(`/#/${address}`)
  await expect(page.locator('.has-sound').first()).toBeVisible()
}
const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)

test('home shows every theme, with stubs for the ones to come', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('listitem')).toHaveCount(31)
  await expect(page.getByText('Soon', { exact: true })).toHaveCount(16)
  await page.getByRole('button', { name: 'Connected speech' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  await expect(page.getByRole('heading', { name: 'Your sounds' })).toBeHidden()
})

test('pinned sounds stand on top and are remembered', async ({ page }) => {
  await page.goto('/')
  const mine = page.locator('.home-group').first()
  await expect(mine.getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: 'Keep Linking r in Your sounds' }).click()
  await page.getByRole('button', { name: 'Keep Long ah in Your sounds' }).click()
  await page.reload()
  await expect(mine.locator('.card-name')).toHaveText(['Short o, long or', 'Long oo, short oo', 'Linking r'])
})

test('plays a line, highlights the word, then gives the user a turn', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Long oo, short oo/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('/uː/ · /ʊ/')
  await expect(page.locator('.stage-ipa')).toContainText('/luːk/')
  await main(page, 'Play').click()
  await expect(page.getByRole('status')).toHaveText('Listen')
  await expect(page.locator('.stage-ipa .is-spoken')).toHaveText('/muːn/.')
  await expect(page.getByRole('status')).toHaveText('Your turn')
  await expect(page.getByRole('status')).toHaveText('Press Play, listen, then say it.')
  await expect(main(page, 'Play')).toBeVisible()
})

test('stops when asked, and when moving to another line', async ({ page }) => {
  await open(page, 'pool-pull/sentences')
  await main(page, 'Play').click()
  await main(page, 'Stop').click()
  await expect(main(page, 'Play')).toBeVisible()
  await main(page, 'Play').click()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('.stage-position')).toHaveText(/^2 of 8/)
  await expect(main(page, 'Play')).toBeVisible()
})

test('moves on by itself and repeats lines when set to', async ({ page }) => {
  await open(page, 'pool-pull/pairs')
  await page.keyboard.press(',')
  await page.getByRole('switch', { name: 'Move on to the next line' }).click()
  await page.getByRole('button', { name: 'Increase times per line' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('region', { name: 'Practice' }).getByRole('button', { name: 'Speak along' }).click()
  await main(page, 'Play').click()
  await expect(page.locator('.round')).toHaveText('Round 2 of 2')
  await expect(page.locator('.stage-position')).toHaveText(/^2 of/)
  await expect(page.getByRole('status')).toHaveText('Speak along')
})

test('records the user and plays the take after the voice', async ({ page }) => {
  await open(page, 'pool-pull/pairs')
  await expect(page.getByRole('button', { name: 'Play your recording' })).toBeDisabled()
  await page.keyboard.press('r')
  await main(page, 'Play').click()
  for (const status of ['Listen', 'Your turn. Recording…', 'Playing the voice', 'Playing your recording', 'Compare the two, or go again.']) {
    await expect(page.getByRole('status')).toHaveText(status)
  }
  await page.getByRole('button', { name: 'Play your recording' }).click()
  await expect(page.getByRole('status')).toHaveText('Playing your recording')
  // The take belongs to its line.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('button', { name: 'Play your recording' })).toBeDisabled()
})

test('carries on without a microphone', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
  })
  await open(page, 'pool-pull/pairs')
  await page.keyboard.press('r')
  await main(page, 'Play').click()
  await expect(page.getByRole('status')).toHaveText('Your turn')
  await expect(page.getByRole('status')).toContainText('No microphone')
})

test('says so when a recording does not load', async ({ page }) => {
  await page.route('**/*.mp3', (route) => route.abort())
  await page.goto('/#/pool-pull/sentences')
  await main(page, 'Play').click()
  await expect(page.getByRole('status')).toContainText('did not load')
  await page.unroute('**/*.mp3')
  await main(page, 'Play').click()
  await expect(page.getByRole('status')).toHaveText('Listen')
})

test('which word: a round asks for both words of every pair', async ({ page }) => {
  await page.goto('/#/pool-pull/quiz')
  await expect(page.locator('.quiz-words button').first()).toBeDisabled()
  const heard = () => page.waitForRequest(/word-[\w-]+\.mp3/).then((r) => /word-([\w-]+)\.mp3/.exec(r.url())![1])
  let request = heard()
  await page.getByRole('button', { name: 'Play the word' }).click()
  const said: string[] = []
  for (let n = 1; n <= 10; n++) {
    const word = await request
    said.push(word)
    await expect(page.getByText(`${n} of 10`, { exact: true })).toBeVisible()
    // Clips are named in plain small letters: "who'd" is word-whod, "Luke" is word-luke
    const names = await page.locator('.quiz-word').allTextContents()
    await page.locator('.quiz-words button').nth(names.findIndex((name) => name.toLowerCase().replace(/\W/g, '') === word)).click()
    await expect(page.getByText(`${n} right out of ${n}`)).toBeVisible()
    if (n < 10) request = heard()
    await page.getByRole('button', { name: n === 10 ? 'New round' : 'Next', exact: true }).click()
  }
  expect(new Set(said).size).toBe(10)
  await expect(page.getByText('1 of 10', { exact: true })).toBeVisible()
  await expect(page.getByText(/right out of/)).toBeHidden()
})

test('dictation: hear a line, type it, see what was missed', async ({ page }) => {
  await page.goto('/#/linking-r/dictation')
  const panel = page.getByRole('region', { name: 'Dictation' })
  const box = page.getByRole('textbox', { name: 'What you heard' })
  const clip = () => page.waitForRequest(/\/audio\/erinome\/.*\.mp3/).then((r) => /([\w-]+)\.mp3/.exec(r.url())![1].replaceAll('-', ' '))
  await expect(page.getByRole('button', { name: 'Show the line' })).toBeDisabled()

  // From the keyboard alone. Clips are named after their line, so the name is the answer.
  let request = clip()
  await page.keyboard.press('Enter')
  let line = await request
  await expect(page.getByRole('status')).toHaveText('Type what you heard.')
  await expect(panel.locator('.stage-english, .stage-ipa')).toHaveCount(0)
  await expect(box).toBeFocused()
  await page.keyboard.type(line)
  await page.keyboard.press('Shift+Enter')
  await expect(box).toHaveValue(line)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Yes, every word.')
  await expect(panel.locator('.stage-ipa')).toBeVisible()
  await expect(panel.getByText('1 right out of 1')).toBeVisible()

  request = clip()
  await page.keyboard.press('Enter')
  line = await request
  await expect(panel.getByText('2 of 14', { exact: true })).toBeVisible()
  await expect(box).toBeFocused()
  await expect(box).toHaveValue('')
  await expect(page.getByRole('status')).toHaveText('Type what you heard.')
  await page.keyboard.type(line.split(' ').slice(1).join(' ') + ' banana')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(panel.locator('.is-missed')).toHaveCount(1)
  await expect(panel.locator('.dictation-typed s')).toHaveText('banana')
  await expect(panel.getByText('1 right out of 2')).toBeVisible()

  // Giving up shows the line; the last one is followed by a new round.
  for (let n = 3; n <= 14; n++) {
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('button', { name: 'Show the line' }).click()
    await expect(page.getByRole('status')).toHaveText('Here it is.')
  }
  await page.getByRole('button', { name: 'New round' }).click()
  await expect(panel.getByText('1 of 14', { exact: true })).toBeVisible()
  await expect(panel.getByText(/right out of/)).toBeHidden()
})

test('the voice is always the one picked', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/#/pool-pull/pairs')
  await page.getByRole('button', { name: 'Settings' }).click()
  const request = page.waitForRequest(/algenib\/pair-.*\.mp3/)
  await page.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Algenib' }).click()
  await page.getByRole('button', { name: 'Close settings', exact: true }).click()
  await request
  const other: string[] = []
  page.on('request', (r) => r.url().includes('/erinome/') && other.push(r.url()))
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  expect(other).toEqual([])
})

test('someone who had picked one of the first voices gets the one that replaced it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shadowing:settings', JSON.stringify({ voice: 'fable' })))
  const request = page.waitForRequest(/algenib\/.*\.mp3/)
  await page.goto('/#/pool-pull/pairs')
  await request
})

test('hovering a theme lights up the whole card, and all of it opens the theme', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.cards .card').first()
  const background = () => card.evaluate((e) => getComputedStyle(e).backgroundColor)
  const before = await background()
  await card.hover()
  await expect.poll(background).not.toBe(before)
  const lit = await background()
  await card.locator('.card-pin').hover()
  expect(await background()).toBe(lit)
  const box = (await card.boundingBox())!
  await page.mouse.click(box.x + box.width - 4, box.y + 4)
  await expect(page).toHaveURL(/#\/.+/)
})

test('settings change the page, are remembered, and can be reset', async ({ page }) => {
  await open(page, 'long-ah/sentences')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('switch', { name: 'Show IPA' }).click()
  await page.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Algenib' }).click()
  await page.getByRole('spinbutton', { name: 'English text size' }).fill('50')
  await page.getByRole('button', { name: 'Close settings', exact: true }).click()
  await page.reload()
  await expect(page.locator('.stage-ipa')).toBeHidden()
  await expect(page.locator('.stage-english')).toHaveCSS('font-size', '50px')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Reset all settings' }).click()
  await page.getByRole('button', { name: 'Reset everything' }).click()
  await expect(page.locator('.stage-ipa')).toBeVisible()
})

test('works from the keyboard', async ({ page }) => {
  await open(page, 'pool-pull/sentences')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.stage-position')).toHaveText(/^2 of 8/)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.stage-position')).toHaveText(/^8 of 8/)
  await page.keyboard.press('i')
  await expect(page.locator('.stage-ipa')).toBeHidden()
  await page.keyboard.press('m')
  await expect(page.getByRole('button', { name: 'Speak along' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('-')
  await expect(page.locator('.speed-value')).toHaveText('0.75×')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Speak along')
  // Keys meant for a dialog don't reach the practice behind it.
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toContainText('Repeat after / Speak along')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  await expect(page.locator('.stage-position')).toHaveText(/^8 of 8/)
  // A focused slider keeps the arrow keys.
  await page.getByRole('slider', { name: 'Speed' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.speed-value')).toHaveText('1×')
  await expect(page.locator('.stage-position')).toHaveText(/^8 of 8/)
  await page.keyboard.press('h')
  await expect(page.getByRole('heading', { name: 'Pick a sound to practise' })).toBeVisible()
})

test('Back returns to the last page, and unknown addresses to the home page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Linking r/ }).click()
  await expect(page.getByRole('button', { name: 'Phrases' })).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Pick a sound to practise' })).toBeVisible()
  await page.goto('/#/schwa/sentences')
  await expect(page.getByRole('heading', { name: 'Pick a sound to practise' })).toBeVisible()
})

for (const theme of ['paper', 'solarized-dark']) {
  test(`has no accessibility violations in ${theme}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('shadowing:settings', JSON.stringify({ theme })), theme)
    await page.goto('/')
    expect(await violations(page)).toEqual([])
    for (const address of ['cot-caught/sentences', 'cot-caught/quiz', 'linking-r/phrases', 'linking-r/dictation']) {
      await page.goto(`/#/${address}`)
      await expect(page.locator('.theme-page')).toBeVisible()
      expect(await violations(page), address).toEqual([])
    }
    // The page is on dictation now: check its answer too.
    await page.getByRole('button', { name: 'Play the line' }).click()
    await page.getByRole('textbox').fill('banana')
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.locator('.dictation-typed')).toBeVisible()
    expect(await violations(page), 'answer').toEqual([])
    await page.locator('body').press('Escape')
    await page.keyboard.press(',')
    await page.locator('.drawer').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    expect(await violations(page)).toEqual([])
  })
}

test('nothing sticks out sideways on a phone, in any tab', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 })
  for (const address of ['', 'al/sentences', 'cot-caught/pairs', 'cot-caught/twisters', 'cot-caught/quiz', 'al/dictation', 'changing-sounds/sentences', 'intrusive-r/phrases']) {
    await page.goto(`/#/${address}`)
    await expect(page.getByRole('main')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), address).toBeLessThanOrEqual(360)
  }
})

test('settings keep a link to the projects homepage in view at the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  const drawer = page.getByRole('dialog', { name: 'Settings' })
  await drawer.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  const home = drawer.getByRole('link', { name: 'All projects' })
  await expect(home).toHaveAttribute('href', 'https://giatroo.github.io/')
  const gap = () => home.evaluate((el) => Math.round(window.innerHeight - el.getBoundingClientRect().bottom))
  expect(await gap()).toBe(0)
  await drawer.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  expect(await gap()).toBe(0)
  await expect(drawer.getByRole('button', { name: 'Reset all settings' })).toBeInViewport({ ratio: 1 })
})
