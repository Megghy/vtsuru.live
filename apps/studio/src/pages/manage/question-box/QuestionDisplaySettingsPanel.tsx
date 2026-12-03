import type { SettingQuestionDisplay } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  ColorPicker,
  CopyButton,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { ExternalLink, RotateCcw, Save } from 'lucide-react'

import {
  createDefaultQuestionDisplaySetting,
  QUESTION_DISPLAY_PRESETS,
  type FullQuestionDisplaySetting,
} from './types'

export function QuestionDisplaySettingsPanel({
  draft,
  isDirty,
  isSaving,
  obsUrl,
  cardSize,
  syncImagePreview,
  onUpdateDraft,
  onSaveDraft,
  onResetDraft,
  onCardSizeChange,
  onSyncImagePreviewChange,
}: {
  draft: FullQuestionDisplaySetting
  isDirty: boolean
  isSaving: boolean
  obsUrl: string
  cardSize: { width: number; height: number }
  syncImagePreview: boolean
  onUpdateDraft: (updater: (d: FullQuestionDisplaySetting) => void) => void
  onSaveDraft: () => Promise<boolean>
  onResetDraft: () => void
  onCardSizeChange: (next: { width: number; height: number }) => void
  onSyncImagePreviewChange: (val: boolean) => void
}) {
  return (
    <div className="flex flex-col h-full min-h-0 bg-card">
      <div className="flex-between min-h-14 px-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">投屏样式设置</span>
          <Badge variant={isDirty ? 'warning' : 'secondary'}>
            {isSaving ? '保存中' : isDirty ? '待保存' : '已同步'}
          </Badge>
        </div>
        <Button
          size="xs"
          variant="brand"
          disabled={!isDirty || isSaving}
          onClick={() => void onSaveDraft()}
        >
          <Save className="size-3.5" />
          保存
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-4 space-y-4">
          <Tabs defaultValue="style">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="style">外观预设与排版</TabsTrigger>
              <TabsTrigger value="obs">OBS 链接与画布</TabsTrigger>
            </TabsList>

            <TabsContent
              value="style"
              className="pt-3 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex-between">
                  <span className="text-xs font-semibold">视觉预设</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      const def = createDefaultQuestionDisplaySetting()
                      onUpdateDraft((d) => Object.assign(d, def))
                    }}
                  >
                    <RotateCcw className="size-3" />
                    重置
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {QUESTION_DISPLAY_PRESETS.map((preset) => {
                    const active =
                      draft.fontColor === preset.value.fontColor &&
                      draft.backgroundColor === preset.value.backgroundColor
                    return (
                      <Button
                        key={preset.name}
                        variant="outline"
                        className={`h-auto p-2 flex-col items-start text-left font-normal ${
                          active ? 'border-brand bg-brand-soft/40' : ''
                        }`}
                        onClick={() => onUpdateDraft((d) => Object.assign(d, preset.value))}
                      >
                        <div className="text-xs font-semibold text-foreground">{preset.name}</div>
                        <div className="text-[10px] text-muted-foreground line-clamp-1">
                          {preset.description}
                        </div>
                      </Button>
                    )
                  })}
                </div>
              </div>

              <Separator />

              <FormField label="内容字体">
                <GoogleFontPicker
                  value={draft.font ?? ''}
                  onChange={(family) =>
                    onUpdateDraft((d) => {
                      d.font = family || null
                    })
                  }
                />
              </FormField>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="内容字号 (px)">
                  <NumberField
                    min={12}
                    max={160}
                    value={draft.fontSize}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.fontSize = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="昵称字号 (px)">
                  <NumberField
                    min={12}
                    max={120}
                    value={draft.nameFontSize}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.nameFontSize = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="文字颜色">
                  <ColorPicker
                    value={`#${draft.fontColor}`}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.fontColor = hex.replace('#', '').toUpperCase()
                      })
                    }
                  />
                </FormField>
                <FormField label="昵称颜色">
                  <ColorPicker
                    value={`#${draft.nameFontColor}`}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.nameFontColor = hex.replace('#', '').toUpperCase()
                      })
                    }
                  />
                </FormField>
                <FormField label="卡片底色">
                  <ColorPicker
                    value={`#${draft.backgroundColor}`}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.backgroundColor = hex.replace('#', '').toUpperCase()
                      })
                    }
                  />
                </FormField>
                <FormField label="边框颜色">
                  <ColorPicker
                    value={`#${draft.borderColor}`}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.borderColor = hex.replace('#', '').toUpperCase()
                      })
                    }
                  />
                </FormField>
              </div>

              <FormField
                label="背景不透明度"
                extra={`${draft.backgroundOpacity}%`}
              >
                <Slider
                  min={0}
                  max={100}
                  value={draft.backgroundOpacity}
                  onValueChange={(val) => {
                    const n = Array.isArray(val) ? (val[0] ?? 95) : val
                    onUpdateDraft((d) => {
                      d.backgroundOpacity = n
                    })
                  }}
                />
              </FormField>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="内边距 (px)">
                  <NumberField
                    min={0}
                    max={96}
                    value={draft.contentPadding}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.contentPadding = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="圆角">
                  <NumberField
                    min={0}
                    max={64}
                    value={draft.borderRadius}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.borderRadius = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="边框">
                  <NumberField
                    min={0}
                    max={32}
                    value={draft.borderWidth}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.borderWidth = v
                        })
                    }}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="水平对齐">
                  <Select
                    value={String(draft.align)}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.align = Number(v) as SettingQuestionDisplay['align']
                        })
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">左对齐</SelectItem>
                      <SelectItem value="1">居中</SelectItem>
                      <SelectItem value="2">右对齐</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="垂直对齐">
                  <Select
                    value={String(draft.verticalAlign)}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.verticalAlign = Number(v) as SettingQuestionDisplay['verticalAlign']
                        })
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">顶部</SelectItem>
                      <SelectItem value="1">居中</SelectItem>
                      <SelectItem value="2">底部</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="space-y-1.5">
                <SettingRow
                  title="显示提问者昵称"
                  variant="line"
                >
                  <Switch
                    checked={draft.showUserName}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showUserName = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="显示提问附图"
                  variant="line"
                >
                  <Switch
                    checked={draft.showImage}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showImage = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="显示 VTsuru 标识"
                  variant="line"
                >
                  <Switch
                    checked={draft.showBrand}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showBrand = v
                      })
                    }
                  />
                </SettingRow>
              </div>
            </TabsContent>

            <TabsContent
              value="obs"
              className="pt-3 space-y-3"
            >
              <FormField label="OBS 浏览器源链接">
                <div className="flex items-center gap-1.5">
                  <Input
                    readOnly
                    value={obsUrl}
                    className="font-mono flex-1"
                  />
                  <CopyButton
                    text={obsUrl}
                    toastMessage="OBS 投屏地址已复制"
                  />
                </div>
              </FormField>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                新窗口预览 OBS 源
              </Button>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="画布宽 (px)">
                  <NumberField
                    min={240}
                    max={3840}
                    value={cardSize.width}
                    onValueChange={(v) => {
                      if (v !== null) onCardSizeChange({ ...cardSize, width: v })
                    }}
                  />
                </FormField>
                <FormField label="画布高 (px)">
                  <NumberField
                    min={180}
                    max={2160}
                    value={cardSize.height}
                    onValueChange={(v) => {
                      if (v !== null) onCardSizeChange({ ...cardSize, height: v })
                    }}
                  />
                </FormField>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 720, height: 480 })}
                >
                  3:2 (720×480)
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 800, height: 450 })}
                >
                  16:9 (800×450)
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 600, height: 600 })}
                >
                  1:1 (600×600)
                </Button>
              </div>

              <SettingRow
                title="实时滚动同步"
                description="滑动预览正文时自动同步 OBS 源滚动位置"
                variant="compact"
              >
                <Switch
                  checked={draft.syncScroll}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.syncScroll = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="同步图片放大展示"
                description="点击附图放大时同步通知 OBS 源放大展示"
                variant="compact"
              >
                <Switch
                  checked={syncImagePreview}
                  onCheckedChange={onSyncImagePreviewChange}
                />
              </SettingRow>

              {isDirty ? (
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={onResetDraft}
                  >
                    还原
                  </Button>
                  <Button
                    size="xs"
                    variant="brand"
                    disabled={isSaving}
                    onClick={() => void onSaveDraft()}
                  >
                    保存同步
                  </Button>
                </div>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </div>
  )
}
