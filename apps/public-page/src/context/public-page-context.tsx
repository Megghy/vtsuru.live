import { useLocation, useNavigate } from '@tanstack/react-router'
import {
  getPageBackgroundCssVars,
  getSiteTemplate,
  getUserPageThemeCssVars,
  mergeThemeWithSiteTemplate,
  resolvePageBackground,
  resolvePageThemeIsDark,
  resolveSiteTemplateId,
  type ClassicHomePreview,
  type ResolvedPageBackground,
  type SiteShellMode,
  type SiteTemplateId,
  USER_FEATURE_DEFINITIONS,
  type UserPageConfig,
  type UserPagesSettings,
  type UserPageThemeConfig,
} from '@vtsuru/scene-core/user-page'
import { createContext, type ReactNode, useContext, useLayoutEffect } from 'react'
import { create } from 'zustand'

import { resolveFileUrl } from '../api/public-queries'
import type { BiliProfile, PublicUserInfo } from '../api/types'
import { useClassicHomePreview } from './use-classic-home-preview'
import { ViewerAuthProvider } from './viewer-auth'

export interface PublicSearchParams {
  as?: string | number
  draftPreview?: string
  builder?: 'classic'
  preview?: string
  template?: string
  songTemplate?: string
  scheduleTemplate?: string
  mode?: string
  'fan-card'?: 1
}

export interface PublicNavItem {
  key: string
  label: string
  path: string
  iconName: string
  isCustom?: boolean
}

export interface PublicPageContextValue {
  routeId: string
  routePrefix: string
  searchParams: PublicSearchParams
  userInfo: PublicUserInfo
  biliInfo: BiliProfile | null
  pagesSettings: UserPagesSettings
  classicIndexPreview?: ClassicHomePreview['index']
  isDemoFallback: boolean
  activeMenuKey: string
  activeSlug: string | null
  activePageConfig: UserPageConfig | null
  templateId: SiteTemplateId
  shellMode: SiteShellMode
  isDark: boolean
  themeLocked: boolean
  toggleDark: () => void
  mergedTheme: UserPageThemeConfig
  themeCssVars: ReturnType<typeof getUserPageThemeCssVars>
  blockThemeCssVars: ReturnType<typeof getUserPageThemeCssVars> | undefined
  resolvedBg: ResolvedPageBackground | null
  bgCssVars: Record<string, string>
  navItems: PublicNavItem[]
  buildPath: (subPath?: string) => string
  navigateTo: (subPath?: string) => void
}

const PublicPageContext = createContext<PublicPageContextValue | null>(null)

const PUBLIC_THEME_STORAGE_KEY = 'vtsuru:public-theme'

interface PublicThemePreference {
  manualDark: boolean | null
  setManualDark: (manualDark: boolean) => void
}

const usePublicTheme = create<PublicThemePreference>()((set) => ({
  manualDark: getStoredManualDark(),
  setManualDark: (manualDark) => {
    try {
      localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, manualDark ? 'dark' : 'light')
    } catch {
      // Storage may be unavailable in embedded pages.
    }
    set({ manualDark })
  },
}))

function getStoredManualDark(): boolean | null {
  if (typeof window === 'undefined') return null
  try {
    const stored = window.localStorage.getItem(PUBLIC_THEME_STORAGE_KEY)
    if (stored === 'dark') return true
    if (stored === 'light') return false
  } catch {
    // ignore storage errors
  }
  return null
}

