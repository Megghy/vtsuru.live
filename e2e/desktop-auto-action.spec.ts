import { expect, test, type Page } from '@playwright/test'

import { createDefaultAutoActionItem, ruleToFlow } from '../apps/desktop/src/auto-action/flowMapper'
import {
  ActionType,
  TriggerType,
  type AutoActionWorkflow,
} from '../apps/desktop/src/auto-action/types'
import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

function savedWorkflows(page: Page): Promise<AutoActionWorkflow[]> {
  return page.evaluate(
    () =>
      new Promise<AutoActionWorkflow[]>((resolve, reject) => {
        const open = indexedDB.open('vtsuru.desktop')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const request = db.transaction('kv').objectStore('kv').get('autoAction.workflows.v2')
          request.onsuccess = () => {
            db.close()
            resolve(request.result?.value ?? [])
          }
          request.onerror = () => {
            db.close()
            reject(request.error)
          }
        }
      }),
  )
}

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
  await expect
    .poll(
      async () =>
        (await savedWorkflows(page))
          .flatMap(({ nodes }) => nodes)
          .find(({ data }) => data.actionType === ActionType.OBS_FILTER_ENABLED)?.data.actionConfig,
    )
    .toMatchObject({ obsSourceName: '摄像机', obsFilterName: '色键', obsFilterEnabled: false })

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
  await expect
    .poll(async () =>
      (await savedWorkflows(page))
        .flatMap(({ nodes }) => nodes)
        .some(({ data }) => data.template === '已收到关注事件'),
    )
    .toBe(true)

  await page.goto(`${baseUrl()}/client/fetcher`)
  await page.getByRole('button', { name: '注入模拟关注' }).click()
  await expect(page.getByText('已收到关注事件', { exact: true })).toBeVisible()
})

test('desktop receives owner point orders while the automation page is closed', async ({
  page,
}) => {
  const setupUrl = `${baseUrl()}/automation-test-setup`
  await page.route(setupUrl, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.route('**/api/account/self', (route) =>
    route.fulfill({
      json: { code: 200, data: { id: 42, name: '自动化测试主播', biliRoomId: 123 } },
    }),
  )
  const topics: unknown[] = []
  await mockRealtimeGateway(page, (target, args) => {
    if (target !== 'Subscribe' || args[0] !== 'user:events:42') return undefined
    topics.push(args[0])
    return [
      'user:events:42',
      'PointOrderRedeemed',
      {
        orderId: 7,
        goodsId: 10,
        goodsName: '纸飞机',
        buyerName: '小满',
        point: 5,
      },
    ]
  })
  const rule = createDefaultAutoActionItem(TriggerType.POINT_REDEEM, ActionType.SEND_NOTIFICATION)
  rule.template = '{{user.name}}兑换了{{pointOrder.goodsName}}'
  rule.triggerConfig = { pointGoodsIds: [10] }
  await page.goto(setupUrl)
  await page.evaluate(
    (workflow) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('vtsuru.desktop', 10)
        open.onupgradeneeded = () =>
          open.result
            .createObjectStore('kv', { keyPath: 'key' })
            .createIndex('updatedAt', 'updatedAt')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const transaction = db.transaction('kv', 'readwrite')
          transaction
            .objectStore('kv')
            .put({ key: 'autoAction.workflows.v2', value: [workflow], updatedAt: Date.now() })
          transaction.oncomplete = () => {
            db.close()
            resolve()
          }
          transaction.onerror = () => {
            db.close()
            reject(transaction.error)
          }
        }
      }),
    ruleToFlow(rule),
  )

  await page.goto(`${baseUrl()}/client?token=fixture-token`)
  await expect(page.getByText('小满兑换了纸飞机', { exact: true })).toBeVisible()
  expect(topics).toEqual(['user:events:42'])
})

