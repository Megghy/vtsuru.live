import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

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
