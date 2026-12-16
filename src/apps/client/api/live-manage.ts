import { tauriHttpFetch as tauriFetch } from '../utils/tauriRuntime'
import CryptoJS from 'crypto-js'

import { QueryBiliAPI } from '../data/utils'
import { useBiliAccountManager } from '../store/useBiliAccountManager'
import { useBiliCookie } from '../store/useBiliCookie'
import { normalizeBiliCookie } from '../utils/cookieCloud'

/**
 * 统一获取直播管理（主播主账号）凭证：优先使用多账号池中指定的主账号，兼容回退旧主 Cookie
 */
async function getMainManageCookie(): Promise<string> {
  const accountMgr = useBiliAccountManager()
  const poolMainCookie = accountMgr.mainAccount?.cookie
  if (poolMainCookie) {
    return poolMainCookie
  }
  const fallback = await useBiliCookie().getBiliCookie()
  if (!fallback) {
    throw new Error('未登录或主播管理账号 Cookie 无效')
  }
  return fallback
}

/**
 * 直播姬版本信息
 */
export interface LiveVersionInfo {
  curr_version: string // 直播姬最新版本号
  build: number // 直播姬构建号
  instruction: string // 更新说明（简要）
  file_size: string // 文件大小（字节）
  file_md5: string // 安装包文件MD5
  content: string // HTML格式的更新内容
  download_url: string // 安装包下载链接
  hdiffpatch_switch: number // 增量更新开关
}

/**
 * MD5 哈希实现 - 使用 crypto-js
 */
function md5(str: string): string {
  return CryptoJS.MD5(str).toString()
}

/**
 * APP签名函数 - 用于B站API签名
 * @param params 已包含appkey的参数字典
 * @param appsec app secret密钥
 */
type AppSignParamValue = string | number
type AppSignParams = Record<string, AppSignParamValue>
type SignedParams = AppSignParams & { sign: string }

function appSign(params: AppSignParams, appsec: string): SignedParams {
  // 按 key 排序参数
  const sortedKeys = Object.keys(params).toSorted()
  const sortedParams: AppSignParams = {}
  sortedKeys.forEach((key) => {
    sortedParams[key] = params[key]
  })

  // 序列化参数为 key=value&key=value 格式
  const queryString = sortedKeys.map((key) => `${key}=${String(params[key])}`).join('&')

  // 计算 MD5 签名
  const signString = queryString + appsec
  const sign = md5(signString)

  // 添加签名
  return { ...sortedParams, sign }
}

/**
 * 从 cookie 字符串中提取 CSRF 令牌 (bili_jct)
 */
function extractCsrfFromCookie(cookie: string): string {
  return cookie.match(/bili_jct=([^;]+)/)?.[1] ?? ''
}

/**
 * 从 cookie 字符串中提取用户 ID (DedeUserID)
 */
export function extractUidFromCookie(cookie: string): string {
  return cookie.match(/DedeUserID=([^;]+)/)?.[1] ?? ''
}

/**
 * 获取当前直播管理主账号的 B 站 UID（优先账号池主账号，回退 Cookie 中的 DedeUserID）
 */
export async function getMainManageUid(fallbackUid?: number | string): Promise<string> {
  const accountMgr = useBiliAccountManager()
  if (accountMgr.mainAccount?.mid) {
    return String(accountMgr.mainAccount.mid)
  }
  const cookie = accountMgr.mainAccount?.cookie || (await useBiliCookie().getBiliCookie())
  const cookieUid = cookie ? extractUidFromCookie(cookie) : ''
  if (cookieUid) {
    return cookieUid
  }
  const normalizedFallback = String(fallbackUid ?? '').trim()
  if (/^\d+$/.test(normalizedFallback) && normalizedFallback !== '0') {
    return normalizedFallback
  }
  return ''
}

/**
 * 获取当前时间戳
 */
async function getTimestamp(): Promise<number> {
  try {
    const resp = await QueryBiliAPI('https://api.bilibili.com/x/report/click/now', 'GET', '', false)
    const json = (await resp.json()) as { code: number; data?: { now?: number } }
    if (json.code === 0 && json.data?.now) {
      return json.data.now
    }
  } catch (err) {
    console.error('获取服务器时间戳失败，使用本地时间:', err)
  }
  return Math.floor(Date.now() / 1000)
}

/**
 * 获取直播姬版本号
 */
