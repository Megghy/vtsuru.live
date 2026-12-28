import { resolveFontFamilyCss } from '@/shared/fonts/googleFonts'
import { defaultDanmujiCss } from '@/shared/config/defaultDanmujiCss'

export type DanmujiRenderMode = 'youtube' | 'semantic' | 'laplace'
export type DanmujiPreset =
  | 'classic'
  | 'bubble'
  | 'minimal'
  | 'bare-stroke'
  | 'bare-soft'
  | 'glass-dark'
  | 'glass-light'

export interface DanmujiStyle {
  renderMode: DanmujiRenderMode
  preset: DanmujiPreset
  opacity: number
  fontSize: number
  fontFamily: string
  reverse: boolean
  autoHide: number
  pinned: boolean
  pinnedMinPrice: number
  showAvatar: boolean
  showTimestamp: boolean
  showMedal: boolean
  showGuardIcon: boolean
  strokeWidth: number
  strokeColor: string
  textColor: string
  accentColor: string
  lineGap: number
  cardRadius: number
  /** 外部 BLC / 弹幕样式 CSS 链接（支持直接贴 URL 或 @import url(...)） */
  remoteCssUrl: string
  customCss: string
}

export const defaultDanmujiStyle: DanmujiStyle = {
  renderMode: 'youtube',
  preset: 'classic',
  opacity: 1,
  fontSize: 18,
  fontFamily: '',
  reverse: true,
  autoHide: 0,
  pinned: false,
  pinnedMinPrice: 30,
  showAvatar: true,
  showTimestamp: false,
  showMedal: true,
  showGuardIcon: true,
  strokeWidth: 2,
  strokeColor: '#000000',
  textColor: '',
  accentColor: '',
  lineGap: 6,
  cardRadius: 12,
  remoteCssUrl: '',
  customCss: '',
}

const VALID_RENDER_MODES = new Set<DanmujiRenderMode>(['youtube', 'semantic', 'laplace'])
const VALID_PRESETS = new Set<DanmujiPreset>([
  'classic',
  'bubble',
  'minimal',
  'bare-stroke',
  'bare-soft',
  'glass-dark',
  'glass-light',
])

