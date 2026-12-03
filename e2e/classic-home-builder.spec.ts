import { expect, test } from '@playwright/test'

import type { SettingIndex } from '../packages/api/src/generated/model/settingIndex'
import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('classic homepage settings save announcements, links and video order through their endpoints', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1600, height: 960 })
  const writes: string[] = []
  let settings: SettingIndex = {
    notification: '原公告',
    allowDisplayInIndex: true,
    links: { 原链接: 'https://example.test/original' },
    linkOrder: ['原链接'],
    videos: ['BVfixture1'],
  }
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      let data: unknown = null
      switch (url.pathname) {
        case '/api/account/self':
          data = {
            id: 726,
            name: 'classic-home',
            isBiliVerified: true,
            settings: { index: settings },
          }
          break
        case '/api/user/info':
          data = { id: 726, name: 'classic-home', enableFunctions: [] }
          break
        case '/api/user-pages/get-user':
          data = JSON.stringify({ version: 2, home: { mode: 'legacy' } })
          break
        case '/api/user-pages/get-my':
          data = { publishedJson: JSON.stringify({ version: 2, home: { mode: 'legacy' } }) }
          break
        case '/api/account/settings/index':
          settings = request.postDataJSON() as SettingIndex
          writes.push(url.pathname)
          break
        case '/api/user-index/get':
          data = {
            ...settings,
            videos: settings.videos.map((id) => ({ id, title: `Video ${id}` })),
          }
          break
        case '/api/user-index/add-video': {
          const id = url.searchParams.get('video')!
          settings.videos = [...settings.videos, id]
          data = { id, title: `Video ${id}` }
          writes.push(url.pathname)
          break
        }
        case '/api/user-index/delete-video':
          settings.videos = settings.videos.filter((id) => id !== url.searchParams.get('video'))
          writes.push(url.pathname)
          break
      }
      await route.fulfill({ json: { code: 200, message: null, data } })
    },
  )
  await page.goto(`${hostUrl()}/manage/user-page-builder?token=local-classic-index-fixture`)
  const controls = page.getByRole('tabpanel', { name: '经典主页' })
  const notice = controls.getByRole('textbox', { name: '主页公告' })
  await expect(notice).toHaveValue('原公告')
  const frame = page.locator('iframe[aria-label="经典主页预览"]')
  const preview = frame.contentFrame()
  await expect(preview.getByText('原公告', { exact: true })).toBeVisible()
  await notice.fill('直播时间调整为晚上八点')
  await expect(preview.getByText('直播时间调整为晚上八点', { exact: true })).toBeVisible()
  expect(settings.notification).toBe('原公告')
  await page.getByRole('button', { name: '移动端视口' }).click()
  await expect(frame).toHaveCSS('max-width', '375px')
  await expect
    .poll(() => preview.locator('html').evaluate((root) => root.scrollWidth <= root.clientWidth))
    .toBe(true)
  await page.getByRole('button', { name: '切换预览明暗' }).click()
  await expect(preview.locator('html')).toHaveClass(/\bdark\b/)
  await expect(preview.locator('[data-slot="surface-card"]').first()).toHaveCSS(
    'background-color',
    'rgba(24, 24, 27, 0.7)',
  )
  await page.screenshot({ path: testInfo.outputPath('classic-home-mobile.png') })
  await page.getByRole('button', { name: '桌面视口' }).click()
  await controls.getByRole('button', { name: '保存公告' }).click()
  await expect.poll(() => settings.notification).toBe('直播时间调整为晚上八点')
  await controls.getByRole('switch', { name: '在主播广场展示' }).click()
  await expect.poll(() => settings.allowDisplayInIndex).toBe(false)

  await controls.getByRole('button', { name: '添加链接' }).click()
  const addLink = page.getByRole('dialog', { name: '添加主页链接' })
  await addLink.getByRole('textbox', { name: '链接名称' }).fill('直播回放')
  await addLink.getByRole('textbox', { name: '链接地址' }).fill('https://example.test/replay')
  await addLink.getByRole('button', { name: '保存', exact: true }).click()
  await expect(addLink).toBeHidden()
  await controls.getByRole('button', { name: '上移 直播回放' }).click()
  await expect.poll(() => settings.linkOrder).toEqual(['直播回放', '原链接'])
  await controls.getByRole('button', { name: '编辑 直播回放' }).click()
  const editLink = page.getByRole('dialog', { name: '编辑主页链接' })
  await editLink.getByRole('textbox', { name: '链接名称' }).fill('往期回放')
  await editLink.getByRole('button', { name: '保存', exact: true }).click()
  await expect(editLink).toBeHidden()
  await expect(preview.getByRole('link', { name: '往期回放' })).toHaveAttribute(
    'href',
    'https://example.test/replay',
  )
  expect(settings.links).toEqual({
    往期回放: 'https://example.test/replay',
    原链接: 'https://example.test/original',
  })
  await controls.getByRole('button', { name: '移除 原链接' }).click()
  await page.getByRole('button', { name: '确认', exact: true }).click()
  await expect.poll(() => settings.linkOrder).toEqual(['往期回放'])

  await controls.getByRole('button', { name: '添加视频' }).click()
  const addVideo = page.getByRole('dialog', { name: '添加推荐视频' })
  await addVideo
    .getByRole('textbox', { name: '视频链接或 BV 号' })
    .fill('https://www.bilibili.com/video/BVfixture2/?t=5')
  await addVideo.getByRole('button', { name: '保存', exact: true }).click()
  await expect(addVideo).toBeHidden()
  await expect(preview.getByText('Video BVfixture2', { exact: true })).toBeVisible()
  await controls.getByRole('button', { name: '上移 Video BVfixture2' }).click()
  await expect.poll(() => settings.videos).toEqual(['BVfixture2', 'BVfixture1'])
  await controls.getByRole('button', { name: '移除 Video BVfixture1' }).click()
  await page.getByRole('button', { name: '确认', exact: true }).click()
  await expect.poll(() => settings.videos).toEqual(['BVfixture2'])
  await page.getByRole('button', { name: '模板与主题' }).click()
  await page
    .getByRole('tabpanel', { name: '整站模板 (7)' })
    .getByText('信号控制台', { exact: true })
    .click()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('dialog', { name: '整站模板与主题外观', includeHidden: true }),
  ).toHaveCount(0)
  await expect(preview.locator('.page-root')).toHaveAttribute('data-site-template', 'broadcast-hud')
  await page.screenshot({ path: testInfo.outputPath('classic-home-desktop.png') })
  expect(writes.slice(-3)).toEqual([
    '/api/user-index/add-video',
    '/api/account/settings/index',
    '/api/user-index/delete-video',
  ])
})
