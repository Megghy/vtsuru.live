import { expect, test, type WebSocketRoute } from '@playwright/test'

import { readDesktopSetting } from './fixtures/desktop-storage'
import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('VTS snapshots desktop configuration and applies a profile when its model loads', async ({
  page,
}, info) => {
  const modelA = { modelLoaded: true, modelID: 'model-a', modelName: '演出模型' }
  const modelB = { modelLoaded: true, modelID: 'model-b', modelName: '备用模型' }
  let model = modelA
  let socket: WebSocketRoute | undefined
  const requests = await mockVts(
    page,
    ({ messageType }) => {
      if (messageType === 'CurrentModelRequest') return model
      if (messageType === 'EventSubscriptionRequest')
        return { subscribedEventCount: 1, subscribedEvents: ['ModelLoadedEvent'] }
    },
    (connected) => {
      socket = connected
    },
  )
  const connect = () => page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  const profileTab = page.getByRole('tab', { name: '配置方案' })
  const settingsTab = page.getByRole('tab', { name: '连接配置与 OBS 联动' })
  const resetHotkey = page.getByRole('textbox', { name: '物理重置热键 ID' })
  await page.goto(`${baseUrl()}/client/vts`)
  await connect()
  await expect(page.getByText(/已连接 · 演出模型/)).toBeVisible()
  await settingsTab.click()
  await resetHotkey.fill('stage-reset')
  await profileTab.click()
  await page.getByRole('button', { name: '新建方案' }).click()
  let profile = page.getByRole('article', { name: '演出模型 方案' })
  await expect(profile.getByText('演出模型', { exact: true })).toBeVisible()
  await profile.getByRole('textbox', { name: '方案名称' }).fill('正式演出')
  await profile.getByRole('button', { name: '保存名称' }).click()
  profile = page.getByRole('article', { name: '正式演出' })
  await profile.getByRole('switch', { name: '模型加载时自动应用' }).click()
  await settingsTab.click()
  await resetHotkey.fill('replacement')
  await profileTab.click()
  await profile.getByRole('button', { name: '用当前配置覆盖' }).click()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await profile.getByRole('button', { name: '应用方案', exact: true }).click()
  await expect(profile.getByText('当前方案')).toBeVisible()
  await page.screenshot({ path: info.outputPath('vts-profile.png') })
  await settingsTab.click()
  await expect(resetHotkey).toHaveValue('stage-reset')
  await resetHotkey.fill('other-model-reset')
  await expect
    .poll(() => readDesktopSetting(page, 'vts.panic'))
    .toMatchObject({ resetPhysicsHotkeyId: 'other-model-reset' })
  await page.reload()
  model = modelB
  await connect()
  await expect(page.getByText(/已连接 · 备用模型/)).toBeVisible()
  await settingsTab.click()
  await expect(resetHotkey).toHaveValue('other-model-reset')
  await expect
    .poll(
      () => requests.filter(({ messageType }) => messageType === 'EventSubscriptionRequest').length,
    )
    .toBe(2)
  model = modelA
  socket!.send(
    JSON.stringify({
      apiName: 'VTubeStudioPublicAPI',
      apiVersion: '1.0',
      requestID: 'model-load-fixture',
      messageType: 'ModelLoadedEvent',
      data: { ...modelA, modelLoaded: true },
    }),
  )
  await expect(page.getByText(/已连接 · 演出模型/)).toBeVisible()
  await expect(resetHotkey).toHaveValue('stage-reset')
  await profileTab.click()
  await expect(profile.getByRole('switch', { name: '模型加载时自动应用' })).toBeChecked()
  await profile.getByRole('button', { name: '解除模型绑定' }).click()
  await expect(profile.getByRole('switch', { name: '模型加载时自动应用' })).toBeDisabled()
})

