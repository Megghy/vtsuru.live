/**
 * 对站内 OSS/CDN 图片链接附加宽高/质量变换后缀；对 data:/blob:/外链原样返回。
 */
export function transformImageUrl(url: string | null | undefined, spec: string): string {
  const trimmed = url?.trim() ?? ''
  if (!trimmed) return ''
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed
  if (trimmed.includes('hdslb.com') && !trimmed.includes('@')) {
    return `${trimmed}@${spec}`
  }
  return trimmed
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(cleaned)) {
    return hex
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : cleaned
  const r = Number.parseInt(full.slice(0, 2), 16)
  const g = Number.parseInt(full.slice(2, 4), 16)
  const b = Number.parseInt(full.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`
}

export function isSafeHttpUrl(url?: string | null): boolean {
  const trimmed = url?.trim() ?? ''
  if (!trimmed) return false
  try {
    const parsed = new URL(
      trimmed,
      typeof window === 'undefined' ? 'https://vtsuru.suki.club' : window.location.href,
    )
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
