export interface VtsuruPageDebugError {
  source: 'css' | 'custom-vue' | 'runtime' | 'load'
  scope: string
  message: string
  at: number
}

export interface VtsuruPageInspectSnapshot {
  streamerId: number | null
  streamerName: string
  page: string
  slug: string | null
  mode: string | null
  siteTemplate: string
  shellMode: string
  theme: 'dark' | 'light'
  isLive: boolean
  isPreview: boolean
  status: string
  parts: string[]
  blocks: Array<{ id: string; type: string; customClass: string | null }>
  computedTokens: Record<string, string>
  viewport: { width: number; height: number; scrollWidth: number; clientWidth: number }
  cssIssues: string[]
  errors: VtsuruPageDebugError[]
}

export interface VtsuruPageDebugState {
  streamerId: number | null
  streamerName: string
  page: string
  slug: string | null
  mode: string | null
  siteTemplate: string
  shellMode: string
  theme: 'dark' | 'light'
  isLive: boolean
  isPreview: boolean
  status: string
  cssIssues: string[]
  errors: VtsuruPageDebugError[]
  inspect: () => VtsuruPageInspectSnapshot
}

declare global {
  interface Window {
    __VTSURU_PAGE_DEBUG__?: VtsuruPageDebugState
  }
}

const MAX_DEBUG_ERRORS = 40
const INSPECT_TOKEN_NAMES = [
  '--foreground',
  '--muted-foreground',
  '--background',
  '--card',
  '--popover',
  '--border',
  '--primary',
  '--primary-readable',
  '--radius',
  '--vtsuru-page-font-family',
  '--vtsuru-page-max-width',
  '--vtsuru-page-spacing',
]

function buildInspectSnapshot(state: VtsuruPageDebugState): VtsuruPageInspectSnapshot {
  const root = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.page-root') : null
  const parts = root
    ? Array.from(
        new Set([
          ...(root.dataset.vtsuruPart ? [root.dataset.vtsuruPart] : []),
          ...Array.from(root.querySelectorAll<HTMLElement>('[data-vtsuru-part]')).map((el) => el.dataset.vtsuruPart || ''),
        ]),
      ).filter(Boolean)
    : []
  const blocks = root
    ? Array.from(root.querySelectorAll<HTMLElement>('[data-block-id]')).map((el) => {
        const classes = Array.from(el.classList).filter((c) => !c.startsWith('block-') && !c.startsWith('vtsuru-'))
        return {
          id: el.dataset.blockId || '',
          type: el.dataset.blockType || '',
          customClass: classes.length ? classes.join(' ') : null,
        }
      })
    : []
  const computedTokens: Record<string, string> = {}
  if (root && typeof window !== 'undefined') {
    const style = window.getComputedStyle(root)
    for (const token of INSPECT_TOKEN_NAMES) {
      const value = style.getPropertyValue(token).trim()
      if (value) computedTokens[token] = value
    }
  }
  return {
    streamerId: state.streamerId,
    streamerName: state.streamerName,
    page: state.page,
    slug: state.slug,
    mode: state.mode,
    siteTemplate: state.siteTemplate,
    shellMode: state.shellMode,
    theme: state.theme,
    isLive: state.isLive,
    isPreview: state.isPreview,
    status: state.status,
    parts,
    blocks,
    computedTokens,
    viewport:
      typeof window !== 'undefined' && typeof document !== 'undefined'
        ? {
            width: window.innerWidth,
            height: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }
        : { width: 0, height: 0, scrollWidth: 0, clientWidth: 0 },
    cssIssues: [...state.cssIssues],
    errors: [...state.errors],
  }
}

function ensureDebugState(): VtsuruPageDebugState | null {
  if (typeof window === 'undefined') return null
  if (!window.__VTSURU_PAGE_DEBUG__) {
    const state: VtsuruPageDebugState = {
      streamerId: null,
      streamerName: '',
      page: '',
      slug: null,
      mode: null,
      siteTemplate: 'default',
      shellMode: 'classic-sidebar',
      theme: 'light',
      isLive: false,
      isPreview: false,
      status: 'idle',
      cssIssues: [],
      errors: [],
      inspect: () => buildInspectSnapshot(state),
    }
    window.__VTSURU_PAGE_DEBUG__ = state
  }
  return window.__VTSURU_PAGE_DEBUG__
}

export function updatePageDebugState(patch: Partial<Omit<VtsuruPageDebugState, 'errors' | 'inspect'>>) {
  const state = ensureDebugState()
  if (!state) return
  Object.assign(state, patch)
}

export function recordPageDebugError(source: VtsuruPageDebugError['source'], scope: string, message: string) {
  const state = ensureDebugState()
  if (!state || !message.trim()) return
  state.errors = [...state.errors.slice(-(MAX_DEBUG_ERRORS - 1)), { source, scope, message, at: Date.now() }]
}

export function clearPageDebugErrors(scope?: string) {
  if (typeof window === 'undefined' || !window.__VTSURU_PAGE_DEBUG__) return
  const state = window.__VTSURU_PAGE_DEBUG__
  state.errors = scope ? state.errors.filter((item) => item.scope !== scope) : []
}

export function resetPageDebugState() {
  if (typeof window !== 'undefined') delete window.__VTSURU_PAGE_DEBUG__
}
