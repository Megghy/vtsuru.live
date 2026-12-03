import { expect, test, type WebSocketRoute } from '@playwright/test'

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
