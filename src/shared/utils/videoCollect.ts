import type { ResponseVideoCollectModel, VideoCollectInfo } from '@/api/generated/model'

/** 秒数 → HH:MM:SS 或 MM:SS（向下取整，防止浮点数和超 1 小时错误） */
export function formatVideoDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/** 规范化空降起始时间（秒）；无效或 <= 0 返回 undefined */
export function normalizeVideoStartTime(seconds?: number | null): number | undefined {
  if (seconds == null) return undefined
  const num = Number(seconds)
  if (!Number.isFinite(num)) return undefined
  const safe = Math.floor(num)
  return safe > 0 && safe <= 86400 ? safe : undefined
}

/**
 * 解析用户手输入的起始时间文本（支持 MM:SS、HH:MM:SS、纯秒数及中文 X分Y秒）。
 * 空字符串返回 0；格式非法或超出 [0, 86400] 返回 null。
 */
export function parseVideoStartTimeInput(raw: string): number | null {
  const trimmed = raw.trim().replaceAll('：', ':')
  if (!trimmed) return 0

  // 纯秒数（允许小数，向下取整）
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Math.floor(Number(trimmed))
    return Number.isFinite(secs) && secs >= 0 && secs <= 86400 ? secs : null
  }

  // MM:SS 或 HH:MM:SS
  if (/^\d+(?::\d{1,2}){1,2}$/.test(trimmed)) {
    const parts = trimmed.split(':').map(Number)
    if (parts.length === 2) {
      const [m, s] = parts
      if (s >= 60) return null
      const total = m * 60 + s
      return total >= 0 && total <= 86400 ? total : null
    }
    const [h, m, s] = parts
    if (m >= 60 || s >= 60) return null
    const total = h * 3600 + m * 60 + s
    return total >= 0 && total <= 86400 ? total : null
  }

  // 中文口语：如 1小时2分3秒 / 1分30秒 / 2分 / 45秒
  const zhMatch = /^(?:(\d+)\s*(?:小时|时))?\s*(?:(\d+)\s*(?:分钟|分))?\s*(?:(\d+)\s*秒?)?$/.exec(trimmed)
  if (zhMatch && (zhMatch[1] || zhMatch[2] || zhMatch[3])) {
    // 排除纯数字被上面捕获之外的纯中文无单位情况：至少出现一个单位字符
    if (/[时分秒]/.test(trimmed)) {
      const h = zhMatch[1] ? Number(zhMatch[1]) : 0
      const m = zhMatch[2] ? Number(zhMatch[2]) : 0
      const s = zhMatch[3] ? Number(zhMatch[3]) : 0
      if ((zhMatch[1] && m >= 60) || ((zhMatch[1] || zhMatch[2]) && s >= 60)) return null
      const total = h * 3600 + m * 60 + s
      return total >= 0 && total <= 86400 ? total : null
    }
  }

  return null
}

/** 提取投稿的视频级默认空降起始时间（以服务端维护的 info.startTime 为单一真源，null/0 表示从头播放） */
export function getEffectiveVideoStartTime(
  info?: Pick<VideoCollectInfo, 'startTime'> | null,
): number | undefined {
  return normalizeVideoStartTime(info?.startTime)
}

/** 秒数规则文案，精确到秒，避免向上取整误导 */
export function formatDurationLimitText(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0))
  if (safe < 60) return `${safe} 秒`
  const minutes = Math.floor(safe / 60)
  const rem = safe % 60
  return rem === 0 ? `${minutes} 分钟` : `${minutes} 分 ${rem} 秒`
}

/** 将秒/毫秒/ISO 字符串/Date 统一转换为毫秒时间戳 */
export function normalizeTimestamp(time: unknown): number {
  if (typeof time === 'number') {
    return time < 1e11 ? time * 1000 : time
  }
  if (typeof time === 'string') {
    const parsed = new Date(time).getTime()
    return Number.isNaN(parsed) ? Date.now() : parsed
  }
  if (time instanceof Date) return time.getTime()
  return Date.now()
}

/** 规范化 B 站封面地址为 https:// */
export function normalizeBiliCoverUrl(url?: string | null): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  return trimmed.replace(/^http:\/\//i, 'https://')
}

/** 构造 B 站视频跳转链接（自动附带分 P 与起始时间参数） */
export function buildBiliVideoUrl(bvid?: string | null, page?: number | null, startTime?: number | null): string {
  const clean = (bvid ?? '').trim()
  if (!clean) return 'https://www.bilibili.com'
  const params = new URLSearchParams()
  if (page && page > 1) params.set('p', String(Math.floor(page)))
  const safeStart = normalizeVideoStartTime(startTime)
  if (safeStart != null) params.set('t', String(safeStart))
  const qs = params.toString()
  return `https://www.bilibili.com/video/${encodeURIComponent(clean)}${qs ? `?${qs}` : ''}`
}

/** 构造 B 站内嵌播放器 URL（仅接受合法 BV 号，防止注入） */
export function buildBiliPlayerUrl(bvid?: string | null, page = 1, startTime?: number | null): string {
  const clean = (bvid ?? '').trim()
  if (!/^BV[0-9A-Za-z]{10}$/i.test(clean)) return ''
  const safePage = Math.max(1, Math.floor(page || 1))
  const safeStart = normalizeVideoStartTime(startTime)
  const startParam = safeStart != null ? `&t=${safeStart}` : ''
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(clean)}&page=${safePage}${startParam}&as_wide=1&high_quality=1&danmaku=0&autoplay=1`
}

/** 客户端快速判断是否为可能的 B 站视频输入（支持 BV、AV、完整链接、b23.tv/bili2233.cn 短链） */
export function isValidBiliVideoInput(raw: string): boolean {
  const text = raw.trim()
  if (!text) return false
  return (
    /BV[0-9A-Za-z]{10}/i.test(text) ||
    /(?:^|[^0-9A-Za-z])av\d+(?:$|[^0-9])/i.test(text) ||
    /https?:\/\/(?:www\.)?(?:b23\.tv|bili2233\.cn)\//i.test(text)
  )
}

export type VideoCollectLifecycleState = 'upcoming' | 'active' | 'full' | 'finished'

export function getVideoCollectLifecycleState(
  table: Pick<ResponseVideoCollectModel, 'isFinish' | 'startAt' | 'endAt' | 'videoCount' | 'maxVideoCount'>,
  nowMs = Date.now(),
): VideoCollectLifecycleState {
  const startMs = normalizeTimestamp(table.startAt)
  const endMs = normalizeTimestamp(table.endAt)
  if (table.isFinish || endMs <= nowMs) return 'finished'
  if (startMs > nowMs) return 'upcoming'
  if (table.videoCount >= table.maxVideoCount) return 'full'
  return 'active'
}

export function getVideoCollectLifecycleLabel(state: VideoCollectLifecycleState): string {
  switch (state) {
    case 'upcoming':
      return '未开始'
    case 'full':
      return '名额已满'
    case 'finished':
      return '已结束'
    default:
      return '进行中'
  }
}
