import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const baseUrl = serveBuiltHosts(test)

test('desktop previews, saves, edits and deletes a MiMo voice', async ({ page }, info) => {
  let voice:
    | { id: number; name: string; type: string; directorNote: string; createdAt: string }
    | undefined
  const mutations: Array<{ method: string; body: string }> = []
  await page.route(/\/api\//, (route) => {
    const { pathname } = new URL(route.request().url())
    const method = route.request().method()
    const body = route.request().postData() ?? ''
    if (pathname === '/api/account/self')
      return route.fulfill({ json: { code: 200, data: { id: 42, name: '测试主播' } } })
    if (pathname === '/api/tts/voices') return route.fulfill({ json: [] })
    if (pathname === '/api/tts/mimo/preview') {
      mutations.push({ method: 'preview', body })
      return route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) })
    }
    if (pathname === '/api/tts/mimo/voices/custom' && method === 'GET') {
      return route.fulfill({ json: { code: 200, data: voice ? [voice] : [] } })
    }
    if (pathname.startsWith('/api/tts/mimo/voices/custom')) {
      mutations.push({ method, body })
      if (method === 'POST')
        voice = {
          id: 7,
          name: '测试复刻音色',
          type: 'clone',
          directorNote: '',
          createdAt: '2026-01-01',
        }
      if (method === 'PUT' && voice) voice.directorNote = '热情'
      if (method === 'DELETE') voice = undefined
    }
    return route.fulfill({ json: { code: 200, data: voice ?? {} } })
  })
  await page.goto(`${baseUrl()}/client/read-danmaku?token=fixture-mimo-account`)
  await page.getByRole('combobox', { name: '朗读引擎' }).click()
  await page.getByRole('option', { name: '小米 MiMo TTS' }).click()
  await page.getByRole('button', { name: '创建自定义音色' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: '音色名称' }).fill('测试复刻音色')
  const sample = { name: 'first.wav', mimeType: 'audio/wav', buffer: silentWave(0.2) }
  await dialog.getByLabel('参考音频', { exact: true }).setInputFiles(sample)
  await dialog.getByRole('button', { name: '试听', exact: true }).click()
  await expect.poll(() => mutations.map(({ method }) => method)).toEqual(['preview'])
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: '使用', exact: true }).click()
  const selected = page.getByRole('combobox', { name: '音色', exact: true })
  await expect(selected).toContainText('测试复刻音色')

  await page.getByRole('button', { name: '编辑 测试复刻音色' }).click()
  await dialog.getByRole('textbox', { name: '导演指令' }).fill('热情')
  await dialog
    .getByLabel('参考音频', { exact: true })
    .setInputFiles({ ...sample, name: 'replacement.wav' })
  await page.screenshot({ path: info.outputPath('desktop-mimo-voice-editor.png') })
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('热情', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '删除 测试复刻音色' }).click()
  await page.getByRole('button', { name: '确认', exact: true }).click()
  await expect(page.getByText('暂无自定义音色')).toBeVisible()
  await expect(selected).toContainText('冰糖')
  expect(mutations.map(({ method }) => method)).toEqual(['preview', 'POST', 'PUT', 'DELETE'])
  expect(mutations[0]?.body).toContain('name="text"')
  expect(mutations[1]?.body).toContain('filename="first.wav"')
  expect(mutations[2]?.body).toContain('filename="replacement.wav"')
})
