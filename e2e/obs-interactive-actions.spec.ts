import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } })

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, (route) =>
    route.fulfill({ json: { code: 200, data: null } }),
  )
  await page.goto(`${hostUrl()}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-store`, { waitUntil: 'domcontentloaded' })
})

test('goal tracks live-event rules and keeps countdown adjustments after reloading', async ({
  page,
}) => {
  const frame = page.frameLocator('iframe[aria-label="目标进度与耐久加钟 preview"]')
  const clock = frame.getByText(/^\d{2}:\d{2}:\d{2}$/)
  await expect(clock).toHaveText('01:00:00')
  await page.getByRole('button', { name: '模拟上舰' }).click()
  await expect(clock).toHaveText('01:05:00')
  await expect(frame.getByText('1舰', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '模拟礼物 (￥10)' }).click()
  await expect(clock).toHaveText('01:07:30')
  await expect(frame.getByText('1舰', { exact: true })).toBeVisible()

  await page.getByRole('combobox').filter({ hasText: '大航海数量' }).click()
  await page.getByRole('option', { name: '指定礼物数量' }).click()
  await page.getByPlaceholder('留空则统计全部礼物').fill('星球')
  await page.getByRole('button', { name: '模拟礼物 (￥10)' }).click()
  await expect(clock).toHaveText('01:10:00')
  await expect(frame.getByText('1舰', { exact: true })).toBeVisible()
  await page.getByPlaceholder('留空则统计全部礼物').fill('小花')
  await page.getByRole('button', { name: '模拟礼物 (￥10)' }).click()
  await expect(frame.getByText('11舰', { exact: true })).toBeVisible()
  await expect(clock).toHaveText('01:12:30')

  await page.getByRole('button', { name: '−5 分钟' }).click()
  await expect(clock).toHaveText('01:07:30')
  await page.getByRole('button', { name: '开始倒计时' }).click()
  await expect(frame.getByText('耐久剩余时间')).toBeVisible()
  await expect(clock).toHaveText('01:07:29')
  await page.getByRole('button', { name: '暂停倒计时' }).click()
  await expect(frame.getByText('耐久已暂停')).toBeVisible()
  await expect(clock).toHaveText(/^01:07:2[6-9]$/)
  const pausedTime = await clock.textContent()

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(clock).toHaveText(pausedTime!)
  await expect(frame.getByText('11舰', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '开始倒计时' }).click()
  await expect(frame.getByText('耐久剩余时间')).toBeVisible()
  await expect(clock).toHaveText(/^01:07:2[5-9]$/)
  await page.getByRole('button', { name: '重置', exact: true }).click()
  await expect(clock).toHaveText('01:00:00')
  await expect(frame.getByText('11舰', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('goal.png') })
})

test('the alert test button previews the event rule and its configured image', async ({ page }) => {
  const mediaUrl = `${hostUrl()}/alert-fixture.svg`
  await page.route(mediaUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="green"/></svg>',
    }),
  )
  await page.getByRole('button', { name: /事件播报提醒盒/ }).click()
  const frame = page.frameLocator('iframe[aria-label="事件播报提醒盒 preview"]')
  await expect(frame.getByText('提醒盒待命')).toBeVisible()
  await page.getByRole('button', { name: '大航海登船', exact: true }).click()
  await page.getByRole('textbox', { name: '自定义配图 / GIF URL（可选）' }).fill(mediaUrl)
  await page.getByRole('button', { name: '测试推送' }).click()
  await expect(frame.getByText(/测试舰长/)).toBeVisible()
  const image = frame.locator(`img[src="${mediaUrl}"]`)
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(16)
  await page.screenshot({ path: test.info().outputPath('alert-box.png') })
})

