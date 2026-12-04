import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('uses the server rollback state after each homepage publication', async ({ page }) => {
  let publishedJson: string | null = null
  let rollbackJson: string | null = null
  let publications = 0

  await page.route('**/api/**', (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    let data: unknown = null
    switch (pathname) {
      case '/api/account/self':
        data = { id: 727, name: 'publication-fixture', isBiliVerified: true }
        break
      case '/api/user-pages/get-my':
        data = { publishedJson, rollbackJson, draftJson: publishedJson }
        break
      case '/api/user-pages/publish':
        rollbackJson = publishedJson
        publishedJson = (request.postDataJSON() as { json: string }).json
        data = publishedJson
        publications += 1
        break
    }
    return route.fulfill({ json: { code: 200, data } })
  })

  await page.goto(`${hostUrl()}/manage/user-page-builder?token=homepage-publication-fixture`)
  const more = page.getByRole('button', { name: '更多操作' })
  const rollback = page.getByRole('menuitem', { name: '回滚至上一发布版本' })
  const discard = page.getByRole('menuitem', { name: '放弃云端草稿' })
  const publish = page.getByRole('button', { name: '发布上线' })

  await expect(more).toBeVisible()
  await more.click()
  await expect(rollback).toBeDisabled()
  await page.keyboard.press('Escape')

  await publish.click()
  await expect.poll(() => publications).toBe(1)
  await expect(publish).toBeVisible()
  await more.click()
  await expect(rollback).toBeDisabled()
  await expect(discard).toBeEnabled()
  await page.keyboard.press('Escape')

  await publish.click()
  await expect.poll(() => publications).toBe(2)
  await expect(publish).toBeVisible()
  await more.click()
  await expect(rollback).toBeEnabled()
  await page.reload()
  await more.click()
  await expect(rollback).toBeEnabled()
  await expect(discard).toBeEnabled()
})
