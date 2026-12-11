import { expect, test } from '@playwright/test'

test('the home page renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Project template' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Backend greeting' })).toBeVisible()
})

test('the server reports health and sends security headers', async ({ request }) => {
  const health = await request.get('/healthz')
  expect(health.ok()).toBe(true)
  expect(await health.json()).toMatchObject({ status: 'ok' })
  const page = await request.get('/')
  expect(page.headers()['content-security-policy']).toContain("default-src 'self'")
  expect(page.headers()['x-content-type-options']).toBe('nosniff')
})

test('the page runs with no Content Security Policy violation', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `CSP ${event.violatedDirective} blocked ${event.blockedURI} at ${event.sourceFile}`,
      )
    })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Backend greeting' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(problems).toEqual([])
})
