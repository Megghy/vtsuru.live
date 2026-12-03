import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('VTS restores parameter slots without resuming old holds and saves a slot in a profile', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vts.paramSlots',
      JSON.stringify([
        {
          id: 'legacy-blush',
          name: '旧版脸红',
          parameterId: 'Blush',
          min: 0,
          max: 1,
          step: 0.05,
          weight: 0.5,
          value: 0.6,
          defaultValue: 0.1,
          mode: 'add',
          hold: true,
        },
      ]),
    )
  })
  const requests = await mockVts(page, ({ messageType }) => {
    if (messageType === 'CurrentModelRequest')
      return { modelLoaded: true, modelID: 'test-model', modelName: '测试模型' }
    if (messageType === 'InputParameterListRequest')
      return {
        defaultParameters: [],
        customParameters: [{ name: 'VTsuru_Mood', min: -1, max: 1, defaultValue: 0, value: 0 }],
      }
  })
  const injections = () =>
    requests.filter(({ messageType }) => messageType === 'InjectParameterDataRequest')
  const connect = () => page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  const fx = page.getByRole('tab', { name: '染色 / 道具掉落 / 参数注入' })
  const profiles = page.getByRole('tab', { name: '配置方案' })
  await page.goto(`${baseUrl()}/client/vts`)
  await connect()
  await expect(page.getByText(/已连接 · 测试模型/)).toBeVisible()
  await fx.click()
  const slot = page.getByRole('article', { name: '旧版脸红' })
  const hold = slot.getByRole('button', { name: '持续保持' })
  await expect(hold).toHaveAttribute('aria-pressed', 'false')
  expect(injections()).toHaveLength(0)
  await slot.getByRole('button', { name: '单次注入' }).click()
  await expect
    .poll(() => injections().at(-1)?.data)
    .toMatchObject({ mode: 'add', parameterValues: [{ id: 'Blush', value: 0.6, weight: 0.5 }] })
  await hold.click()
  await expect.poll(() => injections().length).toBeGreaterThanOrEqual(3)
  await page.getByRole('button', { name: '停止全部保持' }).click()
  await expect(hold).toHaveAttribute('aria-pressed', 'false')

  await slot.getByRole('button', { name: '编辑' }).click()
  const dialog = page.getByRole('dialog', { name: '编辑参数槽' })
  await dialog.getByLabel('从 VTS 选取参数').click()
  await page.getByRole('option', { name: 'VTsuru_Mood' }).click()
  await expect(dialog.getByLabel('参数 ID')).toHaveValue('VTsuru_Mood')
  await dialog.getByLabel('注入模式').click()
  await page.getByRole('option', { name: '覆盖' }).click()
  await dialog.getByRole('button', { name: '保存参数槽' }).click()
  await expect(dialog).toBeHidden()
  await slot.getByRole('button', { name: '单次注入' }).click()
  await expect
    .poll(() => injections().at(-1)?.data)
    .toMatchObject({ mode: 'set', parameterValues: [{ id: 'VTsuru_Mood', value: 0, weight: 0.5 }] })
  await hold.click()
  await profiles.click()
  await page.getByRole('button', { name: '新建方案' }).click()
  const profile = page.getByRole('article', { name: '测试模型 方案' })
  await profile.getByRole('button', { name: '应用方案' }).click()
  await expect(profile.getByText('当前方案')).toBeVisible()
  await fx.click()
  await expect(hold).toHaveAttribute('aria-pressed', 'false')
  await page.screenshot({ path: info.outputPath('vts-param-slots.png') })
  await page.reload()
  await connect()
  await fx.click()
  await expect(slot.getByText('VTsuru_Mood')).toBeVisible()
  await expect(hold).toHaveAttribute('aria-pressed', 'false')
})
