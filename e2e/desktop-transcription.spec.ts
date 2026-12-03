import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop transcription persists a profile and stops delivering demo captions', async ({
  page,
}, info) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.route(/\/hub\//, (route) => route.abort())
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.goto(`${baseUrl()}/client/transcription?demo=1`)
  await expect(page.getByRole('heading', { name: /直播语音实时转写/ })).toBeVisible()
  await page.getByRole('button', { name: '新增 OpenAI 配置' }).click()
  await page.getByLabel('配置名称').fill('本地转写测试')
  await page.getByLabel('API Key', { exact: true }).fill('test-fixture-key')
  await page.getByLabel('热词').fill('VTsuru，字幕\nVTsuru')
  await page.getByRole('button', { name: '保存配置' }).click()
  await expect(page.getByText('配置已保存')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('配置名称')).toHaveValue('本地转写测试')
  await expect(page.getByLabel('API Key', { exact: true })).toHaveAttribute('type', 'password')
  await expect(page.getByLabel('热词')).toHaveValue('VTsuru\n字幕')
  await page.clock.install()
  await page.getByRole('button', { name: '启动转写' }).click()
  await page.clock.runFor(3_300)
  const captions = page.getByText('欢迎大家来到今晚的直播间！', { exact: true })
  await expect(captions).toHaveCount(1)
  await page.getByRole('button', { name: '停止转写' }).click()
  await expect(page.getByRole('button', { name: '启动转写' })).toBeVisible()
  await page.clock.fastForward(10_000)
  await expect(captions).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('desktop-transcription.png') })
})
