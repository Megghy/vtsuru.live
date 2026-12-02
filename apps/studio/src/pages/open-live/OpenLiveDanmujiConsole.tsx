import type { DanmakuEventModel } from '@vtsuru/danmaku'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  ColorPicker,
  CopyButton,
  Empty,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, MessageSquareMore, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { buildObsUrl } from '../manage/_helpers'
import type { DanmujiPreset } from '../manage/danmuji/types'
import { readLocalJson, writeLocalJson } from '../manage/lottery/types'
import type { OpenLiveControllerState } from './openLiveContext'

const STORAGE_KEY_DANMUJI = 'vtsuru:open-live:danmuji:config'

interface OpenLiveDanmujiConfig {
  preset: DanmujiPreset
  fontSize: number
  opacity: number
  textColor: string
  bubbleColor: string
  showMedal: boolean
  showGift: boolean
  showSc: boolean
  showEnter: boolean
  maxMessages: number
  blockKeywords: string
}

const DEFAULT_DANMUJI: OpenLiveDanmujiConfig = {
  preset: 'classic',
  fontSize: 14,
  opacity: 0.95,
  textColor: '#F8FAFC',
  bubbleColor: '#0F172A',
  showMedal: true,
  showGift: true,
  showSc: true,
  showEnter: false,
  maxMessages: 60,
  blockKeywords: '',
}

