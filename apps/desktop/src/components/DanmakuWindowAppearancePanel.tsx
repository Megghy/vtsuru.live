import { ColorPicker, FormField, Input, NumberField, SettingRow, Switch } from '@vtsuru/ui'
import { useId } from 'react'

import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { SectionCard } from './SectionCard'

const colors = [
  { key: 'windowBackgroundColor', label: '窗口背景' },
  { key: 'backgroundColor', label: '弹幕卡片背景' },
  { key: 'textColor', label: '文字颜色' },
  { key: 'shadowColor', label: '文字阴影颜色' },
] as const
const measures = [
  { key: 'borderRadius', label: '卡片圆角（px）', min: 0, max: 40 },
  { key: 'itemSpacing', label: '卡片间距（px）', min: 0, max: 32 },
  { key: 'autoDisappearSeconds', label: '弹幕保留时长（秒，0 为常驻）', min: 0, max: 3600 },
  { key: 'animationDuration', label: '入场动画时长（ms）', min: 0, max: 1000 },
] as const
const displaySwitches = [
  { key: 'showAvatar', label: '显示头像' },
  { key: 'showUsername', label: '显示用户名' },
  { key: 'showMedal', label: '显示粉丝牌' },
  { key: 'showGuardBadge', label: '显示大航海标志' },
  { key: 'reverseOrder', label: '最新弹幕置顶' },
  { key: 'enableShadow', label: '显示文字阴影' },
  { key: 'enableAnimation', label: '播放入场动画' },
] as const
const statsSwitches = [
  { key: 'showStatusBar', label: '显示状态栏' },
  { key: 'showWatchedCount', label: '显示累计观看' },
  { key: 'showLikeCount', label: '显示点赞数' },
  { key: 'showOnlineCount', label: '显示在线观众数' },
  { key: 'showIncome', label: '显示本场收益' },
] as const

function AppearanceFields() {
  const settings = useOverlayWindowStore((state) => state.danmakuSettings)
  const update = useOverlayWindowStore((state) => state.updateDanmakuSettings)
  const id = useId()
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField
        label="窗口不透明度（%）"
        htmlFor={`${id}-opacity`}
      >
        <NumberField
          id={`${id}-opacity`}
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
      {measures.map(({ key, label, min, max }) => (
        <FormField
          key={key}
          label={label}
          htmlFor={`${id}-${key}`}
        >
          <NumberField
            id={`${id}-${key}`}
            min={min}
            max={max}
            value={settings[key]}
            onValueChange={(value) => value !== null && void update({ [key]: value })}
          />
        </FormField>
      ))}
    </div>
  )
}

export function DanmakuWindowAppearancePanel() {
  const settings = useOverlayWindowStore((state) => state.danmakuSettings)
  const update = useOverlayWindowStore((state) => state.updateDanmakuSettings)
  const id = useId()
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <SectionCard title="颜色与间距">
        <AppearanceFields />
      </SectionCard>
      <div className="grid gap-4">
        <SectionCard title="弹幕显示">
          <div className="grid gap-x-4 sm:grid-cols-2">
            {displaySwitches.map(({ key, label }) => (
              <SettingRow
                key={key}
                title={label}
                variant="line"
              >
                <Switch
                  aria-label={label}
                  checked={settings[key]}
                  onCheckedChange={(value) => void update({ [key]: value })}
                />
              </SettingRow>
            ))}
          </div>
          {settings.style === 'text' && (
            <div className="mt-3 space-y-2">
              <SettingRow
                title="紧凑行距"
                variant="line"
              >
                <Switch
                  aria-label="紧凑行距"
                  checked={settings.textStyleCompact}
                  onCheckedChange={(textStyleCompact) => void update({ textStyleCompact })}
                />
              </SettingRow>
              <SettingRow
                title="显示事件类型"
                variant="line"
              >
                <Switch
                  aria-label="显示事件类型"
                  checked={settings.textStyleShowType}
                  onCheckedChange={(textStyleShowType) => void update({ textStyleShowType })}
                />
              </SettingRow>
              <FormField
                label="用户名分隔符"
                htmlFor={`${id}-separator`}
              >
                <Input
                  id={`${id}-separator`}
                  value={settings.textStyleNameSeparator}
                  onChange={(e) => void update({ textStyleNameSeparator: e.target.value })}
                />
              </FormField>
            </div>
          )}
        </SectionCard>
        <SectionCard title="实时数据">
          <div className="grid gap-x-4 sm:grid-cols-2">
            {statsSwitches.map(({ key, label }) => (
              <SettingRow
                key={key}
                title={label}
                variant="line"
              >
                <Switch
                  aria-label={label}
                  checked={settings[key]}
                  onCheckedChange={(value) => void update({ [key]: value })}
                />
              </SettingRow>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
