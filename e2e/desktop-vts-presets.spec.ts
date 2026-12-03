import { expect, test, type WebSocketRoute } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('desktop edits a VTS preset on its stage and applies only the saved transform', async ({
  page,
}, info) => {
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
  await page.goto(`${baseUrl()}/client/vts?demo=1`)
  const tab = page.getByRole('tab', { name: '模型机位 / 宏 / 热键' })
  const create = page.getByRole('button', { name: '新建机位预设' })
  const dialog = page.getByRole('dialog', { name: '编辑机位预设' })
  const name = dialog.getByLabel('机位名称')
  const x = dialog.getByLabel('水平 X')
  const y = dialog.getByLabel('垂直 Y')
  const stage = dialog.getByRole('group', { name: '16:9 机位舞台' })
  await tab.click()
  await create.click()
  await name.fill('活动机位')
  await dialog.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  )
  await stage.click({ trial: true })
  const rect = (await stage.boundingBox())!
  expect(rect.width / rect.height).toBeCloseTo(16 / 9, 2)
  await page.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.75, rect.y + rect.height * 0.25, { steps: 5 })
  await page.mouse.up()
  const savedX = await x.inputValue()
  const savedY = await y.inputValue()
  expect(Number(savedX)).toBeCloseTo(0.5, 1)
  expect(Number(savedY)).toBeCloseTo(0.5, 1)
  const zoom = dialog.getByLabel('缩放')
  const initialSize = Number(await zoom.inputValue())
  await page.mouse.wheel(0, -120)
  await expect(zoom).toHaveValue(String(initialSize + 3))
  const handle = (await dialog.getByRole('button', { name: '旋转模型' }).boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    rect.x + (rect.width * (1 + Number(savedX))) / 2 + 45,
    rect.y + (rect.height * (1 - Number(savedY))) / 2,
    { steps: 5 },
  )
  await page.mouse.up()
  const rotation = dialog.getByLabel('旋转（°）')
  const savedRotation = await rotation.inputValue()
  expect(Math.abs(Number(savedRotation) + 90)).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('vts-preset-stage.png') })
  await dialog.getByRole('button', { name: '保存预设' }).click()
  await expect(dialog).toBeHidden()
  const edit = page.getByRole('button', { name: '编辑 活动机位', exact: true })
  await edit.click()
  await name.fill('取消的名字')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(edit).toBeVisible()
  await page.reload()
  await tab.click()
  await edit.click()
  await expect(x).toHaveValue(savedX)
  await expect(y).toHaveValue(savedY)
  const presets = page
    .getByRole('list', { name: '机位预设', includeHidden: true })
    .getByRole('listitem', { includeHidden: true })
  const count = await presets.count()
  await name.fill('活动机位 B')
  await dialog.getByRole('button', { name: '保存预设' }).click()
  await expect(dialog).toBeHidden()
  await expect(presets).toHaveCount(count)
  await expect(edit).toHaveCount(0)
  await page.getByRole('button', { name: '应用 活动机位 B', exact: true }).click()
  await create.click()
  await expect(x).toHaveValue(savedX)
  await expect(y).toHaveValue(savedY)
  await expect(rotation).toHaveValue(savedRotation)
})

const sceneImage =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB8cAAAAASUVORK5CYII='

