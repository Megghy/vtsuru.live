import { QueueStatus, type ResponseQueueModel, type SettingQueue } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  Empty,
  OverlaySurface,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type OverlaySurfaceStyle,
} from '@vtsuru/ui'
import { Check, ExternalLink, Sparkles, UserPlus, Users, Zap } from 'lucide-react'
import { useState } from 'react'

import { buildObsUrl } from '../_helpers'
import { getGuardLabel, getPaymentSummary } from './types'

const STYLE_OPTIONS: Array<{ value: OverlaySurfaceStyle; label: string }> = [
  { value: 'glass', label: '毛玻璃 (Glass)' },
  { value: 'classic', label: '经典深色 (Classic)' },
  { value: 'fresh', label: '清新浅色 (Fresh)' },
  { value: 'minimal', label: '极简半透 (Minimal)' },
  { value: 'transparent', label: '完全透明 (Transparent)' },
]

export function QueuePreviewTab({
  accountId,
  queueItems,
  settings,
  teamSize,
  isBatchLoading,
  onInjectMock,
  onFinishAndNextBatch,
}: {
  accountId: number
  queueItems: ResponseQueueModel[]
  settings: SettingQueue
  teamSize: number
  isBatchLoading: boolean
  onInjectMock: () => Promise<void>
  onFinishAndNextBatch: () => Promise<void>
}) {
  const [style, setStyle] = useState<OverlaySurfaceStyle>('glass')

  const obsUrl = buildObsUrl('/obs/queue', {
    id: accountId || 10001,
    style,
  })

  const shouldHide = Boolean(settings.hideWhenEmpty && queueItems.length === 0)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
      <Card>
        <CardHeader className="pb-3 flex-row items-center justify-between space-y-0 flex-wrap gap-2">
          <div className="space-y-0.5">
            <CardTitle className="text-sm font-semibold">OBS 舞台实时预览</CardTitle>
            <p className="text-xs text-muted-foreground">
              推荐 OBS 来源尺寸：宽 360px ~ 420px，高 540px ~ 680px。
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-40">
              <Select
                value={style}
                onValueChange={(v) => {
                  if (v) setStyle(v as OverlaySurfaceStyle)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STYLE_OPTIONS.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <CopyButton
              text={obsUrl}
              label="复制链接"
              toastMessage="OBS 排队地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              新窗口预览
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <div className="rounded-lg border border-border bg-zinc-900/90 p-5 flex-center min-h-[420px]">
            {shouldHide ? (
              <Empty
                title="已开启「队列为空时自动隐藏」"
                description="当前队列为空，OBS 浏览器源会自动隐身。"
              />
            ) : (
              <div className="w-full max-w-[380px] h-[380px]">
                <OverlaySurface
                  overlayStyle={style}
                  padding="none"
                  className="flex h-full w-full flex-col"
                >
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Users className="size-4 text-brand" />
                      <span>当前排队列表</span>
                    </div>
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      {queueItems.length} 人
                    </Badge>
                  </div>

                  <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 scrollbar-thin">
                    {queueItems.length === 0 ? (
                      <div className="h-full flex-center">
                        <Empty title="当前无人排队" />
                      </div>
                    ) : (
                      queueItems.map((entry, idx) => {
                        const guard = getGuardLabel(entry.user?.guard_level)
                        const payment = getPaymentSummary(entry)
                        const isActive = entry.status === QueueStatus.Progressing
                        return (
                          <div
                            key={entry.id}
                            className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-xs ${
                              isActive
                                ? 'border-emerald-400/50 bg-emerald-500/15'
                                : 'border-white/10 bg-white/5'
                            }`}
                          >
                            <span className="w-5 text-center font-bold tabular-nums shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold truncate">
                                  {entry.user?.name || '未知用户'}
                                </span>
                                {isActive ? (
                                  <Badge
                                    variant="success"
                                    size="xs"
                                  >
                                    进行中
                                  </Badge>
                                ) : null}
                                {guard ? (
                                  <Badge
                                    variant="secondary"
                                    size="xs"
                                  >
                                    {guard}
                                  </Badge>
                                ) : null}
                                {entry.priorityLevel > 0 ? (
                                  <Badge
                                    variant="warning"
                                    size="xs"
                                  >
                                    <Sparkles className="size-2.5" />
                                    优先
                                  </Badge>
                                ) : null}
                                {settings.showPayment && payment.giftPriceText ? (
                                  <Badge
                                    variant="outline"
                                    size="xs"
                                  >
                                    ¥{payment.giftPriceText}
                                  </Badge>
                                ) : null}
                              </div>
                              {settings.showContent && entry.content ? (
                                <div className="mt-0.5 text-[11px] opacity-75 truncate">
                                  {entry.content}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>

                  {settings.showRequireInfo ? (
                    <div className="px-3.5 py-2 border-t border-white/10 text-[11px] opacity-80 flex-between">
                      <span>
                        {settings.keyword?.trim()
                          ? `发送「${settings.keyword.trim()}」加入`
                          : '仅手动/礼物排队'}
                      </span>
                      {teamSize > 1 ? <span>{teamSize} 人/车</span> : null}
                    </div>
                  ) : null}
                </OverlaySurface>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
            <Zap className="size-4 text-amber-500" />
            舞台仿真调试
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Button
            variant="outline"
            className="w-full justify-center"
            onClick={() => void onInjectMock()}
          >
            <UserPlus className="size-3.5" />
            注入测试观众 (+1)
          </Button>
          {queueItems.length > 0 ? (
            <Button
              variant="brand"
              className="w-full justify-center"
              disabled={isBatchLoading}
              onClick={() => void onFinishAndNextBatch()}
            >
              <Check className="size-3.5" />
              {teamSize > 1 ? `完成本局并拉下一队 (${teamSize}人)` : '完成并切换下一位'}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