test('imports a Vue v1 profile, executes its Deck actions and exports a reusable JSON file', async ({
  page,
}, info) => {
  const model = { modelLoaded: true, modelID: 'vue-model', modelName: '兼容模型' }
  const requests = await mockVts(page, ({ messageType }) => {
    if (messageType === 'CurrentModelRequest') return model
    if (messageType === 'ExpressionStateRequest')
      return { expressions: [{ file: 'wink.exp3.json', name: '眨眼', active: false }] }
  })
  const file = {
    version: 1,
    name: 'Vue 节目配置',
    modelId: model.modelID,
    modelName: model.modelName,
    autoApplyOnModelLoad: false,
    data: {
      hotkeyCustomizations: [{ hotkeyID: 'legacy-hotkey', displayName: '旧版热键' }],
      presets: [],
      macros: [
        {
          id: 'macro-1',
          name: '旧版动作',
          steps: [
            { type: 'wait', seconds: 0.01 },
            { type: 'hotkey', hotkeyID: 'legacy-hotkey' },
          ],
        },
      ],
      paramSlots: [
        {
          id: 'slot-1',
          name: '旧版槽',
          parameterId: 'Blush',
          min: 0,
          max: 1,
          step: 0.1,
          value: 0.5,
          weight: 0.75,
          hold: true,
        },
      ],
      panic: { calibrateHotkeyId: '', resetPhysicsHotkeyId: '' },
      obsLink: { enabled: false, debounceMs: 150, sceneToPresetId: {} },
      accessories: [],
      pranks: [],
      deck: [
        {
          id: 'expression',
          type: 'expression',
          targetId: 'wink.exp3.json',
          label: '表情切换',
          group: '动作',
        },
        {
          id: 'macro',
          type: 'macro',
          targetId: 'macro-1',
          label: '演出宏',
          group: '动作',
          shortcut: 'Ctrl+Shift+9',
        },
      ],
    },
  }
  await page.goto(`${baseUrl()}/client/vts`)
  await page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  await expect(page.getByText(/已连接 · 兼容模型/)).toBeVisible()
  const profiles = page.getByRole('tab', { name: '配置方案' })
  await profiles.click()
  const input = page.locator('input[aria-label="配置方案 JSON 文件"]')
  const upload = (data: unknown) =>
    input.setInputFiles({
      name: 'profile.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
  await upload({ ...file, version: 99 })
  await expect(page.getByText(/配置格式不正确/)).toBeVisible()
  const imported = page.getByRole('article', { name: file.name, exact: true })
  await expect(imported).toHaveCount(0)
  await upload(file)
  await expect(imported).toBeVisible()
  await expect(imported.getByText('当前方案')).toHaveCount(0)
  await imported.getByRole('button', { name: '应用方案' }).click()
  await expect(imported.getByText('当前方案')).toBeVisible()
  await page.getByRole('tab', { name: 'VTS Deck 快捷面板' }).click()
  const expression = page.getByRole('button', { name: '表情切换', exact: true })
  const changes = () =>
    requests.filter(({ messageType }) => messageType === 'ExpressionActivationRequest')
  await expression.click()
  await expect
    .poll(() => changes().at(-1)?.data)
    .toMatchObject({ expressionFile: 'wink.exp3.json', active: true })
  await expression.click()
  await expect.poll(() => changes().at(-1)?.data.active).toBe(false)
  await page.getByRole('button', { name: '演出宏', exact: true }).click()
  await expect
    .poll(
      () =>
        requests.find(({ messageType }) => messageType === 'HotkeyTriggerRequest')?.data.hotkeyID,
    )
    .toBe('legacy-hotkey')
  await profiles.click()
  const downloadEvent = page.waitForEvent('download')
  await imported.getByRole('button', { name: '导出方案' }).click()
  const download = await downloadEvent
  const path = info.outputPath('exported-vue-profile.json')
  await download.saveAs(path)
  const { readFile } = await import('node:fs/promises')
  const exported = JSON.parse(await readFile(path, 'utf8'))
  expect(exported).toEqual({
    ...file,
    data: { ...file.data, paramSlots: [{ ...file.data.paramSlots[0], hold: false }] },
  })
  await input.setInputFiles(path)
  await expect(page.getByRole('article', { name: `${file.name} (2)`, exact: true })).toBeVisible()
})
