import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const DICT = {
  i: ['aɪ'], read: ['riːd', 'red'], it: ['ɪt'], either: ['ˈaɪðə', 'ˈiːðə'], is: ['ɪz'], fine: ['faɪn'], left: ['left'], we: ['wiː'], the: ['ðə', 'ði'], river: ['ˈrɪvə'],
}

/** Two seconds of silence as WAV: browsers go by the content, not the MP3 label. */
function silence(seconds = 2): string {
  const size = 8000 * seconds
  const wav = Buffer.alloc(44 + size, 0x80)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + size, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(8000, 28)
  wav.writeUInt16LE(1, 32)
  wav.writeUInt16LE(8, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(size, 40)
  return wav.toString('base64')
}

interface Body {
  input: { text: string; customPronunciations?: { pronunciations: { phrase: string; pronunciation: string }[] } }
  voice: { name: string }
}

/** Stand in for the dictionary and for Google, which accepts only "good-key"; records what Google was asked to say. */
async function mock(page: Page): Promise<Body[]> {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
  const requests: Body[] = []
  await page.route('**/dict/uk.json', (route) => route.fulfill({ headers, json: DICT }))
  await page.route('https://texttospeech.googleapis.com/**', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
    if (route.request().headers()['x-goog-api-key'] !== 'good-key')
      return route.fulfill({ status: 400, headers, json: { error: { message: 'API key not valid. Please pass a valid API key.' } } })
    requests.push(route.request().postDataJSON() as Body)
    return route.fulfill({ status: 200, headers, json: { audioContent: silence() } })
  })
  return requests
}

const withKey = (page: Page) => page.addInitScript(() => localStorage.setItem('to-phonetics:google-key', 'good-key'))
const box = (page: Page) => page.getByRole('textbox', { name: 'English', exact: true })
const practise = (page: Page) => page.getByRole('button', { name: 'Practise', exact: true })
const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)

test('asks for a key first, and refuses a wrong one', async ({ page }) => {
  const requests = await mock(page)
  await page.goto('/')
  await page.getByRole('link', { name: /Your own text/ }).click()
  await box(page).fill('We left.')
  await expect(practise(page)).toBeDisabled()
  await page.getByLabel('Google API key').fill('bad-key')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('Google refused the key')
  await page.getByLabel('Google API key').fill('good-key')
  await page.getByRole('button', { name: 'Save' }).click()
  await practise(page).click()
  await expect(page.locator('.stage-ipa')).toHaveText('/wiː//left/.')
  await expect.poll(() => requests.at(-1)?.input.text).toBe('We left.')
})

test('practises the text line by line in the voice picked, asking Google once per line', async ({ page }) => {
  await withKey(page)
  const requests = await mock(page)
  await page.addInitScript(() => localStorage.setItem('shadowing:settings', JSON.stringify({ voice: 'algenib' })))
  await page.goto('/#/own')
  await box(page).fill('The river is fine. We left.')
  await practise(page).click()
  await expect(page.locator('.stage-position')).toHaveText('1 of 2 · Algenib')
  await expect(page.locator('.has-sound').first()).toBeVisible()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Listen')
  await expect(page.locator('.stage-ipa .is-spoken')).toHaveText('/ˈrɪvər/')
  await expect(page.getByRole('status')).toHaveText('Your turn')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('.stage-ipa')).toHaveText('/wiː//left/.')
  await expect(page.locator('.has-sound').first()).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.locator('.has-sound').first()).toBeVisible()
  expect(requests.map((r) => r.input.text)).toEqual(['The river is fine.', 'We left.'])
  expect(requests[0].voice.name).toBe('en-GB-Chirp3-HD-Algenib')
})

test('a word can be said another way, and the text edited and kept', async ({ page }) => {
  await withKey(page)
  const requests = await mock(page)
  await page.goto('/#/own')
  await box(page).fill('Either is fine.')
  await practise(page).click()
  await page.getByRole('button', { name: '/ˈaɪðər/' }).click()
  await expect(page.locator('.stage-ipa')).toHaveText('/ˈiːðər//ɪz//faɪn/.')
  await expect.poll(() => requests.at(-1)?.input.customPronunciations?.pronunciations[0].pronunciation).toBe('ˈiːðəɹ')
  await page.getByRole('button', { name: 'Edit text' }).click()
  await expect(box(page)).toHaveValue('Either is fine.')
  await page.reload()
  await expect(box(page)).toHaveValue('Either is fine.')
})

test('takes text sent by a link, also while practising', async ({ page }) => {
  await withKey(page)
  await mock(page)
  await page.goto(`/#text=${encodeURIComponent('We left.\nIt is fine.')}`)
  await expect(box(page)).toHaveValue('We left.\nIt is fine.')
  await expect(page).toHaveURL(/#\/own$/)
  await practise(page).click()
  await expect(page.locator('.stage-position')).toHaveText(/^1 of 2/)
  await page.evaluate(() => (location.hash = '#text=I%20read%20it.'))
  await expect(box(page)).toHaveValue('I read it.')
  await page.goto('/#text=%E0%A4%A')
  await expect(box(page)).toHaveValue('I read it.')
})

test('says so when the dictionary or Google does not answer', async ({ page }) => {
  await withKey(page)
  await mock(page)
  await page.route('**/dict/uk.json', (route) => route.abort())
  await page.goto('/#/own')
  await box(page).fill('We left.')
  await practise(page).click()
  await expect(page.getByRole('status')).toContainText('The dictionary did not load')
  await page.unroute('**/dict/uk.json')
  await page.route('**/dict/uk.json', (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: DICT }))
  await page.route('https://texttospeech.googleapis.com/**', (route) => route.abort())
  await practise(page).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Google’s voices can’t be reached')
})

for (const theme of ['paper', 'solarized-dark']) {
  test(`is accessible and fits a phone in ${theme}`, async ({ page }) => {
    await mock(page)
    await page.addInitScript((theme) => localStorage.setItem('shadowing:settings', JSON.stringify({ theme })), theme)
    await page.setViewportSize({ width: 360, height: 700 })
    const width = () => page.evaluate(() => document.documentElement.scrollWidth)
    await page.goto('/#/own')
    expect(await violations(page)).toEqual([])
    expect(await width()).toBeLessThanOrEqual(360)
    await page.evaluate(() => localStorage.setItem('to-phonetics:google-key', 'good-key'))
    await page.reload()
    await box(page).fill('Either the river is fine, or 1999 is. We left.')
    await practise(page).click()
    await expect(page.locator('.stage-ipa')).toBeVisible()
    expect(await violations(page)).toEqual([])
    expect(await width()).toBeLessThanOrEqual(360)
  })
}
