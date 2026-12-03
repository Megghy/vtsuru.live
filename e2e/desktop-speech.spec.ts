import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const baseUrl = serveBuiltHosts(test)

test('desktop speech queues follows separately from room entry', async ({ page }) => {
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const fetcher = page.getByRole('button', { name: 'EventFetcher', exact: true })
  const speech = page.getByRole('button', { name: 'TTS 读弹幕', exact: true })
  await fetcher.click()
  await page.getByRole('button', { name: '停止采集' }).click()
  await speech.click()
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  const selectFollow = async () => {
    await page.getByRole('tab', { name: '事件模板' }).click()
    await page.getByRole('combobox', { name: '事件', exact: true }).click()
    await page.getByRole('option', { name: '关注', exact: true }).click()
  }
  await selectFollow()
  await page.getByRole('switch', { name: '朗读此事件' }).check()
  await page.getByRole('textbox', { name: '模板 1' }).fill('欢迎 {name} 关注')
  await page.getByRole('switch', { name: '自动朗读' }).check()

  await fetcher.click()
  await page.getByRole('button', { name: '注入模拟入场' }).click()
  await page.getByRole('button', { name: '注入模拟关注' }).click()
  await speech.click()
  const queue = page.getByRole('list', { name: '待播列表' }).getByRole('listitem')
  await expect(queue).toHaveCount(1)
  await expect(queue.first()).toContainText(/欢迎 .+ 关注/)
  await expect(page.getByRole('list', { name: '处理记录' })).toContainText('事件已关闭')

  await page.reload()
  await selectFollow()
  await expect(page.getByRole('switch', { name: '朗读此事件' })).toBeChecked()
  await expect(page.getByRole('textbox', { name: '模板 1' })).toHaveValue('欢迎 {name} 关注')
})

test('desktop speech previews its chime and persists event selection and volume', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      document.documentElement.dataset.speechChime = 'started'
      return start.apply(this, args)
    }
  })
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  const filters = page.getByRole('tab', { name: '过滤与队列规则' })
  const sound = page.getByRole('switch', { name: '播报提示音', exact: true })
  const messageSound = page.getByRole('switch', { name: '普通弹幕提示音' })
  const volume = page.getByLabel('提示音音量（%）')
  await filters.click()
  await sound.check()
  await messageSound.check()
  await volume.fill('35')
  await volume.press('Tab')
  await page.getByRole('button', { name: '试听提示音' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-speech-chime', 'started')
  await page.reload()
  await filters.click()
  await expect(sound).toBeChecked()
  await expect(messageSound).toBeChecked()
  await expect(volume).toHaveValue('35')
})