test('trigger details keep point product filters and free redemption settings across reloads', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.goto(`${baseUrl()}/client`)
  await page.getByRole('button', { name: '体验演示客户端' }).click()
  await page.goto(`${baseUrl()}/client/auto-action`)
  await page.getByRole('button', { name: /^积分兑换/ }).click()
  await page.getByRole('button', { name: '新建规则', exact: true }).click()
  await page.locator('.react-flow__node').filter({ hasText: '触发器' }).click()
  await expect(page.getByLabel('触发关键词')).toHaveCount(0)
  await page.getByLabel('指定商品 ID').fill('10, 12，15')
  await page.getByLabel('商品名称关键词').fill('徽章, 徽章，纸飞机')
  await page.getByRole('switch', { name: '包括免费兑换' }).click()
  await expect
    .poll(
      async () =>
        (await savedWorkflows(page))
          .flatMap(({ nodes }) => nodes)
          .find(({ data }) => data.triggerType === TriggerType.POINT_REDEEM)?.data.triggerConfig,
    )
    .toMatchObject({
      pointGoodsIds: [10, 12, 15],
      pointGoodsNameKeywords: ['徽章', '纸飞机'],
      pointIncludeFree: false,
    })

  await page.reload()
  await page.getByRole('button', { name: /^积分兑换/ }).click()
  await page.getByRole('button', { name: '画布编辑' }).click()
  await page.locator('.react-flow__node').filter({ hasText: '触发器' }).click()
  await expect(page.getByLabel('指定商品 ID')).toHaveValue('10, 12, 15')
  await expect(page.getByLabel('商品名称关键词')).toHaveValue('徽章, 纸飞机')
  await expect(page.getByRole('switch', { name: '包括免费兑换' })).not.toBeChecked()
})

test('webhook action saves the method and renders the request body, then records HTTP failure', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.goto(`${baseUrl()}/client`)
  await page.getByRole('button', { name: '体验演示客户端' }).click()
  await page.goto(`${baseUrl()}/client/auto-action`)
  await page.getByRole('button', { name: '新建规则', exact: true }).click()
  await page.locator('.react-flow__node').filter({ hasText: '执行动作' }).click()
  await page.getByRole('combobox').last().click()
  await page.getByRole('option', { name: /发送 Webhook/ }).click()
  const endpoint = `${baseUrl()}/webhook-fixture`
  await page.getByLabel('Webhook URL').fill(endpoint)
  await page.getByRole('combobox', { name: 'HTTP 方法' }).click()
  await page.getByRole('option', { name: 'PUT', exact: true }).click()
  await page.getByLabel('请求头 JSON').fill('{"X-Source":"automation"}')
  await page.getByLabel('请求体模板').fill('{"name":"{{user.name}}"}')
  await expect
    .poll(
      async () =>
        (await savedWorkflows(page))
          .flatMap(({ nodes }) => nodes)
          .find(({ data }) => data.actionType === ActionType.SEND_WEBHOOK)?.data.actionConfig,
    )
    .toMatchObject({
      webhookUrl: endpoint,
      webhookMethod: 'PUT',
      webhookBodyTemplate: '{"name":"{{user.name}}"}',
    })

  await page.route(endpoint, (route) => route.fulfill({ status: 422, body: 'fixture' }))
  await page.reload()
  await page.getByRole('button', { name: '测试', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('switch').last().click()
  const requestPromise = page.waitForRequest(endpoint)
  await dialog.getByRole('button', { name: '立即真实执行' }).click()
  const request = await requestPromise
  expect(request.method()).toBe('PUT')
  expect(request.headers()['x-source']).toBe('automation')
  expect(request.postDataJSON()).toEqual({ name: '测试舰长' })
  await expect(dialog.getByText('Webhook 请求失败（HTTP 422）')).toBeVisible()
})

test('desktop migrates Vue automation and sign-in templates once on workspace startup', async ({
  page,
}) => {
  const legacy = createDefaultAutoActionItem(TriggerType.DANMAKU, ActionType.SEND_NOTIFICATION)
  legacy.name = '旧版欢迎规则'
  legacy.template = '欢迎回来'
  legacy.enabled = false
  await page.addInitScript((rule) => {
    if (sessionStorage.getItem('fixture-legacy-seeded')) return
    sessionStorage.setItem('fixture-legacy-seeded', '1')
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    localStorage.setItem('autoAction.items', JSON.stringify([rule]))
    localStorage.setItem(
      'autoAction.checkin.config',
      JSON.stringify({
        sendReply: true,
        successAction: { ...rule, template: '已完成旧版签到' },
      }),
    )
  }, legacy)
  await page.goto(`${baseUrl()}/client`)
  await page.getByRole('button', { name: '体验演示客户端' }).click()
  await page.goto(`${baseUrl()}/client/auto-action`)
  await expect(page.getByText('旧版欢迎规则', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '弹幕签到配置' }).click()
  await expect(page.getByText('弹幕每日签到自动回复')).toBeVisible()
  await expect(page.getByRole('textbox').first()).toHaveValue('已完成旧版签到')

  await page.evaluate(() => {
    localStorage.removeItem('autoAction.items')
    localStorage.removeItem('autoAction.checkin.config')
  })
  await page.reload()
  await expect(page.getByText('旧版欢迎规则', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: '弹幕签到配置' }).click()
  await expect(page.getByRole('textbox').first()).toHaveValue('已完成旧版签到')
})
