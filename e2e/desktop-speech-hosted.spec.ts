import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const baseUrl = serveBuiltHosts(test)

test('desktop previews Azure, Grok and Qwen with their saved voice settings', async ({
  page,
}, info) => {
  const engines = [
    { id: 'azure', label: 'Azure Speech', voice: 'ja-JP-TestNeural', language: 'ja-JP' },
    { id: 'grok-tts', label: 'Grok TTS', voice: 'rex', language: 'en' },
    { id: 'qwen-tts', label: '通义千问 TTS', voice: 'longxiaochun', language: null },
  ] as const
  const requests: Array<Record<string, unknown>> = []
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/tts/voices') {
      const item = engines.find(({ id }) => id === url.searchParams.get('provider'))
      return route.fulfill({
        json: item
          ? [{ id: item.voice, name: `${item.label} 测试音色`, language: item.language }]
          : [],
      })
    }
    if (url.pathname === '/api/tts/azure' || url.pathname === '/api/tts/synthesize') {
      requests.push(
        url.pathname.endsWith('/azure')
          ? Object.fromEntries(url.searchParams)
          : route.request().postDataJSON(),
      )
      return route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) })
    }
    return route.fulfill({ json: { code: 200, data: {} } })
  })

  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const engine = page.getByRole('combobox', { name: '朗读引擎' })
  const voice = page.getByRole('combobox', { name: '音色', exact: true })
  const language = page.getByRole('textbox', { name: '语言代码' })
  const history = page.getByRole('list', { name: '处理记录' })
  const selectEngine = async (label: string) => {
    await engine.click()
    await page.getByRole('option', { name: label, exact: true }).click()
  }

  for (const item of engines) {
    await selectEngine(item.label)
    await voice.click()
    await page.getByRole('option', { name: new RegExp(`${item.label} 测试音色`) }).click()
    if (item.id === 'grok-tts') await language.fill('en')
    if (item.language) await expect(language).toHaveValue(item.language)
    const text = `${item.label} 试听`
    await page.getByRole('textbox', { name: '试听文本' }).fill(text)
    await page.getByRole('button', { name: '试听朗读' }).click()
    await expect(history.getByRole('listitem').filter({ hasText: text })).toContainText('已播报')
  }

  expect(requests).toEqual([
    expect.objectContaining({
      text: 'Azure Speech 试听',
      voice: 'ja-JP-TestNeural',
      language: 'ja-JP',
      streaming: 'true',
    }),
    {
      text: 'Grok TTS 试听',
      provider: 'grok-tts',
      voice: 'rex',
      language: 'en',
      rate: 1.05,
      pitch: 1,
      streaming: false,
    },
    {
      text: '通义千问 TTS 试听',
      provider: 'qwen-tts',
      voice: 'longxiaochun',
      rate: 1.05,
      pitch: 1,
      streaming: false,
    },
  ])

  await page.reload()
  await expect(engine).toContainText('通义千问 TTS')
  await expect(voice).toContainText('通义千问 TTS 测试音色')
  await selectEngine('Azure Speech')
  await expect(voice).toContainText('Azure Speech 测试音色')
  await expect(language).toHaveValue('ja-JP')
  await page.screenshot({ path: info.outputPath('desktop-azure-speech.png') })
})
