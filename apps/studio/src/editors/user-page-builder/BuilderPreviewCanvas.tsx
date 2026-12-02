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
  type UserPageConfig,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'
import { acquireGoogleFont } from '@vtsuru/shared'
import { Avatar, AvatarFallback, AvatarImage, Badge, Button, SimpleTooltip } from '@vtsuru/ui'
import {
  Calendar,
  Code2,
  ExternalLink,
  Image as ImageIcon,
  Monitor,
  Music,
  Radio,
  Smartphone,
} from 'lucide-react'
import { type CSSProperties, useEffect, useMemo, useState } from 'react'

import { BLOCK_CATALOG_MAP } from './blockCatalog'

interface BuilderPreviewCanvasProps {
  settings: UserPagesSettings
  activePage: UserPageConfig
  blocks: BlockNode[]
  selectedBlockId: string | null
  onSelectBlock: (blockId: string | null) => void
  onOpenDraftPreview: () => void
  onOpenCustomPageCode: () => void
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asArr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

function BlockPreviewContent({ block }: { block: BlockNode }) {
  const p = block.props
  switch (block.type) {
    case 'profile':
      return (
        <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius)] border border-border bg-card p-5">
          <Avatar className="size-16 border border-border">
            {asStr(p.avatarUrl) ? (
              <AvatarImage
                src={asStr(p.avatarUrl)}
                alt={asStr(p.name)}
              />
            ) : null}
            <AvatarFallback className="text-base font-bold">
              {asStr(p.name, 'VT').slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-foreground m-0">
                {asStr(p.name, 'VTsuru 主播')}
              </h2>
              {p.showLiveBadge !== false ? (
                <Badge className="bg-primary text-primary-foreground">
                  <Radio className="size-3" />
                  直播档案
                </Badge>
              ) : null}
            </div>
            {asStr(p.subtitle) ? (
              <p className="text-xs font-medium text-primary m-0">{asStr(p.subtitle)}</p>
            ) : null}
            {asStr(p.bio) ? (
              <p className="text-xs text-muted-foreground leading-relaxed m-0">{asStr(p.bio)}</p>
            ) : null}
          </div>
        </div>
      )

    case 'heading': {
      const align = asStr(p.align, 'left')
      return (
        <div
          className={`space-y-1 py-1 ${
            align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
          }`}
        >
          <h3 className="text-base font-bold text-foreground m-0">{asStr(p.text, '分组标题')}</h3>
          {asStr(p.subtext) ? (
            <p className="text-xs text-muted-foreground m-0">{asStr(p.subtext)}</p>
          ) : null}
        </div>
      )
    }

    case 'text':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
          {asStr(p.content, '纯文本段落内容')}
        </div>
      )

    case 'richText':
      return (
        <div
          className="rounded-[var(--radius)] border border-border bg-card p-4 text-xs leading-relaxed text-foreground prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: asStr(p.html, '<p>富文本区块</p>') }}
        />
      )

    case 'alert':
      return (
        <div className="rounded-[var(--radius)] border border-primary/40 bg-primary/10 p-4 space-y-1">
          <div className="text-xs font-semibold text-foreground">{asStr(p.title, '公告提醒')}</div>
          <div className="text-xs text-muted-foreground">{asStr(p.content)}</div>
        </div>
      )