test('alert box queues owner events, deduplicates delivery, and clears the active alert', async ({
  page,
}) => {
  await page.evaluate(() => sessionStorage.removeItem('vtsuru:studio:demo-mode'))
  await page.route('**/api/account/self', (route) =>
    route.fulfill({
      json: { code: 200, data: { id: 42, name: '提醒盒测试账号' } },
    }),
  )
  await page.route('**/api/obs-store/sync/get-state?**', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          hash: 'alert-fixture',
          changed: true,
          updatedAt: 1,
          data: JSON.stringify({
            durationMs: 2500,
            minGiftYuan: 25,
            rules: {
              point_redeem: { title: '兑换播报', template: '{user} 兑换 {item} {extra}' },
              checkin: { title: '签到播报', template: '{user} {extra}' },
            },
          }),
        },
      },
    }),
  )
  const publications: Array<Record<string, unknown>> = []
  const ownerTopic = 'user:events:42'
  const widgetTopic = 'obs-store:state:42:alert-box:default'
  let widgetSubscribers = 0
  await mockRealtimeGateway(page, (method, args) => {
    if (method === 'Subscribe' && args[0] === widgetTopic) widgetSubscribers++
    if (method === 'Subscribe' && args[0] === ownerTopic) {
      return [
        ownerTopic,
        'PointOrderRedeemed',
        {
          OrderId: 7,
          GoodsName: '点歌券',
          BuyerName: '小满',
          Point: 15,
          SelectedSubItems: ['周末场'],
          Remark: '唱晴天',
        },
      ]
    }
    if (method !== 'Publish' || args[0] !== widgetTopic || args[1] !== 'Action') return undefined
    const action = args[2] as { payload?: Record<string, unknown> }
    if (!action.payload) return undefined
    publications.push(action.payload)
    if (action.payload.kind === 'point_redeem') {
      return [
        ownerTopic,
        'CheckInResult',
        {
          Status: 'Success',
          Event: { UName: '夏至', Uid: 88 },
          Points: 3,
          ConsecutiveDays: 4,
          TodayRank: 2,
        },
      ]
    }
    return [widgetTopic, 'Action', action]
  })
  await page.goto(`${hostUrl()}/manage/obs-store?token=local-alert-fixture`)
  await page.getByRole('button', { name: /事件播报提醒盒/ }).click()
  const frame = page.frameLocator('iframe[aria-label="事件播报提醒盒 preview"]')
  await expect.poll(() => widgetSubscribers).toBeGreaterThanOrEqual(2)
  await page.getByRole('button', { name: '连接实时弹幕流' }).click()
  await expect.poll(() => publications[0]?.kind).toBe('point_redeem')
  await expect(frame.getByText('小满 兑换 点歌券 周末场 · 备注：唱晴天')).toBeVisible()
  await expect(frame.getByText('15 积分', { exact: true })).toBeVisible()
  const progress = frame.locator('[style*="animation-duration"]')
  await expect(progress).toHaveCSS('animation-duration', '2.5s')
  await expect(frame.getByText(/夏至/)).toHaveCount(0)
  await expect(frame.getByText('夏至 连续签到 4 天 · 今日第 2 名')).toBeVisible()
  await expect
    .poll(() => publications.map((payload) => payload.kind))
    .toEqual(['point_redeem', 'checkin'])
  await page.getByRole('button', { name: '清空播报队列' }).click()
  await expect(frame.getByText(/夏至/)).toHaveCount(0)
  await page.evaluate((duplicate) => {
    const broadcast = new BroadcastChannel('vtsuru:obs:42:alert-box:default')
    for (const payload of [duplicate, { id: 'new-follow', kind: 'follow', user: '雨水' }]) {
      broadcast.postMessage({ type: 'action', action: { type: 'TRIGGER_ALERT', payload } })
    }
    broadcast.close()
  }, publications[1])
  await expect(frame.getByText(/雨水/)).toBeVisible({ timeout: 1800 })
  await page.getByRole('button', { name: '模拟礼物 (￥10)' }).click()
  await expect.poll(() => publications.some((payload) => payload.kind === 'gift')).toBe(true)
  await expect(frame.getByText(/暖心投喂君/)).toHaveCount(0)
})

test('the hype test button raises the meter and emits a text particle', async ({ page }) => {
  await page.getByRole('button', { name: /氛围热度槽与表情喷泉/ }).click()
  const frame = page.frameLocator('iframe[aria-label="氛围热度槽与表情喷泉 preview"]')
  await expect(frame.getByText('0%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '触发一次高能热浪' }).click()
  await expect(frame.getByText('666', { exact: true })).toBeVisible()
  await expect(frame.getByText(/^[23]\d%$/)).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('emote-hype.png') })
})