export function OpenLiveDanmujiConsole({ controller }: { controller: OpenLiveControllerState }) {
  const { bridge, code, emitSimulatedEvent } = controller
  const roomId = bridge.roomId

  const [cfg, setCfg] = useState<OpenLiveDanmujiConfig>(() => ({
    ...DEFAULT_DANMUJI,
    ...readLocalJson<Partial<OpenLiveDanmujiConfig>>(STORAGE_KEY_DANMUJI, {}),
  }))
  const [feed, setFeed] = useState<DanmakuEventModel[]>([])

  const cfgRef = useRef(cfg)
  useEffect(() => {
    cfgRef.current = cfg
    writeLocalJson(STORAGE_KEY_DANMUJI, cfg)
  }, [cfg])

  useEffect(() => {
    return bridge.onEvent((ev) => {
      const c = cfgRef.current
      if (ev.kind === 'gift' && !c.showGift) return
      if (ev.kind === 'sc' && !c.showSc) return
      if (ev.kind === 'enter' && !c.showEnter) return

      const blocked = c.blockKeywords
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
      const content = `${ev.uname} ${ev.msg ?? ''} ${ev.giftName ?? ''}`.toLowerCase()
      if (blocked.some((kw) => content.includes(kw))) return

      setFeed((prev) => [...prev, ev].slice(-Math.max(10, c.maxMessages)))
    })
  }, [bridge])

  const obsUrl = buildObsUrl('/obs/danmuji', {
    code: code || undefined,
    uid: roomId || undefined,
    preset: cfg.preset,
    fontSize: cfg.fontSize,
    opacity: cfg.opacity,
    showMedal: cfg.showMedal ? 1 : 0,
    showGift: cfg.showGift ? 1 : 0,
    showSc: cfg.showSc ? 1 : 0,
    showEnter: cfg.showEnter ? 1 : 0,
    maxMessages: cfg.maxMessages,
  })

  return (
    <div className="space-y-4">
      <div className="flex-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <MessageSquareMore className="size-4 text-[var(--brand)]" />
          <h1 className="text-base font-semibold text-foreground m-0">开放平台 · 弹幕机</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            onClick={() => emitSimulatedEvent({ kind: 'danmaku', msg: '主播声音好好听！' })}
          >
            <Sparkles className="size-3.5 text-brand" />
            模拟弹幕
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              emitSimulatedEvent({ kind: 'gift', giftName: '小花花', price: 1.5, num: 3 })
            }
          >
            模拟礼物
          </Button>
          <Button
            variant="secondary"
            onClick={() => emitSimulatedEvent({ kind: 'sc', msg: '继续加油！支持你！', price: 30 })}
          >
            模拟 SC
          </Button>
          <CopyButton
            text={obsUrl}
            label="复制 OBS 链接"
            toastMessage="OBS 弹幕机地址已复制"
          />
          <Button
            variant="outline"
            onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="size-3.5" />
            预览
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
        <Card>
          <CardHeader className="p-3.5 border-b border-border/60">
            <CardTitle className="text-xs font-semibold">样式与过滤设置</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 space-y-3 text-xs">
            <FormField label="外观预设">
              <Select
                value={cfg.preset}
                onValueChange={(v) => {
                  if (v) setCfg((c) => ({ ...c, preset: v as DanmujiPreset }))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="classic">经典列表 (classic)</SelectItem>
                  <SelectItem value="bubble">气泡卡片 (bubble)</SelectItem>
                  <SelectItem value="minimal">极简纯字 (minimal)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="文字字号 (px)">
                <NumberField
                  min={11}
                  max={32}
                  value={cfg.fontSize}
                  onValueChange={(v) => setCfg((c) => ({ ...c, fontSize: v ?? 14 }))}
                />
              </FormField>
              <FormField label="最大保留条数">
                <NumberField
                  min={10}
                  max={200}
                  value={cfg.maxMessages}
                  onValueChange={(v) => setCfg((c) => ({ ...c, maxMessages: v ?? 60 }))}
                />
              </FormField>
            </div>

            <FormField
              label="整体透明度"
              extra={`${Math.round(cfg.opacity * 100)}%`}
            >
              <Slider
                min={0.2}
                max={1}
                step={0.05}
                value={cfg.opacity}
                onValueChange={(v) => {
                  const val = Array.isArray(v) ? (v[0] ?? 0.95) : v
                  setCfg((c) => ({ ...c, opacity: val }))
                }}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="文字颜色">
                <ColorPicker
                  value={cfg.textColor}
                  onChange={(val) => setCfg((c) => ({ ...c, textColor: val }))}
                />
              </FormField>
              <FormField label="底色 / 气泡背景">
                <ColorPicker
                  value={cfg.bubbleColor}
                  onChange={(val) => setCfg((c) => ({ ...c, bubbleColor: val }))}
                />
              </FormField>
            </div>

            <SettingRow
              title="显示粉丝牌"
              variant="compact"
            >
              <Checkbox
                checked={cfg.showMedal}
                onCheckedChange={(v) => setCfg((c) => ({ ...c, showMedal: Boolean(v) }))}
              />
            </SettingRow>
            <SettingRow
              title="显示礼物消息"
              variant="compact"
            >
              <Checkbox
                checked={cfg.showGift}
                onCheckedChange={(v) => setCfg((c) => ({ ...c, showGift: Boolean(v) }))}
              />
            </SettingRow>
            <SettingRow
              title="显示醒目留言 (SC)"
              variant="compact"
            >
              <Checkbox
                checked={cfg.showSc}
                onCheckedChange={(v) => setCfg((c) => ({ ...c, showSc: Boolean(v) }))}
              />
            </SettingRow>
            <SettingRow
              title="显示进房提醒"
              variant="none"
            >
              <Checkbox
                checked={cfg.showEnter}
                onCheckedChange={(v) => setCfg((c) => ({ ...c, showEnter: Boolean(v) }))}
              />
            </SettingRow>

            <FormField label="屏蔽关键词（每行一个）">
              <Input
                value={cfg.blockKeywords}
                onChange={(e) => setCfg((c) => ({ ...c, blockKeywords: e.target.value }))}
                placeholder="输入需要过滤的词"
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold">实时弹幕流预览 ({feed.length})</CardTitle>
            <Button
              variant="ghost"
              disabled={feed.length === 0}
              onClick={() => {
                setFeed([])
                toast.info('已清空当前弹幕流预览')
              }}
            >
              <Trash2 className="size-3.5" />
              清屏
            </Button>
          </CardHeader>
          <CardContent className="p-3.5">
            <div
              className="rounded-lg border border-border p-3 min-h-[360px] max-h-[520px] overflow-y-auto space-y-2"
              style={{
                backgroundColor: cfg.preset === 'minimal' ? 'transparent' : cfg.bubbleColor,
                opacity: cfg.opacity,
              }}
            >
              {feed.length === 0 ? (
                <Empty
                  description="等待直播间弹幕流入，或点击上方模拟按钮预览样式"
                  className="py-16"
                />
              ) : (
                feed.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-md px-2.5 py-1.5 leading-snug ${
                      ev.kind === 'sc'
                        ? 'bg-amber-500/20 border border-amber-400/50'
                        : ev.kind === 'gift'
                          ? 'bg-sky-500/15 border border-sky-400/30'
                          : cfg.preset === 'bubble'
                            ? 'bg-white/10'
                            : ''
                    }`}
                    style={{ fontSize: `${cfg.fontSize}px`, color: cfg.textColor }}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {cfg.showMedal && ev.fansMedalLevel ? (
                        <Badge
                          variant="brand"
                          size="xs"
                        >
                          {ev.fansMedalName || '牌子'} {ev.fansMedalLevel}
                        </Badge>
                      ) : null}
                      <span className="font-semibold opacity-90">{ev.uname}:</span>
                      <span>
                        {ev.kind === 'gift'
                          ? `赠送 ${ev.giftName ?? '礼物'} × ${ev.num ?? 1} (¥${ev.price ?? 0})`
                          : ev.kind === 'sc'
                            ? `[SC ¥${ev.price ?? 0}] ${ev.msg ?? ''}`
                            : ev.kind === 'enter'
                              ? '进入直播间'
                              : (ev.msg ?? '')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
