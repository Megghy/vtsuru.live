import { expect, test } from '@playwright/test'

import { readDesktopSetting } from './fixtures/desktop-storage'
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

test('desktop plays PCM from a compatible endpoint and restores its custom voice', async ({
  page,
}, info) => {
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  const endpoint = `${baseUrl()}/speech/v1/audio/speech`
  await page.route(endpoint, (route) =>
    route.fulfill({ contentType: 'application/octet-stream', body: Buffer.alloc(9_600) }),
  )

  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const engine = page.getByRole('combobox', { name: '朗读引擎' })
  const voice = page.getByRole('textbox', { name: '音色', exact: true })
  const format = page.getByRole('combobox', { name: '音频格式' })
  await engine.click()
  await page.getByRole('option', { name: 'OpenAI 兼容', exact: true }).click()
  await page.getByRole('textbox', { name: '服务地址' }).fill(`${baseUrl()}/speech/v1/`)
  await page.getByRole('textbox', { name: 'API Key' }).fill('fixture-key')
  await page.getByRole('textbox', { name: '模型' }).fill('fixture-model')
  await page.getByRole('button', { name: '预设音色' }).click()
  await page.getByRole('menuitem', { name: 'nova' }).click()
  await expect(voice).toHaveValue('nova')
  await voice.fill('custom-voice')
  await format.click()
  await page.getByRole('option', { name: 'PCM', exact: true }).click()
  await page.getByRole('textbox', { name: '试听文本' }).fill('PCM 试听')

  const request = page.waitForRequest(endpoint)
  await page.getByRole('button', { name: '试听朗读' }).click()
  expect((await request).postDataJSON()).toEqual({
    model: 'fixture-model',
    input: 'PCM 试听',
    voice: 'custom-voice',
    response_format: 'pcm',
    speed: 1.05,
  })
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('已播报')

  await page.reload()
  await expect(engine).toContainText('OpenAI 兼容')
  await expect(voice).toHaveValue('custom-voice')
  await expect(format).toContainText('PCM')
  await page.screenshot({ path: info.outputPath('desktop-openai-speech.png') })
})

test('desktop previews a hosted MiMo voice and retains its style tag', async ({ page }, info) => {
  await page.route(/\/api\//, (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/tts/voices')
      return route.fulfill({ json: [{ id: 'mimo-demo', name: '测试音色' }] })
    if (pathname === '/api/tts/mimo')
      return route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) })
    return route.fulfill({ json: { code: 200, data: {} } })
  })
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const engine = page.getByRole('combobox', { name: '朗读引擎' })
  const voice = page.getByRole('combobox', { name: '音色', exact: true })
  const style = page.getByRole('textbox', { name: '风格标签' })
  await engine.click()
  await page.getByRole('option', { name: '小米 MiMo TTS' }).click()
  await voice.click()
  await page.getByRole('option', { name: '测试音色' }).click()
  await style.fill('<开心>')
  await page.getByRole('textbox', { name: '试听文本' }).fill('MiMo 试听')

  const request = page.waitForRequest((item) => new URL(item.url()).pathname === '/api/tts/mimo')
  await page.getByRole('button', { name: '试听朗读' }).click()
  expect(Object.fromEntries(new URL((await request).url()).searchParams)).toMatchObject({
    text: 'MiMo 试听',
    voice: 'mimo-demo',
    styleTag: '<开心>',
  })
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('已播报')

  await page.reload()
  await expect(engine).toContainText('小米 MiMo TTS')
  await expect(voice).toContainText('测试音色')
  await expect(style).toHaveValue('<开心>')
  await page.screenshot({ path: info.outputPath('desktop-mimo-speech.png') })
})

