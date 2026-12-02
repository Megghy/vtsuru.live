import type {
  DocCategoryGroup,
  DocCategoryId,
  DocCategoryMeta,
  DocEntry,
  DocSearchResult,
} from './types'

const DOC_CATEGORIES: readonly DocCategoryMeta[] = [
  {
    id: 'getting-started',
    title: '快速上手',
    description: '从账号绑定到第一个 OBS 浏览器源运行，以及桌面客户端基础配置',
    order: 10,
  },
  {
    id: 'obs',
    title: 'OBS 场景与挂件',
    description: '多场景画布编排、弹幕机、PNGtuber 与 20+ 透明桌面小挂件',
    order: 20,
  },
  {
    id: 'live',
    title: '直播互动与播控',
    description: '四栏直播中控台、多引擎读弹幕、点歌排队与投票抽奖玩法',
    order: 30,
  },
  {
    id: 'client',
    title: '桌面客户端进阶',
    description: '自动回复感谢、JS 脚本沙箱、VTube Studio 联动与本地语音转写',
    order: 35,
  },
  {
    id: 'page',
    title: '个人主页与社区',
    description: '44 种积木拼装主页、日程歌单模板、棉花糖提问箱与讨论区',
    order: 40,
  },
  {
    id: 'ops',
    title: '运营与数据分析',
    description: '积分兑换商城、直播收益统计、场次语音复盘与实用工具箱',
    order: 50,
  },
]

const CATEGORY_MAP = new Map<DocCategoryId, DocCategoryMeta>(DOC_CATEGORIES.map((c) => [c.id, c]))

