import { transformImageUrl } from '@vtsuru/shared'
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  SettingRow,
  Slider,
  Switch,
  cn,
  toast,
} from '@vtsuru/ui'
import { snapdom } from '@zumer/snapdom'
import dayjs from 'dayjs'
import { Copy, Download } from 'lucide-react'
import { useRef, useState } from 'react'

import { DanmakuMessageContent, EventBadges } from './DanmakuMessageContent'
import { getGuardBadgeColor, getSuperChatTierColors, type EmojiMap } from './message'
import { guardLevelLabel, type DashboardEvent } from './types'

export type SaveImageTarget =
  | { kind: 'single'; event: DashboardEvent }
  | { kind: 'long'; title: string; events: readonly DashboardEvent[] }

interface CaptureOptions {
  width: number
  showMedal: boolean
  blurName: boolean
  blurAvatar: boolean
  ignoreRead: boolean
  watermark: boolean
  padding: boolean
  background: 'transparent' | 'white' | 'black'
}

const DEFAULT_CAPTURE_OPTIONS: CaptureOptions = {
  width: 480,
  showMedal: true,
  blurName: false,
  blurAvatar: false,
  ignoreRead: true,
  watermark: true,
  padding: true,
  background: 'transparent',
}

const BACKGROUNDS: Record<CaptureOptions['background'], string | null> = {
  transparent: null,
  white: '#ffffff',
  black: '#09090b',
}