test('desktop speech filters events, moves waiting entries and skips to the next playable item', async ({
  page,
}, info) => {
  const audioRequests: string[] = []
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.route('**/speech-fixture.wav?*', (route) => {
    const text = new URL(route.request().url()).searchParams.get('text') ?? ''
    audioRequests.push(text)
    return route.fulfill({
      contentType: 'audio/wav',
      body: silentWave(text === '即将跳过' ? 10 : 0.2),
    })
  })
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  await expect(page.getByRole('heading', { name: '弹幕语音朗读 (TTS)' })).toBeVisible()
  const goToSpeech = () => page.getByRole('button', { name: 'TTS 读弹幕', exact: true }).click()
  const goToFetcher = () => page.getByRole('button', { name: 'EventFetcher', exact: true }).click()
  await goToFetcher()
  await page.getByRole('button', { name: '停止采集' }).click()
  await goToSpeech()
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  await page.getByRole('tab', { name: '事件模板' }).click()
  await page.getByRole('textbox', { name: '模板 1' }).fill('播报：{message}')
  await page.getByRole('tab', { name: '过滤与队列规则' }).click()
  await page.getByLabel('用户黑名单').fill('夜风\n青柠气泡\n北极星\n小满\n阿橘')
  const giftDelay = page.getByLabel('礼物合并间隔（秒，0 不合并）')
  await giftDelay.fill('2')
  await giftDelay.press('Tab')
  await page.getByRole('switch', { name: '自动朗读' }).check()

  const emit = async () => {
    await goToFetcher()
    await page.getByRole('button', { name: '注入模拟弹幕' }).click()
    await goToSpeech()
  }
  await emit()
  await expect(
    page.getByRole('list', { name: '处理记录' }).getByText('用户黑名单').first(),
  ).toBeVisible()
  await expect(page.getByText('暂无待播')).toBeVisible()
  await page.getByRole('tab', { name: '过滤与队列规则' }).click()
  await page.getByLabel('用户黑名单').fill('')
  await emit()
  await page.getByRole('switch', { name: '自动朗读' }).uncheck()

  const queue = page.getByRole('list', { name: '待播列表' })
  await expect(queue.getByText(/^播报：/).first()).toBeVisible()
  await page.getByRole('tab', { name: '语音引擎' }).click()
  await page.getByRole('combobox', { name: '朗读引擎' }).click()
  await page.getByRole('option', { name: '外部自定义 HTTP 音频接口' }).click()
  await page
    .getByRole('textbox', { name: 'HTTP API URL 模板' })
    .fill(`${baseUrl()}/speech-fixture.wav?text={text}`)
  const preview = page.getByRole('textbox', { name: '试听文本' })
  await preview.fill('后续音频')
  await page.getByRole('button', { name: '试听朗读' }).click()
  await preview.fill('即将跳过')
  await page.getByRole('button', { name: '试听朗读' }).click()
  await queue.getByRole('button', { name: '置顶 即将跳过' }).click()
  await expect(queue.getByRole('listitem').first()).toContainText('即将跳过')
  const emitted = queue.getByRole('button', { name: /^移除 播报：/ })
  while (await emitted.count()) await emitted.first().click()
  await page.screenshot({ path: info.outputPath('desktop-speech-queue.png') })
  await page.getByRole('button', { name: '恢复', exact: true }).click()
  await expect.poll(() => audioRequests).toContain('即将跳过')
  await page.getByRole('button', { name: '跳过', exact: true }).click()
  await expect.poll(() => audioRequests).toContain('后续音频')
  await expect(page.getByRole('list', { name: '处理记录' }).getByText('已播报')).toBeVisible()
  await expect(page.getByText('暂无待播')).toBeVisible()
  await page.reload()
  await page.getByRole('tab', { name: '过滤与队列规则' }).click()
  await expect(giftDelay).toHaveValue('2')
})

test('desktop plays a configured timed broadcast away from the speech page and retains settings', async ({
  page,
}, info) => {
  test.slow()
  const played: string[] = []
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.route('**/broadcast-fixture.wav?*', (route) => {
    played.push(new URL(route.request().url()).searchParams.get('text') ?? '')
    return route.fulfill({ contentType: 'audio/wav', body: silentWave(0.2) })
  })
  await page.goto(`${baseUrl()}/client/read-danmaku?demo=1`)
  await page.getByRole('combobox', { name: '朗读引擎' }).click()
  await page.getByRole('option', { name: '外部自定义 HTTP 音频接口' }).click()
  await page
    .getByRole('textbox', { name: 'HTTP API URL 模板' })
    .fill(`${baseUrl()}/broadcast-fixture.wav?text={text}`)
  const tab = page.getByRole('tab', { name: '定时播报' })
  await tab.click()
  const interval = page.getByLabel('播报间隔（分钟）')
  await interval.fill('1')
  await interval.press('Tab')
  await expect(interval).toHaveValue('1')
  const lines = page.getByLabel('播报文案（每行一条）')
  await lines.fill('第一条定时播报\n第二条定时播报')
  const enabled = page.getByRole('switch', { name: '启用定时播报' })
  await enabled.check()
  await page.screenshot({ path: info.outputPath('desktop-speech-broadcast.png') })
  await page.getByRole('button', { name: 'EventFetcher', exact: true }).click()
  await expect.poll(() => played, { timeout: 70_000, intervals: [500] }).toEqual(['第一条定时播报'])
  await page.getByRole('button', { name: 'TTS 读弹幕', exact: true }).click()
  const history = page.getByRole('list', { name: '处理记录' })
  await expect(history.getByText('第一条定时播报')).toBeVisible()
  await expect(history.getByText('已播报')).toBeVisible()
  await page.reload()
  await tab.click()
  await expect(enabled).toBeChecked()
  await expect(interval).toHaveValue('1')
  await expect(lines).toHaveValue('第一条定时播报\n第二条定时播报')
})
