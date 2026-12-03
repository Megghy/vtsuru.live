import { createReadStream } from 'node:fs'
import http from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test, type Page } from '@playwright/test'

import type {
  AssistantMessageRequest,
  AssistantProposalDto,
} from '../packages/api/src/generated/model'

const root = process.env.E2E_STUDIO_DIST ?? fileURLToPath(new URL('../dist/', import.meta.url))
let server: http.Server | undefined
let base = process.env.E2E_BASE_URL

test.beforeAll(async () => {
  if (base) return
  server = http.createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
    const asset = /^\/assets\/[\w.-]+\.(?:js|css)$/.test(path)
    response.setHeader(
      'Content-Type',
      asset ? (path.endsWith('.css') ? 'text/css' : 'text/javascript') : 'text/html',
    )
    createReadStream(resolve(root, asset ? path.slice(1) : 'index.html'))
      .on('error', () => {
        response.statusCode = 404
        response.end()
      })
      .pipe(response)
  })
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done))
  const address = server.address() as { port: number }
  base = `http://127.0.0.1:${address.port}`
})

test.afterAll(async () => {
  if (server) await new Promise<void>((done) => server!.close(() => done()))
})

const proposalId = '9007199254740997'
const pointProposal: AssistantProposalDto = {
  id: proposalId,
  kind: 'point.order.express',
  title: '填写快递单号',
  status: 'requires_confirmation',
  risk: 'medium',
  summary: '更新一笔积分订单',
  canRollback: false,
  preview: [{ op: 'modify', title: '订单 42', before: '无单号', after: 'TEST-123' }],
}
const persona = {
  style: '克制书面',
  fanTitle: '',
  catchphrases: '',
  taboos: '',
  signature: '',
  customNotes: '',
}

