import { FileKind } from '@vtsuru/api/generated'
import {
  extractThemeFromImage,
  PAGE_BORDER_STRENGTHS,
  PAGE_BORDER_STYLES,
  PAGE_CONTROL_SIZES,
  PAGE_SHADOW_LEVELS,
  PAGE_SPACING_LEVELS,
  resolveSiteTemplateId,
  SITE_TEMPLATES,
  type ExtractedThemePalette,
  type PageBackgroundBlurMode,
  type PageBackgroundImageFit,
  type PageBackgroundScrimMode,
  type PageBackgroundType,
  type PageBorderStrength,
  type PageBorderStyle,
  type PageControlSize,
  type PageShadowLevel,
  type PageSpacingLevel,
  type PageThemeMode,
  type UserPageBackgroundConfig,
  type UserPageConfig,
  type UserPagesSettings,
  type UserPageThemeConfig,
} from '@vtsuru/scene-core/user-page'
import {
  Badge,
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  Popconfirm,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { Check, Code2, Sparkles, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { FileAssetField } from './block-inspectors/inspectorShared'
import { inspectCustomCssAsync } from './cssAstGuard'
import { resolveBuilderFileUrl, resolveFileModelUrl } from './fileResources'
import { HOME_PAGE_KEY } from './useUserPageBuilder'

interface ThemeDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: UserPagesSettings
  activePageKey: string
  activePage: UserPageConfig
  onSelectTemplate: (templateId: string) => void
  onUpdateTheme: (patch: Partial<UserPageThemeConfig>, scope: 'global' | 'page') => void
  onUpdateBackground: (patch: Partial<UserPageBackgroundConfig>, scope: 'global' | 'page') => void
  onClearAppearanceScope: (scope: 'global' | 'page') => void
  onOpenGlobalCssModal: () => void
}

interface PresetThemeItem {
  id: string
  name: string
  primaryColor: string
  backgroundColor: string
  textColor: string
  mode: PageThemeMode
  radius: number
  spacing: PageSpacingLevel
}

const PRESET_THEMES: PresetThemeItem[] = [
  {
    id: 'minimal',
    name: '极简黑白',
    primaryColor: '#18181b',
    backgroundColor: '#ffffff',
    textColor: '#18181b',
    mode: 'light',
    radius: 12,
    spacing: 'normal',
  },
  {
    id: 'midnight',
    name: '暗夜沉浸',
    primaryColor: '#6366f1',
    backgroundColor: '#09090b',
    textColor: '#fafafa',
    mode: 'dark',
    radius: 14,
    spacing: 'normal',
  },
  {
    id: 'sakura',
    name: '甜系樱粉',
    primaryColor: '#ec4899',
    backgroundColor: '#fff1f5',
    textColor: '#27272a',
    mode: 'light',
    radius: 16,
    spacing: 'normal',
  },
  {
    id: 'cyber',
    name: '赛博幻境',
    primaryColor: '#06b6d4',
    backgroundColor: '#0b1120',
    textColor: '#e2e8f0',
    mode: 'dark',
    radius: 14,
    spacing: 'relaxed',
  },
  {
    id: 'mint',
    name: '薄荷葱翠',
    primaryColor: '#10b981',
    backgroundColor: '#f2fbf7',
    textColor: '#1f2937',
    mode: 'light',
    radius: 14,
    spacing: 'normal',
  },
  {
    id: 'amber',
    name: '暖阳落霞',
    primaryColor: '#f59e0b',
    backgroundColor: '#fffbf0',
    textColor: '#292524',
    mode: 'light',
    radius: 16,
    spacing: 'normal',
  },
]

const BORDER_STRENGTH_LABELS: Record<PageBorderStrength, string> = {
  none: '无边框',
  subtle: '极细',
  normal: '标准',
  strong: '加粗',
}

const BORDER_STYLE_LABELS: Record<PageBorderStyle, string> = {
  solid: '实线',
  dashed: '虚线',
}

const SHADOW_LABELS: Record<PageShadowLevel, string> = {
  none: '无阴影',
  subtle: '微弱',
  normal: '标准',
  floating: '悬浮',
}

const SPACING_LABELS: Record<PageSpacingLevel, string> = {
  compact: '紧凑',
  normal: '标准',
  relaxed: '宽松',
}

const CONTROL_SIZE_LABELS: Record<PageControlSize, string> = {
  compact: '紧凑',
  normal: '标准',
  comfortable: '舒适',
}

export function ThemeDrawer({
  open,
  onOpenChange,
  settings,
  activePageKey,
  activePage,
  onSelectTemplate,
  onUpdateTheme,
  onUpdateBackground,
  onClearAppearanceScope,
  onOpenGlobalCssModal,
}: ThemeDrawerProps) {
  const { account } = useAccount()
  const isHome = activePageKey === HOME_PAGE_KEY
  const [scope, setScope] = useState<'global' | 'page'>('global')
  const [prevKey, setPrevKey] = useState(activePageKey)
  if (prevKey !== activePageKey) {
    setPrevKey(activePageKey)
    if (activePageKey === HOME_PAGE_KEY) setScope('global')
  }

  const effectiveScope: 'global' | 'page' = isHome ? 'global' : scope
  const activeTemplateId = resolveSiteTemplateId(settings.siteTemplate)
  const theme = (effectiveScope === 'page' ? activePage.theme : settings.theme) ?? {}
  const bg = (effectiveScope === 'page' ? activePage.background : settings.background) ?? {}

  const [extracting, setExtracting] = useState(false)
  const [extracted, setExtracted] = useState<ExtractedThemePalette | null>(null)
  const extractFileInputRef = useRef<HTMLInputElement | null>(null)
  const [cssIssuesCount, setCssIssuesCount] = useState<number>(0)

  useEffect(() => {
    const raw = settings.customCss?.trim() ?? ''
    if (!raw) {
      queueMicrotask(() => setCssIssuesCount(0))
      return
    }
    let cancelled = false
    void inspectCustomCssAsync(raw, 64 * 1024).then((res) => {
      if (!cancelled) setCssIssuesCount(res.issues.length)
      return undefined
    })
    return () => {
      cancelled = true
    }
  }, [settings.customCss])

  const avatarUrl = resolveBuilderFileUrl(account?.streamerInfo?.faceUrl || account?.avatarUrl)
  const bgImageUrl =
    resolveFileModelUrl(bg.pageBackgroundImageFile) ||
    resolveBuilderFileUrl(bg.pageBackgroundImageUrl)

  const runExtractFromUrl = async (url: string, label: string) => {
    if (!url) {
      toast.warning(`未找到${label}图片`)
      return
    }
    setExtracting(true)
    try {
      const palette = await extractThemeFromImage(url)
      setExtracted(palette)
      toast.success(`已从${label}提取主题配色！`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '色彩分析失败')
    } finally {
      setExtracting(false)
    }
  }

  const handleExtractLocalFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const objUrl = URL.createObjectURL(file)
    try {
      await runExtractFromUrl(objUrl, '本地图片')
    } finally {
      URL.revokeObjectURL(objUrl)
    }
  }

  const applyExtractedPalette = (mode: 'light' | 'dark') => {
    if (!extracted) return
    onUpdateTheme(
      {
        primaryColor: extracted.primaryColor,
        backgroundColor:
          mode === 'dark' ? extracted.backgroundColorDark : extracted.backgroundColorLight,
        textColor: mode === 'dark' ? extracted.textColorDark : extracted.textColorLight,
        pageThemeMode: mode,
      },
      effectiveScope,
    )
    toast.success(`已套用提取的${mode === 'dark' ? '深色' : '浅色'}方案`)
  }

  const applyPreset = (preset: PresetThemeItem) => {
    onUpdateTheme(
      {
        primaryColor: preset.primaryColor,
        backgroundColor: preset.backgroundColor,
        textColor: preset.textColor,
        pageThemeMode: preset.mode,
        radius: preset.radius,
        spacing: preset.spacing,
      },
      effectiveScope,
    )
    toast.success(`已应用「${preset.name}」预设`)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg p-0 gap-0 flex flex-col"
      >
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle>整站模板与主题外观</SheetTitle>
          <SheetDescription>
            选择整站皮肤并细调色彩、排版与背景，支持全局配置与子页专属覆盖。
          </SheetDescription>
        </SheetHeader>

        {/* 作用域切换 bar */}
        <div className="px-4 py-2.5 border-b border-border bg-muted/40">
          {isHome ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="default">全局外观</Badge>
              <span>配置将应用到主页，并作为未单独覆盖的子页默认外观。</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex-between gap-2">
                <span className="text-xs font-medium text-foreground">当前配置作用域</span>
                <ToggleGroup
                  value={[effectiveScope]}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next === 'global' || next === 'page') setScope(next)
                  }}
                >
                  <ToggleGroupItem value="global">全局默认</ToggleGroupItem>
                  <ToggleGroupItem value="page">本页专属 (/{activePageKey})</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <p className="text-[11px] text-muted-foreground m-0">
                {effectiveScope === 'page'
                  ? '仅对当前子页面生效，覆盖全局主题与背景设置。'
                  : '编辑整站通用外观，所有未设专属样式的页面均继承此配置。'}
              </p>
            </div>
          )}
        </div>

        <Tabs
          defaultValue="templates"
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="px-4 pt-3">
            <TabsList className="w-full">
              <TabsTrigger value="templates">整站模板 (7)</TabsTrigger>
              <TabsTrigger value="theme">色彩与质感</TabsTrigger>
              <TabsTrigger value="background">背景与遮罩</TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="flex-1 min-h-0 px-4 py-3">
            {/* 7 套整站模板 */}
            <TabsContent
              value="templates"
              className="m-0 space-y-2.5"
            >
              {SITE_TEMPLATES.map((tpl) => {
                const selected = tpl.id === activeTemplateId
                return (
                  <div
                    key={tpl.id}
                    onClick={() => onSelectTemplate(tpl.id)}
                    className={`rounded-lg border p-3 cursor-pointer transition-colors space-y-2 ${
                      selected
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                        : 'border-border bg-card hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">{tpl.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {tpl.englishName}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{tpl.tagline}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant="outline">{tpl.shellLabel}</Badge>
                        {selected ? (
                          <span className="size-5 rounded-full bg-[var(--brand)] text-white flex-center">
                            <Check className="size-3" />
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {tpl.previewSwatches.map((hex) => (
                        <span
                          key={`${tpl.id}-${hex}`}
                          className="h-3.5 w-8 rounded-sm border border-border/60"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </TabsContent>

            {/* 色彩、提取、预设与质感 */}
            <TabsContent
              value="theme"
              className="m-0 space-y-4"
            >
              {/* 智能色彩提取 */}
              <div className="rounded-lg border border-dashed border-border bg-primary/5 p-3 space-y-2.5">
                <div className="flex-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    <span>智能图片取色</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={extracting || !avatarUrl}
                      onClick={() => void runExtractFromUrl(avatarUrl, '头像')}
                    >
                      从头像提取
                    </Button>
                    {bgImageUrl ? (
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={extracting}
                        onClick={() => void runExtractFromUrl(bgImageUrl, '背景图')}
                      >
                        从背景提取
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={extracting}
                      onClick={() => extractFileInputRef.current?.click()}
                    >
                      <Upload className="size-3" />
                      选图提取
                    </Button>
                    <input
                      ref={extractFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleExtractLocalFile(e)}
                    />
                  </div>
                </div>

                {extracted ? (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <div className="flex-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span
                          className="size-3.5 rounded-full border border-border"
                          style={{ backgroundColor: extracted.primaryColor }}
                        />
                        <span>主色 {extracted.primaryColor}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => applyExtractedPalette('light')}
                        >
                          套用浅色
                        </Button>
                        <Button
                          variant="brand"
                          size="xs"
                          onClick={() => applyExtractedPalette('dark')}
                        >
                          套用深色
                        </Button>
                      </div>
                    </div>
                    {extracted.swatches.length > 0 ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-muted-foreground">色板：</span>
                        {extracted.swatches.map((hex) => (
                          <Button
                            key={hex}
                            variant="outline"
                            size="icon-xs"
                            style={{ backgroundColor: hex }}
                            aria-label={`应用主色 ${hex}`}
                            onClick={() => {
                              onUpdateTheme({ primaryColor: hex }, effectiveScope)
                              toast.info(`已设为主色 ${hex}`)
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* 精选主题预设 */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted-foreground">精选预设配色</div>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_THEMES.map((preset) => (
                    <Button
                      key={preset.id}
                      variant="outline"
                      className="h-auto flex-col items-stretch p-1.5 text-left font-normal"
                      onClick={() => applyPreset(preset)}
                    >
                      <div
                        className="h-8 rounded border border-border flex-between px-2 mb-1"
                        style={{ backgroundColor: preset.backgroundColor }}
                      >
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: preset.primaryColor }}
                        />
                        <span
                          className="text-xs font-bold"
                          style={{ color: preset.textColor }}
                        >
                          Aa
                        </span>
                      </div>
                      <span className="text-[11px] text-center font-medium text-foreground">
                        {preset.name}
                      </span>
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <FormField label="明暗模式">
                  <Select
                    value={theme.pageThemeMode ?? 'auto'}
                    onValueChange={(val) => {
                      if (val)
                        onUpdateTheme({ pageThemeMode: val as PageThemeMode }, effectiveScope)
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">跟随系统 / 模板默认</SelectItem>
                      <SelectItem value="light">强制浅色</SelectItem>
                      <SelectItem value="dark">强制深色</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="品牌主色">
                    <ColorPicker
                      value={theme.primaryColor ?? '#23ade5'}
                      onChange={(c) => onUpdateTheme({ primaryColor: c }, effectiveScope)}
                    />
                  </FormField>
                  <FormField label="卡片底色">
                    <ColorPicker
                      value={theme.backgroundColor ?? ''}
                      onChange={(c) => onUpdateTheme({ backgroundColor: c }, effectiveScope)}
                    />
                  </FormField>
                </div>

                <FormField label="主文字颜色（留空自动计算）">
                  <ColorPicker
                    value={theme.textColor ?? ''}
                    onChange={(c) => onUpdateTheme({ textColor: c }, effectiveScope)}
                  />
                </FormField>

                <SettingRow
                  variant="compact"
                  title="自动 WCAG 对比度保护"
                  description="自动修正低对比度文字颜色，确保可读性 >= 4.5:1"
                >
                  <Switch
                    size="sm"
                    checked={theme.autoTextContrast !== false}
                    onCheckedChange={(checked) =>
                      onUpdateTheme({ autoTextContrast: checked }, effectiveScope)
                    }
                  />
                </SettingRow>

                <FormField label="页面字体 (Google Fonts)">
                  <GoogleFontPicker
                    value={theme.fontFamily ?? ''}
                    onChange={(font) => onUpdateTheme({ fontFamily: font }, effectiveScope)}
                  />
                </FormField>
              </div>

              <Separator />

              <div className="space-y-3">
                <FormField
                  label="圆角半径"
                  extra={`${theme.radius ?? 8} px`}
                >
                  <Slider
                    min={0}
                    max={32}
                    step={1}
                    value={[theme.radius ?? 8]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 8) : v
                      onUpdateTheme({ radius: num }, effectiveScope)
                    }}
                  />
                </FormField>

                <FormField
                  label="卡片不透明度"
                  extra={`${theme.surfaceOpacity ?? 88}%`}
                >
                  <Slider
                    min={20}
                    max={100}
                    step={2}
                    value={[theme.surfaceOpacity ?? 88]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 88) : v
                      onUpdateTheme({ surfaceOpacity: num }, effectiveScope)
                    }}
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="边框强度">
                    <Select
                      value={theme.borderStrength ?? 'normal'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateTheme(
                            { borderStrength: val as PageBorderStrength },
                            effectiveScope,
                          )
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_BORDER_STRENGTHS.map((k) => (
                          <SelectItem
                            key={k}
                            value={k}
                          >
                            {BORDER_STRENGTH_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="边框线型">
                    <Select
                      value={theme.borderStyle ?? 'solid'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateTheme({ borderStyle: val as PageBorderStyle }, effectiveScope)
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_BORDER_STYLES.map((k) => (
                          <SelectItem
                            key={k}
                            value={k}
                          >
                            {BORDER_STYLE_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="阴影层级">
                    <Select
                      value={theme.shadowLevel ?? 'normal'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateTheme({ shadowLevel: val as PageShadowLevel }, effectiveScope)
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SHADOW_LEVELS.map((k) => (
                          <SelectItem
                            key={k}
                            value={k}
                          >
                            {SHADOW_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="区块间距">
                    <Select
                      value={theme.spacing ?? 'normal'}
                      onValueChange={(val) => {
                        if (val) onUpdateTheme({ spacing: val as PageSpacingLevel }, effectiveScope)
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SPACING_LEVELS.map((k) => (
                          <SelectItem
                            key={k}
                            value={k}
                          >
                            {SPACING_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="控件尺寸">
                    <Select
                      value={theme.controlSize ?? 'normal'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateTheme({ controlSize: val as PageControlSize }, effectiveScope)
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_CONTROL_SIZES.map((k) => (
                          <SelectItem
                            key={k}
                            value={k}
                          >
                            {CONTROL_SIZE_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="内容最大宽度">
                    <Input
                      value={theme.pageMaxWidth ?? '820px'}
                      placeholder="例如 900px 或 100%"
                      onChange={(e) =>
                        onUpdateTheme({ pageMaxWidth: e.target.value }, effectiveScope)
                      }
                    />
                  </FormField>
                </div>

                <SettingRow
                  variant="card"
                  title="全局自定义 CSS"
                  description={
                    cssIssuesCount > 0
                      ? `发现 ${cssIssuesCount} 项 AST 安全告警，请检查修改`
                      : settings.customCss?.trim()
                        ? '已通过 AST 安全校验并生效于全部页面'
                        : '补充自定义样式覆写（上限 64 KiB）'
                  }
                >
                  <Button
                    variant={cssIssuesCount > 0 ? 'destructive' : 'outline'}
                    size="xs"
                    onClick={onOpenGlobalCssModal}
                  >
                    <Code2 className="size-3.5" />
                    编辑 CSS
                  </Button>
                </SettingRow>
              </div>
            </TabsContent>

            {/* 背景与遮罩 */}
            <TabsContent
              value="background"
              className="m-0 space-y-3"
            >
              <FormField label="背景类型">
                <Select
                  value={bg.pageBackgroundType ?? 'none'}
                  onValueChange={(val) => {
                    if (val)
                      onUpdateBackground(
                        { pageBackgroundType: val as PageBackgroundType },
                        effectiveScope,
                      )
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {effectiveScope === 'page' ? '继承全局背景设置' : '跟随模板默认背景'}
                    </SelectItem>
                    <SelectItem value="color">纯色背景</SelectItem>
                    <SelectItem value="image">自定义背景图片</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {bg.pageBackgroundType === 'color' ? (
                <FormField label="背景颜色">
                  <ColorPicker
                    value={bg.pageBackgroundColor ?? '#090d14'}
                    onChange={(c) => onUpdateBackground({ pageBackgroundColor: c }, effectiveScope)}
                  />
                </FormField>
              ) : null}

              {bg.pageBackgroundType === 'image' ? (
                <>
                  <FileAssetField
                    label="背景图片文件或 URL"
                    kind={FileKind.Image}
                    fileValue={bg.pageBackgroundImageFile}
                    urlValue={bg.pageBackgroundImageUrl ?? ''}
                    onFileChange={(f) =>
                      onUpdateBackground(
                        { pageBackgroundImageFile: f ? { path: f.path } : null },
                        effectiveScope,
                      )
                    }
                    onUrlChange={(url) =>
                      onUpdateBackground({ pageBackgroundImageUrl: url }, effectiveScope)
                    }
                  />
                  <FormField label="铺放方式">
                    <Select
                      value={bg.pageBackgroundImageFit ?? 'cover'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateBackground(
                            { pageBackgroundImageFit: val as PageBackgroundImageFit },
                            effectiveScope,
                          )
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cover">裁切铺满 (cover)</SelectItem>
                        <SelectItem value="contain">完整包含 (contain)</SelectItem>
                        <SelectItem value="fill">拉伸填充 (fill)</SelectItem>
                        <SelectItem value="none">原始尺寸 (none)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </>
              ) : null}

              <FormField label="模糊与毛玻璃模式">
                <Select
                  value={bg.pageBackgroundBlurMode ?? 'none'}
                  onValueChange={(val) => {
                    if (val)
                      onUpdateBackground(
                        { pageBackgroundBlurMode: val as PageBackgroundBlurMode },
                        effectiveScope,
                      )
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">不启用模糊</SelectItem>
                    <SelectItem value="background">背景层模糊</SelectItem>
                    <SelectItem value="glass">卡片毛玻璃穿透</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {bg.pageBackgroundBlurMode && bg.pageBackgroundBlurMode !== 'none' ? (
                <FormField
                  label="模糊半径"
                  extra={`${bg.pageBackgroundBlur ?? 14} px`}
                >
                  <Slider
                    min={0}
                    max={40}
                    step={1}
                    value={[bg.pageBackgroundBlur ?? 14]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 14) : v
                      onUpdateBackground({ pageBackgroundBlur: num }, effectiveScope)
                    }}
                  />
                </FormField>
              ) : null}

              <FormField label="遮罩基色">
                <Select
                  value={bg.pageBackgroundScrimMode ?? 'auto'}
                  onValueChange={(val) => {
                    if (val)
                      onUpdateBackground(
                        { pageBackgroundScrimMode: val as PageBackgroundScrimMode },
                        effectiveScope,
                      )
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">自动适配明暗</SelectItem>
                    <SelectItem value="black">深色压暗</SelectItem>
                    <SelectItem value="white">浅色提亮</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField
                label="遮罩强度"
                extra={`${bg.pageBackgroundScrimStrength ?? 35}%`}
              >
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[bg.pageBackgroundScrimStrength ?? 35]}
                  onValueChange={(v) => {
                    const num = Array.isArray(v) ? (v[0] ?? 35) : v
                    onUpdateBackground({ pageBackgroundScrimStrength: num }, effectiveScope)
                  }}
                />
              </FormField>

              <SettingRow
                variant="compact"
                title="背景覆盖侧边导航"
              >
                <Switch
                  size="sm"
                  checked={bg.pageBackgroundCoverSidebar !== false}
                  onCheckedChange={(checked) =>
                    onUpdateBackground({ pageBackgroundCoverSidebar: checked }, effectiveScope)
                  }
                />
              </SettingRow>
            </TabsContent>
          </ScrollArea>
        </Tabs>

        <SheetFooter className="border-t border-border px-4 py-3 flex-between sm:justify-between">
          <Popconfirm
            title={effectiveScope === 'page' ? '重置本页专属样式？' : '清空全局主题与背景配置？'}
            destructive
            confirmText="确认重置"
            onConfirm={() => {
              onClearAppearanceScope(effectiveScope)
              toast.success('已重置样式配置')
            }}
          >
            <Button
              variant="destructive"
              size="xs"
            >
              <Trash2 className="size-3.5" />
              {effectiveScope === 'page' ? '恢复继承全局' : '重置全局外观'}
            </Button>
          </Popconfirm>
          <Button
            variant="brand"
            size="xs"
            onClick={() => onOpenChange(false)}
          >
            <Check className="size-3.5" />
            完成
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
