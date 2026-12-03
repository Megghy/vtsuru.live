import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('OBS switches and persists its microphone without retaining the previous track', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:obs:pngtuber:mic-test',
      JSON.stringify({ inputMode: 'microphone' }),
    )
    Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {
      value: async () => [
        { kind: 'audioinput', deviceId: 'second', label: '测试麦克风' },
        { kind: 'audiooutput', deviceId: 'output', label: '测试扬声器' },
      ],
    })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async (constraints: MediaStreamConstraints) => {
        const { deviceId } = constraints.audio as MediaTrackConstraints
        const requested = (deviceId as ConstrainDOMStringParameters | undefined)?.exact ?? 'default'
        const context = new AudioContext()
        const destination = context.createMediaStreamDestination()
        const oscillator = context.createOscillator()
        oscillator.connect(destination)
        oscillator.start()
        const track = destination.stream.getAudioTracks()[0]!
        const stop = track.stop.bind(track)
        track.stop = () => {
          document.documentElement.dataset.stoppedMic = String(requested)
          oscillator.stop()
          void context.close()
          stop()
        }
        document.documentElement.dataset.requestedMic = String(requested)
        return destination.stream
      },
    })
  })
  const url = `${hostUrl()}/obs-store/pngtuber?channel=mic-test`
  await page.goto(`${url}&debug=1`)
  const root = page.locator('html')
  const status = page.getByRole('status').filter({ hasText: '采集中' })
  await expect(status).toBeVisible()
  await expect(root).toHaveAttribute('data-requested-mic', 'default')
  await expect(page.getByText(/音量 [1-9]\d* · 说话中/)).toBeVisible()

  await page.getByRole('combobox', { name: '当前 OBS 麦克风' }).click()
  await expect(page.getByRole('option', { name: '测试扬声器' })).toHaveCount(0)
  await page.getByRole('option', { name: '测试麦克风' }).click()
  await expect(root).toHaveAttribute('data-stopped-mic', 'default')
  await expect(root).toHaveAttribute('data-requested-mic', 'second')
  await expect(status).toBeVisible()

  await page.getByRole('button', { name: '停止麦克风' }).click()
  await expect(root).toHaveAttribute('data-stopped-mic', 'second')
  await expect(page.getByText(/音量 0 · 安静/)).toBeVisible()
  await page.getByRole('button', { name: '启动麦克风' }).click()
  await expect(status).toBeVisible()

  await page.goto(url)
  await expect(root).toHaveAttribute('data-requested-mic', 'second')
  await expect(page.getByText('PNGTuber · OBS 诊断')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: '当前 OBS 麦克风' })).toHaveCount(0)
})
