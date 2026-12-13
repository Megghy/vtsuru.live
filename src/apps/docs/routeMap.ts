export interface ManageRouteDocLink {
  slug: string
  title: string
}

const DOC_TITLES_BY_SLUG: Record<string, string> = {
  'getting-started/quick-start': '5 分钟快速上手',
  'getting-started/client-guide': '桌面客户端与 EventFetcher 指南',
  'obs/danmuji': 'OBS 弹幕机与样式配置',
  'obs/widgets-overview': 'OBS 组件库：20+ 透明挂件全览',
  'obs/scene-editor': 'OBS 场景编辑器指南',
  'obs/pngtuber-and-voice': 'PNGtuber 与多人连麦头像',
  'live/live-dashboard': '直播中控台操作指南',
  'live/music-and-request': '点歌机与弹幕点播',
  'live/queue-vote-lottery': '弹幕排队、投票与直播间抽奖',
  'live/speech-tts': '多引擎读弹幕 (TTS)',
  'page/user-page-builder': '个人主页可视化装修',
  'page/schedule-songlist-qa': '歌单、日程表、提问箱与讨论区',
  'ops/point-mall': '积分系统与兑换商城',
  'ops/analytics-and-tools': '数据分析、场次复盘与实用工具箱',
  'client/auto-action': '自动操作与 JS 脚本沙箱',
  'client/vts-and-transcription': 'VTS 联动与本地语音转写',
}

const MANAGE_ROUTE_DOC_SLUG_MAP: Record<string, string> = {
  'manage-index': 'getting-started/quick-start',
  'manage-userPageBuilder': 'page/user-page-builder',
  'manage-schedule': 'page/schedule-songlist-qa',
  'manage-songList': 'page/schedule-songlist-qa',
  'manage-questionBox': 'page/schedule-songlist-qa',
  'manage-videoCollect': 'page/schedule-songlist-qa',
  'manage-point': 'ops/point-mall',
  'manage-analyze': 'ops/analytics-and-tools',
  'manage-live': 'ops/analytics-and-tools',
  'manage-history': 'ops/analytics-and-tools',
  'manage-fans': 'ops/analytics-and-tools',
  'manage-tools-dashboard': 'ops/analytics-and-tools',
  'manage-event': 'getting-started/client-guide',
  'manage-danmuji': 'obs/danmuji',
  'manage-obsStore': 'obs/widgets-overview',
  'manage-obsSceneEditor': 'obs/scene-editor',
  'manage-musicRequest': 'live/music-and-request',
  'manage-liveRequest': 'live/music-and-request',
  'manage-liveQueue': 'live/queue-vote-lottery',
  'manage-danmakuVote': 'live/queue-vote-lottery',
  'manage-lottery': 'live/queue-vote-lottery',
  'manage-liveLottery': 'live/queue-vote-lottery',
  'manage-speech': 'live/speech-tts',
  'live-dashboard': 'live/live-dashboard',
}

export function getManageDocBySlug(slug: string): ManageRouteDocLink | undefined {
  const clean = slug.replace(/^\/+|\/+$/g, '')
  const title = DOC_TITLES_BY_SLUG[clean]
  if (!title) return undefined
  return { slug: clean, title }
}

export function getManageDocByRouteName(routeName?: string | symbol | null): ManageRouteDocLink | undefined {
  if (typeof routeName !== 'string' || !routeName) return undefined
  const slug = MANAGE_ROUTE_DOC_SLUG_MAP[routeName]
  return slug ? getManageDocBySlug(slug) : undefined
}
