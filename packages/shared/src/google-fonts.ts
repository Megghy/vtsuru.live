export interface GoogleFontCatalogItem {
  id: string
  family: string
  subsets: string[]
  weights: number[]
  category: string
}

const NON_GOOGLE_FAMILIES = new Set([
  'inherit',
  'initial',
  'unset',
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'segoe ui',
  'pingfang sc',
  'hiragino sans gb',
  'microsoft yahei',
  'arial',
  'helvetica',
  'helvetica neue',
  'times new roman',
  'georgia',
  'courier new',
  'simsun',
  'simhei',
  'kaiti',
  'fangsong',
])

const refCounts = new Map<string, number>()
const loadedLinks = new Map<string, HTMLLinkElement>()

const PRIMARY_CSS_BASE = 'https://font.webcache.cn/google/css2'
const FALLBACK_CSS_BASE = 'https://fonts.googleapis.com/css2'

export function extractPrimaryFontFamily(fontFamily?: string | null): string {
  if (!fontFamily) return ''
  const first = fontFamily.split(',')[0]?.trim() ?? ''
  return first.replace(/^['"]+|['"]+$/g, '').trim()
}

export function isLoadableGoogleFont(fontFamily?: string | null): boolean {
  const family = extractPrimaryFontFamily(fontFamily)
  if (!family) return false
  return !NON_GOOGLE_FAMILIES.has(family.toLowerCase())
}

export function getGoogleFontFamilyCss(
  fontFamily?: string | null,
  fallback = 'var(--font-sans, sans-serif)',
): string {
  const raw = fontFamily?.trim()
  if (!raw) return fallback
  if (raw.includes(',')) return raw
  const cleaned = extractPrimaryFontFamily(raw)
  if (!cleaned) return fallback
  if (NON_GOOGLE_FAMILIES.has(cleaned.toLowerCase())) return cleaned
  const quoted = /\s/.test(cleaned) ? `"${cleaned.replaceAll('"', '')}"` : cleaned
  return `${quoted}, ${fallback}`
}

function buildFontStylesheetUrl(family: string, baseUrl: string): string {
  const encoded = encodeURIComponent(family).replaceAll('%20', '+')
  return `${baseUrl}?family=${encoded}:wght@400;500;600;700&display=swap`
}

/**
 * 引用计数式挂载 Google Font 样式表（优先走国内镜像，失败或超时自动回退 Google 官方源）。
 * 返回释放函数，在组件卸载或字体切换时调用。
 */
export function acquireGoogleFont(fontFamily?: string | null): () => void {
  if (typeof document === 'undefined') return () => {}
  const family = extractPrimaryFontFamily(fontFamily)
  if (!isLoadableGoogleFont(family)) return () => {}

  const key = family.toLowerCase()
  const nextCount = (refCounts.get(key) ?? 0) + 1
  refCounts.set(key, nextCount)

  if (nextCount === 1) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.dataset.vtsuruGoogleFont = family
    link.href = buildFontStylesheetUrl(family, PRIMARY_CSS_BASE)

    let switched = false
    const switchToFallback = () => {
      if (switched || !link.isConnected) return
      switched = true
      link.href = buildFontStylesheetUrl(family, FALLBACK_CSS_BASE)
    }

    const timer = window.setTimeout(switchToFallback, 8000)
    link.addEventListener(
      'load',
      () => {
        window.clearTimeout(timer)
      },
      { once: true },
    )
    link.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer)
        switchToFallback()
      },
      { once: true },
    )

    document.head.append(link)
    loadedLinks.set(key, link)
  }

  let released = false
  return () => {
    if (released) return
    released = true
    const current = refCounts.get(key) ?? 0
    if (current <= 1) {
      refCounts.delete(key)
      const link = loadedLinks.get(key)
      if (link) {
        link.remove()
        loadedLinks.delete(key)
      }
    } else {
      refCounts.set(key, current - 1)
    }
  }
}

let catalogPromise: Promise<GoogleFontCatalogItem[]> | null = null

export async function loadGoogleFontsCatalog(): Promise<GoogleFontCatalogItem[]> {
  if (!catalogPromise) {
    catalogPromise = fetch('https://api.fontsource.org/v1/fonts')
      .then((res) => {
        if (!res.ok) throw new Error(`Font catalog HTTP ${res.status}`)
        return res.json() as Promise<GoogleFontCatalogItem[]>
      })
      .catch((error) => {
        catalogPromise = null
        throw error
      })
  }
  return catalogPromise
}
