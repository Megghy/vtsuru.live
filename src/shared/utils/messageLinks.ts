import { buildBiliVideoUrl, normalizeVideoStartTime } from '@/shared/utils/videoCollect'

export type ExtractedLinkKind =
  | 'bili-video'
  | 'bili-short'
  | 'bili-space'
  | 'bili-live'
  | 'bili-dynamic'
  | 'external'

export interface ExtractedLink {
  /** 去重与缓存用唯一键 */
  key: string
  kind: ExtractedLinkKind
  /** 原始命中文本 */
  raw: string
  /** 可直接外跳的安全 https/http 地址 */
  href: string
  /** 展示用主标签（如 BV 号、域名、B站空间 · UID xxx） */
  label: string
  /** 展示用副信息（如路径摘要或域名） */
  host: string
  /** 规范前缀大写、编码主体保原样的 B 站 BV 号 */
  bvid?: string
  /** B 站视频 AV 号（纯数字） */
  aid?: number
  /** 分 P（默认 1） */
  page?: number
  /** 空降秒数 */
  startTime?: number
  /** 是否需要调用后端接口还原 BV / 视频信息才能站内播放 */
  needsResolve?: boolean
  /** 传给后端 /api/bili/resolve-video 的原始入参 */
  resolveInput?: string
}

export type MessageSegment =
  | { type: 'text'; text: string }
  | { type: 'link'; text: string; link: ExtractedLink }

const MAX_EXTRACTED_LINKS = 12

const BILI_VIDEO_HOSTS = new Set(['www.bilibili.com', 'bilibili.com', 'm.bilibili.com'])
const BILI_SHORT_HOSTS = new Set(['b23.tv', 'www.b23.tv', 'bili2233.cn'])
const BILI_SPACE_HOSTS = new Set(['space.bilibili.com'])
const BILI_LIVE_HOSTS = new Set(['live.bilibili.com'])
const BILI_DYNAMIC_HOSTS = new Set(['t.bilibili.com'])
const BILI_ASCII_PATH_HOSTS = new Set([
  ...BILI_VIDEO_HOSTS,
  ...BILI_SHORT_HOSTS,
  ...BILI_SPACE_HOSTS,
  ...BILI_LIVE_HOSTS,
  ...BILI_DYNAMIC_HOSTS,
])

