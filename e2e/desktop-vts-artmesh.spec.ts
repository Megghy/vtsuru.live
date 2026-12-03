import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('VTS targets model parts by name, keyword and tag and resets the entire model', async ({
  page,
}, info) => {
  let matched = 2
  let confirmSelection = true
  const requests = await mockVts(page, ({ messageType }) => {
    const responses: Record<string, unknown> = {
      CurrentModelRequest: { modelLoaded: true, modelID: 'fixture-model', modelName: '演示模型' },
      ArtMeshListRequest: {
        modelLoaded: true,
        artMeshNames: ['HairFront', 'HairBack', 'EyeLeft'],
        artMeshTags: ['Eyes'],
        artMeshGroups: [],
        numberOfArtMeshNames: 3,
        numberOfArtMeshTags: 1,
        numberOfArtMeshGroups: 0,
      },
      ArtMeshSelectionRequest: {
        success: confirmSelection,
        activeArtMeshes: ['HairBack'],
        inactiveArtMeshes: ['HairFront', 'EyeLeft'],
      },
      GetCurrentModelPhysicsRequest: {
        modelLoaded: true,
        modelID: 'fixture-model',
        modelHasPhysics: false,
        physicsGroups: [],
      },
      ColorTintRequest: { matchedArtMeshes: matched },
    }
    return responses[messageType]
  })
  await page.goto(`${baseUrl()}/client/vts`)
  await page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  await expect(page.getByText(/已连接 · 演示模型/)).toBeVisible()
  const tab = page.getByRole('tab', { name: '染色 / 道具掉落 / 参数注入' })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: '模型材质染色' })).toBeVisible()
  await page.getByRole('combobox', { name: '染色范围' }).click()
  await page.getByRole('option', { name: '分部位' }).click()
  const apply = page.getByRole('button', { name: '应用染色' })
  await expect(apply).toBeDisabled()
  await page.getByRole('textbox', { name: '搜索模型部位' }).fill('front')
  await expect(page.getByRole('button', { name: 'HairBack', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'HairFront', exact: true }).click()
  await page.getByRole('textbox', { name: '部位名称关键词' }).fill(' Hair ')
  await page.getByRole('combobox', { name: '部位标签' }).click()
  await page.getByRole('option', { name: 'Eyes', exact: true }).click()
  await apply.click()
  await expect(page.getByText('已应用材质染色', { exact: true })).toBeVisible()
  const tints = () => requests.filter(({ messageType }) => messageType === 'ColorTintRequest')
  expect(tints().at(-1)?.data).toEqual({
    colorTint: { colorR: 255, colorG: 136, colorB: 204, colorA: 255 },
    artMeshMatcher: {
      tintAll: false,
      nameExact: ['HairFront'],
      nameContains: ['Hair'],
      tagExact: ['Eyes'],
    },
  })
  await page.getByRole('button', { name: '在 VTS 中点选部位' }).click()
  await expect(page.getByRole('button', { name: 'HairFront', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  expect(
    requests.find(({ messageType }) => messageType === 'ArtMeshSelectionRequest')?.data,
  ).toMatchObject({ activeArtMeshes: ['HairFront'], requestedArtMeshCount: 0 })
  await page.getByRole('textbox', { name: '搜索模型部位' }).fill('')
  const back = page.getByRole('button', { name: 'HairBack', exact: true })
  await expect(back).toHaveAttribute('aria-pressed', 'true')
  confirmSelection = false
  await page.getByRole('button', { name: '在 VTS 中点选部位' }).click()
  await expect
    .poll(
      () => requests.filter(({ messageType }) => messageType === 'ArtMeshSelectionRequest').length,
    )
    .toBe(2)
  await expect(back).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('vts-artmesh-tint.png') })
  matched = 0
  await page.getByRole('button', { name: '彩虹循环' }).click()
  await expect(page.getByText('没有匹配的模型部位', { exact: true })).toBeVisible()
  expect(tints().at(-1)?.data).toMatchObject({
    colorTint: { jeb_: true },
    artMeshMatcher: { tintAll: false, nameExact: ['HairBack'] },
  })
  matched = 3
  await page.getByRole('button', { name: '恢复模型原色' }).click()
  await expect(page.getByText('已恢复模型原色', { exact: true })).toBeVisible()
  expect(tints().at(-1)?.data).toEqual({
    colorTint: { colorR: 255, colorG: 255, colorB: 255, colorA: 255 },
    artMeshMatcher: { tintAll: true },
  })
})
