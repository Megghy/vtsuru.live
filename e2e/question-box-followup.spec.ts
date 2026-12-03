import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const pixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/uo0AAAAASUVORK5CYII='
const target = { id: 9, name: '测试主播' }

function entry(id: number, message: string, threadRootId?: number) {
  return {
    id,
    threadRootId,
    canFollowUp: false,
    target,
    sender: { id: 42, name: '测试观众' },
    question: { message },
    sendAt: 1_700_000_000_000 + id,
    isAnonymous: true,
  }
}

test('sent questions group the original and replies, and retry an attached follow-up', async ({
  page,
}, testInfo) => {
  const origin = hostUrl()
  const image = { id: 5, path: `data:image/png;base64,${pixel}`, name: '回复图片' }
  const list = [
    entry(13, '较新的追问', 10),
    entry(20, '原问题已删除', 99),
    entry(12, '较早的追问', 10),
    {
      ...entry(10, '原始问题'),
      canFollowUp: true,
      answer: { message: '主播的原始回复' },
      answerImages: [image],
    },
    entry(7, '不可追问的问题'),
  ]
  let sent = 0
  let reads = 0
  const requests: { captcha?: string; auth?: string; contentType: string; body: Buffer }[] = []
  await page.addInitScript(() => {
    let attempts = 0
    window.Cap = class {
      async solve() {
        return { token: `local-captcha-${++attempts}` }
      }
    }
  })
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization,content-type,turnstile',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    if (path === '/api/account/self') data = { id: 42, name: 'qa-fixture', settings: {} }
    if (path === '/api/qa/get-receive') data = { questions: [], reviewCount: 0 }
    if (path === '/api/qa/get-send') {
      reads++
      data = list
    }
    if (path === '/api/qa/send') {
      requests.push({
        captcha: request.headers().turnstile,
        auth: request.headers().authorization,
        contentType: request.headers()['content-type']!,
        body: request.postDataBuffer()!,
      })
      if (++sent === 1)
        return route.fulfill({ headers, json: { code: 400, message: '测试拒绝', data: null } })
      data = {
        ...entry(30, '手机端带图追问', 10),
        questionImages: [{ ...image, name: '已提交图片' }],
      }
      list.unshift(data as (typeof list)[number])
    }
    return route.fulfill({ headers, json: { code: 200, message: null, data } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${origin}/manage/question-box?send=1&token=local-e2e-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.getByRole('tab', { name: '我发送的' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('原问题已删除')).toBeVisible()
  await expect(page.getByText('不可追问的问题')).toBeVisible()
  const panel = page.getByRole('tabpanel', { name: '我发送的' })
  await expect(panel.getByText(/^(原始问题|较早的追问|较新的追问)$/)).toHaveText([
    '原始问题',
    '较早的追问',
    '较新的追问',
  ])
  await page.getByRole('button', { name: '回复图片', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '回复图片' })).toBeVisible()
  await page.getByRole('button', { name: '关闭预览' }).click()
  const follow = page.getByRole('button', { name: '继续追问' })
  await expect(follow).toHaveCount(1)
  await follow.click()
  const body = page.getByRole('textbox', { name: '追问内容' })
  await body.fill('手机端带图追问')
  await page.locator('input[type=file][aria-label="选择追问附图"]').setInputFiles({
    name: 'keep.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pixel, 'base64'),
  })
  await body.evaluate((textarea, base64) => {
    const data = new DataTransfer()
    data.items.add(
      new File([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], 'remove.png', {
        type: 'image/png',
      }),
    )
    textarea.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
  }, pixel)
  await page.getByRole('button', { name: '移除 remove.png' }).click()
  await expect(page.getByRole('img', { name: 'keep.png' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('follow-up-mobile.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  const send = page.getByRole('button', { name: '发送追问' })
  await send.click()
  await expect(page.getByText('追问失败：测试拒绝')).toBeVisible()
  await expect(body).toHaveValue('手机端带图追问')
  await expect(page.getByRole('img', { name: 'keep.png' })).toBeVisible()
  await send.click()
  await expect(body).toHaveCount(0)
  await expect(panel.getByText('手机端带图追问')).toBeVisible()
  await expect(panel.getByRole('button', { name: '已提交图片' })).toBeVisible()
  expect(reads).toBe(2)
  expect(requests.map((request) => request.captcha)).toEqual(['local-captcha-1', 'local-captcha-2'])
  for (const request of requests) {
    expect(request.auth).toBe('Bearer local-e2e-fixture')
    const form = await new Response(new Uint8Array(request.body), {
      headers: { 'content-type': request.contentType },
    }).formData()
    expect(JSON.parse(String(form.get('data')))).toEqual({
      target: 9,
      isAnonymous: true,
      message: '手机端带图追问',
      threadRootId: 10,
    })
    const files = form.getAll('files') as File[]
    expect(files.map(({ name }) => name)).toEqual(['keep.png'])
    expect(Buffer.from(await files[0]!.arrayBuffer()).toString('base64')).toBe(pixel)
  }
})

test('question box email notifications save each switch and keep the other values', async ({
  page,
}) => {
  const origin = hostUrl()
  let settings = { recieveQA: true, recieveQAReply: true, receiveOrder: false }
  const requests: unknown[] = []
  const pendingReply = Promise.withResolvers<void>()
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization,content-type',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (path === '/api/account/self')
      return route.fulfill({
        headers,
        json: {
          code: 200,
          message: null,
          data: { id: 42, name: 'qa-fixture', settings: { sendEmail: settings } },
        },
      })
    if (path === '/api/qa/get-receive')
      return route.fulfill({
        headers,
        json: { code: 200, message: null, data: { questions: [], reviewCount: 0 } },
      })
    if (path === '/api/qa/get-tags')
      return route.fulfill({ headers, json: { code: 200, message: null, data: [] } })
    if (path === '/api/qa/blocked-senders')
      return route.fulfill({
        headers,
        json: { code: 200, message: null, data: { anonymousHashCount: 0, blockedBiliUids: [] } },
      })
    if (path === '/api/qa/get-current-and-settings')
      return route.fulfill({
        headers,
        json: { code: 200, message: null, data: { current: null, setting: {} } },
      })
    if (path === '/api/account/settings/send-email') {
      const body = request.postDataJSON()
      requests.push(body)
      if (requests.length === 2) {
        await pendingReply.promise
        return route.fulfill({
          headers,
          json: { code: 400, message: '邮件设置保存失败', data: null },
        })
      }
      settings = body
      return route.fulfill({ headers, json: { code: 200, message: null, data: true } })
    }
    return route.fulfill({ headers, json: { code: 200, message: null, data: [] } })
  })
  await page.goto(`${origin}/manage/question-box?token=local-e2e-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('tab', { name: '设置' }).click()
  const receive = page.getByRole('switch', { name: '收到新提问时发送邮件通知' })
  const reply = page.getByRole('switch', { name: '我发送的提问收到回复时发送邮件通知' })
  await expect(receive).toBeChecked()
  await expect(reply).toBeChecked()
  await receive.click()
  await expect(receive).not.toBeChecked()
  expect(requests.at(-1)).toEqual({ recieveQA: false, recieveQAReply: true, receiveOrder: false })
  await reply.click()
  await expect(receive).toBeDisabled()
  await expect(reply).toBeDisabled()
  pendingReply.resolve()
  await expect(page.getByText('邮件设置保存失败')).toBeVisible()
  await expect(reply).toBeChecked()
  await reply.click()
  await expect(reply).not.toBeChecked()
  expect(requests.at(-1)).toEqual({ recieveQA: false, recieveQAReply: false, receiveOrder: false })
  await page.reload()
  await page.getByRole('tab', { name: '设置' }).click()
  await expect(page.getByRole('switch', { name: '收到新提问时发送邮件通知' })).not.toBeChecked()
  await expect(
    page.getByRole('switch', { name: '我发送的提问收到回复时发送邮件通知' }),
  ).not.toBeChecked()
})
