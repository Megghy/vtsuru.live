import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

async function packageFixture(format: 'vue' | 'react', corrupted = false) {
  const zip = new JSZip()
  const path = format === 'vue' ? 'assets/model.gif' : 'images/asset_1.gif'
  const state = {
    defaultExpressionId: 'imported',
    transitionMs: 180,
    expressions: [
      {
        id: 'imported',
        name: '迁移模型',
        idleImage: path,
        playback: 'restart',
        accessories: [{ id: 'hat', name: '帽子', image: path, x: 12, rotation: 18, front: false }],
      },
    ],
  }
  if (format === 'vue')
    zip.file('manifest.json', JSON.stringify({ format: 'vtsuru-pngtuber', version: 1, state }))
  else zip.file('avatar-config.json', JSON.stringify(state))
  zip.file(path, corrupted ? Buffer.from('not an image') : gif)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

test('Studio imports both PNGTuber package formats and exports a Vue-compatible manifest', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/manage/obs-store`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.getByRole('button', { name: /PNGTuber 反应立绘/ }).click()
  const input = page.locator('input[type=file][accept^=".zip"]')
  const load = async (format: 'vue' | 'react', corrupted = false) =>
    input.setInputFiles({
      name: `${format}.zip`,
      mimeType: 'application/zip',
      buffer: await packageFixture(format, corrupted),
    })

  await load('vue', true)
  await expect(page.getByText(/导入失败.*素材必须是有效/)).toBeVisible()
  await expect(page.getByRole('button', { name: '迁移模型 (默认)', exact: true })).toHaveCount(0)

  await load('vue')
  await expect(page.getByRole('button', { name: '迁移模型 (默认)', exact: true })).toBeVisible()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 ZIP' }).click()
  const download = await downloading
  const zip = await JSZip.loadAsync(await readFile((await download.path())!))
  const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'))
  expect(manifest).toMatchObject({
    format: 'vtsuru-pngtuber',
    version: 1,
    state: { transitionMs: 180 },
  })
  const [expr] = manifest.state.expressions
  expect(expr).toMatchObject({
    playback: 'restart',
    accessories: [{ x: 12, rotation: 18, front: false }],
  })
  expect(expr.idleImage).toMatch(/^assets\/[a-f0-9]{64}\.gif$/)
  expect(expr.accessories[0].image).toBe(expr.idleImage)
  expect(await zip.file(expr.idleImage)!.async('nodebuffer')).toEqual(gif)
  await page.getByText('已成功导入 PNGTuber 形象压缩包').first().waitFor({ state: 'hidden' })
  await load('react')
  await expect(page.getByText('已成功导入 PNGTuber 形象压缩包')).toBeVisible()
})