export async function getLiveVersion(): Promise<LiveVersionInfo | null> {
  try {
    const appkey = 'aae92bc66f3edfab'
    const appsec = 'af125a0d5279fd576c1b4418a3e8276d'

    const ts = await getTimestamp()

    // 准备参数并签名
    const params = appSign(
      {
        appkey,
        system_version: 2,
        ts,
      },
      appsec,
    )

    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      query.append(key, String(value))
    })

    const resp = await QueryBiliAPI(
      `https://api.live.bilibili.com/xlive/app-blink/v1/liveVersionInfo/getHomePageLiveVersion?${query.toString()}`,
      'GET',
      '',
      false,
    )
    const json = (await resp.json()) as { code: number; data?: LiveVersionInfo }

    if (json.code === 0 && json.data) {
      return json.data
    }

    return null
  } catch (err) {
    console.error('获取直播姬版本失败:', err)
    return null
  }
}

/**
 * 直播间管理API
 */

/**
 * 开始直播
 * @param roomId 直播间ID
 * @param areaV2 直播分区ID（子分区ID）
 * @param platform 直播平台 pc | pc_link | android_link
 * @param version 直播姬版本号（可选）
 * @param build 直播姬构建号（可选）
 */
export interface StartLiveParams {
  roomId: number
  areaV2: number
  platform?: 'pc' | 'pc_link' | 'android_link'
  version?: string
  build?: number
}

export interface StartLiveResponse {
  code: number
  msg: string
  message: string
  data?: {
    change: number
    status: string
    room_type: number
    rtmp: {
      addr: string // RTMP推流地址
      code: string // RTMP推流参数（密钥）
      new_link: string
      provider: string
    }
    protocols: Array<{
      protocol: string
      addr: string
      code: string
      new_link: string
      provider: string
    }>
    try_time: string
    live_key: string
    sub_session_key: string
    notice: any
    qr?: string // 人脸认证二维码
    need_face_auth: boolean
    service_source: string
    rtmp_backup: any
    up_stream_extra: {
      isp: string
    }
  }
}

// 开播错误码
export enum StartLiveErrorCode {
  SUCCESS = 0,
  NEED_FACE_AUTH = 60024, // 目标分区需要人脸认证
  FACE_AUTH_RISK = 60043, // 触发开播人脸认证风控
}

const FACE_AUTH_ERROR_CODES = new Set<number>([
  StartLiveErrorCode.NEED_FACE_AUTH,
  StartLiveErrorCode.FACE_AUTH_RISK,
])

const FACE_AUTH_MESSAGE_RE = /人脸|刷脸|扫脸/
const FACE_AUTH_QR_RE = /face[-_]?auth/i
const IMAGE_URL_EXT_RE = /\.(?:png|jpe?g|webp|gif|svg|bmp)$/i

export interface FaceAuthChallenge {
  required: boolean
  /** 二维码内容（认证页 URL 或图片源） */
  qrContent: string
  /** 为 true 时直接作为 <img> src 展示；否则按 URL/文本使用 QrcodeVue 渲染二维码 */
  isImageSrc: boolean
  /** 可直接在系统浏览器打开的认证链接 */
  externalUrl: string | null
  /** 是否因接口未返回 data.qr 而回退到 B 站官方人脸认证中转页 */
  isFallbackUrl: boolean
  /** B 站返回的错误提示文案 */
  reason: string
}

function isImageSource(value: string): boolean {
  if (/^data:image\//i.test(value)) {
    return true
  }
  try {
    const parsed = new URL(value)
    return IMAGE_URL_EXT_RE.test(parsed.pathname)
  } catch {
    return false
  }
}

export function buildBiliFaceAuthUrl(uid: number | string): string {
  const normalizedUid = String(uid ?? '').trim()
  if (!/^\d+$/.test(normalizedUid) || normalizedUid === '0') {
    return ''
  }
  return `https://www.bilibili.com/blackboard/live/face-auth-middle.html?source_event=400&mid=${normalizedUid}`
}

/**
 * 统一判定 startLive 响应是否触发了 B 站人脸认证风控，并解析可展示的二维码内容。
 * B 站返回 60024 / 60043 或 need_face_auth=true 时，data.qr 通常是需要转成二维码的网页链接，
 * 部分风控场景下 data.qr 也可能为空，此时按官方中转页规则结合主播 UID 兜底拼接。
 */
export function resolveStartLiveFaceAuth(
  response: StartLiveResponse,
  uid?: number | string,
): FaceAuthChallenge | null {
  const rawMessage = (response.message || response.msg || '').trim()
  const rawQr = response.data?.qr?.trim() || ''
  const needFaceAuth = Boolean(response.data?.need_face_auth)
  const hasRtmp = Boolean(response.data?.rtmp?.addr)

  // 已正常开播拿到推流地址时不误判为人脸拦截
  if (response.code === StartLiveErrorCode.SUCCESS && hasRtmp) {
    return null
  }

  const isFaceAuth =
    FACE_AUTH_ERROR_CODES.has(response.code) ||
    needFaceAuth ||
    FACE_AUTH_QR_RE.test(rawQr) ||
    FACE_AUTH_MESSAGE_RE.test(rawMessage)

  if (!isFaceAuth) {
    return null
  }

  if (rawQr) {
    const imageSrc = isImageSource(rawQr)
    const externalUrl = !imageSrc && /^https?:\/\//i.test(rawQr) ? rawQr : null
    return {
      required: true,
      qrContent: rawQr,
      isImageSrc: imageSrc,
      externalUrl,
      isFallbackUrl: false,
      reason: rawMessage || '目标分区需要人脸认证',
    }
  }

  const fallbackUrl = buildBiliFaceAuthUrl(uid ?? '')
  return {
    required: true,
    qrContent: fallbackUrl,
    isImageSrc: false,
    externalUrl: fallbackUrl || null,
    isFallbackUrl: Boolean(fallbackUrl),
    reason: rawMessage || '当前开播需要进行人脸认证',
  }
}

