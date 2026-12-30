export interface ManageRouteDocLink {
  slug: string
  title: string
}

const DOC_TITLES_BY_SLUG: Record<string, string> = {
  'getting-started/quick-start': '5 分钟快速上手',
  'getting-started/client-guide': '桌面客户端与事件采集指南',
  'getting-started/event-fetcher-deploy': 'EventFetcher 7×24 云端与自托管部署',
  'obs/danmuji': 'OBS 弹幕机与样式配置',
  'obs/widgets-overview': 'OBS 组件库：24 款透明组件总览',
  'obs/scene-editor': 'OBS 场景编辑器指南',
  'obs/pngtuber-and-voice': 'PNGTuber 与多人连麦头像',
  'live/live-dashboard': '直播中控台操作指南',
  'live/music-and-request': '点歌机与弹幕点播',
  'live/queue-vote-lottery': '弹幕排队、投票与直播间抽奖',
  'live/speech-tts': '多引擎读弹幕 (TTS)',
  'page/user-page-builder': '个人主页可视化编辑',
  'page/schedule-songlist-qa': '歌单、日程表、提问箱与讨论区',
  'page/viewer-guide': '观众使用指南：弹幕认证登录与观众工作区',
  'ops/point-mall': '积分系统与积分商城',
  'ops/analytics-and-tools': '数据分析、场次复盘与实用工具箱',
  'client/auto-action': '自动操作与流程编排',
  'client/vts-and-transcription': 'VTS 联动与本地语音转写',
  'client/live-and-windows': '开播管理、透明浮窗与多账号池',
  'dev/api-and-keys': '开放 API、API Key 与实时通道',
  'dev/oauth-oidc': 'OAuth 2.0 与 OIDC 观众登录接入',
  'dev/client-rpc': '桌面客户端本地 RPC',
}

const MANAGE_ROUTE_DOC_SLUG_MAP: Record<string, string> = {
  'manage-index': 'getting-started/quick-start',
  'manage-userPageBuilder': 'page/user-page-builder',
  'manage-schedule': 'page/schedule-songlist-qa',
  'manage-songList': 'page/schedule-songlist-qa',
  'manage-questionBox': 'page/schedule-songlist-qa',
  'manage-videoCollect': 'page/schedule-songlist-qa',
  'manage-videoCollect-Detail': 'page/schedule-songlist-qa',
  'manage-forum': 'page/schedule-songlist-qa',
  'manage-point': 'ops/point-mall',
  'manage-analyze': 'ops/analytics-and-tools',
  'manage-live': 'ops/analytics-and-tools',
  'manage-liveDetail': 'ops/analytics-and-tools',
  'manage-history': 'ops/analytics-and-tools',
  'manage-fans': 'ops/analytics-and-tools',
  'manage-event': 'ops/analytics-and-tools',
  'manage-tools-dashboard': 'ops/analytics-and-tools',
  'manage-danmuji': 'obs/danmuji',
  'manage-obsStore': 'obs/widgets-overview',
  'manage-obsSceneEditor': 'obs/scene-editor',
  'manage-pngtuber': 'obs/pngtuber-and-voice',
  'manage-musicRequest': 'live/music-and-request',
  'manage-liveRequest': 'live/music-and-request',
  'manage-liveQueue': 'live/queue-vote-lottery',
  'manage-danmakuVote': 'live/queue-vote-lottery',
  'manage-lottery': 'live/queue-vote-lottery',
  'manage-liveLottery': 'live/queue-vote-lottery',
  'manage-speech': 'live/speech-tts',
  'manage-apiKeys': 'dev/api-and-keys',
  'live-dashboard': 'live/live-dashboard',
  'bili-user-points': 'page/viewer-guide',
  'bili-user-grants': 'page/viewer-guide',
  'bili-user-orders': 'page/viewer-guide',
  'bili-user-history': 'page/viewer-guide',
  'bili-user-qa': 'page/viewer-guide',
  'bili-user-video-collect': 'page/viewer-guide',
  'bili-user-requests': 'page/viewer-guide',
  'bili-user-forum': 'page/viewer-guide',
  'bili-user-fan-card': 'page/viewer-guide',
  'bili-user-settings': 'page/viewer-guide',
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