function EventCardPreview({
  event,
  emojis,
  options,
}: {
  event: DashboardEvent
  emojis: EmojiMap
  options: CaptureOptions
}) {
  const isPaid = event.type === 'sc' || event.type === 'guard' || event.type === 'gift'
  const isSc = event.type === 'sc'
  const isGuard = event.type === 'guard'
  const tierColors = isSc
    ? getSuperChatTierColors(event.price ?? 0)
    : isGuard
      ? (() => {
          const c = getGuardBadgeColor(event.guardLevel) ?? '#0284c7'
          return { header: c, body: c }
        })()
      : null

  const guardText = guardLevelLabel(event.guardLevel)
  const avatarSrc = event.avatar ? transformImageUrl(event.avatar, '64w') : ''

  if (isPaid) {
    return (
      <div
        className={cn(
          'overflow-hidden rounded-md text-xs',
          tierColors ? 'text-white' : 'border border-border bg-popover text-foreground',
          !options.ignoreRead && event.read && 'opacity-55',
        )}
        style={tierColors ? { backgroundColor: tierColors.body } : undefined}
      >
        <div
          className="flex items-center gap-2 px-2.5 py-1.5"
          style={tierColors ? { backgroundColor: tierColors.header } : undefined}
        >
          {avatarSrc && (
            <img
              src={avatarSrc}
              alt={event.username}
              referrerPolicy="no-referrer"
              className={cn(
                'size-8 shrink-0 rounded-full object-cover',
                options.blurAvatar && 'blur-xs',
              )}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <EventBadges
                event={event}
                showMedal={options.showMedal}
              />
              <span className={cn('font-semibold', options.blurName && 'blur-xs')}>
                {event.username}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-bold tabular-nums">
                {event.price && event.price > 0 ? `¥${event.price.toFixed(1)}` : '免费'}
              </span>
              {!isSc && (
                <span className="opacity-90">
                  {isGuard
                    ? `开通 ${guardText || '大航海'}`
                    : `${event.giftName ?? '礼物'}${event.giftCount && event.giftCount > 1 ? ` ×${event.giftCount}` : ''}`}
                </span>
              )}
              <span className="ml-auto opacity-75">
                {dayjs(event.timestamp).format('HH:mm:ss')}
              </span>
            </div>
          </div>
        </div>
        {isSc && event.message && (
          <div className="px-2.5 pb-2 pt-1.5 text-xs">
            <DanmakuMessageContent
              message={event.message}
              emojiUrl={event.emojiUrl}
              emojis={emojis}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-md border border-border bg-popover px-2.5 py-2 text-xs',
        !options.ignoreRead && event.read && 'opacity-50',
      )}
    >
      {avatarSrc && (
        <img
          src={avatarSrc}
          alt={event.username}
          referrerPolicy="no-referrer"
          className={cn(
            'size-7 shrink-0 rounded-full object-cover',
            options.blurAvatar && 'blur-xs',
          )}
        />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1">
          <EventBadges
            event={event}
            showMedal={options.showMedal}
          />
          <span className={cn('font-semibold text-foreground', options.blurName && 'blur-xs')}>
            {event.username}
          </span>
          <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
            {dayjs(event.timestamp).format('HH:mm:ss')}
          </span>
        </div>
        <DanmakuMessageContent
          message={event.message}
          emojiUrl={event.emojiUrl}
          emojis={emojis}
        />
      </div>
    </div>
  )
}

export function SaveImageModal({
  target,
  accountName,
  emojis,
  onClose,
}: {
  target: SaveImageTarget | null
  accountName?: string
  emojis: EmojiMap
  onClose: () => void
}) {
  const captureRef = useRef<HTMLDivElement | null>(null)
  const [options, setOptions] = useState<CaptureOptions>(DEFAULT_CAPTURE_OPTIONS)
  const [busy, setBusy] = useState(false)

  const canCopy =
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write)

  const eventsToRender: readonly DashboardEvent[] = !target
    ? []
    : target.kind === 'single'
      ? [target.event]
      : target.events

  const renderBlob = async (): Promise<Blob> => {
    if (!captureRef.current) throw new Error('未找到截图容器')
    return snapdom.toBlob(captureRef.current, {
      type: 'png',
      backgroundColor: BACKGROUNDS[options.background],
      dpr: 2,
    })
  }

  const handleSave = async () => {
    if (!target || busy) return
    setBusy(true)
    try {
      const blob = await renderBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download =
        target.kind === 'single'
          ? `vtsuru-${target.event.type}-${target.event.uid || 'user'}-${target.event.timestamp}.png`
          : `vtsuru-long-${dayjs().format('YYYYMMDD-HHmmss')}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success('图片已保存')
    } catch {
      toast.error('生成图片失败，请确认图片跨域策略或尝试切换背景')
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    if (!target || busy || !canCopy) return
    setBusy(true)
    try {
      const blob = await renderBlob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('已复制到剪贴板')
    } catch {
      toast.error('复制图片失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>
            {target?.kind === 'long' ? `保存长图（${target.title}）` : '保存卡片为图片'}
          </DialogTitle>
        </DialogHeader>

        {target && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_200px]">
            <div className="scrollbar-thin max-h-[60vh] overflow-auto rounded-md border border-border bg-muted/40 p-3">
              <div
                ref={captureRef}
                className={cn('mx-auto space-y-2', options.padding && 'p-4')}
                style={{ width: `${options.width}px` }}
              >
                {eventsToRender.map((ev) => (
                  <EventCardPreview
                    key={ev.id}
                    event={ev}
                    emojis={emojis}
                    options={options}
                  />
                ))}
                {options.watermark && (
                  <div className="flex justify-end gap-2 px-1 pt-1 text-[11px] text-muted-foreground">
                    <span>VTsuru</span>
                    {accountName && <span>{accountName}</span>}
                    <span>{dayjs().format('YYYY-MM-DD HH:mm')}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <FormField
                label="导出宽度"
                extra={`${options.width}px`}
              >
                <Slider
                  value={[options.width]}
                  min={320}
                  max={640}
                  step={10}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val
                    if (typeof next === 'number') {
                      setOptions((prev) => ({ ...prev, width: next }))
                    }
                  }}
                />
              </FormField>

              <SettingRow
                variant="none"
                title="粉丝勋章"
              >
                <Switch
                  checked={options.showMedal}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, showMedal: v }))}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="模糊用户名"
              >
                <Switch
                  checked={options.blurName}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, blurName: v }))}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="模糊头像"
              >
                <Switch
                  checked={options.blurAvatar}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, blurAvatar: v }))}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="忽略已读透明"
              >
                <Switch
                  checked={options.ignoreRead}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, ignoreRead: v }))}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="显示水印"
              >
                <Switch
                  checked={options.watermark}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, watermark: v }))}
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="四周留白"
              >
                <Switch
                  checked={options.padding}
                  onCheckedChange={(v) => setOptions((prev) => ({ ...prev, padding: v }))}
                />
              </SettingRow>

              <div className="mt-1 flex items-center gap-1">
                {(['transparent', 'white', 'black'] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="xs"
                    variant={options.background === mode ? 'default' : 'outline'}
                    className="flex-1"
                    onClick={() => setOptions((prev) => ({ ...prev, background: mode }))}
                  >
                    {mode === 'transparent' ? '透明' : mode === 'white' ? '白色' : '黑色'}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-1.5">
          {canCopy && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void handleCopy()}
            >
              <Copy />
              复制到剪贴板
            </Button>
          )}
          <Button
            variant="brand"
            disabled={busy}
            onClick={() => void handleSave()}
          >
            <Download />
            {busy ? '生成中...' : '保存 PNG 图片'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
