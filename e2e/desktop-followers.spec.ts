import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop fans, guard expiry, and medal sync use the bound broadcaster', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-desktop-fans', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    const cache = Object.fromEntries(
      [1, 2, 3, 4].flatMap((number) =>
        Array.from({ length: number === 4 ? 1 : 50 }, (_, index) => {
          const uid = number * 1000 + index
          return [
            uid,
            {
              follower: uid === 1000 ? 20 : 0,
              following: 0,
              expireAt: uid === 2001 ? 0 : Date.now() + 60_000,
            },
          ]
        }),
      ),
    )
    localStorage.setItem('client.fans_viewer.stat_cache', JSON.stringify(cache))
    localStorage.setItem(
      'user.bilibili.accounts_pool',
      JSON.stringify([
        {
          id: 'fixture-bili',
          mid: 42,
          name: '验收主号',
          face: '',
          isValid: true,
          addedAt: Date.now(),
          cookie: 'DedeUserID=42; SESSDATA=fixture; bili_jct=fixture-csrf',
        },
      ]),
    )
  })
  const syncedMedals: unknown[] = []
  const profileReads: string[] = []
  const profileSaves: unknown[] = []
  let nickname = ''
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/fan-profile/detail' || url.pathname === '/api/fan-profile/save') {
      const saving = url.pathname.endsWith('/save')
      const uid = url.searchParams.get('uid')
      if (saving) {
        const payload = route.request().postDataJSON()
        profileSaves.push(payload)
        nickname = payload.nickname
      } else if (uid) profileReads.push(uid)
      const id = saving ? 1000 : Number(uid)
      await route.fulfill({
        json: {
          code: 200,
          data: {
            canonicalOUId: `ouid-${id}`,
            uId: id,
            latestKnownName: `档案粉丝 ${id}`,
            nickname: id === 1000 ? nickname : '',
            liveCount: 0,
            danmakuCount: 0,
            giftCount: 0,
            scCount: 0,
            guardCount: 0,
            interactCount: 0,
            totalPrice: 0,
          },
        },
      })
      return
    }
    if (url.pathname === '/api/fan-profile/sync-medals') {
      syncedMedals.push(route.request().postDataJSON())
      await route.fulfill({ json: { code: 200, data: { created: 1, updated: 1 } } })
      return
    }
    const data =
      url.pathname === '/api/account/self'
        ? { id: 42, name: '验收主播', biliId: 70, biliRoomId: 450 }
        : null
    await route.fulfill({ json: { code: 200, data } })
  })
  const thirdPage = Promise.withResolvers<void>()
  const fetched: string[] = []
  const statsRequests: string[] = []
  const now = Math.floor(Date.now() / 1000)
  const guardRequests: string[] = []
  await page.route('https://api.live.bilibili.com/**/guardTab/topListNew?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    const number = query.get('page')
    guardRequests.push(`${query.get('roomid')}:${query.get('ruid')}:${number}`)
    const data =
      number === '1'
        ? {
            info: { num: 3, now: 1, page: 2 },
            top3: [
              {
                uinfo: {
                  uid: 10,
                  base: { name: '即将到期提督' },
                  guard: { level: 2, expired_str: String(now + 2 * 86400) },
                },
                accompany: 35,
              },
            ],
            list: [{ uid: 11, username: '到期未知舰长', guard_level: 3 }],
          }
        : {
            info: { num: 3, now: 2, page: 2 },
            list: [
              {
                uid: 12,
                username: '稍后到期总督',
                guard_level: 1,
                expire_time: (now + 20 * 86400) * 1000,
              },
            ],
          }
    await route.fulfill({
      json: { code: 0, data },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  const medalRequests: string[] = []
  await page.route('https://api.live.bilibili.com/**/getFansMembersRank?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    const number = query.get('page')
    medalRequests.push(`${query.get('ruid')}:${number}:${query.get('page_size')}`)
    const member =
      number === '1'
        ? { uid: 30, name: '亮牌观众', level: 16, score: 88 }
        : {
            uid: 31,
            uname: '未亮牌观众',
            uinfo_medal: { level: 20, score: 120, guard_level: 3, is_light: 0 },
          }
    await route.fulfill({
      json: { code: 0, data: { num: 31, item: [member] } },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await page.route('https://api.bilibili.com/**', async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = null
    if (url.pathname === '/x/web-interface/nav') {
      data = {
        wbi_img: {
          img_url: `https://i0.hdslb.com/${'a'.repeat(32)}.png`,
          sub_url: `https://i0.hdslb.com/${'b'.repeat(32)}.png`,
        },
      }
    }
    if (url.pathname === '/x/relation/stat') {
      statsRequests.push(url.searchParams.get('vmid') ?? '')
      data = { follower: 500, following: 12 }
    }
    if (url.pathname === '/x/relation/followers') {
      const pageNumber = url.searchParams.get('pn')
      fetched.push(`${url.searchParams.get('vmid')}:${pageNumber}:${url.searchParams.get('ps')}`)
      const number = Number(pageNumber)
      const list = Array.from({ length: number === 4 ? 1 : 50 }, (_, index) => ({
        mid: number * 1000 + index,
        uname:
          number === 1 && index === 0
            ? '第一页互关粉丝'
            : number === 2 && index === 1
              ? '第二页待回关观众'
              : `第 ${number} 页粉丝 ${index}`,
        face: '',
        sign: '',
        attribute: number === 1 && index === 0 ? 6 : number === 2 && index === 1 ? 0 : 2,
        mtime: now - (number - 1) * 50 - index,
      }))
      if (number === 3) await thirdPage.promise
      data = { total: 151, list }
    }
    await route.fulfill({
      json: { code: 0, data },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })

  await page.goto(`${baseUrl()}/client/fans-viewer`)
  await page.getByRole('button', { name: '舰长流水对账' }).click()
  await expect(page.getByText('请先将与站内绑定一致的 B 站主播账号设为主账号')).toBeVisible()
  await expect(page.getByRole('dialog', { name: '舰长事件对账与补录' })).toHaveCount(0)
  const guards = page.getByRole('tabpanel', { name: '大航海名册 (3)' })
  await expect(guards.getByRole('listitem').filter({ hasText: '即将到期提督' })).toContainText(
    '还有 2 天到期',
  )
  await expect(guards.getByRole('listitem').filter({ hasText: '即将到期提督' })).toContainText(
    '陪伴 35 天',
  )
  await expect(guards.getByRole('listitem').filter({ hasText: '到期未知舰长' })).toContainText(
    '到期时间未公开',
  )
  await guards.getByRole('button', { name: '加载更多大航海' }).click()
  await expect(guards.getByRole('listitem').filter({ hasText: '稍后到期总督' })).toContainText(
    '还有 20 天到期',
  )
  expect(guardRequests).toEqual(['450:70:1', '450:70:2'])
  await guards.getByRole('button', { name: '即将到期加入私信队列（1）' }).click()
  await page.getByRole('tab', { name: '批量私信发送器 (1)' }).click()
  const messages = page.getByRole('tabpanel', { name: '批量私信发送器 (1)' })
  await expect(messages.getByText('即将到期提督')).toBeVisible()
  await page.getByRole('tab', { name: '粉丝团', exact: true }).click()
  const medals = page.getByRole('tabpanel', { name: '粉丝团' })
  await expect(medals.getByRole('listitem').filter({ hasText: 'UID 30' })).toContainText('已点亮')
  await medals.getByRole('button', { name: '加载更多粉丝团成员' }).click()
  await expect(medals.getByRole('listitem').filter({ hasText: 'UID 31' })).toContainText('未点亮')
  expect(medalRequests).toEqual(['70:1:30', '70:2:30'])
  await medals.getByRole('button', { name: '同步已加载成员至粉丝档案' }).click()
  await expect(page.getByText('已同步粉丝团至粉丝档案（新增 1 / 更新 1）')).toBeVisible()
  expect(syncedMedals).toEqual([
    {
      members: [
        {
          uid: 30,
          uname: '亮牌观众',
          medalLevel: 16,
          intimacy: 88,
          guardLevel: 0,
          isLighted: true,
        },
        {
          uid: 31,
          uname: '未亮牌观众',
          medalLevel: 20,
          intimacy: 120,
          guardLevel: 3,
          isLighted: false,
        },
      ],
    },
  ])
  await page.getByRole('tab', { name: '粉丝列表 (151)' }).click()
  const panel = page.getByRole('tabpanel', { name: '粉丝列表 (151)' })
  await expect(panel.getByText('第一页互关粉丝')).toBeVisible()
  await expect(panel.getByText('第二页待回关观众')).toHaveCount(0)
  await panel.getByRole('button', { name: '加载更多' }).click()
  await expect(panel.getByText('第二页待回关观众')).toBeVisible()
  expect(fetched).toEqual(['70:1:50', '70:2:50'])

  const search = panel.getByRole('textbox', { name: '搜索粉丝' })
  await search.fill('2001')
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByRole('listitem')).toContainText('第二页待回关观众')
  await search.clear()
  const relation = panel.getByRole('combobox', { name: '关注关系' })
  await relation.click()
  await page.getByRole('option', { name: '互相关注' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByText('第一页互关粉丝')).toBeVisible()
  await relation.click()
  await page.getByRole('option', { name: '仅看未回关' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByText('第二页待回关观众')).toBeVisible()
  await panel.getByRole('button', { name: '拉取全部粉丝' }).click()
  await expect.poll(() => fetched.at(-1)).toBe('70:3:50')
  await panel.getByRole('button', { name: '停止拉取' }).click()
  thirdPage.resolve()
  await expect(panel.getByRole('status')).toContainText('150 / 151')
  await expect(panel.getByRole('button', { name: '拉取全部粉丝' })).toBeEnabled()
  expect(fetched).toEqual(['70:1:50', '70:2:50', '70:3:50'])
  await panel.getByRole('button', { name: '拉取全部粉丝' }).click()
  await expect(panel.getByRole('status')).toContainText('151 / 151')
  await expect(panel.getByRole('button', { name: '加载更多' })).toHaveCount(0)
  expect(fetched).toEqual(['70:1:50', '70:2:50', '70:3:50', '70:4:50'])
  await panel.getByRole('button', { name: '查询粉丝量' }).click()
  await expect(panel.getByRole('listitem')).toContainText('粉丝 500')
  expect(statsRequests).toEqual(['2001'])
  await relation.click()
  await page.getByRole('option', { name: '全部粉丝' }).click()
  await panel.getByRole('combobox', { name: '排序' }).click()
  await page.getByRole('option', { name: '粉丝量从高到低' }).click()
  await expect(panel.getByRole('listitem').first()).toContainText('第二页待回关观众')
  const minimum = panel.getByLabel('最低粉丝量')
  await minimum.fill('100')
  await minimum.press('Tab')
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('desktop-followers-filter.png') })
  await page.reload()
  await page.getByRole('tab', { name: '粉丝列表 (151)' }).click()
  await expect(panel.getByText('UID 1000', { exact: false })).toContainText('粉丝 20')
  await panel.getByRole('button', { name: '加载更多' }).click()
  await expect(panel.getByText('UID 2001', { exact: false })).toContainText('粉丝 500')
  await expect(panel.getByRole('button', { name: '查询粉丝量' })).toBeDisabled()
  expect(statsRequests).toEqual(['2001'])

  await panel
    .getByRole('listitem')
    .filter({ hasText: 'UID 1000' })
    .getByRole('button', { name: '查看或编辑粉丝档案' })
    .click()
  const profile = page.getByRole('dialog', { name: /档案粉丝 1000/ })
  const nicknameInput = profile.getByPlaceholder('如：小张 / 狗哥')
  await nicknameInput.fill('保留的昵称')
  await profile.getByRole('button', { name: '保存档案' }).click()
  await expect(page.getByText('粉丝档案已保存')).toBeVisible()
  expect(profileSaves).toMatchObject([{ ouId: 'ouid-1000', uId: 1000, nickname: '保留的昵称' }])
  await profile.getByRole('tab', { name: '互动记录' }).click()
  await expect(profile.getByRole('button', { name: 'B 站空间' })).toBeVisible()
  await profile.getByRole('tab', { name: '基础档案' }).click()
  await nicknameInput.fill('未保存昵称')
  await profile.getByRole('button', { name: '下一位粉丝' }).click()
  await page.getByRole('button', { name: '继续编辑', exact: true }).click()
  await expect(nicknameInput).toHaveValue('未保存昵称')
  await profile.getByRole('button', { name: '下一位粉丝' }).click()
  await page.getByRole('button', { name: '放弃修改', exact: true }).click()
  const nextProfile = page.getByRole('dialog', { name: /档案粉丝 1001/ })
  await expect(nextProfile).toBeVisible()
  await nextProfile.getByRole('button', { name: '上一位粉丝' }).click()
  await expect(nicknameInput).toHaveValue('保留的昵称')
  expect(profileReads).toEqual(['1000', '1001', '1000'])
  await profile.screenshot({ path: info.outputPath('desktop-fan-profile.png') })
})