test('VTS stage captures OBS scenes, shows the model outline and restores the preview on cancel', async ({
  page,
}, info) => {
  let vts: WebSocketRoute | undefined
  let obs: WebSocketRoute | undefined
  const screenshots: unknown[] = []
  const original = { positionX: 0.1, positionY: -0.2, rotation: 15, size: -10 }
  let modelPosition = original
  const requests = await mockVts(
    page,
    ({ messageType, data }) => {
      if (messageType === 'MoveModelRequest') {
        modelPosition = { ...modelPosition, ...data }
      }
      if (messageType === 'CurrentModelRequest') {
        return { modelLoaded: true, modelID: 'fixture-model', modelName: '演示模型', modelPosition }
      }
      return {}
    },
    (socket) => {
      vts = socket
    },
  )
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:4455\/?$/, (socket) => {
    obs = socket
    socket.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.0.0', rpcVersion: 1 } }))
    socket.onMessage((raw) => {
      const { op, d } = JSON.parse(String(raw))
      if (op === 1) socket.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }))
      if (op !== 6) return
      const responses: Record<string, unknown> = {
        GetSceneList: {
          currentProgramSceneName: '主舞台',
          scenes: [{ sceneName: '主舞台' }, { sceneName: '聊天' }],
        },
        GetSceneItemList: { sceneItems: [] },
        GetSourceScreenshot: { imageData: sceneImage },
      }
      if (d.requestType === 'GetSourceScreenshot') screenshots.push(d.requestData)
      socket.send(
        JSON.stringify({
          op: 7,
          d: {
            requestType: d.requestType,
            requestId: d.requestId,
            requestStatus: { result: true, code: 100 },
            responseData: responses[d.requestType] ?? {},
          },
        }),
      )
    })
  })

  await page.goto(`${baseUrl()}/client/live-manage`)
  await page.getByRole('tab', { name: /OBS 场景与混音/ }).click()
  await page.getByRole('button', { name: '连接 OBS' }).click()
  await expect(page.getByText('已连接 (主舞台)', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'VTS 未连' }).click()
  await page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  await expect(page.getByText(/已连接 · 演示模型/)).toBeVisible()
  await page.getByRole('tab', { name: '模型机位 / 宏 / 热键' }).click()
  const create = page.getByRole('button', { name: '新建机位预设' })
  await create.click()
  const dialog = page.getByRole('dialog', { name: '编辑机位预设' })
  const backdrop = dialog.getByRole('img', { name: 'OBS 场景底图' })
  await expect(backdrop).toBeVisible()
  expect(
    await backdrop.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth)),
  ).toBe(1)
  expect(screenshots).toEqual([
    { sourceName: '主舞台', imageFormat: 'png', imageWidth: 640, imageHeight: 360 },
  ])
  await dialog.getByRole('button', { name: '隐藏 OBS 底图' }).click()
  await expect(backdrop).toHaveCount(0)
  await dialog.getByRole('button', { name: '显示 OBS 底图' }).click()
  await expect(backdrop).toBeVisible()
  await dialog.getByRole('button', { name: '刷新 OBS 底图' }).click()
  await expect.poll(() => screenshots.length).toBe(2)

  obs!.send(
    JSON.stringify({
      op: 5,
      d: {
        eventType: 'CurrentProgramSceneChanged',
        eventIntent: 4,
        eventData: { sceneName: '聊天' },
      },
    }),
  )
  await expect.poll(() => screenshots.at(-1)).toMatchObject({ sourceName: '聊天' })
  const outlineRequests = () =>
    requests.filter(({ data }) => data.eventName === 'ModelOutlineEvent')
  await expect
    .poll(() => outlineRequests()[0]?.data)
    .toMatchObject({ subscribe: true, config: { draw: false } })
  const polygon = dialog.getByRole('img', { name: 'VTS 模型轮廓' }).locator('polygon')
  await expect
    .poll(async () => {
      vts!.send(
        JSON.stringify({
          apiName: 'VTubeStudioPublicAPI',
          apiVersion: '1.0',
          messageType: 'ModelOutlineEvent',
          data: {
            modelID: 'fixture-model',
            convexHull: [
              { x: -0.5, y: -0.5 },
              { x: 0, y: 0.5 },
              { x: 0.5, y: -0.5 },
            ],
          },
        }),
      )
      return polygon.getAttribute('points')
    })
    .toBe('40,67.5 80,22.5 120,67.5')
  await page.screenshot({ path: info.outputPath('vts-stage-preview.png') })

  const moves = () => requests.filter(({ messageType }) => messageType === 'MoveModelRequest')
  const x = dialog.getByLabel('水平 X')
  const preview = dialog.getByRole('switch', { name: '实时预览 VTS' })
  await expect(preview).not.toBeChecked()
  await x.fill('0.6')
  await x.press('Tab')
  expect(moves()).toHaveLength(0)
  await preview.click()
  await expect
    .poll(() => moves().at(-1)?.data)
    .toMatchObject({
      ...original,
      positionX: 0.6,
      timeInSeconds: 0.08,
      valuesAreRelativeToModel: false,
    })
  await x.fill('-0.2')
  await x.press('Tab')
  await expect.poll(() => moves().at(-1)?.data.positionX).toBe(-0.2)
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => moves().at(-1)?.data).toMatchObject(original)
  await expect.poll(() => outlineRequests().at(-1)?.data.subscribe).toBe(false)
  await create.click()
  await expect(x).toHaveValue('0.1')
  await expect(preview).not.toBeChecked()
  await expect.poll(() => outlineRequests().at(-1)?.data.subscribe).toBe(true)
})