function getSystemDarkPreference(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

function resolveRouteSlice(
  pathname: string,
  routePrefix: string,
): { menuKey: string; slug: string | null } {
  const cleanPath = pathname.replace(/^\/_public(?=\/|$)/, '').replace(/^\/%40/i, '/@')
  const normalizedPrefix = routePrefix.replace(/\/+$/, '')
  let rest = cleanPath
  if (cleanPath.startsWith(normalizedPrefix)) {
    rest = cleanPath.slice(normalizedPrefix.length)
  }
  const segment = rest.replace(/^\/+/, '').split('/')[0] ?? ''
  if (!segment) return { menuKey: 'home', slug: null }
  if (segment === 'point') return { menuKey: 'goods', slug: null }
  if (segment === 'songs' || segment === 'live-request') return { menuKey: 'song-list', slug: null }
  if (segment === 'checkin') return { menuKey: 'check-in', slug: null }
  const builtin = USER_FEATURE_DEFINITIONS.find((f) => f.pathSegment === segment)
  if (builtin) return { menuKey: builtin.key, slug: null }
  return { menuKey: `page:${segment}`, slug: segment }
}

const FEATURE_ICON_MAP: Record<string, string> = {
  'song-list': 'music',
  'question-box': 'message-circle-question',
  schedule: 'calendar',
  goods: 'gift',
  'check-in': 'trophy',
  queue: 'users',
  'video-collect': 'video',
  forum: 'messages-square',
}

export interface PublicPageProviderProps {
  routeId: string
  routePrefix: string
  searchParams: PublicSearchParams
  userInfo: PublicUserInfo
  biliInfo: BiliProfile | null
  pagesSettings: UserPagesSettings
  isDemoFallback: boolean
  children: ReactNode
}

function usePublicDocumentTheme(
  cssVars: ReturnType<typeof getUserPageThemeCssVars>,
  isDark: boolean,
) {
  // This host owns the document, so overlays portaled to the body inherit the same theme.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('vtsuru-userpage-host')
    root.classList.toggle('dark', isDark)
    for (const [name, value] of Object.entries(cssVars)) root.style.setProperty(name, value)
    return () => {
      root.classList.remove('vtsuru-userpage-host', 'dark')
      for (const name of Object.keys(cssVars)) root.style.removeProperty(name)
    }
  }, [cssVars, isDark])
}