// 统一单次扫描：
// 1) http(s) URL（保留中文路径，后续针对主机/B站纯 ASCII 路径截断紧贴的中文正文）
// 2) 无协议的 b23.tv / bili2233.cn 短链
// 3) 独立 BV 号（10 位 Base58）与 4 位以上裸 av 号（避开 AV1/AV2 视频编码名词）
const TOKEN_REGEX =
  /(https?:\/\/[^\s<>"'`\u3000-\u303F\uFF00-\uFFEF]+)|((?<![0-9A-Za-z./:@])(?:b23\.tv|bili2233\.cn)\/[0-9A-Za-z_-]+)|((?<![0-9A-Za-z])(?:BV[0-9A-Za-z]{10}|av\d{4,})(?![0-9A-Za-z]))/gi

const TRAILING_PUNCT_RE = /[.,;:!?~'"]+$/
const CJK_RE = /[\u4E00-\u9FFF]/
const HMS_DURATION_RE = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i

/** 仅规范化 BV 前缀大小写，严格保留后 10 位 Base58 编码的大小写 */
export function normalizeBvid(raw: string): string {
  const trimmed = raw.trim()
  if (/^bv[0-9A-Za-z]{10}$/i.test(trimmed)) {
    return `BV${trimmed.slice(2)}`
  }
  return trimmed
}

function trimUrlTrailingPunctuation(rawUrl: string): string {
  let url = rawUrl

  // 若主机名中直接紧贴中文正文（如 https://example.com太强了），在首个中文处截断
  const schemeEnd = url.indexOf('://')
  if (schemeEnd >= 0) {
    const afterScheme = url.slice(schemeEnd + 3)
    const slashIdx = afterScheme.search(/[/?#]/)
    const authority = slashIdx >= 0 ? afterScheme.slice(0, slashIdx) : afterScheme
    const cjkInHost = authority.search(CJK_RE)
    if (cjkInHost >= 0) {
      url = url.slice(0, schemeEnd + 3 + cjkInHost)
    } else {
      const host = authority.split(':')[0].toLowerCase()
      // B 站标准路径/短链均为 ASCII，在首个中文处截断，避免吞掉紧随链接后的中文评语
      if (BILI_ASCII_PATH_HOSTS.has(host)) {
        const cjkIdx = url.search(CJK_RE)
        if (cjkIdx >= 0) {
          url = url.slice(0, cjkIdx)
        }
      }
    }
  }

  while (url.length > 0) {
    if (TRAILING_PUNCT_RE.test(url)) {
      url = url.replace(TRAILING_PUNCT_RE, '')
      continue
    }
    const last = url[url.length - 1]
    if (last === ')' || last === ']' || last === '}') {
      const open = last === ')' ? '(' : last === ']' ? '[' : '{'
      let opens = 0
      let closes = 0
      for (const ch of url) {
        if (ch === open) opens += 1
        else if (ch === last) closes += 1
      }
      if (closes > opens) {
        url = url.slice(0, -1)
        continue
      }
    }
    break
  }
  return url
}

function parsePageParam(raw: string | null): number | undefined {
  if (!raw) return undefined
  const num = Number.parseInt(raw, 10)
  if (!Number.isFinite(num) || num <= 1) return undefined
  return Math.min(999, num)
}

function parseStartTimeParam(raw: string | null): number | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return normalizeVideoStartTime(Number.parseFloat(trimmed))
  }
  const hms = HMS_DURATION_RE.exec(trimmed)
  if (hms && (hms[1] || hms[2] || hms[3])) {
    const hours = hms[1] ? Number.parseInt(hms[1], 10) : 0
    const mins = hms[2] ? Number.parseInt(hms[2], 10) : 0
    const secs = hms[3] ? Number.parseInt(hms[3], 10) : 0
    if (hours > 24 || mins > 1440 || secs > 86400) return undefined
    return normalizeVideoStartTime(hours * 3600 + mins * 60 + secs)
  }
  return undefined
}

function formatExternalPathHint(url: URL): string {
  let path = url.pathname && url.pathname !== '/' ? url.pathname.replace(/\/+$/, '') : ''
  if (!path) return url.host
  try {
    path = decodeURIComponent(path)
  } catch {
    // 保留原编码路径
  }
  const compact = path.length > 26 ? `${path.slice(0, 26)}…` : path
  return `${url.host}${compact}`
}

function parseUrlToken(rawUrl: string, displayRaw = rawUrl): ExtractedLink | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  const host = url.hostname.toLowerCase()
  const safeHref = url.toString()

  if (BILI_SHORT_HOSTS.has(host)) {
    const slug = url.pathname.replace(/^\/+/, '').slice(0, 24)
    return {
      key: `bili-short:${host}/${slug}`,
      kind: 'bili-short',
      raw: displayRaw,
      href: safeHref,
      label: slug ? `${host}/${slug}` : 'B站短链',
      host,
      needsResolve: true,
      resolveInput: safeHref,
    }
  }

  if (BILI_VIDEO_HOSTS.has(host)) {
    // 严格完整路径段匹配，避免 /video/BV1xxxExtra 或 /video/av1234abc 误识别
    const bvidMatch = url.pathname.match(/^\/video\/(BV[0-9A-Za-z]{10})\/?$/i)
    if (bvidMatch) {
      const bvid = normalizeBvid(bvidMatch[1])
      const page = parsePageParam(url.searchParams.get('p'))
      const startTime = parseStartTimeParam(url.searchParams.get('t'))
      return {
        key: `bili-video:${bvid}:p${page ?? 1}:t${startTime ?? 0}`,
        kind: 'bili-video',
        raw: displayRaw,
        href: buildBiliVideoUrl(bvid, page, startTime),
        label: bvid,
        host: 'bilibili.com',
        bvid,
        page,
        startTime,
        needsResolve: false,
        resolveInput: buildBiliVideoUrl(bvid, page, startTime),
      }
    }

    const aidMatch = url.pathname.match(/^\/video\/av(\d+)\/?$/i)
    if (aidMatch) {
      const aid = Number.parseInt(aidMatch[1], 10)
      if (Number.isFinite(aid) && aid > 0) {
        const page = parsePageParam(url.searchParams.get('p'))
        const startTime = parseStartTimeParam(url.searchParams.get('t'))
        return {
          key: `bili-video:av${aid}:p${page ?? 1}:t${startTime ?? 0}`,
          kind: 'bili-video',
          raw: displayRaw,
          href: safeHref,
          label: `av${aid}`,
          host: 'bilibili.com',
          aid,
          page,
          startTime,
          needsResolve: true,
          resolveInput: safeHref,
        }
      }
    }

    if (/^\/opus\/\d+\/?$/i.test(url.pathname)) {
      return {
        key: `bili-dynamic:${url.pathname.replace(/\/+$/, '')}`,
        kind: 'bili-dynamic',
        raw: displayRaw,
        href: safeHref,
        label: 'B站动态',
        host: 'bilibili.com',
      }
    }
  }

  if (BILI_SPACE_HOSTS.has(host)) {
    const uidMatch = url.pathname.match(/^\/(\d+)/)
    const uid = uidMatch?.[1]
    return {
      key: `bili-space:${uid ?? safeHref}`,
      kind: 'bili-space',
      raw: displayRaw,
      href: safeHref,
      label: uid ? `B站空间 · UID ${uid}` : 'B站空间',
      host,
    }
  }

  if (BILI_LIVE_HOSTS.has(host)) {
    const roomMatch = url.pathname.match(/^\/(\d+)/)
    const roomId = roomMatch?.[1]
    return {
      key: `bili-live:${roomId ?? safeHref}`,
      kind: 'bili-live',
      raw: displayRaw,
      href: safeHref,
      label: roomId ? `B站直播间 · ${roomId}` : 'B站直播间',
      host,
    }
  }

  if (BILI_DYNAMIC_HOSTS.has(host)) {
    return {
      key: `bili-dynamic:${url.pathname.replace(/\/+$/, '')}`,
      kind: 'bili-dynamic',
      raw: displayRaw,
      href: safeHref,
      label: 'B站动态',
      host,
    }
  }

  return {
    key: `external:${safeHref}`,
    kind: 'external',
    raw: displayRaw,
    href: safeHref,
    label: formatExternalPathHint(url),
    host,
  }
}

function parseBareBiliToken(token: string): ExtractedLink | null {
  if (/^BV[0-9A-Za-z]{10}$/i.test(token)) {
    const bvid = normalizeBvid(token)
    return {
      key: `bili-video:${bvid}:p1:t0`,
      kind: 'bili-video',
      raw: token,
      href: buildBiliVideoUrl(bvid),
      label: bvid,
      host: 'bilibili.com',
      bvid,
      needsResolve: false,
      resolveInput: bvid,
    }
  }

  const aidMatch = token.match(/^av(\d{4,})$/i)
  if (aidMatch) {
    const aid = Number.parseInt(aidMatch[1], 10)
    if (Number.isFinite(aid) && aid > 0) {
      return {
        key: `bili-video:av${aid}:p1:t0`,
        kind: 'bili-video',
        raw: token,
        href: `https://www.bilibili.com/video/av${aid}`,
        label: `av${aid}`,
        host: 'bilibili.com',
        aid,
        needsResolve: true,
        resolveInput: `av${aid}`,
      }
    }
  }

  return null
}

/**
 * 将纯文本拆分为文本片段与可交互链接片段，同时返回去重后的提取链接清单（最多 12 条）。
 */
export function parseMessageLinks(text?: string | null): {
  segments: MessageSegment[]
  links: ExtractedLink[]
} {
  if (!text) {
    return { segments: [], links: [] }
  }

  const segments: MessageSegment[] = []
  const links: ExtractedLink[] = []
  const seenKeys = new Set<string>()

  let lastIndex = 0
  TOKEN_REGEX.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = TOKEN_REGEX.exec(text)) !== null) {
    const matchIndex = match.index
    const rawUrl = match[1]
    const bareShort = match[2]
    const bareToken = match[3]

    let matchedText = match[0]
    let parsed: ExtractedLink | null = null

    if (rawUrl) {
      const cleaned = trimUrlTrailingPunctuation(rawUrl)
      matchedText = cleaned
      parsed = cleaned ? parseUrlToken(cleaned, cleaned) : null
    } else if (bareShort) {
      parsed = parseUrlToken(`https://${bareShort}`, bareShort)
    } else if (bareToken) {
      parsed = parseBareBiliToken(bareToken)
    }

    if (!parsed) continue

    if (matchIndex > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, matchIndex) })
    }

    segments.push({ type: 'link', text: matchedText, link: parsed })

    if (!seenKeys.has(parsed.key) && links.length < MAX_EXTRACTED_LINKS) {
      seenKeys.add(parsed.key)
      links.push(parsed)
    }

    lastIndex = matchIndex + matchedText.length
    // 若 URL 剥离了尾标点或截断了紧贴中文，将游标回退到实际消费位置，避免漏扫后续内容
    if (TOKEN_REGEX.lastIndex > lastIndex) {
      TOKEN_REGEX.lastIndex = lastIndex
    }
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) })
  }

  return { segments, links }
}

export function extractMessageLinks(text?: string | null): ExtractedLink[] {
  return parseMessageLinks(text).links
}

export function isPreviewableBiliLink(link: ExtractedLink): boolean {
  return link.kind === 'bili-video' || link.kind === 'bili-short'
}
