import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('VTS reads model physics and applies group overrides, base values and transient resets', async ({
  page,
}, info) => {
  const model = { modelLoaded: true, modelID: 'fixture-model', modelName: '演示模型' }
  let hasPhysics = true
  let baseStrength = 48
  let baseWind = 4
  let overrideActive = false
  const requests = await mockVts(page, ({ messageType, data }) => {
    if (messageType === 'CurrentModelRequest') return model
    if (messageType === 'SetCurrentModelPhysicsRequest') {
      const [strength] = data.strengthOverrides as Array<{
        id: string
        setBaseValue: boolean
        value: number
      }>
      const [wind] = data.windOverrides as Array<{ value: number }>
      if (strength?.setBaseValue && !strength.id) {
        baseStrength = strength.value
        baseWind = wind!.value
      }
      overrideActive = !strength?.setBaseValue
    }
    if (messageType === 'GetCurrentModelPhysicsRequest')
      return {
        ...model,
        modelHasPhysics: hasPhysics,
        physicsSwitchedOn: true,
        usingLegacyPhysics: false,
        physicsFPSSetting: 60,
        baseStrength,
        baseWind,
        apiPhysicsOverrideActive: overrideActive,
        apiPhysicsOverridePluginName: 'VTsuru Client',
        physicsGroups: [
          { groupID: 'hair', groupName: '刘海', strengthMultiplier: 0.8, windMultiplier: 1.5 },
        ],
      }
  })
  await page.goto(`${baseUrl()}/client/vts`)
  await page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  await expect(page.getByText(/已连接 · 演示模型/)).toBeVisible()
  await page.getByRole('tab', { name: '染色 / 道具掉落 / 参数注入' }).click()
  const strength = page.getByLabel('物理强度', { exact: true })
  const wind = page.getByLabel('风力效果', { exact: true })
  const seconds = page.getByLabel('覆盖时长（秒）', { exact: true })
  await expect(strength).toHaveValue('48')
  await expect(wind).toHaveValue('4')
  const group = page.getByRole('combobox', { name: '物理分组' })
  await group.click()
  await page.getByRole('option', { name: /刘海/ }).click()
  await strength.fill('70')
  await wind.fill('26')
  await seconds.fill('2.5')
  const apply = page.getByRole('button', { name: '应用物理设置' })
  await apply.click()
  const lastOverride = () =>
    requests.filter(({ messageType }) => messageType === 'SetCurrentModelPhysicsRequest').at(-1)
      ?.data
  await expect(page.getByText('VTsuru Client 正在覆盖')).toBeVisible()
  expect(lastOverride()).toEqual({
    strengthOverrides: [{ id: 'hair', value: 70, setBaseValue: false, overrideSeconds: 2.5 }],
    windOverrides: [{ id: 'hair', value: 26, setBaseValue: false, overrideSeconds: 2.5 }],
  })
  await page.screenshot({ path: info.outputPath('vts-physics.png') })
  await group.click()
  await page.getByRole('option', { name: '全局基础物理' }).click()
  await page.getByRole('switch', { name: '设为常驻基准' }).click()
  await strength.fill('55')
  await apply.click()
  await expect(page.getByText('VTsuru Client 正在覆盖')).toHaveCount(0)
  await expect(strength).toHaveValue('55')
  expect(lastOverride()).toMatchObject({
    strengthOverrides: [{ id: '', value: 55, setBaseValue: true }],
  })
  await page.getByRole('button', { name: '一键重置', exact: true }).click()
  await expect(page.getByText('已重置模型物理', { exact: true })).toBeVisible()
  expect(lastOverride()).toEqual({
    strengthOverrides: [{ id: '', value: 0, setBaseValue: false, overrideSeconds: 0.5 }],
    windOverrides: [{ id: '', value: 0, setBaseValue: false, overrideSeconds: 0.5 }],
  })
  await expect(strength).toHaveValue('55')
  hasPhysics = false
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect(page.getByText('当前模型没有物理文件')).toBeVisible()
  await expect(apply).toHaveCount(0)
})