async function mockStudio(page: Page, proposal: AssistantProposalDto = pointProposal) {
  const messages: AssistantMessageRequest[] = []
  const mutations: string[] = []
  let reads = 0
  let stored = proposal
  let sessionTitle = '验收会话'
  let deleted = false
  const qaQuestion = {
    id: 77,
    threadRootId: null,
    canFollowUp: false,
    isPublic: false,
    senderAllowsPublic: true,
    isSenderRegisted: false,
    isFavorite: false,
    isReaded: true,
    canBlacklistAnonymous: false,
    isAnonymous: true,
    anonymousName: '测试观众',
    isSenderBiliAuthed: false,
    sender: { id: 1, name: '测试观众', faceUrl: null },
    target: { id: 562, name: '本地助手验收账号', faceUrl: null },
    question: { message: '请介绍一下新的提问箱功能' },
    isEdited: false,
    sendAt: 1_700_000_000,
    tag: '功能建议',
    reviewResult: null,
    questionImages: [],
    answerImages: [],
    isPinned: false,
    likeCount: 0,
    isLiked: false,
  }
  const studioHost = new URL(base!).host
  await page.route(
    (url) => url.host !== studioHost && !url.pathname.startsWith('/api/'),
    (route) => route.abort(),
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const { pathname, searchParams } = new URL(request.url())
      let data: unknown = []
      if (pathname === '/api/account/self')
        data = { id: 562, name: '本地助手验收账号', emailVerified: true }
      if (pathname === '/api/assistant/conversations') {
        data = deleted ? [] : [{ id: 101, title: sessionTitle, createTime: 0, updateTime: 0 }]
      }
      if (pathname === '/api/assistant/persona') data = persona
      if (pathname === '/api/assistant/quota') data = { dailyMessageLimit: 20, remainingToday: 14 }
      if (pathname === '/api/point/get-orders') reads++
      if (pathname === '/api/qa/get-receive') {
        reads++
        const answer =
          stored.status === 'completed'
            ? { message: '助手起草的回复', createdAt: 1_700_000_001 }
            : null
        data = { questions: [{ ...qaQuestion, answer }], reviewCount: 0 }
      }
      if (pathname === '/api/qa/blocked-senders')
        data = { anonymousHashCount: 0, blockedBiliUids: [] }
      if (pathname === '/api/qa/get-current-and-settings') data = { setting: {} }
      if (pathname === '/api/schedule/get' && stored.status === 'completed') {
        data = [
          {
            year: 2027,
            week: 1,
            version: 'v1',
            days: [[{ title: '助手安排的歌回', time: '20:00' }], [], [], [], [], [], []],
          },
        ]
      }
      if (pathname === '/api/schedule/bili-reserve') {
        data = { items: [], fetchedAt: 0, intervalMinutes: 15, syncEnabled: false }
      }
      if (pathname === '/api/obs-store/sync/get-state') {
        const completed = stored.status === 'completed'
        if (searchParams.get('component') === 'wheel') reads++
        data = {
          hash: completed ? 'updated' : 'initial',
          changed: true,
          data: JSON.stringify({ title: completed ? '已批准的转盘' : '原转盘' }),
        }
      }
      if (pathname === '/api/assistant/message') {
        expect(request.headers().authorization).toBe('Bearer e2e-assistant')
        messages.push(request.postDataJSON())
        const events = [
          { type: 'reasoning', delta: '正在整理资料' },
          { type: 'text', delta: '已整理，请检查下面的改动。' },
          { type: 'proposal', proposal },
          { type: 'done', conversationId: 101, messageId: 103, userMessageId: 102 },
        ]
        await route.fulfill({
          contentType: 'text/event-stream',
          body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''),
        })
        return
      }
      if (pathname === '/api/assistant/conversations/101/messages') {
        data = [
          { id: 102, role: 'user', text: '处理当前配置', createTime: 0 },
          {
            id: 103,
            role: 'assistant',
            text: '已整理，请检查下面的改动。',
            createTime: 0,
            proposals: [stored],
          },
        ]
      }
      if (request.method() === 'POST' && pathname.startsWith('/api/assistant/')) {
        mutations.push(pathname)
        if (pathname.startsWith(`/api/assistant/actions/${proposalId}/`)) {
          const operation = pathname.split('/').at(-1)
          if (operation === 'approve') stored = { ...stored, status: 'completed' }
          if (operation === 'update') {
            const value = request.postDataJSON().items[0].values.tracking
            stored = { ...stored, preview: [{ ...stored.preview[0]!, after: value }] }
          }
          if (operation === 'schedule')
            stored = {
              ...stored,
              status: 'scheduled',
              scheduledTime: request.postDataJSON().scheduledTime,
            }
          if (operation === 'cancel-schedule')
            stored = { ...stored, status: 'requires_confirmation', scheduledTime: null }
          if (operation === 'rollback') stored = { ...stored, status: 'rolled_back' }
          data = stored
        }
        if (pathname === '/api/assistant/conversations/101/rename')
          sessionTitle = request.postDataJSON().title
        if (pathname === '/api/assistant/conversations/101/delete') deleted = true
        if (pathname === '/api/assistant/persona') data = request.postDataJSON()
      }
      await route.fulfill({ json: { code: 200, message: null, data, more: false } })
    },
  )
  return { mutations, messages, reads: () => reads }
}

async function confirmProposal(page: Page, mutations: string[]) {
  await expect(page.getByText('已整理，请检查下面的改动。')).toBeVisible()
  expect(mutations).toEqual([])
  await page.getByRole('button', { name: '执行方案', exact: true }).click()
  expect(mutations).toEqual([])
  await page.getByRole('button', { name: '返回', exact: true }).click()
  expect(mutations).toEqual([])
  await page.getByRole('button', { name: '执行方案', exact: true }).click()
  await page.getByRole('button', { name: '确认执行', exact: true }).click()
  await expect(page.getByText('已执行', { exact: true })).toBeVisible()
  expect(mutations).toEqual([`/api/assistant/actions/${proposalId}/approve`])
}

test('question box assistant refreshes received questions only after approval', async ({
  page,
}) => {
  const { messages, mutations, reads } = await mockStudio(page, {
    ...pointProposal,
    kind: 'qa.reply',
    title: '起草提问箱回复',
    preview: [{ op: 'modify', title: '提问 77', before: '未回复', after: '助手起草的回复' }],
  })
  await page.goto(`${base}/manage/question-box?token=e2e-assistant`)
  const inbox = page.getByRole('tabpanel', { name: /收到的提问/ })
  await expect(inbox.getByText('请介绍一下新的提问箱功能')).toBeVisible()
  await page.getByRole('button', { name: 'AI 整理/回复' }).click()
  await expect(page.getByRole('textbox', { name: '消息', exact: true })).toHaveValue(
    '帮我看看提问箱里还有哪些没回复的提问，按主题归类并给我起草回复建议',
  )
  expect(messages).toEqual([])
  const initialReads = reads()
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect.poll(() => messages.length).toBe(1)
  expect(reads()).toBe(initialReads)
  await confirmProposal(page, mutations)
  await expect(inbox.getByText('助手起草的回复', { exact: true })).toBeVisible()
  expect(reads()).toBe(initialReads + 1)
})