/**
 * 开始直播
 */
export async function startLive(params: StartLiveParams): Promise<StartLiveResponse> {
  const cookie = await getMainManageCookie()

  // 从cookie中提取bili_jct作为csrf
  const csrf = extractCsrfFromCookie(cookie)

  if (!csrf) {
    throw new Error('无法获取CSRF令牌')
  }

  // 准备参数
  const appkey = 'aae92bc66f3edfab'
  const appsec = 'af125a0d5279fd576c1b4418a3e8276d'

  // 获取时间戳
  const ts = await getTimestamp()

  const requestParams: AppSignParams = {
    access_key: '', // 留空
    appkey,
    platform: params.platform || 'pc_link',
    room_id: params.roomId,
    area_v2: params.areaV2,
    build: params.build?.toString() || '9432',
    backup_stream: 0,
    csrf,
    csrf_token: csrf,
    ts: ts.toString(),
  }

  if (params.version) {
    requestParams.version = params.version
  }

  // 对参数按字典序排序并签名
  const signedParams = appSign(requestParams, appsec)

  // 将参数作为URL查询字符串，而不是POST body
  const query = new URLSearchParams()
  Object.entries(signedParams).forEach(([key, value]) => {
    query.append(key, String(value))
  })

  const resp = await QueryBiliAPI(
    `https://api.live.bilibili.com/room/v1/Room/startLive?${query.toString()}`,
    'POST',
    cookie,
    true,
  )

  const json = await resp.json()
  return json as StartLiveResponse
}

/**
 * 关闭直播
 */
export interface StopLiveParams {
  roomId: number
  platform?: 'pc' | 'pc_link' | 'android_link'
}

export interface StopLiveResponse {
  code: number
  msg: string
  message: string
  data?: {
    change: number
    status: string
  }
}

/**
 * 关闭直播
 */
export async function stopLive(params: StopLiveParams): Promise<StopLiveResponse> {
  const cookie = await getMainManageCookie()

  const csrf = extractCsrfFromCookie(cookie)

  if (!csrf) {
    throw new Error('无法获取CSRF令牌')
  }

  const formData = new URLSearchParams()
  formData.append('platform', params.platform || 'pc_link')
  formData.append('room_id', params.roomId.toString())
  formData.append('csrf', csrf)

  const resp = await QueryBiliAPI('https://api.live.bilibili.com/room/v1/Room/stopLive', 'POST', cookie, true, formData)

  const json = await resp.json()
  return json as StopLiveResponse
}

/**
 * 更新直播间信息
 */
export interface UpdateRoomParams {
  roomId: number
  title?: string
  areaId?: number
  addTag?: string
  delTag?: string
}

export interface UpdateRoomResponse {
  code: number
  msg: string
  message: string
  data?: {
    sub_session_key: string
    audit_info: {
      audit_title_reason: string
      audit_title_status: number
      audit_title?: string
      update_title: string
    }
  }
}

/**
 * 更新直播间信息
 */
export async function updateRoom(params: UpdateRoomParams): Promise<UpdateRoomResponse> {
  const cookie = await getMainManageCookie()

  const csrf = extractCsrfFromCookie(cookie)

  if (!csrf) {
    throw new Error('无法获取CSRF令牌')
  }

  const formData = new URLSearchParams()
  formData.append('room_id', params.roomId.toString())
  formData.append('csrf', csrf)
  formData.append('csrf_token', csrf)

  if (params.title !== undefined) {
    formData.append('title', params.title)
  }
  if (params.areaId !== undefined) {
    formData.append('area_id', params.areaId.toString())
  }
  if (params.addTag !== undefined) {
    formData.append('add_tag', params.addTag)
  }
  if (params.delTag !== undefined) {
    formData.append('del_tag', params.delTag)
  }

  const resp = await QueryBiliAPI('https://api.live.bilibili.com/room/v1/Room/update', 'POST', cookie, true, formData)

  const json = await resp.json()
  return json as UpdateRoomResponse
}