export function extractRemoteCssUrl(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  let text = raw.trim()
  if (!text) return ''
  const importMatch = text.match(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)['"]?\s*\)?/i)
  if (importMatch?.[1]) {
    text = importMatch[1].trim()
  }
  if (!/^https?:\/\/[^\s"'<>()]+$/i.test(text)) return ''
  return text.slice(0, 1024)
}

function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) return trimmed
  if (/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) return `#${trimmed}`
  return fallback
}

/** 配置文件与 URL 都是外部输入，在进入渲染器前统一校验。 */
export function normalizeDanmujiStyle(input: unknown): DanmujiStyle {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const style = { ...defaultDanmujiStyle }
  if (typeof raw.renderMode === 'string' && VALID_RENDER_MODES.has(raw.renderMode as DanmujiRenderMode)) {
    style.renderMode = raw.renderMode as DanmujiRenderMode
  }
  if (typeof raw.preset === 'string' && VALID_PRESETS.has(raw.preset as DanmujiPreset)) {
    style.preset = raw.preset as DanmujiPreset
  }
  for (const key of ['reverse', 'pinned', 'showAvatar', 'showTimestamp', 'showMedal', 'showGuardIcon'] as const) {
    if (typeof raw[key] === 'boolean') style[key] = raw[key]
  }
  for (const [key, min, max] of [
    ['opacity', 0, 1],
    ['fontSize', 10, 72],
    ['autoHide', 0, 3600],
    ['pinnedMinPrice', 0, 100000],
    ['strokeWidth', 0, 4],
    ['lineGap', 0, 24],
    ['cardRadius', 0, 32],
  ] as const) {
    const value = raw[key]
    if (typeof value === 'number' && Number.isFinite(value)) style[key] = Math.min(max, Math.max(min, value))
  }
  if (typeof raw.fontFamily === 'string') style.fontFamily = raw.fontFamily.trim().slice(0, 120)
  style.strokeColor = normalizeHexColor(raw.strokeColor, defaultDanmujiStyle.strokeColor)
  style.textColor = normalizeHexColor(raw.textColor, defaultDanmujiStyle.textColor)
  style.accentColor = normalizeHexColor(raw.accentColor, defaultDanmujiStyle.accentColor)
  style.remoteCssUrl = extractRemoteCssUrl(raw.remoteCssUrl)
  if (typeof raw.customCss === 'string') style.customCss = raw.customCss
  return style
}

export function buildDanmujiStrokeShadow(width: number, color: string): string {
  if (width <= 0) return 'none'
  const px = Math.min(4, Math.max(0.5, width))
  const diag = Math.max(0.5, Number((px * 0.72).toFixed(2)))
  return [
    `${px}px 0 0 ${color}`,
    `-${px}px 0 0 ${color}`,
    `0 ${px}px 0 ${color}`,
    `0 -${px}px 0 ${color}`,
    `${diag}px ${diag}px 0 ${color}`,
    `-${diag}px ${diag}px 0 ${color}`,
    `${diag}px -${diag}px 0 ${color}`,
    `-${diag}px -${diag}px 0 ${color}`,
    `0 2px 6px rgba(0, 0, 0, 0.55)`,
  ].join(', ')
}

const youtubePresets: Record<DanmujiPreset, string> = {
  classic: '',
  bubble: `yt-live-chat-text-message-renderer { background: #18212ee6 !important; border: 1px solid #ffffff26; border-radius: 12px; margin: 6px 4px; padding: 10px 12px !important; }`,
  minimal: `yt-live-chat-text-message-renderer #author-photo { display: none !important; }
yt-live-chat-text-message-renderer { padding: 3px 4px !important; }
yt-live-chat-text-message-renderer #author-name { color: #b8c5d6 !important; }`,
  'bare-stroke': `yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer #card, yt-live-chat-membership-item-renderer #card { background: transparent !important; border: none !important; box-shadow: none !important; padding: 3px 4px !important; }
yt-live-chat-paid-message-renderer #header { background: transparent !important; padding: 0 !important; }
yt-live-chat-paid-message-renderer #content { background: transparent !important; padding: 2px 0 0 !important; }`,
  'bare-soft': `yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer #card { background: transparent !important; border: none !important; box-shadow: none !important; }
yt-live-chat-renderer * { text-shadow: 0 2px 8px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.65) !important; }`,
  'glass-dark': `yt-live-chat-text-message-renderer { background: rgba(15, 23, 42, 0.72) !important; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; margin: 4px 2px; padding: 8px 12px !important; }`,
  'glass-light': `yt-live-chat-text-message-renderer { background: rgba(255, 255, 255, 0.85) !important; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(15,23,42,0.1); border-radius: 12px; margin: 4px 2px; padding: 8px 12px !important; }
yt-live-chat-text-message-renderer *, yt-live-chat-text-message-renderer #message, yt-live-chat-text-message-renderer #author-name { color: #0f172a !important; text-shadow: none !important; }`,
}

function buildYoutubeCss(style: DanmujiStyle, fontCss: string | undefined): string {
  const fontRule = fontCss
    ? `yt-live-chat-renderer,
yt-live-chat-renderer *,
yt-live-chat-renderer #author-name,
yt-live-chat-renderer #message,
yt-live-chat-renderer #content,
yt-live-chat-renderer #purchase-amount { font-family: ${fontCss} !important; }\n`
    : ''
  const avatarRule = style.showAvatar
    ? ''
    : `yt-live-chat-text-message-renderer #author-photo { display: none !important; }\n`
  const timestampRule = style.showTimestamp
    ? `yt-live-chat-text-message-renderer #timestamp { display: inline !important; margin-right: 6px; }\n`
    : ''
  const textColorRule = style.textColor
    ? `yt-live-chat-text-message-renderer #message { color: ${style.textColor} !important; }\n`
    : ''
  const strokeShadow = style.preset === 'bare-soft' ? '' : buildDanmujiStrokeShadow(style.strokeWidth, style.strokeColor)
  const strokeRule = strokeShadow && style.preset !== 'glass-light'
    ? `yt-live-chat-renderer * { text-shadow: ${strokeShadow} !important; }\n`
    : ''

  const remoteImport = style.remoteCssUrl ? `@import url("${style.remoteCssUrl}");\n` : ''

  return `${remoteImport}${defaultDanmujiCss}
${youtubePresets[style.preset]}
yt-live-chat-renderer { opacity: ${style.opacity}; --danmuji-font-size: ${style.fontSize}px; }
yt-live-chat-renderer #message, yt-live-chat-renderer #message *,
yt-live-chat-renderer #author-name, yt-live-chat-renderer #author-name *,
yt-live-chat-renderer #content, yt-live-chat-renderer #content *,
yt-live-chat-renderer #purchase-amount { font-size: var(--danmuji-font-size) !important; line-height: 1.4 !important; }
${fontRule}${avatarRule}${timestampRule}${textColorRule}${strokeRule}yt-live-chat-ticker-renderer { display: ${style.pinned ? 'block' : 'none'} !important; }
${style.customCss}`
}

function buildSemanticCss(style: DanmujiStyle, fontCss: string | undefined): string {
  const isBare = style.preset === 'bare-stroke' || style.preset === 'bare-soft'
  const isLight = style.preset === 'glass-light'
  const textShadow =
    style.preset === 'bare-soft'
      ? '0 2px 8px rgba(0, 0, 0, 0.85), 0 0 2px rgba(0, 0, 0, 0.65)'
      : isLight && style.strokeWidth <= 2
        ? 'none'
        : buildDanmujiStrokeShadow(style.strokeWidth, style.strokeColor)
  const textColor = style.textColor || (isLight ? '#0f172a' : '#f8fafc')
  const accent = style.accentColor || (isLight ? '#0284c7' : '#38bdf8')
  const cardBg =
    isBare || style.preset === 'minimal'
      ? 'transparent'
      : style.preset === 'glass-dark'
        ? 'rgba(15, 23, 42, 0.72)'
        : style.preset === 'glass-light'
          ? 'rgba(255, 255, 255, 0.88)'
          : style.preset === 'bubble'
            ? 'rgba(24, 33, 46, 0.90)'
            : 'rgba(15, 23, 42, 0.48)'
  const cardBorder =
    isBare || style.preset === 'minimal'
      ? 'none'
      : isLight
        ? '1px solid rgba(15, 23, 42, 0.10)'
        : '1px solid rgba(255, 255, 255, 0.14)'
  const cardBlur = style.preset === 'glass-dark' || style.preset === 'glass-light' ? 'blur(14px)' : 'none'
  const itemPadding = isBare || style.preset === 'minimal' ? '2px 4px' : '8px 12px'

  const remoteImport = style.remoteCssUrl ? `@import url("${style.remoteCssUrl}");\n` : ''

  return `${remoteImport}.vtsuru-danmuji-root {
  opacity: ${style.opacity};
  --vd-font-size: ${style.fontSize}px;
  --vd-font-family: ${fontCss || '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif'};
  --vd-text-color: ${textColor};
  --vd-accent: ${accent};
  --vd-gap: ${style.lineGap}px;
  --vd-radius: ${isBare ? 0 : style.cardRadius}px;
  --vd-card-bg: ${cardBg};
  --vd-card-border: ${cardBorder};
  --vd-card-blur: ${cardBlur};
  --vd-item-padding: ${itemPadding};
  --vd-text-shadow: ${textShadow};
  font-family: var(--vd-font-family);
  font-size: var(--vd-font-size);
  color: var(--vd-text-color);
  --danmuji-font-size: ${style.fontSize}px;
}
.vtsuru-danmuji-root .vd-items { gap: var(--vd-gap); }
.vtsuru-danmuji-root .vd-item {
  background: var(--vd-card-bg);
  border: var(--vd-card-border);
  backdrop-filter: var(--vd-card-blur);
  -webkit-backdrop-filter: var(--vd-card-blur);
  border-radius: var(--vd-radius);
  padding: var(--vd-item-padding);
  text-shadow: var(--vd-text-shadow);
}
${style.customCss}`
}

function buildLaplaceCss(style: DanmujiStyle, fontCss: string | undefined): string {
  const isBare = style.preset === 'bare-stroke' || style.preset === 'bare-soft'
  const isLight = style.preset === 'glass-light'
  const textShadow =
    style.preset === 'bare-soft'
      ? '0 2px 8px rgba(0, 0, 0, 0.85), 0 0 2px rgba(0, 0, 0, 0.65)'
      : isLight && style.strokeWidth <= 2
        ? 'none'
        : buildDanmujiStrokeShadow(style.strokeWidth, style.strokeColor)
  const textColor = style.textColor || (isLight ? '#0f172a' : '#f8fafc')
  const bgColor =
    isBare || style.preset === 'minimal'
      ? 'transparent'
      : style.preset === 'glass-light'
        ? 'rgba(255, 255, 255, 0.86)'
        : style.preset === 'glass-dark'
          ? 'rgba(15, 23, 42, 0.72)'
          : style.preset === 'bubble'
            ? 'rgba(24, 33, 46, 0.88)'
            : 'rgba(0, 0, 0, 0.42)'
  const borderRule = isBare || style.preset === 'minimal' ? 'none' : isLight ? '1px solid rgba(15, 23, 42, 0.12)' : '1px solid rgba(255, 255, 255, 0.14)'

  const remoteImport = style.remoteCssUrl ? `@import url("${style.remoteCssUrl}") layer(remote-css);\n` : ''

  return `@layer template, remote-css, custom-css;
${remoteImport}
@layer template {
  .laplace-chat {
    opacity: ${style.opacity};
    --danmuji-font-size: ${style.fontSize}px;
    --event-font-family: ${fontCss || '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif'};
    --event-font-size: ${style.fontSize}px;
    --event-bg-color: ${bgColor};
    --event-text-color: ${textColor};
    --event-username-text-0: ${isLight ? '#475569' : '#cbd5e1'};
    --event-username-text-1: #fb7185;
    --event-username-text-2: #c084fc;
    --event-username-text-3: ${style.accentColor || '#38bdf8'};
    font-family: var(--event-font-family);
    font-size: var(--event-font-size);
    color: var(--event-text-color);
  }
  .laplace-chat .events-list {
    display: flex;
    flex-direction: column;
    gap: ${style.lineGap}px;
  }
  .laplace-chat .event {
    background: var(--event-bg-color);
    border: ${borderRule};
    border-radius: ${isBare ? 0 : style.cardRadius}px;
    padding: ${isBare || style.preset === 'minimal' ? '2px 4px' : '8px 12px'};
    color: var(--event-text-color);
    text-shadow: ${textShadow};
  }
  .laplace-chat .event[data-type="super-chat"] {
    background: ${isBare ? 'transparent' : 'linear-gradient(135deg, rgba(217, 119, 6, 0.88), rgba(180, 83, 9, 0.92))'};
    border: ${isBare ? 'none' : '1px solid rgba(253, 224, 71, 0.35)'};
  }
  .laplace-chat .event[data-type="guard"] {
    background: ${isBare ? 'transparent' : 'linear-gradient(135deg, rgba(14, 116, 144, 0.86), rgba(3, 105, 161, 0.9))'};
    border: ${isBare ? 'none' : '1px solid rgba(125, 211, 252, 0.35)'};
  }
  .laplace-chat .event[data-type="gift"] {
    background: ${isBare ? 'transparent' : 'rgba(30, 41, 59, 0.78)'};
  }
}

${style.customCss}`
}

export function buildDanmujiCss(style: DanmujiStyle): string {
  const fontCss = resolveFontFamilyCss(style.fontFamily)
  if (style.renderMode === 'semantic') {
    return buildSemanticCss(style, fontCss)
  }
  if (style.renderMode === 'laplace') {
    return buildLaplaceCss(style, fontCss)
  }
  return buildYoutubeCss(style, fontCss)
}
