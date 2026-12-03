import {
  ColorPicker,
  FormField,
  GoogleFontPicker,
  NumberField,
  SettingRow,
  Switch,
} from '@vtsuru/ui'
import { useId } from 'react'

import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { SectionCard } from './SectionCard'

const colors = [
  { key: 'windowBackgroundColor', label: '窗口背景' },
  { key: 'backgroundColor', label: '礼物卡片背景' },
  { key: 'textColor', label: '文字颜色' },
  { key: 'highlightColor', label: '金额颜色' },
] as const

const dimensions = [
  { key: 'fontSize', label: '字号（px）', min: 10, max: 48 },
  { key: 'borderRadius', label: '圆角（px）', min: 0, max: 40 },
  { key: 'itemSpacing', label: '卡片间距（px）', min: 0, max: 32 },
  { key: 'maxItemCount', label: '最多显示礼物条数', min: 1, max: 300 },
  { key: 'autoDisappearTime', label: '礼物保留时长（秒，0 为常驻）', min: 0, max: 3600 },
] as const

const switches = [
  { key: 'showGiftList', title: '显示礼物流水' },
  { key: 'showRanking', title: '显示排行与在场名单' },
  { key: 'showAvatar', title: '显示头像' },
  { key: 'showPrice', title: '显示金额' },
  { key: 'showTime', title: '显示收到时间' },
  { key: 'showScrollbar', title: '显示滚动条' },
  { key: 'compactMode', title: '紧凑模式' },
  { key: 'interactive', title: '允许鼠标操作' },
  { key: 'alwaysOnTop', title: '窗口置顶' },
  { key: 'contentProtected', title: '禁止被屏幕捕获' },
] as const

export function GiftWindowAppearancePanel() {
  const fieldId = useId()
  const settings = useOverlayWindowStore((state) => state.giftSettings)
  const update = useOverlayWindowStore((state) => state.updateGiftSettings)
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <SectionCard title="窗口外观">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="字体">
            <GoogleFontPicker
              value={settings.fontFamily}
              onChange={(fontFamily) => void update({ fontFamily })}
            />
          </FormField>
          <FormField
            label="窗口不透明度（%）"
            htmlFor={`${fieldId}-opacity`}
          >
            <NumberField
              id={`${fieldId}-opacity`}
              min={10}
              max={100}
              value={Math.round(settings.opacity * 100)}
              onValueChange={(value) => value !== null && void update({ opacity: value / 100 })}
            />
          </FormField>
          {colors.map(({ key, label }) => (
            <FormField
              key={key}
              label={label}
            >
              <ColorPicker
                ariaLabel={label}
                value={settings[key]}
                onChange={(value) => void update({ [key]: value })}
              />
            </FormField>
          ))}
          {dimensions.map(({ key, label, min, max }) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`${fieldId}-${key}`}
            >
              <NumberField
                id={`${fieldId}-${key}`}
                min={min}
                max={max}
                value={settings[key]}
                onValueChange={(value) => value !== null && void update({ [key]: value })}
              />
            </FormField>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="礼物窗显示与交互">
        <div className="space-y-2">
          {switches.map(({ key, title }) => (
            <SettingRow
              key={key}
              title={title}
              variant="line"
            >
              <Switch
                aria-label={title}
                checked={settings[key]}
                onCheckedChange={(value) => void update({ [key]: value })}
              />
            </SettingRow>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
