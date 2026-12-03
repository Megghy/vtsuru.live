import './builder-surfaces.css'
import {
  getPageBackgroundCssVars,
  getSiteTemplate,
  getUserPageThemeCssVars,
  mergeThemeWithSiteTemplate,
  resolvePageBackground,
  resolvePageThemeIsDark,
  resolveSiteTemplateId,
  USER_FEATURE_DEFINITIONS,
  type BlockNode,
  type ClassicHomePreview,
  type UserPageConfig,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'
import { acquireGoogleFont } from '@vtsuru/shared'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  SimpleTooltip,
  ToggleGroup,
  ToggleGroupItem,
  VtsuruLogo,
} from '@vtsuru/ui'
import {
  Code2,
  ExternalLink,
  Maximize2,
  Menu,
  Monitor,
  Moon,
  MousePointerClick,
  MousePointer,
  Smartphone,
  Sun,
  Tablet,
  Terminal,
} from 'lucide-react'
import { type CSSProperties, useEffect, useMemo, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { BLOCK_CATALOG_MAP } from './blockCatalog'
import { HOME_PAGE_KEY } from './builderPageModel'
import { BlockPreviewContent } from './BuilderPreviewRenderers'
import { inspectCustomCssAsync } from './cssAstGuard'
import { resolveBuilderFileUrl } from './fileResources'
import { LegacyIndexPreview } from './LegacyIndexPreview'
import { TsxSandboxPreview } from './TsxSandboxPreview'

interface BuilderPreviewCanvasProps {
  settings: UserPagesSettings
  activePageKey: string
  activePage: UserPageConfig
  blocks: BlockNode[]
  selectedBlockId: string | null
  classicIndex?: ClassicHomePreview['index']
  onSelectPage: (pageKey: string) => void
  onSelectBlock: (blockId: string | null) => void
  onOpenDraftPreview: () => void
  onOpenCustomPageCode: () => void
}

type PreviewViewport = 'desktop' | 'tablet' | 'mobile' | 'fit'
type CanvasInteractionMode = 'select' | 'interact'

export function BuilderPreviewCanvas({
  settings,
  activePageKey,
  activePage,
  blocks,
  selectedBlockId,
  classicIndex,
  onSelectPage,
  onSelectBlock,
  onOpenDraftPreview,
  onOpenCustomPageCode,
}: BuilderPreviewCanvasProps) {
  const { account, isDemoMode } = useAccount()
  const [viewport, setViewport] = useState<PreviewViewport>('desktop')
  const [pointerMode, setPointerMode] = useState<CanvasInteractionMode>('select')
  const [previewDarkOverride, setPreviewDarkOverride] = useState<boolean | null>(null)

  const templateId = resolveSiteTemplateId(settings.siteTemplate)
  const templateDef = getSiteTemplate(templateId)

  const mergedTheme = useMemo(
    () => mergeThemeWithSiteTemplate(templateId, settings.theme, activePage.theme),
    [templateId, settings.theme, activePage.theme],
  )

  const themeLocked = mergedTheme.pageThemeMode === 'light' || mergedTheme.pageThemeMode === 'dark'

  const effectiveIsDark = useMemo(() => {
    const fallbackDark =
      previewDarkOverride ??
      (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
    return resolvePageThemeIsDark(mergedTheme.pageThemeMode, fallbackDark)
  }, [mergedTheme.pageThemeMode, previewDarkOverride])

  const resolvedBg = useMemo(
    () =>
      resolvePageBackground(activePage.background ?? settings.background, resolveBuilderFileUrl),
    [activePage.background, settings.background],
  )

  const rootCssVars = useMemo(() => {
    const themeVars = getUserPageThemeCssVars(
      mergedTheme,
      effectiveIsDark,
      resolvedBg?.type === 'color' ? resolvedBg.color : undefined,
    )
    const bgVars = resolvedBg ? getPageBackgroundCssVars(resolvedBg, effectiveIsDark) : {}
    return { ...themeVars, ...bgVars }
  }, [effectiveIsDark, mergedTheme, resolvedBg])

  useEffect(() => {
    const font = mergedTheme.fontFamily?.trim()
    if (!font) return
    return acquireGoogleFont(font)
  }, [mergedTheme.fontFamily])

  // Live inject validated customCss
  useEffect(() => {
    const rawCss = settings.customCss?.trim() ?? ''
    if (!rawCss) return
    let cancelled = false
    let styleEl: HTMLStyleElement | null = null
    void inspectCustomCssAsync(rawCss, 64 * 1024).then((res) => {
      if (cancelled || res.issues.length > 0 || !res.css) return undefined
      styleEl = document.createElement('style')
      styleEl.dataset.vtsuruBuilderCustomCss = 'true'
      styleEl.textContent = res.css
      document.head.appendChild(styleEl)
      return undefined
    })
    return () => {
      cancelled = true
      styleEl?.remove()
    }
  }, [settings.customCss])

  const navItems = useMemo(() => {
    const list: Array<{ key: string; label: string }> = [
      { key: HOME_PAGE_KEY, label: settings.home?.title || '首页' },
      ...USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav).map((f) => ({
        key: `feature:${f.key}`,
        label: f.label,
      })),
    ]
    for (const [slug, cfg] of Object.entries(settings.pages ?? {})) {
      if (cfg.navVisible !== false) {
        list.push({ key: slug, label: cfg.title || slug })
      }
    }
    return list
  }, [settings.home?.title, settings.pages])

  const displayName = account?.streamerInfo?.name || account?.name || 'VTsuru 主播'
  const avatarUrl = resolveBuilderFileUrl(account?.streamerInfo?.faceUrl || account?.avatarUrl)
  const bgClasses = resolvedBg
    ? `bg-host ${resolvedBg.blurMode === 'background' ? 'bg-blur' : ''} ${
        resolvedBg.blurMode === 'glass' ? 'glass' : ''
      }`
    : ''

  const viewportClass =
    viewport === 'mobile'
      ? 'max-w-[375px]'
      : viewport === 'tablet'
        ? 'max-w-[768px]'
        : viewport === 'desktop'
          ? 'max-w-5xl'
          : 'max-w-none'

  const mainContent = (
    <div
      className="mx-auto w-full space-y-3"
      style={{ maxWidth: mergedTheme.pageMaxWidth || '880px' }}
      onClick={() => {
        if (pointerMode === 'select') onSelectBlock(null)
      }}
    >
      {activePage.mode === 'custom' ? (
        <div className="space-y-3">
          <div className="flex-between gap-2 rounded-[var(--radius)] border border-border bg-card/85 px-3 py-2">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Code2 className="size-4 text-primary" />
              <span>整页自定义 TSX 沙箱预览</span>
            </div>
            <Button
              variant="outline"
              size="xs"
              onClick={onOpenCustomPageCode}
            >
              编辑 .tsx / CSS
            </Button>
          </div>
          <TsxSandboxPreview
            config={activePage.custom ?? {}}
            themeVars={rootCssVars}
            isDark={effectiveIsDark}
            mode="custom"
          />
        </div>
      ) : activePage.mode === 'contrib' ? (
        <div className="rounded-[var(--radius)] border border-border bg-card p-6 text-center space-y-2">
          <div className="text-sm font-semibold text-foreground">社区投稿展示视图</div>
          <p className="text-xs text-muted-foreground">
            该模式由系统自动排版账号资料与已启用功能模块，完整继承当前整站模板与主题变量。
          </p>
        </div>
      ) : blocks.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-dashed border-border bg-card/70 p-10 text-center text-xs text-muted-foreground">
          点击左侧「添加区块」插入内容，即可在此实时预览与点选编辑。
        </div>
      ) : (
        blocks.map((block) => {
          const selected = selectedBlockId === block.id
          return (
            <div
              key={block.id}
              onClick={(e) => {
                if (pointerMode !== 'select') return
                e.stopPropagation()
                onSelectBlock(block.id)
              }}
              className={`relative rounded-[var(--radius)] transition-all ${
                pointerMode === 'select' ? 'cursor-pointer' : ''
              } ${block.hidden ? 'opacity-40' : ''} ${
                selected
                  ? 'ring-2 ring-[var(--brand)] ring-offset-2 ring-offset-transparent'
                  : pointerMode === 'select'
                    ? 'hover:ring-1 hover:ring-[var(--brand)]/60'
                    : ''
              }`}
            >
              {selected ? (
                <span className="pointer-events-none absolute -top-2.5 right-2 z-10 rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                  {block.name?.trim() || BLOCK_CATALOG_MAP[block.type]?.label || block.type}
                </span>
              ) : null}
              <div className={pointerMode === 'select' ? 'pointer-events-none' : ''}>
                <BlockPreviewContent
                  block={block}
                  allBlocks={blocks}
                  themeVars={rootCssVars}
                  isDark={effectiveIsDark}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={(id) => onSelectBlock(id)}
                />
              </div>
            </div>
          )
        })
      )}
    </div>
  )

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-muted/40">
      {/* 视口与交互控制栏 */}
      <div className="h-10 shrink-0 border-b border-border bg-card/70 px-3 flex-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="outline">{templateDef.name}</Badge>
          <span className="text-[11px] text-muted-foreground truncate hidden sm:inline">
            {effectiveIsDark ? '深色' : '浅色'} · {templateDef.shellLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <ToggleGroup
            value={[pointerMode]}
            onValueChange={(vals) => {
              const v = vals[0]
              if (v === 'select' || v === 'interact') setPointerMode(v)
            }}
          >
            <SimpleTooltip content="选择模式：点击画布中的区块快速选中编辑">
              <ToggleGroupItem
                value="select"
                aria-label="点选区块模式"
              >
                <MousePointer className="size-3.5" />
                <span className="hidden md:inline">点选</span>
              </ToggleGroupItem>
            </SimpleTooltip>
            <SimpleTooltip content="交互模式：直接测试折叠问答、TSX 沙箱与表单交互">
              <ToggleGroupItem
                value="interact"
                aria-label="交互测试模式"
              >
                <MousePointerClick className="size-3.5" />
                <span className="hidden md:inline">交互</span>
              </ToggleGroupItem>
            </SimpleTooltip>
          </ToggleGroup>

          <SimpleTooltip
            content={
              themeLocked
                ? '当前主题已锁定明暗模式'
                : effectiveIsDark
                  ? '切换浅色预览'
                  : '切换深色预览'
            }
          >
            <span>
              <Button
                variant="ghost"
                size="icon-xs"
                disabled={themeLocked}
                onClick={() => setPreviewDarkOverride((prev) => !(prev ?? effectiveIsDark))}
                aria-label="切换预览明暗"
              >
                {effectiveIsDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
              </Button>
            </span>
          </SimpleTooltip>

          <SimpleTooltip content="桌面端视口 (1024px)">
            <Button
              variant={viewport === 'desktop' ? 'secondary' : 'ghost'}
              size="icon-xs"
              onClick={() => setViewport('desktop')}
              aria-label="桌面视口"
            >
              <Monitor className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="平板端视口 (768px)">
            <Button
              variant={viewport === 'tablet' ? 'secondary' : 'ghost'}
              size="icon-xs"
              onClick={() => setViewport('tablet')}
              aria-label="平板视口"
            >
              <Tablet className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="移动端视口 (375px)">
            <Button
              variant={viewport === 'mobile' ? 'secondary' : 'ghost'}
              size="icon-xs"
              onClick={() => setViewport('mobile')}
              aria-label="移动端视口"
            >
              <Smartphone className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="自适应铺满画布">
            <Button
              variant={viewport === 'fit' ? 'secondary' : 'ghost'}
              size="icon-xs"
              onClick={() => setViewport('fit')}
              aria-label="自适应视口"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <Button
            variant="outline"
            size="xs"
            onClick={onOpenDraftPreview}
            className="ml-1"
          >
            <ExternalLink className="size-3" />
            <span className="hidden sm:inline">真实全屏预览</span>
          </Button>
        </div>
      </div>

      {/* 实时预览画布 */}
      {classicIndex && account ? (
        <div className="flex flex-1 min-h-0 justify-center overflow-auto scrollbar-thin p-4 md:p-6">
          <LegacyIndexPreview
            name={account.name}
            userId={account.id}
            isDemo={isDemoMode}
            preview={{ settings, dark: effectiveIsDark, index: classicIndex }}
            viewportClass={viewportClass}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto scrollbar-thin p-4 md:p-6 flex justify-center">
          <div
            data-site-template={templateId}
            data-shell-mode={templateDef.shellMode}
            className={`page-root relative w-full transition-[max-width] duration-150 rounded-xl border border-border shadow-lg overflow-hidden flex flex-col min-h-[540px] ${
              effectiveIsDark ? 'dark' : ''
            } ${bgClasses} ${viewportClass}`}
            style={rootCssVars as CSSProperties}
          >
            {resolvedBg ? (
              <>
                <div className="page-root__bg-layer" />
                <div className="page-root__scrim-layer" />
              </>
            ) : null}

            {/* 7 套模板对应壳层 Chrome */}
            {templateDef.shellMode === 'classic-sidebar' ? (
              <div className="relative z-10 flex flex-1 flex-col min-h-0">
                <header className="h-11 shrink-0 border-b border-border bg-card/85 backdrop-blur-md px-3 flex-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <VtsuruLogo size={16} />
                    <Avatar className="size-5 border border-border">
                      {avatarUrl ? (
                        <AvatarImage
                          src={avatarUrl}
                          alt={displayName}
                        />
                      ) : null}
                      <AvatarFallback className="text-[9px]">
                        {displayName.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs font-semibold truncate">{displayName}</span>
                  </div>
                  <Badge
                    variant="secondary"
                    className="text-[10px]"
                  >
                    {activePage.title || '首页'}
                  </Badge>
                </header>
                <div className="flex flex-1 min-h-0">
                  {viewport !== 'mobile' ? (
                    <aside className="w-40 shrink-0 border-r border-border bg-card/75 backdrop-blur-md p-2 space-y-1">
                      {navItems.map((item) => {
                        const active = item.key === activePageKey
                        return (
                          <Button
                            key={item.key}
                            variant={active ? 'default' : 'ghost'}
                            size="xs"
                            className="w-full justify-start"
                            onClick={() => {
                              if (!item.key.startsWith('feature:')) onSelectPage(item.key)
                            }}
                          >
                            <span className="truncate">{item.label}</span>
                          </Button>
                        )
                      })}
                    </aside>
                  ) : null}
                  <main className="viewer-page-content flex-1 min-w-0 p-4 md:p-6">
                    {mainContent}
                  </main>
                </div>
              </div>
            ) : templateDef.shellMode === 'top-bar' ? (
              <div className="relative z-10 flex flex-1 flex-col min-h-0">
                <header className="h-12 shrink-0 border-b border-border bg-card/85 backdrop-blur-md px-4 flex-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="size-6 border border-border">
                      {avatarUrl ? (
                        <AvatarImage
                          src={avatarUrl}
                          alt={displayName}
                        />
                      ) : null}
                      <AvatarFallback className="text-[10px]">
                        {displayName.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs font-semibold truncate">{displayName}</span>
                  </div>
                  {viewport !== 'mobile' ? (
                    <nav className="flex items-center gap-1 overflow-x-auto">
                      {navItems.slice(0, 6).map((item) => (
                        <Button
                          key={item.key}
                          variant={item.key === activePageKey ? 'default' : 'ghost'}
                          size="xs"
                          onClick={() => {
                            if (!item.key.startsWith('feature:')) onSelectPage(item.key)
                          }}
                        >
                          {item.label}
                        </Button>
                      ))}
                    </nav>
                  ) : (
                    <Menu className="size-4 text-muted-foreground" />
                  )}
                </header>
                <main className="viewer-page-content flex-1 min-w-0 p-4 md:p-6">{mainContent}</main>
              </div>
            ) : templateDef.shellMode === 'floating-dock' ? (
              <div className="relative z-10 flex flex-1 flex-col min-h-0">
                <header className="px-4 pt-3 flex-between gap-2">
                  <div className="flex items-center gap-1.5 rounded-full border border-border bg-card/80 px-2.5 py-1 backdrop-blur-xl">
                    <Avatar className="size-5 border border-border">
                      {avatarUrl ? (
                        <AvatarImage
                          src={avatarUrl}
                          alt={displayName}
                        />
                      ) : null}
                      <AvatarFallback className="text-[9px]">
                        {displayName.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs font-semibold truncate">{displayName}</span>
                  </div>
                  <Badge
                    variant="outline"
                    className="rounded-full"
                  >
                    {templateDef.shellLabel}
                  </Badge>
                </header>
                <main className="viewer-page-content flex-1 min-w-0 p-4 md:p-6">{mainContent}</main>
                <div className="pb-3 flex justify-center">
                  <div className="flex items-center gap-1 rounded-full border border-border bg-card/85 px-2 py-1 backdrop-blur-xl shadow-md">
                    {navItems.slice(0, 5).map((item) => (
                      <Button
                        key={item.key}
                        variant={item.key === activePageKey ? 'default' : 'ghost'}
                        size="xs"
                        className="rounded-full"
                        onClick={() => {
                          if (!item.key.startsWith('feature:')) onSelectPage(item.key)
                        }}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* os-desktop */
              <div className="relative z-10 flex flex-1 flex-col min-h-0">
                <header className="h-9 shrink-0 border-b-2 border-primary/50 bg-card/95 px-3 flex-between font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1 bg-primary px-1.5 py-0.5 font-bold text-primary-foreground">
                    <Terminal className="size-3" />
                    VTSURU_OS
                  </span>
                  <span className="text-muted-foreground truncate">@{displayName}</span>
                </header>
                <main className="viewer-page-content flex-1 min-w-0 p-4 md:p-6">{mainContent}</main>
                <footer className="h-9 shrink-0 border-t-2 border-primary/50 bg-card/95 px-2.5 flex items-center gap-1.5 font-mono overflow-x-auto">
                  <Badge className="rounded-none font-bold">START</Badge>
                  {navItems.slice(0, 5).map((item) => (
                    <Button
                      key={item.key}
                      variant={item.key === activePageKey ? 'default' : 'outline'}
                      size="xs"
                      className="rounded-none"
                      onClick={() => {
                        if (!item.key.startsWith('feature:')) onSelectPage(item.key)
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                </footer>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