test('hype applies hot words and keeps fountain-only bursts independent of heat', async ({
  page,
}) => {
  await page.getByRole('button', { name: /氛围热度槽与表情喷泉/ }).click()
  const frame = page.frameLocator('iframe[aria-label="氛围热度槽与表情喷泉 preview"]')
  const particles = frame.locator('.obs-hype-particle')
  await expect(frame.getByText('0%', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: /热词触发列表/ }).fill('主播太强')
  await page.getByRole('button', { name: '模拟弹幕' }).click()
  await expect(frame.getByText('主播太强', { exact: true })).toBeVisible()
  await expect(frame.getByText(/^[78]%$/)).toBeVisible()
  await page.getByRole('button', { name: '重置热度' }).click()
  await expect(particles).toHaveCount(0)

  const mediaUrl = `${hostUrl()}/emote-fixture.svg`
  await page.route(mediaUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle r="8" cx="8" cy="8" fill="green"/></svg>',
    }),
  )
  await page.getByRole('textbox', { name: /自定义图片表情 URL 列表/ }).fill(mediaUrl)
  await page.getByRole('button', { name: '触发表情喷泉' }).click()
  const images = frame.locator(`img[src="${mediaUrl}"]`)
  await expect(images).toHaveCount(4)
  await expect
    .poll(() => images.first().evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(16)
  await expect(frame.getByText('0%', { exact: true })).toBeVisible()
  await expect(particles).toHaveCount(0)

  await page.getByRole('button', { name: '触发满槽' }).click()
  await expect(frame.getByText('FEVER 高能满槽')).toBeVisible()
  await expect(frame.getByText('FEVER 高能满槽')).toHaveCount(0, { timeout: 6500 })
  await page.getByRole('combobox').filter({ hasText: '热度槽 + 喷泉粒子' }).click()
  await page.getByRole('option', { name: /仅氛围热度条/ }).click()
  await page.getByRole('button', { name: '触发表情喷泉' }).click()
  await expect(particles).toHaveCount(0)
})

test('keycast renders and responds to simulated input in both display modes', async ({ page }) => {
  await page.getByRole('button', { name: /键鼠映射与按键投屏/ }).click()
  const frame = page.frameLocator('iframe[aria-label="键鼠映射与按键投屏 preview"]')
  const canvas = frame.locator('canvas')
  await expect(canvas).toBeVisible()
  const pixels = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())
  await expect.poll(async () => (await pixels()).length).toBeGreaterThan(1000)
  const idlePixels = await pixels()
  await page.getByRole('button', { name: '模拟按键触发' }).click()
  await expect.poll(pixels, { intervals: [20, 30, 50] }).not.toBe(idlePixels)

  await page.getByRole('combobox').filter({ hasText: '实体键盘矩阵 (Overlay)' }).click()
  await page.getByRole('option', { name: '流动按键气泡 (Stream)' }).click()
  await expect(canvas).toHaveCount(0)
  await expect(frame.getByText('0 KPM', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '模拟按键触发' }).click()
  await expect(frame.getByText('Space', { exact: true })).toBeVisible()
  await expect(frame.getByText('1 KPM', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('keycast-stream.png') })
})

