import type { SettingQuestionDisplay } from '@vtsuru/api/generated'
import {
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
} from '@vtsuru/ui'
import { RotateCcw } from 'lucide-react'
import { useId } from 'react'

import {
  createDefaultQuestionDisplaySetting,
  QUESTION_DISPLAY_PRESETS,
  type FullQuestionDisplaySetting,
} from './types'

export function QuestionDisplayStyleFields({
  draft,
  onUpdateDraft,
}: {
  draft: FullQuestionDisplaySetting
  onUpdateDraft: (updater: (draft: FullQuestionDisplaySetting) => void) => void
}) {
  const radiusId = useId()
  return (
    <div className="space-y-4">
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
        <FormField
          label="圆角"
          htmlFor={radiusId}
        >
          <NumberField
            id={radiusId}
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
    </div>
  )
}