const DOC_MANIFEST: readonly DocEntry[] = [
  {
    slug: 'getting-started/quick-start',
    title: '5 分钟快速上手',
    description: '绑定 B 站身份、接通直播间事件，并把第一个 VTsuru 浏览器源贴进 OBS 里跑起来。',
    category: 'getting-started',
    order: 1,
    badge: '必读',
    tags: ['快速开始', 'OBS', '身份码', 'Token'],
    manageRoute: 'manage-index',
    manageLabel: '进入管理面板',
  },
  {
    slug: 'getting-started/client-guide',
    title: '桌面客户端与 EventFetcher 指南',
    description:
      '使用桌面客户端获取推流码开播，并运行 EventFetcher 本地采集、透明弹幕浮窗与粉丝查看。',
    category: 'getting-started',
    order: 2,
    badge: '推荐',
    tags: ['桌面客户端', 'EventFetcher', '推流码', '浮窗'],
    manageRoute: 'client-index',
    manageLabel: '预览客户端界面',
  },
  {
    slug: 'obs/scene-editor',
    title: 'OBS 场景编辑器指南',
    description:
      '在网页画布里管理多场景、全局常驻层、原生 OBS 本地源分层顺序和 VTube Studio 机位联动。',
    category: 'obs',
    order: 1,
    badge: '核心',
    tags: ['OBS 场景编辑器', 'VTube Studio', '夹心分层', '多场景'],
    manageRoute: 'manage-obsSceneEditor',
    manageLabel: '打开场景编辑器',
  },
  {
    slug: 'obs/danmuji',
    title: 'OBS 弹幕机与样式配置',
    description:
      '在 OBS 中显示弹幕、礼物、醒目留言与大航海，支持可视化调参、blivechat CSS 兼容以及云端同步过滤规则。',
    category: 'obs',
    order: 2,
    badge: '常用',
    tags: ['弹幕机', 'blivechat', 'OBS', 'CSS'],
    manageRoute: 'manage-danmuji',
    manageLabel: '打开弹幕机设置',
  },
  {
    slug: 'obs/widgets-overview',
    title: 'OBS 组件库：20+ 透明挂件全览',
    description:
      '整理了时钟、受苦计数器、目标加钟、大转盘、盲盒、打字猫、键鼠/手柄投屏与弹幕雨等挂件，部分支持页面内直接演示。',
    category: 'obs',
    order: 3,
    badge: '可交互',
    tags: ['OBS 组件库', '时钟', '计数器', '打字猫', '转盘'],
    manageRoute: 'manage-obsStore',
    manageLabel: '打开 OBS 组件库',
  },
  {
    slug: 'obs/pngtuber-and-voice',
    title: 'PNGtuber 与多人连麦头像',
    description:
      '无需 Live2D 即可开播：支持音频驱动立绘、表情热键、模型包导入，以及 6 位房间码多人联动同屏。',
    category: 'obs',
    order: 4,
    tags: ['PNGtuber', '立绘', '连麦', '语音房间'],
    manageRoute: 'manage-obsStore',
    manageLabel: '在组件库打开 PNGtuber',
  },
  {
    slug: 'live/live-dashboard',
    title: '直播中控台操作指南',
    description:
      '四栏可拖拽播控台，集中查看弹幕流、礼物与 SC、投票监控和专注防剧透虚化，支持 Alt+M 高光时刻打点。',
    category: 'live',
    order: 1,
    badge: '核心',
    tags: ['中控台', '弹幕监控', 'SC', '高光打点'],
    manageRoute: 'live-dashboard',
    manageLabel: '打开直播中控台',
  },
  {
    slug: 'live/speech-tts',
    title: '多引擎读弹幕 (TTS)',
    description:
      '支持 MiMo 导演指令音色、Azure、CosyVoice、OpenAI、Qwen 及浏览器本地语音，把控播报队列与防刷屏门槛。',
    category: 'live',
    order: 2,
    tags: ['TTS', '读弹幕', 'MiMo', 'Azure', '语音播报'],
    manageRoute: 'manage-speech',
    manageLabel: '打开读弹幕设置',
  },
  {
    slug: 'live/music-and-request',
    title: '点歌机与弹幕点播',
    description:
      '区分「点歌机（自动播放背景音乐与弹幕点歌）」和「弹幕点播（歌回/节目排单）」两条链路，配合曲库、门槛规则与 OBS 透明展示源。',
    category: 'live',
    order: 3,
    tags: ['点歌机', '弹幕点播', '歌回', '曲库'],
    manageRoute: 'manage-musicRequest',
    manageLabel: '打开点歌机',
  },
  {
    slug: 'live/queue-vote-lottery',
    title: '弹幕排队、投票与直播间抽奖',
    description:
      '水友赛上麦排队、直播实时弹幕计票（含合并选项与平局抽签），以及弹幕、礼物与动态抽奖。',
    category: 'live',
    order: 4,
    tags: ['弹幕排队', '投票', '抽奖', '动态抽奖'],
    manageRoute: 'manage-danmakuVote',
    manageLabel: '打开弹幕投票',
  },
  {
    slug: 'client/auto-action',
    title: '自动操作与 JS 脚本沙箱',
    description:
      '用桌面客户端自动回复弹幕、感谢礼物 SC、上舰发私信（含礼品码库）与定时发送，并支持 JS 表达式与自定义脚本。',
    category: 'client',
    order: 1,
    badge: '进阶',
    tags: ['自动回复', '礼物感谢', '上舰私信', 'JS 沙箱'],
    manageRoute: 'client-auto-action-manage',
    manageLabel: '查看自动操作界面',
  },
  {
    slug: 'client/vts-and-transcription',
    title: 'VTS 联动与本地语音转写',
    description:
      '在桌面客户端里触发 VTube Studio 表情、热键与机位，并通过本地语音转写生成 OBS 实时字幕与场次文稿。',
    category: 'client',
    order: 2,
    tags: ['VTube Studio', 'VTS', '语音转写', '字幕'],
    manageRoute: 'client-vts',
    manageLabel: '查看 VTS 控制界面',
  },
  {
    slug: 'page/user-page-builder',
    title: '个人主页可视化装修（44 种积木）',
    description:
      '用 Bento 栅格与 44 种积木拼出 OC 档案、约稿价目、声按钮语音板，也支持直接写自定义组件做全定制页面。',
    category: 'page',
    order: 1,
    badge: '核心',
    tags: ['主页装修', 'Bento', 'OC 设定集', '约稿价目'],
    manageRoute: 'manage-userPageBuilder',
    manageLabel: '打开主页装修',
  },
  {
    slug: 'page/schedule-songlist-qa',
    title: '歌单、日程表、棉花糖与讨论区',
    description:
      '10 套日程表与 6 套歌单精选模板，支持匿名/追问/审查的棉花糖提问箱，以及视频征集与粉丝交流区。',
    category: 'page',
    order: 2,
    tags: ['歌单', '日程表', '棉花糖', '提问箱', '视频征集'],
    manageRoute: 'manage-schedule',
    manageLabel: '打开日程管理',
  },
  {
    slug: 'ops/point-mall',
    title: '积分系统与兑换商城',
    description:
      '统计弹幕签到、礼物、SC 与上舰的积分累计，支持实体周边物流、服务类与随机 Key 兑换码商品。',
    category: 'ops',
    order: 1,
    tags: ['积分', '兑换商城', '签到', '物流订单'],
    manageRoute: 'manage-point',
    manageLabel: '打开积分管理',
  },
  {
    slug: 'ops/analytics-and-tools',
    title: '数据分析、场次复盘与实用工具箱',
    description:
      '7/30/60 天直播营收与时段统计、每场直播弹幕与语音复盘、多主播组织页、AI 助手与 11 合一实用工具箱。',
    category: 'ops',
    order: 2,
    tags: ['数据分析', '场次复盘', '组织协作', '工具箱'],
    manageRoute: 'manage-analyze',
    manageLabel: '查看数据分析',
  },
]