test.describe('3D typing cat', () => {
  test('imports Vue and React presets, persists the settings, and exports the Vue format', async ({
    page,
  }) => {
    const openCat = () => page.getByRole('button', { name: /小猫打字/ }).click()
    await openCat()
    const frame = page.frameLocator('iframe[aria-label="小猫打字 (3D 桌宠) preview"]')
    await expect(frame.locator('canvas')).toBeVisible()
    const speed = frame.getByText('0 KPM', { exact: true })
    const importPreset = async (preset: object) => {
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: '导入', exact: true }).click()
      await (
        await chooser
      ).setFiles({
        name: 'typing-cat.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(preset)),
      })
    }
    const type = 'vtsuru-typing-cat-config'
    const config = { coat: 'orange', showSpeedBadge: true, shape: { headW: 1.18 } }
    await importPreset({ type, version: 1, config })
    await expect(speed).toBeVisible()
    await expect(page.getByRole('combobox').filter({ hasText: '橘猫' })).toBeVisible()

    await importPreset({ type, version: 2, config: { coat: 'blue' } })
    await expect(page.getByText('打字猫配置文件类型或版本不受支持')).toBeVisible()
    await expect(speed).toBeVisible()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await openCat()
    await expect(speed).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: '导出', exact: true }).click()
    const exported = JSON.parse(await readFile((await (await download).path())!, 'utf8'))
    expect(exported).toMatchObject({ type, version: 1, config })

    await importPreset({ coat: 'blue', showSpeedBadge: false })
    await expect(page.getByRole('combobox').filter({ hasText: '蓝灰猫' })).toBeVisible()
    await expect(speed).toHaveCount(0)
  })

  test('applies typing cat outline and imported shape and colors to the WebGL preview', async ({
    page,
  }, info) => {
    await page.getByRole('button', { name: /小猫打字/ }).click()
    const frame = page.frameLocator('iframe[aria-label="小猫打字 (3D 桌宠) preview"]')
    const canvas = frame.locator('canvas')
    await expect(canvas).toHaveCSS('filter', /drop-shadow/)
    const before = await canvas.screenshot()
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: '导入', exact: true }).click()
    await (
      await chooser
    ).setFiles({
      name: 'typing-cat.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          coat: 'calico',
          showOutline: false,
          idleActivity: 'off',
          shape: { headW: 1.35, earSize: 1.58, eyeSize: 1.8, legGap: 1.5 },
          colors: { body: '#343454', paws: '#fff093', inner: '#ff6491', whisker: '#ffe7ad' },
        }),
      ),
    })
    await expect(canvas).toHaveCSS('filter', 'none')
    await page.getByRole('tab', { name: '自定义配色' }).click()
    await expect(page.getByText('三花斑块 A', { exact: true })).toBeVisible()
    await expect(page.getByText('右眼虹膜', { exact: true })).toBeVisible()
    await page.getByRole('tab', { name: /骨骼塑形/ }).click()
    await expect(page.getByText('眼睛大小 (1.80)', { exact: true })).toBeVisible()
    const customized = await canvas.screenshot({
      path: info.outputPath('typing-cat-custom-shape.png'),
    })
    expect(customized.equals(before)).toBe(false)
    await page.getByRole('button', { name: '重置全部体型参数' }).click()
    await expect(page.getByText('眼睛大小 (1.20)', { exact: true })).toBeVisible()
  })

  test('projects held key labels onto the keyboard and honors the preview controls', async ({
    page,
  }, info) => {
    await page.getByRole('button', { name: /小猫打字/ }).click()
    const frame = page.frameLocator('iframe[aria-label="小猫打字 (3D 桌宠) preview"]')
    const canvas = frame.locator('canvas')
    await expect(canvas).toBeVisible()
    const label = (code: string) => frame.locator(`[data-typing-cat-key="${code}"]`)
    await canvas.dispatchEvent('keydown', { code: 'KeyF', key: 'f' })
    await canvas.dispatchEvent('keydown', { code: 'Enter', key: 'Enter' })
    await expect(label('KeyF')).toHaveText('F')
    await expect(label('Enter')).toHaveText('⏎')
    await expect(label('Enter')).toHaveCSS('opacity', '1')
    const left = (await label('KeyF').boundingBox())!
    const right = (await label('Enter').boundingBox())!
    expect(left.x).toBeLessThan(right.x)
    await page.screenshot({ path: info.outputPath('typing-cat-key-labels.png') })
    await canvas.dispatchEvent('keyup', { code: 'KeyF', key: 'f' })
    await expect(label('KeyF')).toHaveCount(0)
    await expect(label('Enter')).toBeVisible()
    await canvas.evaluate((node) =>
      node.ownerDocument.defaultView?.dispatchEvent(new Event('blur')),
    )
    await expect(label('Enter')).toHaveCount(0)
    const show = page.getByRole('switch', { name: '显示按键标签' })
    await show.click()
    await expect(label('Enter')).toHaveCount(0)
    await canvas.dispatchEvent('keydown', { code: 'Digit3', key: '3' })
    await expect(label('Digit3')).toHaveCount(0)
    await canvas.dispatchEvent('keyup', { code: 'Digit3', key: '3' })
    await show.click()
    await canvas.dispatchEvent('keydown', { code: 'Digit3', key: '3' })
    await expect(label('Digit3')).toHaveText('3')
    await page.getByRole('tab', { name: '行为与直播联动' }).click()
    await page.getByRole('switch', { name: '双手跟随按键区定位' }).click()
    await expect(label('Digit3')).toHaveCount(0)
  })

  test('plays a three-tap burst and gates simulated danmaku on the live reaction switch', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /小猫打字/ }).click()
    const frame = page.frameLocator('iframe[aria-label="小猫打字 (3D 桌宠) preview"]')
    await expect(frame.locator('canvas')).toBeVisible()
    await page.getByRole('switch', { name: '显示每分钟按键数' }).click()
    await expect(frame.getByText('0 KPM', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '暴风打字演示' }).click()
    await expect(frame.getByText('3 KPM', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '模拟弹幕', exact: true }).click()
    await page.getByRole('tab', { name: '行为与直播联动' }).click()
    await page.getByRole('switch', { name: '开启直播事件联动动作' }).click()
    await page.getByRole('button', { name: '模拟弹幕', exact: true }).click()
    await expect(frame.getByText('4 KPM', { exact: true })).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('typing-cat.png') })
  })
})

