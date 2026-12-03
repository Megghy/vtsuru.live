import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

const icon = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB8cAAAAASUVORK5CYII=',
  'base64',
)

test('VTS migrates and edits hotkey appearance without changing the triggered hotkey ID', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'vts.hotkeyCustom',
      JSON.stringify([{ hotkeyID: 'hk-two', displayName: '旧版自定义', group: '表情' }]),
    )
  })
  const requests = await mockVts(page, ({ messageType }) => {
    if (messageType === 'CurrentModelRequest') {
      return { modelLoaded: true, modelID: 'model-a', modelName: '演出模型' }
    }
    if (messageType === 'HotkeysInCurrentModelRequest') {
      return {
        availableHotkeys: [
          { hotkeyID: 'hk-one', name: '初始动作', type: 'TriggerAnimation' },
          { hotkeyID: 'hk-two', name: '原始热键', type: 'ToggleExpression' },
        ],
      }
    }
  })
  const connect = () => page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  const deck = page.getByRole('tab', { name: 'VTS Deck 快捷面板' })
  const profileTab = page.getByRole('tab', { name: '配置方案' })
  await page.goto(`${baseUrl()}/client/vts`)
  await connect()
  await deck.click()
  const group = page.getByRole('region', { name: '表情', exact: true })
  await expect(group.getByRole('button', { name: '旧版自定义', exact: true })).toBeVisible()
  await group.getByRole('button', { name: '自定义 旧版自定义' }).click()
  const dialog = page.getByRole('dialog', { name: '自定义热键外观' })
  await dialog.getByLabel('显示别名').fill('活动表情')
  await dialog.getByLabel('自定义分组').fill('节目组')
  await dialog.getByRole('switch', { name: '置顶显示' }).click()
  await dialog.locator('input[type="color"]').fill('#33aaff')
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: icon })
  await expect(dialog.getByRole('img', { name: '图标预览' })).toBeVisible()
  await dialog.getByRole('button', { name: '保存热键' }).click()
  await expect(dialog).toBeHidden()
  const pinned = page.getByRole('region', { name: '常用热键' })
  const customized = pinned.getByRole('button', { name: '活动表情', exact: true })
  await expect(pinned.getByRole('button').first()).toHaveAccessibleName('活动表情')
  await expect(customized.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(customized.locator('span[aria-hidden="true"]')).toHaveCSS(
    'background-color',
    'rgb(51, 170, 255)',
  )
  await customized.click()
  await expect
    .poll(() => requests.find(({ messageType }) => messageType === 'HotkeyTriggerRequest')?.data)
    .toMatchObject({ hotkeyID: 'hk-two' })
  await page.getByRole('textbox', { name: '搜索模型热键' }).fill('节目组')
  await expect(customized).toBeVisible()
  await expect(page.getByRole('button', { name: '初始动作', exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: '搜索模型热键' }).clear()
  await page.screenshot({ path: info.outputPath('vts-hotkey-board.png') })

  await profileTab.click()
  await page.getByRole('button', { name: '新建方案' }).click()
  const profile = page.getByRole('article', { name: '演出模型 方案' })
  await expect(profile).toBeVisible()
  await deck.click()
  await pinned.getByRole('button', { name: '自定义 活动表情' }).click()
  await dialog.getByRole('button', { name: '重置外观' }).click()
  await expect(pinned.getByRole('button', { name: '原始热键', exact: true })).toBeVisible()
  await profileTab.click()
  await profile.getByRole('button', { name: '应用方案' }).click()
  await expect(profile.getByText('当前方案')).toBeVisible()
  await page.reload()
  await connect()
  await deck.click()
  await expect(customized.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
})
