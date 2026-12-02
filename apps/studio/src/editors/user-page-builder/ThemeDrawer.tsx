import {
  PAGE_BORDER_STRENGTHS,
  PAGE_BORDER_STYLES,
  PAGE_CONTROL_SIZES,
  PAGE_SHADOW_LEVELS,
  PAGE_SPACING_LEVELS,
  resolveSiteTemplateId,
  SITE_TEMPLATES,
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
  type UserPagesSettings,
  type UserPageThemeConfig,
} from '@vtsuru/scene-core/user-page'
import {
  Badge,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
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
  SheetHeader,
  SheetTitle,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { Check } from 'lucide-react'

interface ThemeDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: UserPagesSettings
  onSelectTemplate: (templateId: string) => void
  onUpdateTheme: (patch: Partial<UserPageThemeConfig>) => void
  onUpdateBackground: (patch: Partial<UserPageBackgroundConfig>) => void
}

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
  onSelectTemplate,
  onUpdateTheme,
  onUpdateBackground,
}: ThemeDrawerProps) {
  const activeTemplateId = resolveSiteTemplateId(settings.siteTemplate)
  const theme = settings.theme ?? {}
  const bg = settings.background ?? {}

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
            选择整站皮肤并细调色彩、排版与背景，所有变更实时同步至预览画布。
          </SheetDescription>
        </SheetHeader>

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

            {/* 色彩、字体与质感 */}
            <TabsContent
              value="theme"
              className="m-0 space-y-4"
            >
              <div className="space-y-3">
                <FormField label="明暗模式">
                  <Select
                    value={theme.pageThemeMode ?? 'auto'}
                    onValueChange={(val) => {
                      if (val) onUpdateTheme({ pageThemeMode: val as PageThemeMode })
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
                      onChange={(c) => onUpdateTheme({ primaryColor: c })}
                    />
                  </FormField>
                  <FormField label="卡片底色">
                    <ColorPicker
                      value={theme.backgroundColor ?? ''}
                      onChange={(c) => onUpdateTheme({ backgroundColor: c })}
                    />
                  </FormField>
                </div>

                <FormField label="主文字颜色（留空自动计算）">
                  <ColorPicker
                    value={theme.textColor ?? ''}
                    onChange={(c) => onUpdateTheme({ textColor: c })}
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
                    onCheckedChange={(checked) => onUpdateTheme({ autoTextContrast: checked })}
                  />
                </SettingRow>

                <FormField label="页面字体 (Google Fonts)">
                  <GoogleFontPicker
                    value={theme.fontFamily ?? ''}
                    onChange={(font) => onUpdateTheme({ fontFamily: font })}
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
                      onUpdateTheme({ radius: num })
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
                      onUpdateTheme({ surfaceOpacity: num })
                    }}
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="边框强度">
                    <Select
                      value={theme.borderStrength ?? 'normal'}
                      onValueChange={(val) => {
                        if (val) onUpdateTheme({ borderStrength: val as PageBorderStrength })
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
                        if (val) onUpdateTheme({ borderStyle: val as PageBorderStyle })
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
                        if (val) onUpdateTheme({ shadowLevel: val as PageShadowLevel })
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
                        if (val) onUpdateTheme({ spacing: val as PageSpacingLevel })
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
                        if (val) onUpdateTheme({ controlSize: val as PageControlSize })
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
                      onChange={(e) => onUpdateTheme({ pageMaxWidth: e.target.value })}
                    />
                  </FormField>
                </div>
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
                    if (val) onUpdateBackground({ pageBackgroundType: val as PageBackgroundType })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">跟随模板默认背景</SelectItem>
                    <SelectItem value="color">纯色背景</SelectItem>
                    <SelectItem value="image">自定义背景图片</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {bg.pageBackgroundType === 'color' ? (
                <FormField label="背景颜色">
                  <ColorPicker
                    value={bg.pageBackgroundColor ?? '#090d14'}
                    onChange={(c) => onUpdateBackground({ pageBackgroundColor: c })}
                  />
                </FormField>
              ) : null}

              {bg.pageBackgroundType === 'image' ? (
                <>
                  <FormField label="背景图片 URL">
                    <Input
                      value={bg.pageBackgroundImageUrl ?? ''}
                      placeholder="https://..."
                      onChange={(e) =>
                        onUpdateBackground({ pageBackgroundImageUrl: e.target.value })
                      }
                    />
                  </FormField>
                  <FormField label="铺放方式">
                    <Select
                      value={bg.pageBackgroundImageFit ?? 'cover'}
                      onValueChange={(val) => {
                        if (val)
                          onUpdateBackground({
                            pageBackgroundImageFit: val as PageBackgroundImageFit,
                          })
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
                      onUpdateBackground({ pageBackgroundBlurMode: val as PageBackgroundBlurMode })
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
                      onUpdateBackground({ pageBackgroundBlur: num })
                    }}
                  />
                </FormField>
              ) : null}

              <FormField label="遮罩基色">
                <Select
                  value={bg.pageBackgroundScrimMode ?? 'auto'}
                  onValueChange={(val) => {
                    if (val)
                      onUpdateBackground({
                        pageBackgroundScrimMode: val as PageBackgroundScrimMode,
                      })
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
                    onUpdateBackground({ pageBackgroundScrimStrength: num })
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
                    onUpdateBackground({ pageBackgroundCoverSidebar: checked })
                  }
                />
              </SettingRow>
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}