export function PublicPageProvider({
  routeId,
  routePrefix,
  searchParams,
  userInfo,
  biliInfo,
  pagesSettings: publishedSettings,
  isDemoFallback,
  children,
}: PublicPageProviderProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const manualDark = usePublicTheme((state) => state.manualDark)
  const setManualDark = usePublicTheme((state) => state.setManualDark)

  const { menuKey: activeMenuKey, slug: activeSlug } = resolveRouteSlice(
    location.pathname,
    routePrefix,
  )
  const classicPreview = useClassicHomePreview(
    searchParams.builder === 'classic' && activeMenuKey === 'home',
    userInfo.id,
  )
  const pagesSettings = classicPreview?.settings ?? publishedSettings
  const activePageConfig: UserPageConfig | null =
    activeMenuKey === 'home'
      ? (pagesSettings.home ?? { mode: 'legacy' })
      : activeSlug
        ? (pagesSettings.pages?.[activeSlug] ?? null)
        : null

  const templateId = resolveSiteTemplateId(searchParams.template ?? pagesSettings.siteTemplate)
  const templateDef = getSiteTemplate(templateId)
  const shellMode = templateDef.shellMode

  const blockTheme = activePageConfig?.mode === 'block' ? activePageConfig.block?.theme : undefined
  const pageTheme = activePageConfig?.theme
  const mergedTheme = mergeThemeWithSiteTemplate(templateId, pagesSettings.theme, pageTheme)

  const explicitMode =
    blockTheme?.pageThemeMode && blockTheme.pageThemeMode !== 'auto'
      ? blockTheme.pageThemeMode
      : activePageConfig?.theme?.pageThemeMode && activePageConfig.theme.pageThemeMode !== 'auto'
        ? activePageConfig.theme.pageThemeMode
        : pagesSettings.theme?.pageThemeMode && pagesSettings.theme.pageThemeMode !== 'auto'
          ? pagesSettings.theme.pageThemeMode
          : undefined

  const templateDefaultDark =
    templateDef.themeDefaults.pageThemeMode === 'dark'
      ? true
      : templateDef.themeDefaults.pageThemeMode === 'light'
        ? false
        : getSystemDarkPreference()

  const preferredDark = classicPreview?.dark ?? manualDark ?? templateDefaultDark
  const isDark = explicitMode ? resolvePageThemeIsDark(explicitMode, preferredDark) : preferredDark
  const themeLocked = explicitMode !== undefined

  const toggleDark = () => {
    if (themeLocked) return
    setManualDark(!isDark)
  }

  const resolvedBg =
    resolvePageBackground(activePageConfig?.background, resolveFileUrl) ??
    resolvePageBackground(pagesSettings.background, resolveFileUrl) ??
    resolvePageBackground(blockTheme, resolveFileUrl)

  const canvasColor = resolvedBg?.type === 'color' ? resolvedBg.color : undefined
  const themeCssVars = getUserPageThemeCssVars(mergedTheme, isDark, canvasColor)
  usePublicDocumentTheme(themeCssVars, isDark)
  const blockThemeCssVars = blockTheme
    ? getUserPageThemeCssVars(
        mergeThemeWithSiteTemplate(templateId, pagesSettings.theme, pageTheme, blockTheme),
        isDark,
        canvasColor,
      )
    : undefined
  const bgCssVars = resolvedBg ? getPageBackgroundCssVars(resolvedBg, isDark) : {}

  const enabledFunctions = userInfo.enabledFunctions
  const isFeatureEnabled = (functionId: number, showInDefaultNav: boolean) => {
    if (Array.isArray(enabledFunctions)) {
      return enabledFunctions.includes(functionId)
    }
    return showInDefaultNav || (functionId === 7 && Boolean(userInfo.hasForum))
  }

  const buildPath = (subPath?: string): string => {
    const clean = (subPath ?? '').replace(/^\/+/, '')
    return clean ? `${routePrefix}/${clean}` : routePrefix
  }

  const navItems: PublicNavItem[] = [
    {
      key: 'home',
      label: pagesSettings.home?.title?.trim() || '主页',
      path: buildPath(),
      iconName: 'home',
    },
  ]

  for (const def of USER_FEATURE_DEFINITIONS) {
    if (isFeatureEnabled(def.functionId, def.showInDefaultNav)) {
      navItems.push({
        key: def.key,
        label: def.label,
        path: buildPath(def.pathSegment),
        iconName: FEATURE_ICON_MAP[def.key] ?? 'sparkles',
      })
    }
  }

  const customPages = Object.entries(pagesSettings.pages ?? {})
    .filter(([, cfg]) => cfg.navVisible !== false)
    .sort(([, a], [, b]) => (a.navOrder ?? 0) - (b.navOrder ?? 0))

  for (const [slug, cfg] of customPages) {
    navItems.push({
      key: `page:${slug}`,
      label: cfg.title?.trim() || slug,
      path: buildPath(slug),
      iconName: cfg.navIcon || 'file-text',
      isCustom: true,
    })
  }

  const navigateTo = (subPath?: string) => {
    void navigate({
      to: buildPath(subPath),
      search: (prev: Record<string, unknown>) => prev,
    })
  }

  const value: PublicPageContextValue = {
    routeId,
    routePrefix,
    searchParams,
    userInfo,
    biliInfo,
    pagesSettings,
    classicIndexPreview: classicPreview?.index,
    isDemoFallback,
    activeMenuKey,
    activeSlug,
    activePageConfig,
    templateId,
    shellMode,
    isDark,
    themeLocked,
    toggleDark,
    mergedTheme,
    themeCssVars,
    blockThemeCssVars,
    resolvedBg,
    bgCssVars,
    navItems,
    buildPath,
    navigateTo,
  }

  return (
    <PublicPageContext.Provider value={value}>
      <ViewerAuthProvider isDemoFallback={isDemoFallback}>{children}</ViewerAuthProvider>
    </PublicPageContext.Provider>
  )
}

export function usePublicPage(): PublicPageContextValue {
  const ctx = useContext(PublicPageContext)
  if (!ctx) {
    throw new Error('usePublicPage must be used inside PublicPageProvider')
  }
  return ctx
}