test('desktop routes audio speech to a saved output and lets users recover when it disappears', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(MediaDevices.prototype, 'enumerateDevices', {
      configurable: true,
      value: async () => [
        { kind: 'audiooutput', deviceId: 'default', label: 'Default device' },
        { kind: 'audioinput', deviceId: 'fixture-mic', label: 'Fixture microphone' },
        ...(sessionStorage.getItem('fixture-unplugged')
          ? []
          : [{ kind: 'audiooutput', deviceId: 'fixture-output', label: 'Fixture speakers' }]),
      ],
    })
    HTMLMediaElement.prototype.setSinkId = async function (id) {
      document.documentElement.dataset.fixtureSink = id
    }
  })
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.route('**/speech-output.wav?*', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) }),
  )
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const output = page.getByRole('combobox', { name: '音频输出设备' })
  await expect(output).toHaveCount(0)
  await page.getByRole('combobox', { name: '朗读引擎' }).click()
  await page.getByRole('option', { name: '外部自定义 HTTP 音频接口' }).click()
  await page
    .getByRole('textbox', { name: 'HTTP API URL 模板' })
    .fill(`${baseUrl()}/speech-output.wav?text={text}`)
  await output.click()
  await expect(page.getByRole('option', { name: 'Fixture microphone' })).toHaveCount(0)
  await page.getByRole('option', { name: 'Fixture speakers' }).click()
  await expect(output).toContainText('Fixture speakers')
  await expect
    .poll(() => readDesktopSetting(page, 'Setting.Speech'))
    .toMatchObject({ outputDeviceId: 'fixture-output' })
  await page.reload()
  await expect(output).toContainText('Fixture speakers')
  await page.getByRole('button', { name: '试听朗读' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-fixture-sink', 'fixture-output')
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('已播报')

  await page.evaluate(() => {
    sessionStorage.setItem('fixture-unplugged', '1')
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'))
  })
  await expect(output).toContainText('已选设备不可用')
  await output.click()
  await page.getByRole('option', { name: '跟随系统默认输出' }).click()
  await expect(output).toContainText('跟随系统默认输出')
  await expect
    .poll(() => readDesktopSetting(page, 'Setting.Speech'))
    .toMatchObject({ outputDeviceId: 'default' })
  await page.reload()
  await expect(output).toContainText('跟随系统默认输出')
  await page.getByRole('button', { name: '试听朗读' }).click()
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('已播报')
  await expect(page.locator('html')).not.toHaveAttribute('data-fixture-sink')
})

test('desktop plays hosted CosyVoice synthesis and retains model, voice and language', async ({
  page,
}) => {
  const requests: Array<Record<string, unknown>> = []
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/tts/synthesize') requests.push(route.request().postDataJSON())
    if (url.pathname === '/api/tts/synthesize')
      return route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) })
    return route.fulfill({ json: { code: 200, data: {} } })
  })
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const engine = page.getByRole('combobox', { name: '朗读引擎' })
  const model = page.getByRole('combobox', { name: 'CosyVoice 模型' })
  const language = page.getByRole('combobox', { name: '语言提示' })
  const voice = page.getByRole('combobox', { name: '音色选择' })
  await engine.click()
  await page.getByRole('option', { name: '阿里云 CosyVoice' }).click()
  await model.click()
  await page.getByRole('option', { name: /CosyVoice3 Plus/ }).click()
  await language.click()
  await page.getByRole('option', { name: '日语' }).click()
  await voice.click()
  await page.getByRole('option', { name: '龙安莉' }).click()
  await page.getByRole('textbox', { name: '试听文本' }).fill('CosyVoice 试听')
  await page.getByRole('button', { name: '试听朗读' }).click()
  await expect.poll(() => requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({
    provider: 'cosyvoice',
    text: 'CosyVoice 试听',
    model: 'cosyvoice-v3-plus',
    voice: 'longanli_v3',
    languageHints: ['ja'],
    streaming: true,
  })
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('已播报')
  await page.reload()
  await expect(engine).toContainText('阿里云 CosyVoice')
  await expect(model).toContainText('CosyVoice3 Plus')
  await expect(language).toContainText('日语')
  await expect(voice).toContainText('龙安莉')
})
