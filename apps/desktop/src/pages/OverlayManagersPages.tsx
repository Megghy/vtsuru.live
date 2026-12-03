import {
  Button,
  Checkbox,
  Empty,
  FormField,
  GoogleFontPicker,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { Coins, Lock, MessageSquare, RotateCcw, Sparkles, Unlock } from 'lucide-react'

import { DanmakuOverlayEntry, useVisibleDanmaku } from '../components/DanmakuOverlayEntry'
import { DanmakuWindowAppearancePanel } from '../components/DanmakuWindowAppearancePanel'
import { GiftWindowAppearancePanel } from '../components/GiftWindowAppearancePanel'
import { GiftWindowHistoryPanel } from '../components/GiftWindowHistoryPanel'
import { GiftWindowThankPanel } from '../components/GiftWindowThankPanel'
import { SectionCard } from '../components/SectionCard'
import { useGiftOverlayEntries } from '../stores/giftOverlayPresentation'
import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { useDesktopSettings } from '../stores/settingsStore'

export function DanmakuWindowManagerPage() {
  const open = useOverlayWindowStore((s) => s.danmakuOpen)
  const cfg = useOverlayWindowStore((s) => s.danmakuSettings)
  const feed = useOverlayWindowStore((s) => s.danmakuFeed)
  const shown = useVisibleDanmaku(feed, cfg)
  const preview = cfg.reverseOrder ? shown.slice(0, 15) : shown.slice(-15)
  const hideIncome = useDesktopSettings((state) => state.settings.hideIncomeAmount)
  const toggleWindow = useOverlayWindowStore((s) => s.toggleWindow)
  const toggleInteractive = useOverlayWindowStore((s) => s.toggleInteractive)
  const resetPosition = useOverlayWindowStore((s) => s.resetPosition)
  const update = useOverlayWindowStore((s) => s.updateDanmakuSettings)
  const pushTestEvent = useOverlayWindowStore((s) => s.pushTestEvent)

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="桌面弹幕悬浮窗"
        description="高透置顶悬浮窗配置，支持窗口穿透、捕获隐私保护及字号字体联动"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => pushTestEvent('danmaku')}
            >
              <Sparkles className="size-3.5 mr-1" />
              发送测试弹幕
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void toggleInteractive('danmaku')}
            >
              {cfg.interactive ? (
                <>
                  <Lock className="size-3.5 mr-1" />
                  锁定穿透
                </>
              ) : (
                <>
                  <Unlock className="size-3.5 mr-1" />
                  解除穿透
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void resetPosition('danmaku')}
            >
              <RotateCcw className="size-3.5 mr-1" />
              归位 (100,100)
            </Button>
            <Button
              size="sm"
              onClick={() => void toggleWindow('danmaku')}
            >
              <MessageSquare className="size-3.5 mr-1" />
              {open ? '关闭悬浮窗' : '打开悬浮窗'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="外观与穿透设置">
          <div className="flex flex-col gap-3">
            <FormField label="显示风格">
              <Select
                value={cfg.style}
                onValueChange={(v) => void update({ style: v as 'card' | 'text' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="card">半透明卡片</SelectItem>
                  <SelectItem value="text">极简无边框文字</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="弹窗字体 (Google Fonts / 本地)">
              <GoogleFontPicker
                value={cfg.fontFamily}
                onChange={(v) => void update({ fontFamily: v })}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="字号 (px)">
                <NumberField
                  min={10}
                  max={28}
                  value={cfg.fontSize}
                  onValueChange={(v) => void update({ fontSize: v ?? 13 })}
                />
              </FormField>
              <FormField label="最大保留条数">
                <NumberField
                  min={10}
                  max={300}
                  value={cfg.maxDanmakuCount}
                  onValueChange={(v) => void update({ maxDanmakuCount: v ?? 80 })}
                />
              </FormField>
            </div>

            <SettingRow title="窗口置顶">
              <Switch
                checked={cfg.alwaysOnTop}
                onCheckedChange={(v) => void update({ alwaysOnTop: v })}
              />
            </SettingRow>
            <SettingRow title="允许隐私捕获保护 (防 OBS 采集)">
              <Switch
                checked={cfg.contentProtected}
                onCheckedChange={(v) => void update({ contentProtected: v })}
              />
            </SettingRow>
            <SettingRow title="隐藏礼物与 SC 金额">
              <Switch
                checked={cfg.hideIncomeAmount}
                onCheckedChange={(v) => void update({ hideIncomeAmount: v })}
              />
            </SettingRow>
          </div>
        </SectionCard>

        <SectionCard title="弹幕预览">
          <FormField label="事件类型">
            <div className="mb-3 flex flex-wrap gap-3">
              {(
                [
                  ['danmaku', '弹幕'],
                  ['gift', '礼物'],
                  ['sc', 'SC'],
                  ['guard', '大航海'],
                  ['enter', '进场'],
                  ['like', '点赞'],
                ] as const
              ).map(([kind, label]) => (
                <label
                  key={kind}
                  className="flex items-center gap-2"
                >
                  <Checkbox
                    checked={cfg.filterTypes[kind]}
                    onCheckedChange={(checked) =>
                      void update({ filterTypes: { ...cfg.filterTypes, [kind]: checked } })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </FormField>
          {preview.length === 0 ? (
            <Empty description="暂无收到弹幕" />
          ) : (
            <div className="flex max-h-90 flex-col gap-1.5 overflow-y-auto scrollbar-thin">
              {preview.map((event) => (
                <DanmakuOverlayEntry
                  key={event.id}
                  event={event}
                  settings={cfg}
                  hideIncome={hideIncome}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>
      <DanmakuWindowAppearancePanel />
    </div>
  )
}

export function GiftWindowManagerPage() {
  const open = useOverlayWindowStore((s) => s.giftOpen)
  const cfg = useOverlayWindowStore((s) => s.giftSettings)
  const gifts = useOverlayWindowStore((s) => s.giftList)
  const { displayedGifts: giftList } = useGiftOverlayEntries(gifts, cfg)
  const toggleWindow = useOverlayWindowStore((s) => s.toggleWindow)
  const resetPosition = useOverlayWindowStore((s) => s.resetPosition)
  const update = useOverlayWindowStore((s) => s.updateGiftSettings)
  const pushTestEvent = useOverlayWindowStore((s) => s.pushTestEvent)

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="桌面礼物统计悬浮窗"
        description="支持按用户聚合礼物/SC/大航海金额与下播一键复制感谢名单"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => pushTestEvent('gift')}
            >
              <Sparkles className="size-3.5 mr-1" />
              发送测试礼物
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void resetPosition('gift')}
            >
              <RotateCcw className="size-3.5 mr-1" />
              归位
            </Button>
            <Button
              size="sm"
              onClick={() => void toggleWindow('gift')}
            >
              <Coins className="size-3.5 mr-1" />
              {open ? '关闭礼物窗' : '打开礼物窗'}
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="current">
        <TabsList>
          <TabsTrigger value="current">本场礼物</TabsTrigger>
          <TabsTrigger value="thanks">下播感谢</TabsTrigger>
          <TabsTrigger value="history">往期榜单</TabsTrigger>
          <TabsTrigger value="appearance">浮窗外观</TabsTrigger>
        </TabsList>
        <TabsContent
          value="current"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="礼物统计与排行规则">
              <div className="flex flex-col gap-3">
                <FormField label="排序方式">
                  <Select
                    value={cfg.sortBy}
                    onValueChange={(v) => void update({ sortBy: v as typeof cfg.sortBy })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="time">按收到时间排序</SelectItem>
                      <SelectItem value="price">按累计金额降序</SelectItem>
                      <SelectItem value="num">按礼物数量降序</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="合并时间窗口 (秒)">
                    <NumberField
                      min={0}
                      max={60}
                      value={cfg.mergeWindowSeconds}
                      onValueChange={(v) => void update({ mergeWindowSeconds: v ?? 8 })}
                    />
                  </FormField>
                  <FormField label="最低展示金额 (元)">
                    <NumberField
                      min={0}
                      value={cfg.minPrice}
                      onValueChange={(v) => void update({ minPrice: v ?? 0 })}
                    />
                  </FormField>
                </div>
                <SettingRow
                  title="倒序显示"
                  variant="line"
                >
                  <Switch
                    aria-label="倒序显示"
                    checked={cfg.reverseOrder}
                    onCheckedChange={(reverseOrder) => void update({ reverseOrder })}
                  />
                </SettingRow>
                <FormField label="礼物类型">
                  <div className="flex flex-wrap gap-3">
                    {(
                      [
                        ['gift', '礼物'],
                        ['sc', 'SC'],
                        ['guard', '大航海'],
                      ] as const
                    ).map(([type, label]) => (
                      <label
                        key={type}
                        className="flex items-center gap-2"
                      >
                        <Checkbox
                          checked={cfg.filterTypes.includes(type)}
                          onCheckedChange={(checked) => {
                            const filterTypes = checked
                              ? [...cfg.filterTypes, type]
                              : cfg.filterTypes.filter((item) => item !== type)
                            void update({ filterTypes })
                          }}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </FormField>
              </div>
            </SectionCard>

            <SectionCard title="本场礼物流水">
              {giftList.length ? (
                <ul className="max-h-72 divide-y overflow-y-auto scrollbar-thin">
                  {giftList.map((gift) => (
                    <li
                      key={gift.id}
                      className="flex-between gap-3 py-2"
                    >
                      <span className="font-medium">{gift.uname}</span>
                      <span className="text-muted-foreground">
                        {gift.name} ×{gift.count}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty description="暂无礼物流水" />
              )}
            </SectionCard>
          </div>
        </TabsContent>
        <TabsContent
          value="thanks"
          className="mt-4"
        >
          <GiftWindowThankPanel />
        </TabsContent>
        <TabsContent
          value="history"
          className="mt-4"
        >
          <GiftWindowHistoryPanel />
        </TabsContent>
        <TabsContent
          value="appearance"
          className="mt-4"
        >
          <GiftWindowAppearancePanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}