test('the wheel shows the selected sector, restores the result on reload, and resets', async ({
  page,
}) => {
  await page.getByRole('button', { name: /直播大转盘/ }).click()
  const iframe = page.locator('iframe[aria-label="直播大转盘 preview"]')
  const frame = iframe.contentFrame()
  const face = frame.locator('svg[aria-label="转盘盘面"]')
  await expect(face.locator('g')).toHaveCount(6)
  for (const label of ['再来一次', '唱一首歌', '猫耳佩戴 5 分钟', '表情包三连拍', '真心话一题']) {
    await page.getByRole('button', { name: `删除扇区 ${label}` }).click()
  }
  await expect(face.locator('g circle')).toHaveCount(1)
  await page.getByRole('button', { name: '开始抽奖' }).click()
  await expect
    .poll(() => face.evaluate((node) => (node as SVGSVGElement).style.transform))
    .toMatch(/rotate\([1-9]/)
  const result = frame.getByText('结果：水杯干杯', { exact: true })
  await expect(result).toBeVisible({ timeout: 8000 })
  const angle = await face.evaluate((node) => (node as SVGSVGElement).style.transform)
  expect(Number(angle.match(/rotate\((.+)deg\)/)?.[1])).toBeGreaterThan(2160)

  await iframe.evaluate((element) => {
    const preview = element as HTMLIFrameElement
    preview.contentWindow?.location.reload()
  })
  await expect(result).toBeVisible()
  await expect(face).toHaveCSS(
    'transform',
    await face.evaluate((node) => getComputedStyle(node).transform),
  )
  expect(await face.evaluate((node) => (node as SVGSVGElement).style.transform)).toBe(angle)
  await page.screenshot({ path: test.info().outputPath('wheel.png') })

  await page.getByRole('button', { name: '重置角度' }).click()
  await expect(result).toHaveCount(0)
  await expect(face).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
})

test('song picker filters the demo library, reveals a random draw, and restores it on reload', async ({
  page,
}) => {
  await page.getByRole('button', { name: /曲库展示与盲抽翻牌/ }).click()
  const frame = page.frameLocator('iframe[aria-label="曲库展示与盲抽翻牌 preview"]')
  await expect(frame.getByText('10 首曲目')).toBeVisible()
  await page.getByRole('combobox').filter({ hasText: '横屏歌单滚动条 (Marquee)' }).click()
  await page.getByRole('option', { name: '随机盲抽选歌器 (Gacha)' }).click()
  await page.getByRole('combobox').filter({ hasText: '不限' }).first().click()
  await page.getByRole('option', { name: '日语', exact: true }).click()
  await page.getByRole('combobox').filter({ hasText: '不限' }).click()
  await page.getByRole('option', { name: '动漫', exact: true }).click()
  await expect(page.getByText('可抽取 3 首')).toBeVisible()
  await page.getByRole('button', { name: '盲抽一首歌' }).click()
  await expect(frame.getByText('抽中曲目', { exact: true })).toBeVisible({ timeout: 6000 })
  const name = frame.locator('h2')
  await expect(name).toHaveText(/打上花火|アイドル \(Idol\)|紅蓮華/)
  await expect(frame.getByText('日语', { exact: true })).toBeVisible()
  const result = await name.textContent()
  await page.locator('iframe[aria-label="曲库展示与盲抽翻牌 preview"]').evaluate((element) => {
    ;(element as HTMLIFrameElement).contentWindow?.location.reload()
  })
  await expect(name).toHaveText(result!)
  await expect(frame.getByText('抽中曲目', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('song-picker.png') })
  await page.getByRole('button', { name: '清除展示' }).click()
  await expect(frame.getByText('等待抽取下一首演唱曲目')).toBeVisible()
  await expect(name).toHaveCount(0)
})

test('song picker reads the site song list in a standalone OBS source', async ({ page }) => {
  await page.route('**/api/song-list/get?id=42', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: [
          {
            id: 1,
            key: 'active',
            name: '开放曲目',
            author: ['歌手'],
            language: ['国语'],
            tags: [],
          },
          {
            id: 2,
            key: 'disabled',
            name: '停唱曲目',
            author: [],
            language: [],
            tags: [],
            isDisabled: true,
          },
        ],
      },
    }),
  )
  await page.goto(`${hostUrl()}/obs-store/song-picker?id=42`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('开放曲目', { exact: true })).toBeVisible()
  await expect(page.getByText('停唱曲目', { exact: true })).toHaveCount(0)
})