test('points assistant requires explicit approval before refreshing the order list', async ({
  page,
}, testInfo) => {
  const { messages, mutations, reads } = await mockStudio(page)
  await page.goto(`${base}/manage/point?token=e2e-assistant#orders`)
  await page.getByRole('tab', { name: '订单履约' }).click()
  await page.getByRole('button', { name: 'AI 批量履约' }).click()
  const compose = page.getByRole('textbox', { name: '消息', exact: true })
  await expect(compose).toHaveValue(/积分兑换订单/)
  expect(messages).toEqual([])
  await compose.fill('处理当前配置')
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect.poll(() => messages.length).toBe(1)
  expect(messages[0]?.context).toMatchObject({
    path: '/manage/point',
    entityType: 'point',
    extra: { tab: 'orders' },
  })
  await expect(page.getByText('变更：TEST-123')).toBeVisible()
  const initial = reads()
  await confirmProposal(page, mutations)
  await expect.poll(reads).toBeGreaterThan(initial)
  await page.screenshot({ path: testInfo.outputPath('assistant-approved.png') })
})

test('OBS assistant sends the widget and channel and refreshes the completed configuration', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const proposal = { ...pointProposal, title: '更新转盘', kind: 'obs.component.update' }
  const { messages, mutations, reads } = await mockStudio(page, proposal)
  await page.goto(`${base}/manage/obs-store?token=e2e-assistant&component=wheel`)
  await page.getByRole('button', { name: 'AI 配组件', exact: true }).click()
  const compose = page.getByRole('textbox', { name: '消息', exact: true })
  await expect(compose).toHaveValue(/default/)
  await compose.fill('处理当前配置')
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect.poll(() => messages.length).toBe(1)
  expect(messages[0]?.context).toMatchObject({
    entityType: 'obs_store',
    entityId: 'wheel',
    extra: { channel: 'default' },
  })
  const initial = reads()
  await confirmProposal(page, mutations)
  await expect.poll(reads).toBeGreaterThan(initial)
  const modal = page.getByRole('dialog', { name: 'AI 助手' })
  await expect.poll(async () => (await modal.boundingBox())?.width).toBe(390)
  await expect
    .poll(() => modal.evaluate((element) => element.scrollWidth <= element.clientWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('assistant-mobile.png') })
  await page.getByRole('button', { name: '关闭助手' }).click()
  await expect(page.locator('input[value="已批准的转盘"]')).toBeVisible()
})

test('schedule assistant uses the selected week and refreshes the schedule on approval and rollback', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00+08:00'))
  const { messages, mutations } = await mockStudio(page, {
    ...pointProposal,
    kind: 'schedule.change',
    title: '调整直播日程',
    preview: [{ op: 'add', title: '周一 20:00', after: '助手安排的歌回' }],
    canRollback: true,
  })
  await page.goto(`${base}/manage/schedule?token=e2e-assistant`)
  const year = page.getByRole('combobox', { name: '日程年份' })
  await year.click()
  await page.getByRole('option', { name: '2025年' }).click()
  await expect(page.getByText('第52周 (12/22 - 12/28)')).toBeVisible()
  await page.getByRole('button', { name: '本周', exact: true }).click()
  await page.getByRole('button', { name: '下一周', exact: true }).click()
  await page.getByRole('button', { name: 'AI 排周表' }).click()
  const compose = page.getByRole('textbox', { name: '消息', exact: true })
  await expect(compose).toHaveValue(/2027 年第 1 周的直播日程/)
  expect(messages).toEqual([])
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect.poll(() => messages.length).toBe(1)
  expect(messages[0]?.context).toMatchObject({
    path: '/manage/schedule',
    entityType: 'schedule',
    extra: { year: '2027', week: '1' },
  })
  await confirmProposal(page, mutations)
  const scheduledItem = page.getByText('助手安排的歌回', { exact: true })
  await expect(scheduledItem).toBeVisible()
  await page.getByRole('button', { name: '回滚', exact: true }).click()
  await page.getByRole('button', { name: '确认回滚' }).click()
  await expect(page.getByText('已回滚', { exact: true })).toBeVisible()
  await expect(scheduledItem).toHaveCount(0)
})

