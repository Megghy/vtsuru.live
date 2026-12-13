import { FunctionTypes, type ResponseAccountInfo } from '@/api/generated/model'

export type PublicLinkAccountLike = Pick<ResponseAccountInfo, 'name'> & {
  id?: number
  pageAlias?: string | null
  settings?: ResponseAccountInfo['settings']
}

export interface AccountPublicLinkItem {
  key: string
  label: string
  path: string
  url: string
  functionType?: FunctionTypes
  enabled: boolean
  manageRouteName: string
}

/**
 * 统一解析主播公开展示页路由 ID（优先短链别名 pageAlias，其次用户名 name）。
 */
export function resolveAccountPublicRouteId(account?: PublicLinkAccountLike | null): string {
  if (!account) return ''
  return account.pageAlias?.trim() || account.name || ''
}

/**
 * 构建主播公开页站内路径，如 `/@alias` 或 `/@alias/song-list`。
 */
export function buildUserPublicPath(account?: PublicLinkAccountLike | null, subPath = ''): string {
  const routeId = resolveAccountPublicRouteId(account)
  if (!routeId) return ''
  const encodedId = encodeURIComponent(routeId)
  const cleanSub = subPath.replace(/^\/+/, '')
  return cleanSub ? `/@${encodedId}/${cleanSub}` : `/@${encodedId}`
}

/**
 * 构建带当前 origin 的完整公开页 URL（用于复制与外部分享）。
 */
export function buildUserPublicUrl(account?: PublicLinkAccountLike | null, subPath = '', origin?: string): string {
  const path = buildUserPublicPath(account, subPath)
  if (!path) return ''
  const baseOrigin = origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  return baseOrigin ? `${baseOrigin}${path}` : path
}

/**
 * 构建所有常用公开页链接清单，供控制台聚合分享与各模块复用。
 */
export function getAccountPublicLinkItems(account?: PublicLinkAccountLike | null, origin?: string): AccountPublicLinkItem[] {
  const routeId = resolveAccountPublicRouteId(account)
  if (!routeId) return []

  const enabledSet = new Set(account?.settings?.enableFunctions ?? [])
  const make = (
    key: string,
    label: string,
    subPath: string,
    manageRouteName: string,
    functionType?: FunctionTypes,
  ): AccountPublicLinkItem => ({
    key,
    label,
    path: buildUserPublicPath(account, subPath),
    url: buildUserPublicUrl(account, subPath, origin),
    functionType,
    enabled: functionType == null ? true : enabledSet.has(functionType),
    manageRouteName,
  })

  return [
    make('home', '个人主页', '', 'manage-userPageBuilder'),
    make('song-list', '公开歌单', 'song-list', 'manage-songList', FunctionTypes.SongList),
    make('schedule', '直播日程', 'schedule', 'manage-schedule', FunctionTypes.Schedule),
    make('question-box', '提问箱', 'question-box', 'manage-questionBox', FunctionTypes.QuestionBox),
    make('goods', '积分商城', 'goods', 'manage-point', FunctionTypes.Point),
    make('queue', '弹幕排队', 'queue', 'manage-liveQueue', FunctionTypes.Queue),
    make('video-collect', '视频征集', 'video-collect', 'manage-videoCollect', FunctionTypes.VideoCollect),
    make('check-in', '签到排行', 'check-in', 'manage-point', FunctionTypes.CheckInRanking),
    make('fan-card', '粉丝名片填写', '?fan-card=1', 'manage-fans'),
  ]
}

/**
 * 按模块真实生效范围返回功能开关说明文案，避免误把整套业务开关描述成“仅影响个人主页”。
 */
export const FUNCTION_TOGGLE_TOOLTIPS: Record<FunctionTypes, string> = {
  [FunctionTypes.SongList]: '控制公开歌单页是否对外开放并显示在个人主页导航中',
  [FunctionTypes.QuestionBox]: '控制提问箱公开页面是否开放投稿并显示在个人主页导航中',
  [FunctionTypes.Schedule]: '控制直播日程公开页是否对外开放并显示在个人主页导航中',
  [FunctionTypes.SongRequest]: '控制整套弹幕点播与网页点歌功能是否启用',
  [FunctionTypes.Queue]: '控制弹幕排队功能与公开排队页是否启用',
  [FunctionTypes.Point]: '控制积分与礼物兑换商城功能是否对外开放',
  [FunctionTypes.VideoCollect]: '控制视频征集公开汇总页与入口是否对外开放',
  [FunctionTypes.CheckInRanking]: '控制公开签到排行榜页是否对外开放并显示在个人主页导航中',
}

export function getFunctionToggleTooltip(functionType: FunctionTypes): string {
  return FUNCTION_TOGGLE_TOOLTIPS[functionType] ?? '控制该功能是否启用'
}