/**
 * 获取直播分区列表
 */
export interface LiveArea {
  id: number
  name: string
  parent_id: number
  parent_name: string
}

export async function getLiveAreas(): Promise<LiveArea[]> {
  const resp = await QueryBiliAPI('https://api.live.bilibili.com/room/v1/Area/getList', 'GET', '', false)
  const json = await resp.json()

  if (json.code === 0 && json.data) {
    const areas: LiveArea[] = []
    for (const parent of json.data) {
      for (const child of parent.list) {
        areas.push({
          id: child.id,
          name: child.name,
          parent_id: parent.id,
          parent_name: parent.name,
        })
      }
    }
    return areas
  }

  throw new Error('获取直播分区失败')
}

export interface UpdateRoomNewsParams {
  roomId: number
  content: string
}

export interface UpdateRoomNewsResponse {
  code: number
  message: string
  data: any
  ttl?: number
}

export async function updateRoomNews(params: UpdateRoomNewsParams): Promise<UpdateRoomNewsResponse> {
  const cookie = await getMainManageCookie()

  const csrf = extractCsrfFromCookie(cookie)
  const uid = extractUidFromCookie(cookie)

  if (!csrf || !uid) {
    throw new Error('无法获取CSRF令牌或用户ID')
  }

  const formData = new URLSearchParams()
  formData.append('room_id', params.roomId.toString())
  formData.append('uid', uid)
  formData.append('content', params.content ?? '')
  formData.append('csrf', csrf)
  formData.append('csrf_token', csrf)

  const resp = await QueryBiliAPI(
    'https://api.live.bilibili.com/xlive/app-blink/v1/index/updateRoomNews',
    'POST',
    cookie,
    true,
    formData,
  )

  const json = await resp.json()
  return json as UpdateRoomNewsResponse
}

export interface UploadCoverResult {
  location: string
  etag?: string
  image_url?: string
}

export interface UploadCoverResponse {
  code: number
  message: string
  data?: UploadCoverResult
}

export async function uploadCover(file: File): Promise<UploadCoverResponse> {
  const cookie = await getMainManageCookie()

  const csrf = extractCsrfFromCookie(cookie)

  if (!csrf) {
    throw new Error('无法获取CSRF令牌')
  }

  const apiUrl = 'https://api.bilibili.com/x/upload/web/image'
  const boundary = '----WebKitFormBoundary' + Math.random().toString(16).slice(2)

  const encoder = new TextEncoder()

  const parts: string[] = []
  parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="bucket"\r\n\r\nlive\r\n`)
  parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="dir"\r\n\r\nnew_room_cover\r\n`)
  parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="csrf"\r\n\r\n${csrf}\r\n`)
  parts.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name || 'blob'}"\r\nContent-Type: ${file.type || 'image/jpeg'}\r\n\r\n`,
  )

  const headBytes = encoder.encode(parts.join(''))
  const fileBytes = new Uint8Array(await file.arrayBuffer())
  const tailBytes = encoder.encode(`\r\n--${boundary}--\r\n`)

  const body = new Uint8Array(headBytes.length + fileBytes.length + tailBytes.length)
  body.set(headBytes, 0)
  body.set(fileBytes, headBytes.length)
  body.set(tailBytes, headBytes.length + fileBytes.length)

  const headers: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Origin: 'https://www.bilibili.com',
    Referer: 'https://live.bilibili.com/',
    Cookie: normalizeBiliCookie(cookie),
    'Content-Type': `multipart/form-data; boundary=${boundary}`,
  }

  const resp = await tauriFetch(apiUrl, {
    method: 'POST',
    headers,
    body,
  })

  if (!resp.ok) {
    throw new Error(`上传封面失败: HTTP ${resp.status} ${resp.statusText}`)
  }

  const json = await resp.json()
  return json as UploadCoverResponse
}

export interface UpdateCoverResponse {
  code: number
  message: string
  data?: any
}

export async function updateCover(coverUrl: string): Promise<UpdateCoverResponse> {
  const cookie = await getMainManageCookie()

  const csrf = extractCsrfFromCookie(cookie)

  if (!csrf) {
    throw new Error('无法获取CSRF令牌')
  }

  const formData = new URLSearchParams()
  formData.append('platform', 'web')
  formData.append('mobi_app', 'web')
  formData.append('build', '1')
  formData.append('cover', coverUrl)
  formData.append('coverVertical', '')
  formData.append('liveDirectionType', '1')
  formData.append('csrf', csrf)
  formData.append('csrf_token', csrf)

  const resp = await QueryBiliAPI(
    'https://api.live.bilibili.com/xlive/app-blink/v1/preLive/UpdatePreLiveInfo',
    'POST',
    cookie,
    true,
    formData,
  )

  const json = await resp.json()
  return json as UpdateCoverResponse
}