    case 'featureNav':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-3">
          <div className="text-xs font-semibold text-foreground">
            {asStr(p.title, '频道功能导航')}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav).map((feat) => (
              <div
                key={feat.key}
                className="rounded-[var(--radius)] border border-border bg-secondary px-3 py-2 text-center text-xs font-medium text-secondary-foreground"
              >
                {feat.label}
              </div>
            ))}
          </div>
        </div>
      )

    case 'liveStatus':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 flex-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="size-2.5 rounded-full bg-emerald-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground truncate">
                {asStr(p.title, '实时开播状态')}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                直播中 / 最近场次数据自动同步
              </div>
            </div>
          </div>
          <Badge variant="outline">进入直播间</Badge>
        </div>
      )

    case 'songList':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-2.5">
          <div className="flex-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Music className="size-3.5 text-primary" />
              <span>{asStr(p.title, '歌单预览')}</span>
            </div>
            <Badge variant="secondary">支持点歌</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {['夜に駆ける - YOASOBI', '群青 - YOASOBI', '稻香 - 周杰伦', 'Lemon - 米津玄师'].map(
              (song) => (
                <div
                  key={song}
                  className="rounded-md border border-border/70 bg-muted/50 px-2.5 py-1.5 text-xs text-foreground truncate"
                >
                  {song}
                </div>
              ),
            )}
          </div>
        </div>
      )

    case 'streamSchedule':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Calendar className="size-3.5 text-primary" />
            <span>{asStr(p.title, '本周直播日程')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { day: '周三 20:00', name: '独立游戏实况' },
              { day: '周五 20:00', name: '周五歌回专场' },
              { day: '周日 21:00', name: '棉花糖杂谈回' },
            ].map((item) => (
              <div
                key={item.day}
                className="rounded-md border border-border/70 bg-muted/50 p-2.5 space-y-0.5"
              >
                <div className="text-[11px] font-mono text-primary">{item.day}</div>
                <div className="text-xs font-medium text-foreground">{item.name}</div>
              </div>
            ))}
          </div>
        </div>
      )

    case 'links': {
      const items = asArr<{ label: string; url: string; description?: string }>(p.items)
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-2.5">
          <div className="text-xs font-semibold text-foreground">{asStr(p.title, '外链导航')}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((item) => (
              <div
                key={`${item.label}-${item.url}`}
                className="flex-between gap-2 rounded-[var(--radius)] border border-border bg-secondary/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-foreground truncate">{item.label}</div>
                  {item.description ? (
                    <div className="text-[11px] text-muted-foreground truncate">
                      {item.description}
                    </div>
                  ) : null}
                </div>
                <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
              </div>
            ))}
          </div>
        </div>
      )
    }

    case 'tags': {
      const items = asArr<string>(p.items)
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-2">
          {asStr(p.title) ? (
            <div className="text-xs font-semibold text-foreground">{asStr(p.title)}</div>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            {items.map((tag) => (
              <Badge
                key={tag}
                variant="secondary"
              >
                {tag}
              </Badge>
            ))}
          </div>
        </div>
      )
    }

    case 'image':
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card overflow-hidden">
          {asStr(p.url) ? (
            <img
              src={asStr(p.url)}
              alt={asStr(p.caption)}
              className="w-full max-h-72 object-cover"
            />
          ) : (
            <div className="h-36 flex-center flex-col gap-1.5 text-muted-foreground bg-muted/40">
              <ImageIcon className="size-6 opacity-70" />
              <span className="text-xs">图片区块（在右侧填写图片 URL）</span>
            </div>
          )}
          {asStr(p.caption) ? (
            <div className="px-3 py-2 text-[11px] text-muted-foreground">{asStr(p.caption)}</div>
          ) : null}
        </div>
      )

    case 'quote':
      return (
        <blockquote className="m-0 rounded-[var(--radius)] border-l-4 border-primary bg-card p-4 space-y-1">
          <p className="m-0 text-xs italic text-foreground">{asStr(p.text)}</p>
          {asStr(p.author) ? (
            <footer className="text-[11px] text-muted-foreground">— {asStr(p.author)}</footer>
          ) : null}
        </blockquote>
      )

    case 'divider':
      return (
        <div className="flex items-center gap-3 py-2">
          <span className="h-px flex-1 bg-border" />
          {asStr(p.label) ? (
            <span className="text-[11px] text-muted-foreground">{asStr(p.label)}</span>
          ) : null}
          <span className="h-px flex-1 bg-border" />
        </div>
      )

    case 'spacer':
      return (
        <div
          className="border border-dashed border-border/50 rounded-md flex-center text-[10px] text-muted-foreground"
          style={{ height: `${typeof p.height === 'number' ? p.height : 32}px` }}
        >
          留白 {typeof p.height === 'number' ? p.height : 32}px
        </div>
      )

    case 'button':
      return (
        <div className="py-1">
          <span className="inline-flex items-center justify-center rounded-[var(--radius)] bg-primary px-4 py-2 text-xs font-medium text-primary-foreground">
            {asStr(p.label, '操作按钮')}
          </span>
        </div>
      )

    case 'footer':
      return (
        <div className="border-t border-border pt-4 text-center text-[11px] text-muted-foreground">
          {asStr(p.text, 'Powered by VTsuru')}
        </div>
      )

    case 'customHtml':
      return (
        <div className="rounded-[var(--radius)] border border-dashed border-primary/60 bg-card p-4 space-y-1.5">
          <div className="flex-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Code2 className="size-3.5 text-primary" />
              <span>自定义 React (.tsx) 沙箱组件</span>
            </div>
            <Badge variant="outline">{asStr(p.tsxSource).length} 字符</Badge>
          </div>
          <p className="text-[11px] text-muted-foreground m-0">
            沙箱运行态请点击顶部「草稿全屏预览」查看真实渲染效果。
          </p>
        </div>
      )

    default: {
      const def = BLOCK_CATALOG_MAP[block.type]
      return (
        <div className="rounded-[var(--radius)] border border-border bg-card p-4 space-y-1">
          <div className="flex-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {asStr(p.title, def?.label ?? block.type)}
            </span>
            <Badge
              variant="outline"
              className="text-[10px]"
            >
              {def?.category ?? '区块'}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground m-0">
            {asStr(p.description, def?.description ?? '')}
          </p>
        </div>
      )
    }
  }
}