test('blind box records cost and gift value, flashes the pull, and clears the overlay', async ({
  page,
}) => {
  await page.getByRole('button', { name: /盲盒拆盒与盈亏统计/ }).click()
  const frame = page.frameLocator('iframe[aria-label="盲盒拆盒与盈亏统计 preview"]')
  await expect(frame.getByText('0 盒 · ¥0')).toBeVisible()
  await page.getByRole('textbox', { name: '观众', exact: true }).fill('本地记账观众')
  await page.getByRole('textbox', { name: '数量', exact: true }).fill('2')
  await page.getByRole('button', { name: '记录开盒' }).click()
  await expect(frame.getByText('本地记账观众 开出 告白气球')).toBeVisible()
  await expect(frame.getByText('2 盒 · +¥22')).toBeVisible()
  await expect(frame.getByText('¥30', { exact: true })).toBeVisible()
  await expect(frame.getByText('告白气球 ×2 · ¥52')).toBeVisible()
  await expect(frame.getByText('本地记账观众', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: /模拟开出保底/ }).click()
  await expect(frame.getByText('3 盒 · +¥12')).toBeVisible()
  await expect(frame.getByText('非酋榜')).toBeVisible()
  await expect(frame.getByText('演示欧皇', { exact: true })).toBeVisible()

  await page.getByRole('combobox').filter({ hasText: '完整榜单与掉落统计' }).click()
  await page.getByRole('option', { name: /精简盈亏角标/ }).click()
  await expect(frame.getByText('欧皇榜')).toHaveCount(0)
  await expect(frame.getByText(/演示欧皇 开出 心动盲盒 · 保底道具 · -¥10/)).toBeVisible()
  await page.getByRole('button', { name: '清零统计' }).click()
  await expect(frame.getByText('0 盒 · ¥0')).toBeVisible()
  await expect(frame.getByText(/演示欧皇/)).toHaveCount(0)
})

test('voice avatars reflect bound microphone input and independent simulated speakers', async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext()
        const output = context.createMediaStreamDestination()
        const source = context.createOscillator()
        source.connect(output)
        source.start()
        const track = output.stream.getAudioTracks()[0]!
        const stop = track.stop.bind(track)
        track.stop = () => {
          source.stop()
          void context.close()
          stop()
          document.documentElement.dataset.voiceMicStopped = 'true'
        }
        return output.stream
      },
    })
  })
  await page.getByRole('button', { name: /连麦语音头像灯/ }).click()
  const preview = page.frameLocator('iframe[aria-label="连麦语音头像灯 preview"]')
  const host = preview.locator('[aria-label="主播"][data-speaking]')
  const guest = preview.locator('[aria-label="嘉宾 A"][data-speaking]')
  await expect(host).toHaveAttribute('data-speaking', 'false')
  await expect(guest).toHaveAttribute('data-speaking', 'false')

  await page.getByRole('button', { name: '启用本机麦克风' }).click()
  await expect(host).toHaveAttribute('data-speaking', 'true')
  await expect(host).not.toHaveCSS('transform', 'none')
  await expect(guest).toHaveAttribute('data-speaking', 'false')

  await page.getByRole('button', { name: '模拟发言 嘉宾 A' }).click()
  await expect(guest).toHaveAttribute('data-speaking', 'true')
  await page.getByRole('button', { name: '停止麦克风' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-voice-mic-stopped', 'true')
  await expect(host).toHaveAttribute('data-speaking', 'false')
  await expect(guest).toHaveAttribute('data-speaking', 'true')

  await page.getByRole('switch', { name: '隐藏未发言成员' }).click()
  await expect(host).toHaveCount(0)
  await expect(guest).toBeVisible()
  await page.getByRole('button', { name: '清除发言状态' }).click()
  await expect(guest).toHaveCount(0)
})
