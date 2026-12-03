import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('question card export previews privacy settings and downloads a PNG', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const origin = hostUrl()
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return url.origin === origin ? route.continue() : route.abort()
  })
  await page.goto(`${hostUrl()}/manage/question-box`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  const card = page.getByRole('button', { name: '导出卡片', exact: true }).first()
  await card.click()
  const dialog = page.getByRole('dialog', { name: '导出单条问答卡片' })
  const preview = dialog.locator('[data-qa-card-theme]')
  await expect(preview).toContainText('会的，周末歌回不限制语种')
  await expect(preview).toContainText('匿名观众')
  await dialog.getByRole('switch', { name: '显示提问者署名' }).click()
  await expect(preview).toContainText('匿名提问')
  await expect(preview).not.toContainText('匿名观众')
  await dialog.getByRole('switch', { name: '显示底部提问箱水印' }).click()
  await expect(preview).not.toContainText('vtsuru.live')
  await dialog.getByRole('combobox', { name: '卡片风格' }).click()
  await page.getByRole('option', { name: '暗夜' }).click()
  await expect(preview).toHaveAttribute('data-qa-card-theme', 'dark')
  await dialog.getByRole('button', { name: '复制图片' }).click()
  await expect(page.getByText('问答卡片已复制到剪贴板')).toBeVisible({ timeout: 15_000 })
  await expect
    .poll(() => page.evaluate(async () => (await navigator.clipboard.read())[0]?.types))
    .toContain('image/png')
  const downloadReady = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '保存 PNG' }).click()
  const download = await downloadReady
  expect(download.suggestedFilename()).toBe('vtsuru-qa-1.png')
  const image = await readFile((await download.path())!)
  expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(image.readUInt32BE(16)).toBeGreaterThan(400)
})
