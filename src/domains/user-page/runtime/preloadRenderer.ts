import {
  resolveGlobalUserPageBackground,
  resolvePageBackground,
  resolvePageBackgroundImageUrl,
} from '@/domains/user-page/background'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'

export const loadBlockPageRenderer = () => import('@/domains/user-page/block/BlockPageRenderer.vue')
export const loadCustomPageRenderer = () => import('@/domains/user-page/components/CustomPageRenderer.vue')
export const loadContribPageRenderer = () => import('@/domains/user-page/contrib/ContribPageRenderer.vue')

export type UserPageRenderMode = 'legacy' | 'block' | 'custom' | 'contrib' | null

function resolveTargetPageConfig(
  settings: UserPagesSettings | null,
  routeName: string | undefined,
  pageSlug: string | undefined,
): UserPageConfig | null {
  if (!settings) return null
  if (routeName === 'user-index') return settings.home ?? null
  if (routeName === 'user-page' && pageSlug) return settings.pages?.[pageSlug] ?? null
  return null
}

export function resolveTargetUserPageMode(
  settings: UserPagesSettings | null,
  routeName: string | undefined,
  pageSlug: string | undefined,
): UserPageRenderMode {
  if (routeName !== 'user-index' && routeName !== 'user-page') return null
  const cfg = resolveTargetPageConfig(settings, routeName, pageSlug)
  if (!pageSlug) return (cfg?.mode as UserPageRenderMode) ?? 'legacy'
  return (cfg?.mode as UserPageRenderMode) ?? null
}

/** 在切换为 ready 前预加载目标异步渲染器 chunk，避免页面出现二次空白闪烁 */
export async function preloadUserPageRenderer(mode: UserPageRenderMode): Promise<void> {
  try {
    if (mode === 'block') {
      await loadBlockPageRenderer()
    } else if (mode === 'custom') {
      await loadCustomPageRenderer()
    } else if (mode === 'contrib') {
      await loadContribPageRenderer()
    }
  } catch {
    // 预加载失败时不阻塞后续挂载，由 defineAsyncComponent 正常处理
  }
}

/** 短超时预解码当前页背景图，快图/缓存图首帧即完整呈现，慢图不拖慢主内容显示 */
export async function preloadUserPageBackground(
  settings: UserPagesSettings | null,
  routeName: string | undefined,
  pageSlug: string | undefined,
  timeoutMs = 360,
): Promise<void> {
  if (typeof window === 'undefined' || !settings) return
  const cfg = resolveTargetPageConfig(settings, routeName, pageSlug)
  const pageBg = resolvePageBackground(cfg?.background)
  const globalBg = resolveGlobalUserPageBackground(settings)
  const blockBg = cfg?.mode === 'block' ? resolvePageBackground(cfg.block?.theme) : null
  const imageUrl = resolvePageBackgroundImageUrl(pageBg ?? globalBg ?? blockBg)
  if (!imageUrl) return

  let timer: number | undefined
  const timeoutPromise = new Promise<void>((resolve) => {
    timer = window.setTimeout(resolve, timeoutMs)
  })
  const imagePromise = (async () => {
    const img = new Image()
    img.decoding = 'async'
    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
      img.src = imageUrl
    })
    if (loaded && typeof img.decode === 'function') {
      try {
        await img.decode()
      } catch {
        // 图片解码异常不影响主页面呈现
      }
    }
  })()

  try {
    await Promise.race([imagePromise, timeoutPromise])
  } finally {
    if (timer !== undefined) window.clearTimeout(timer)
  }
}