export function BuilderPreviewCanvas({
  settings,
  activePage,
  blocks,
  selectedBlockId,
  onSelectBlock,
  onOpenDraftPreview,
  onOpenCustomPageCode,
}: BuilderPreviewCanvasProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop')

  const templateId = resolveSiteTemplateId(settings.siteTemplate)
  const templateDef = getSiteTemplate(templateId)

  const mergedTheme = useMemo(
    () => mergeThemeWithSiteTemplate(templateId, settings.theme, activePage.theme),
    [templateId, settings.theme, activePage.theme],
  )

  const effectiveIsDark = useMemo(() => {
    const fallbackDark =
      typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
    return resolvePageThemeIsDark(mergedTheme.pageThemeMode, fallbackDark)
  }, [mergedTheme.pageThemeMode])

  const resolvedBg = useMemo(
    () => resolvePageBackground(activePage.background ?? settings.background),
    [activePage.background, settings.background],
  )

  const rootCssVars = useMemo(() => {
    const themeVars = getUserPageThemeCssVars(
      mergedTheme,
      effectiveIsDark,
      resolvedBg?.type === 'color' ? resolvedBg.color : undefined,
    )
    const bgVars = resolvedBg ? getPageBackgroundCssVars(resolvedBg, effectiveIsDark) : {}
    return { ...themeVars, ...bgVars } as CSSProperties
  }, [effectiveIsDark, mergedTheme, resolvedBg])

  useEffect(() => {
    const font = mergedTheme.fontFamily?.trim()
    if (!font) return
    return acquireGoogleFont(font)
  }, [mergedTheme.fontFamily])

  const previewBgStyle: CSSProperties = {
    ...rootCssVars,
    fontFamily: 'var(--vtsuru-page-font-family, inherit)',
    backgroundColor:
      resolvedBg?.type === 'color'
        ? resolvedBg.color
        : effectiveIsDark
          ? templateDef.previewSwatches[0]
          : templateDef.previewSwatches[0],
    backgroundImage:
      resolvedBg?.type === 'image' && resolvedBg.imagePath
        ? `linear-gradient(var(--user-page-bg-scrim, transparent), var(--user-page-bg-scrim, transparent)), url("${resolvedBg.imagePath}")`
        : undefined,
    backgroundSize: resolvedBg?.type === 'image' ? 'var(--user-page-bg-size, cover)' : undefined,
    backgroundPosition: 'center',
  }

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-muted/40">
      {/* 视口控制栏 */}
      <div className="h-10 shrink-0 border-b border-border bg-card/70 px-3 flex-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="outline">{templateDef.name}</Badge>
          <span className="text-[11px] text-muted-foreground truncate hidden sm:inline">
            {effectiveIsDark ? '深色模式' : '浅色模式'} · {templateDef.shellLabel}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <SimpleTooltip content="桌面端全宽视口 (100%)">
            <Button
              variant={viewport === 'desktop' ? 'secondary' : 'ghost'}
              size="icon-xs"
              onClick={() => setViewport('desktop')}
              aria-label="桌面视口"
            >
              <Monitor className="size-3.5" />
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
          <Button
            variant="outline"
            size="xs"
            onClick={onOpenDraftPreview}
            className="ml-1"
          >
            <ExternalLink className="size-3" />
            <span>真实全屏预览</span>
          </Button>
        </div>
      </div>

      {/* 实时预览画布 */}
      <div className="flex-1 min-h-0 overflow-auto scrollbar-thin p-4 md:p-6 flex justify-center">
        <div
          data-site-template={templateId}
          className={`page-root w-full transition-[max-width] duration-150 rounded-xl border border-border shadow-lg overflow-hidden flex flex-col ${
            viewport === 'mobile' ? 'max-w-[375px]' : 'max-w-4xl'
          }`}
          style={previewBgStyle}
        >
          {/* 模拟整站壳层导航条 */}
          <div className="border-b border-border bg-card/85 backdrop-blur-md px-4 py-2.5 flex-between gap-2">
            <span className="text-xs font-semibold text-foreground truncate">
              {activePage.title || '频道主页'}
            </span>
            <div className="flex items-center gap-1.5">
              <Badge
                variant="secondary"
                className="text-[10px]"
              >
                {templateDef.shellLabel}
              </Badge>
            </div>
          </div>

          {/* 页面正文 */}
          <div
            className="flex-1 p-4 md:p-6 mx-auto w-full space-y-3"
            style={{ maxWidth: mergedTheme.pageMaxWidth || '820px' }}
            onClick={() => onSelectBlock(null)}
          >
            {activePage.mode === 'custom' ? (
              <div className="rounded-[var(--radius)] border border-dashed border-primary/60 bg-card p-6 text-center space-y-3">
                <Code2 className="size-8 mx-auto text-primary" />
                <div className="text-sm font-semibold text-foreground">
                  当前页面为自定义 React (.tsx) 沙箱模式
                </div>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  当前源码长度 {activePage.custom?.tsxSource?.length ?? 0} 字符。可使用 Monaco
                  编辑源码，或点击「真实全屏预览」在独立沙箱运行。
                </p>
                <div className="flex-center gap-2">
                  <Button
                    variant="brand"
                    onClick={onOpenCustomPageCode}
                  >
                    <Code2 className="size-3.5" />
                    编辑 .tsx 代码
                  </Button>
                  <Button
                    variant="outline"
                    onClick={onOpenDraftPreview}
                  >
                    <ExternalLink className="size-3.5" />
                    打开沙箱预览
                  </Button>
                </div>
              </div>
            ) : activePage.mode === 'legacy' || activePage.mode === 'contrib' ? (
              <div className="rounded-[var(--radius)] border border-border bg-card p-6 text-center space-y-2">
                <div className="text-sm font-semibold text-foreground">
                  {activePage.mode === 'legacy' ? '经典档案主页视图' : '社区投稿展示视图'}
                </div>
                <p className="text-xs text-muted-foreground">
                  该模式由系统自动排版账号资料与已启用功能模块，仍完整继承当前所选整站模板与主题变量。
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
                      e.stopPropagation()
                      onSelectBlock(block.id)
                    }}
                    className={`relative rounded-[var(--radius)] cursor-pointer transition-all ${
                      block.hidden ? 'opacity-40' : ''
                    } ${
                      selected
                        ? 'ring-2 ring-[var(--brand)] ring-offset-2 ring-offset-transparent'
                        : 'hover:ring-1 hover:ring-[var(--brand)]/60'
                    }`}
                  >
                    {selected ? (
                      <span className="pointer-events-none absolute -top-2.5 right-2 z-10 rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                        {BLOCK_CATALOG_MAP[block.type]?.label ?? block.type}
                      </span>
                    ) : null}
                    <BlockPreviewContent block={block} />
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
