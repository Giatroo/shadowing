import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('the site can be installed as an app and works offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)

  const cdp = await context.newCDPSession(page)
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  // Test browsers run in a private profile, which can't install anything; every other check must pass.
  expect(installabilityErrors.filter((error) => error.errorId !== 'in-incognito')).toEqual([])
  const { errors } = await cdp.send('Page.getAppManifest')
  expect(errors).toEqual([])

  // Load once under the service worker so it saves the page and the line's recording, then go offline.
  await page.reload()
  await page.goto('/#/pool-pull/sentences')
  await expect(page.locator('.has-sound').first()).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Listen')
})
