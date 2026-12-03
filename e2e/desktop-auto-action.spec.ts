import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop keeps OBS filter settings and reports a disconnected device when executing a rule', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  const url = `${baseUrl()}/client/auto-action`
  await page.goto(`${baseUrl()}/client`)
  await page.getByRole('button', { name: '体验演示客户端' }).click()
  await expect(page.getByRole('heading', { name: '桌面工作台' })).toBeVisible()

  await page.goto(url)
  await page.getByRole('button', { name: '新建规则', exact: true }).click()
  await page.locator('.react-flow__node').filter({ hasText: '执行动作' }).click()
  await page.getByRole('combobox').last().click()
  await page.getByRole('option', { name: /OBS 开关源滤镜/ }).click()
  await page.getByLabel('OBS 源名称').fill('摄像机')
  await page.getByLabel('OBS 滤镜名称').fill('色键')
  await page.getByRole('switch', { name: '启用滤镜' }).click()

  await page.reload()
  const rule = page.locator('div').filter({ has: page.getByRole('button', { name: '画布编辑' }) })
  await rule
    .filter({ hasText: 'OBS 开关源滤镜' })
    .last()
    .getByRole('button', { name: '画布编辑' })
    .click()
  await page.locator('.react-flow__node').filter({ hasText: '执行动作' }).click()
  await expect(page.getByLabel('OBS 源名称')).toHaveValue('摄像机')
  await expect(page.getByLabel('OBS 滤镜名称')).toHaveValue('色键')
  await expect(page.getByRole('switch', { name: '启用滤镜' })).not.toBeChecked()

  await page.reload()
  await rule
    .filter({ hasText: 'OBS 开关源滤镜' })
    .last()
    .getByRole('button', { name: '测试', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('switch').last().click()
  await dialog.getByRole('button', { name: '立即真实执行' }).click()
  await expect(dialog.getByText('OBS 未连接')).toBeVisible()
})

test('following rules run on the fetcher page after restarting the desktop workspace', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.goto(`${baseUrl()}/client`)
  await page.getByRole('button', { name: '体验演示客户端' }).click()
  await expect(page.getByRole('heading', { name: '桌面工作台' })).toBeVisible()
  await page.goto(`${baseUrl()}/client/auto-action`)
  await page.getByRole('button', { name: '关注直播间', exact: true }).click()
  await page.getByRole('button', { name: '新建规则', exact: true }).click()
  await page.locator('.react-flow__node').filter({ hasText: '执行动作' }).click()
  await page.getByRole('combobox').last().click()
  await page.getByRole('option', { name: /桌面通知\/提示音/ }).click()
  await page.getByPlaceholder('感谢 {{user.name}} !').fill('已收到关注事件')

  await page.goto(`${baseUrl()}/client/fetcher`)
  await page.getByRole('button', { name: '注入模拟关注' }).click()
  await expect(page.getByText('已收到关注事件', { exact: true })).toBeVisible()
})
