import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('VTS reads filter presets, applies a custom transition and restores Deck shortcuts after reload', async ({
  page,
}, info) => {
  const model = { modelLoaded: true, modelID: 'filter-model', modelName: '滤镜模型' }
  let supported = true
  let canUpdate = true
  let presets = ['暖色柔光', '冷色电影']
  let status = { postProcessingActive: false, presetIsActive: false, activePreset: '' }
  const requests = await mockVts(page, ({ messageType, data }) => {
    if (messageType === 'CurrentModelRequest') return model
    if (messageType === 'GetCurrentModelPhysicsRequest')
      return { ...model, modelHasPhysics: false, physicsGroups: [] }
    if (messageType === 'PostProcessingListRequest')
      return {
        ...status,
        postProcessingSupported: supported,
        canSendPostProcessingUpdateRequestRightNow: canUpdate,
        postProcessingPresets: presets,
      }
    if (messageType === 'PostProcessingUpdateRequest') {
      const active = Boolean(data.postProcessingOn)
      const preset = active ? String(data.presetToSet ?? status.activePreset) : ''
      status = {
        postProcessingActive: active,
        presetIsActive: Boolean(preset),
        activePreset: preset,
      }
      return status
    }
  })
  const connect = () => page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  const effects = page.getByRole('tab', { name: '染色 / 道具掉落 / 参数注入' })
  await page.goto(`${baseUrl()}/client/vts`)
  await connect()
  await effects.click()
  const toggle = page.getByRole('switch', { name: '滤镜总开关' })
  await expect(toggle).not.toBeChecked()
  expect(
    requests.find(({ messageType }) => messageType === 'PostProcessingListRequest')?.data,
  ).toEqual({ fillPostProcessingPresetsArray: true })
  await page.getByLabel('过渡时长（秒）').fill('1.7')
  const warm = page.getByRole('button', { name: '暖色柔光', exact: true })
  await warm.click()
  await expect(toggle).toBeChecked()
  const lastUpdate = () =>
    requests.findLast(({ messageType }) => messageType === 'PostProcessingUpdateRequest')?.data
  expect(lastUpdate()).toEqual({
    postProcessingOn: true,
    setPostProcessingPreset: true,
    presetToSet: '暖色柔光',
    postProcessingFadeTime: 1.7,
  })
  await page.screenshot({ path: info.outputPath('vts-post-processing.png') })
  const addWarm = page.getByRole('button', { name: '将 暖色柔光 加入 VTS Deck' })
  await addWarm.click()
  await addWarm.click()
  await page.getByRole('button', { name: '将关闭滤镜加入 VTS Deck' }).click()
  await page.getByRole('tab', { name: 'VTS Deck 快捷面板' }).click()
  await expect(warm).toHaveCount(1)
  await page.reload()
  await connect()
  await warm.click()
  await expect.poll(lastUpdate).toEqual({
    postProcessingOn: true,
    setPostProcessingPreset: true,
    presetToSet: '暖色柔光',
    postProcessingFadeTime: 0.3,
  })
  await page.getByRole('button', { name: '关闭滤镜', exact: true }).click()
  await expect.poll(lastUpdate).toEqual({
    postProcessingOn: false,
    setPostProcessingPreset: false,
    postProcessingFadeTime: 0.3,
  })
  await effects.click()
  await expect(toggle).not.toBeChecked()
  const refresh = page.getByRole('button', { name: '刷新滤镜' })
  canUpdate = false
  await refresh.click()
  await expect(toggle).toBeDisabled()
  presets = []
  await refresh.click()
  await expect(page.getByText('VTS 尚未保存滤镜预设')).toBeVisible()
  supported = false
  await refresh.click()
  await expect(page.getByText('当前 VTube Studio 不支持后处理滤镜 API')).toBeVisible()
})