const mdRawLoaders = import.meta.glob('../../../content/docs/**/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>

function pathToSlug(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const marker = '/content/docs/'
  const idx = normalized.indexOf(marker)
  const rel = idx >= 0 ? normalized.slice(idx + marker.length) : normalized
  return rel.replace(/\.md$/i, '')
}

const SLUG_TO_LOADER = new Map<string, () => Promise<string>>(
  Object.entries(mdRawLoaders).map(([filePath, loader]) => [pathToSlug(filePath), loader]),
)

const ALL_DOCS: readonly DocEntry[] = DOC_MANIFEST.filter((item) =>
  SLUG_TO_LOADER.has(item.slug),
).toSorted((a, b) => {
  const catA = CATEGORY_MAP.get(a.category)?.order ?? 999
  const catB = CATEGORY_MAP.get(b.category)?.order ?? 999
  if (catA !== catB) return catA - catB
  if (a.order !== b.order) return a.order - b.order
  return a.title.localeCompare(b.title, 'zh-CN')
})

export const DOC_GROUPS: readonly DocCategoryGroup[] = DOC_CATEGORIES.map((cat) => ({
  ...cat,
  items: ALL_DOCS.filter((doc) => doc.category === cat.id),
})).filter((group) => group.items.length > 0)

export function getDocCategory(id: DocCategoryId): DocCategoryMeta {
  return CATEGORY_MAP.get(id) ?? DOC_CATEGORIES[0]!
}

export function getDocBySlug(slug: string): DocEntry | undefined {
  const clean = slug.replace(/^\/+|\/+$/g, '')
  return ALL_DOCS.find((doc) => doc.slug === clean)
}

export function getPrevNextDocs(slug: string): { prev?: DocEntry; next?: DocEntry } {
  const clean = slug.replace(/^\/+|\/+$/g, '')
  const idx = ALL_DOCS.findIndex((doc) => doc.slug === clean)
  if (idx < 0) return {}
  return {
    prev: idx > 0 ? ALL_DOCS[idx - 1] : undefined,
    next: idx < ALL_DOCS.length - 1 ? ALL_DOCS[idx + 1] : undefined,
  }
}

const rawDocCache = new Map<string, string>()

export async function loadDocRaw(slug: string): Promise<string> {
  const clean = slug.replace(/^\/+|\/+$/g, '')
  const cached = rawDocCache.get(clean)
  if (cached !== undefined) return cached
  const loader = SLUG_TO_LOADER.get(clean)
  if (!loader) {
    throw new Error(`未找到文档内容：${clean}`)
  }
  const raw = await loader()
  rawDocCache.set(clean, raw)
  return raw
}

const rawTextCache = new Map<string, string>()

function stripMarkdownToPlainText(raw: string): string {
  return raw
    .replace(/^---[\s\S]*?---\s*/m, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`_~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function ensureRawIndexLoaded(): Promise<void> {
  if (rawTextCache.size === SLUG_TO_LOADER.size) return
  await Promise.all(
    Array.from(SLUG_TO_LOADER.entries()).map(async ([slug, load]) => {
      if (rawTextCache.has(slug)) return
      const raw = await load()
      rawDocCache.set(slug, raw)
      rawTextCache.set(slug, stripMarkdownToPlainText(raw))
    }),
  )
}

function buildSnippet(plainText: string, keyword: string): string {
  if (!plainText) return ''
  const lower = plainText.toLowerCase()
  const idx = lower.indexOf(keyword)
  if (idx < 0) return plainText.slice(0, 96) + (plainText.length > 96 ? '...' : '')
  const start = Math.max(0, idx - 28)
  const end = Math.min(plainText.length, idx + keyword.length + 68)
  return `${start > 0 ? '...' : ''}${plainText.slice(start, end)}${end < plainText.length ? '...' : ''}`
}

export async function searchDocs(query: string): Promise<DocSearchResult[]> {
  const keyword = query.trim().toLowerCase()
  if (!keyword) {
    return ALL_DOCS.map((entry) => ({
      entry,
      categoryTitle: getDocCategory(entry.category).title,
      snippet: entry.description,
      score: 1,
    }))
  }

  await ensureRawIndexLoaded()

  const results: DocSearchResult[] = []
  for (const entry of ALL_DOCS) {
    const titleLower = entry.title.toLowerCase()
    const descLower = entry.description.toLowerCase()
    const tagsLower = entry.tags.join(' ').toLowerCase()
    const bodyText = rawTextCache.get(entry.slug) ?? ''
    const bodyLower = bodyText.toLowerCase()

    let score = 0
    if (titleLower.includes(keyword)) score += 10
    if (tagsLower.includes(keyword)) score += 6
    if (descLower.includes(keyword)) score += 4
    if (bodyLower.includes(keyword)) score += 2

    if (score > 0) {
      results.push({
        entry,
        categoryTitle: getDocCategory(entry.category).title,
        snippet: bodyLower.includes(keyword) ? buildSnippet(bodyText, keyword) : entry.description,
        score,
      })
    }
  }

  return results.toSorted((a, b) => b.score - a.score)
}

const ROUTE_MAP: Record<string, { to: string; external?: boolean }> = {
  'manage-index': { to: '/manage' },
  'manage-musicRequest': { to: '/manage/music-request' },
  'manage-danmakuVote': { to: '/manage/vote' },
  'manage-speech': { to: '/manage/speech' },
  'manage-danmuji': { to: '/manage/danmuji' },
  'manage-obsStore': { to: '/manage/obs-store' },
  'manage-obsSceneEditor': { to: '/manage/obs-scene-editor' },
  'manage-analyze': { to: '/manage/analyze' },
  'manage-point': { to: '/manage/point' },
  'manage-schedule': { to: '/manage/schedule' },
  'manage-userPageBuilder': { to: '/manage/user-page-builder' },
  'live-dashboard': { to: '/live-dashboard' },
  'client-download': { to: '/download' },
  'client-index': { to: '/client', external: true },
  'client-auto-action-manage': { to: '/client', external: true },
  'client-vts': { to: '/client', external: true },
}

export function resolveDocManageRoute(
  routeName?: string,
): { to: string; external?: boolean } | null {
  if (!routeName) return null
  return ROUTE_MAP[routeName] ?? null
}