test('the command palette opens the assistant and delegate mode hides assistant actions', async ({
  page,
}) => {
  const { mutations } = await mockStudio(page)
  await page.goto(`${base}/manage?token=e2e-assistant`)
  await page.getByRole('button', { name: /打开命令面板/ }).click()
  await page.getByRole('button', { name: /打开 AI 助手/ }).click()
  const assistant = page.getByRole('dialog', { name: 'AI 助手' })
  await expect(assistant).toBeVisible()
  await assistant.getByRole('button', { name: '人设偏好' }).click()
  await assistant.getByLabel('表达风格').fill('温和')
  await assistant.getByRole('button', { name: '保存人设偏好' }).click()
  await expect.poll(() => mutations).toEqual(['/api/assistant/persona'])
  await page.goto(`${base}/manage?token=e2e-assistant&as=562`)
  await expect(page.getByText(/代管模式/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'AI 助手', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /打开命令面板/ }).click()
  await expect(page.getByRole('button', { name: /打开 AI 助手/ })).toHaveCount(0)
})

test('existing proposals support preview editing, explicit scheduling and rollback', async ({
  page,
}) => {
  const preview = {
    ...pointProposal.preview[0]!,
    fields: [{ key: 'tracking', label: '快递单号', value: 'TEST-123', type: 'text' }],
  }
  const { mutations } = await mockStudio(page, {
    ...pointProposal,
    preview: [preview],
    canRollback: true,
  })
  await page.goto(`${base}/manage?token=e2e-assistant`)
  await page.getByRole('button', { name: 'AI 助手', exact: true }).click()
  await page.getByRole('button', { name: '历史会话' }).click()
  await page.getByRole('button', { name: '验收会话', exact: true }).click()
  await page.getByRole('button', { name: '编辑方案' }).click()
  await page.getByLabel('快递单号', { exact: true }).fill('LOCAL-456')
  await page.getByRole('button', { name: '保存方案修改' }).click()
  await expect(page.getByText('变更：LOCAL-456')).toBeVisible()
  const action = `/api/assistant/actions/${proposalId}`
  expect(mutations).toEqual([`${action}/update`])
  await page.getByRole('button', { name: '定时执行', exact: true }).click()
  await page.getByLabel('执行时间（本地时间）').fill('2099-07-01T12:30')
  expect(mutations).toEqual([`${action}/update`])
  await page.getByRole('button', { name: '确认定时执行' }).click()
  await expect(page.getByText('已定时', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '取消定时', exact: true }).click()
  await page.getByRole('button', { name: '确认取消定时' }).click()
  await expect(page.getByText('待确认', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '执行方案', exact: true }).click()
  await page.getByRole('button', { name: '确认执行', exact: true }).click()
  await expect(page.getByText('已执行', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '回滚', exact: true }).click()
  expect(mutations).toEqual([
    `${action}/update`,
    `${action}/schedule`,
    `${action}/cancel-schedule`,
    `${action}/approve`,
  ])
  await page.getByRole('button', { name: '确认回滚' }).click()
  await expect(page.getByText('已回滚', { exact: true })).toBeVisible()
  expect(mutations.at(-1)).toBe(`${action}/rollback`)
  await page.getByRole('button', { name: '历史会话' }).click()
  await page.getByRole('button', { name: '重命名' }).click()
  await page.getByLabel('会话名称').fill('更新后的会话')
  await page.getByRole('button', { name: '保存名称' }).click()
  await expect(page.getByRole('button', { name: '更新后的会话' })).toBeVisible()
  await page.getByRole('button', { name: '删除会话' }).click()
  await page.getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByText('暂无历史会话')).toBeVisible()
})
