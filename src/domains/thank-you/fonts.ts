const GOOGLE_FONTS_MIRROR_BASE = 'https://font.webcache.cn/google/css2'
const FONT_LOAD_TIMEOUT_MS = 3_500

const fontPromises = new Map<string, Promise<boolean>>()
let loadedAnyWebFont = false

function loadOneFont(family: string): Promise<boolean> {
  const existing = fontPromises.get(family)
  if (existing) return existing

  const task = new Promise<boolean>((resolve) => {
    const href = `${GOOGLE_FONTS_MIRROR_BASE}?family=${family}&display=swap`
    if (document.querySelector(`link[data-ty-font="${family}"]`)) {
      loadedAnyWebFont = true
      resolve(true)
      return
    }

    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.crossOrigin = 'anonymous'
    link.dataset.tyFont = family
    link.href = href

    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      if (ok) {
        loadedAnyWebFont = true
      } else {
        link.remove()
      }
      resolve(ok)
    }

    const timer = window.setTimeout(() => finish(false), FONT_LOAD_TIMEOUT_MS)
    link.onload = () => finish(true)
    link.onerror = () => finish(false)
    document.head.appendChild(link)
  })

  fontPromises.set(family, task)
  return task
}

export async function ensureThankYouTemplateFonts(families: string[]): Promise<void> {
  await Promise.all(families.map((family) => loadOneFont(family)))
}

export async function waitForThankYouFonts(): Promise<boolean> {
  if (fontPromises.size > 0) {
    await Promise.race([
      Promise.allSettled(fontPromises.values()),
      new Promise<void>((resolve) => window.setTimeout(resolve, FONT_LOAD_TIMEOUT_MS)),
    ])
  }
  await Promise.race([
    document.fonts.ready,
    new Promise<void>((resolve) => window.setTimeout(resolve, 1_500)),
  ])
  return loadedAnyWebFont
}

export const thankYouFontStylesheetDomains = ['font.webcache.cn']
