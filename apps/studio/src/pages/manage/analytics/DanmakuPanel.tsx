import {
  EventDataTypes,
  type DanmakuModel,
  type ResponseLiveInfoModel,
} from '@vtsuru/api/generated'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Separator,
  SimpleTooltip,
  SurfaceCard,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Box, Download, Search, Ship, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { AccountInfo } from '../../../auth/account'
import {
  buildDanmakuExportString,
  getDanmakuGiftDisplayMeta,
  normalizeEmojiUrl,
  splitEmojiSegments,
  withEmojiSizeSuffix,
  type EmojiMap,
} from './danmakuUtils'
import {
  AVATAR_URL,
  downloadTextFile,
  formatTimeHHmmss,
  getGuardTierTextClass,
  getScTierBgClass,
} from './utils'

export interface DanmakuPanelProps {
  currentLive: ResponseLiveInfoModel
  danmakus: DanmakuModel[]
  emojiMap: EmojiMap
  account: AccountInfo | null
  isInModal?: boolean
}

const PAGE_SIZE = 100

const TYPE_OPTIONS: Array<{ type: EventDataTypes; label: string }> = [
  { type: EventDataTypes.Message, label: '弹幕' },
  { type: EventDataTypes.Gift, label: '礼物' },
  { type: EventDataTypes.SC, label: 'SC' },
  { type: EventDataTypes.Guard, label: '舰长' },
  { type: EventDataTypes.Enter, label: '进场' },
]

function DanmakuRow({
  danmaku,
  accountBiliId,
  showAvatar,
  emojiMap,
  onClickName,
}: {
  danmaku: DanmakuModel
  accountBiliId: number
  showAvatar: boolean
  emojiMap: EmojiMap
  onClickName: (uId: number | null | undefined, ouId: string | undefined) => void
}) {
  const uid = danmaku.uId ?? 0
  const giftDisplay = getDanmakuGiftDisplayMeta(danmaku)
  const emojiUrl = danmaku.isEmoji ? normalizeEmojiUrl(danmaku.msg) : null
  const emojiThumb = emojiUrl ? withEmojiSizeSuffix(emojiUrl, '@22h') : null
  const segments = !emojiUrl && danmaku.msg ? splitEmojiSegments(danmaku.msg, emojiMap) : []

  if (danmaku.type === EventDataTypes.SC) {
    return (
      <div
        className={`my-1 max-w-xl rounded-md text-white overflow-hidden ${getScTierBgClass(danmaku.price ?? 0)}`}
      >
        <div className="px-2.5 py-1.5 bg-white/15 text-xs flex items-center gap-2">
          {uid > 0 && showAvatar ? (
            <img
              src={`${AVATAR_URL}${uid}?size=24`}
              alt="头像"
              referrerPolicy="no-referrer"
              className="size-5 rounded-full object-cover shrink-0"
              loading="lazy"
            />
          ) : null}
          <span className="text-[11px] opacity-80 font-mono">{formatTimeHHmmss(danmaku.time)}</span>
          <Button
            variant="link"
            size="xs"
            className="h-auto p-0 truncate max-w-40 text-white"
            onClick={() => onClickName(danmaku.uId, danmaku.ouId)}
          >
            {uid === accountBiliId ? (
              <span className="bg-amber-500/80 px-1 py-0.5 rounded text-[10px]">
                {danmaku.uName}
              </span>
            ) : (
              danmaku.uName
            )}
          </Button>
          <span className="ml-auto bg-black/25 px-1.5 py-0.5 rounded text-[11px] font-bold">
            ¥{danmaku.price}
          </span>
        </div>
        <div className="px-2.5 py-2 text-xs leading-relaxed">{danmaku.msg}</div>
      </div>
    )
  }

  return (
    <div className="inline-flex items-center flex-wrap gap-1.5 text-xs leading-relaxed w-full py-1 border-b border-border/40 last:border-b-0">
      {uid > 0 && showAvatar ? (
        <img
          src={`${AVATAR_URL}${uid}?size=22`}
          alt="头像"
          referrerPolicy="no-referrer"
          className="size-5 rounded-full shrink-0 object-cover"
          loading="lazy"
        />
      ) : null}

      <span className="text-muted-foreground text-[11px] font-mono">
        {formatTimeHHmmss(danmaku.time)}
      </span>

      {uid !== -1 ? (
        <Button
          variant="link"
          size="xs"
          className="h-auto p-0 gap-1 text-foreground"
          onClick={() => onClickName(danmaku.uId, danmaku.ouId)}
        >
          {uid === accountBiliId ? (
            <span className="bg-amber-500/20 text-amber-600 dark:text-amber-400 px-1 py-0.5 rounded text-[10px] font-medium">
              {danmaku.uName || '主播'}
            </span>
          ) : (
            <span className="font-medium text-foreground">
              {danmaku.uName}
              <span className="text-muted-foreground">:</span>
            </span>
          )}
        </Button>
      ) : null}

      {danmaku.type === EventDataTypes.Message ? (
        <span className="text-xs">
          {emojiThumb ? (
            <img
              src={emojiThumb}
              alt="表情"
              referrerPolicy="no-referrer"
              className="inline-block max-h-7"
            />
          ) : segments.length > 0 ? (
            segments.map((seg, idx) =>
              seg.kind === 'emoji' ? (
                <SimpleTooltip
                  key={`${seg.name}-${idx}`}
                  content={seg.name}
                >
                  <img
                    src={seg.url}
                    alt={seg.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="inline-block h-[1.4em] w-auto align-[-0.3em] mx-0.5"
                  />
                </SimpleTooltip>
              ) : (
                <span key={`t-${idx}`}>{seg.text}</span>
              ),
            )
          ) : (
            danmaku.msg
          )}
        </span>
      ) : danmaku.type === EventDataTypes.Gift ? (
        <span
          className={`text-xs flex items-center gap-1.5 ${
            (danmaku.price ?? 0) > 0 ? 'text-rose-500' : 'text-muted-foreground'
          }`}
        >
          {giftDisplay.hasMysteryBoxGift ? (
            <SimpleTooltip
              content={
                <div className="space-y-1 text-xs">
                  <div className="font-semibold">盲盒礼物</div>
                  {giftDisplay.mysteryBoxName ? (
                    <div>来源：{giftDisplay.mysteryBoxName}</div>
                  ) : null}
                  {giftDisplay.mysteryBoxPriceText ? (
                    <div>盲盒价：¥{giftDisplay.mysteryBoxPriceText}</div>
                  ) : null}
                  {giftDisplay.giftPriceText ? (
                    <div>开出价：¥{giftDisplay.giftPriceText}</div>
                  ) : null}
                </div>
              }
            >
              <span className="inline-flex items-center gap-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1 rounded text-[11px] cursor-help">
                <Box className="size-3" />
                {giftDisplay.mysteryBoxPriceText ? (
                  <span>{giftDisplay.mysteryBoxPriceText}</span>
                ) : null}
              </span>
            </SimpleTooltip>
          ) : null}
          <span>{giftDisplay.sourceLabelText}</span>
          <Separator
            orientation="vertical"
            className="h-3"
          />
          {giftDisplay.giftPriceText ? (
            <>
              <span className="inline-flex items-center gap-0.5 text-rose-500 font-medium text-[11px]">
                <Wallet className="size-3" />
                {giftDisplay.giftPriceText}
              </span>
              <Separator
                orientation="vertical"
                className="h-3"
              />
            </>
          ) : null}
          <span>{danmaku.msg}</span>
          {danmaku.num ? (
            <span className="text-muted-foreground text-[11px]">{danmaku.num} 个</span>
          ) : null}
        </span>
      ) : danmaku.type === EventDataTypes.Guard ? (
        <span className="text-xs flex items-center gap-1.5">
          <span>上舰</span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold text-[11px] ${getGuardTierTextClass(danmaku.price)}`}
          >
            <Ship className="size-3.5" />
            {danmaku.price}
          </span>
          <Separator
            orientation="vertical"
            className="h-3"
          />
          <span>{danmaku.msg}</span>
        </span>
      ) : danmaku.type === EventDataTypes.Enter ? (
        <span className="text-xs text-muted-foreground">进入直播间</span>
      ) : null}
    </div>
  )
}

export function DanmakuPanel({
  currentLive,
  danmakus,
  emojiMap,
  account,
  isInModal = false,
}: DanmakuPanelProps) {
  const [keyword, setKeyword] = useState('')
  const [enableRegex, setEnableRegex] = useState(false)
  const [deselect, setDeselect] = useState(false)
  const [selectedTypes, setSelectedTypes] = useState<EventDataTypes[]>([
    EventDataTypes.Message,
    EventDataTypes.Gift,
    EventDataTypes.Guard,
    EventDataTypes.SC,
    EventDataTypes.Enter,
  ])
  const [minPrice, setMinPrice] = useState<number | undefined>(undefined)
  const [orderByPrice, setOrderByPrice] = useState(false)
  const [orderDecreasing, setOrderDecreasing] = useState(false)
  const [hideEmoji, setHideEmoji] = useState(false)
  const [hideAvatar, setHideAvatar] = useState(false)
  const [page, setPage] = useState(1)

  const [exportOpen, setExportOpen] = useState(false)
  const [exportType, setExportType] = useState<'json' | 'xml' | 'csv'>('json')
  const [onlyExportFiltered, setOnlyExportFiltered] = useState(true)

  const [userModalTarget, setUserModalTarget] = useState<{
    uName: string
    items: DanmakuModel[]
  } | null>(null)

  const toggleType = (t: EventDataTypes) => {
    setPage(1)
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t],
    )
  }

  const filteredDanmakus = useMemo(() => {
    if (danmakus.length === 0) return []
    const typeSet = new Set(selectedTypes)
    let working = danmakus.filter((item) => typeSet.has(item.type))

    if (hideEmoji) {
      working = working.filter((item) => item.type !== EventDataTypes.Message || !item.isEmoji)
    }

    const kw = keyword.trim()
    if (kw) {
      let regex: RegExp | null = null
      if (enableRegex) {
        try {
          regex = new RegExp(kw)
        } catch {
          regex = null
        }
      }
      const kwLower = kw.toLowerCase()
      const matcher = (item: DanmakuModel) => {
        if (item.uId != null && item.uId.toString() === kw) return true
        if (item.uName && item.uName === kw) return true
        const text = item.msg ?? ''
        if (!text) return false
        return regex ? regex.test(text) : text.toLowerCase().includes(kwLower)
      }
      working = working.filter((item) => (deselect ? !matcher(item) : matcher(item)))
    }

    if (minPrice !== undefined && minPrice > 0) {
      working = working.filter((item) => (item.price ?? 0) >= minPrice)
    }

    if (orderByPrice) {
      working = working
        .filter((item) => item.type !== EventDataTypes.Message)
        .toSorted((a, b) => (a.price ?? 0) - (b.price ?? 0))
    } else {
      working = working.toSorted((a, b) => a.time - b.time)
    }

    if (orderDecreasing) {
      working = working.toReversed()
    }
    return working
  }, [
    danmakus,
    deselect,
    enableRegex,
    hideEmoji,
    keyword,
    minPrice,
    orderByPrice,
    orderDecreasing,
    selectedTypes,
  ])

  const totalFilteredPrice = useMemo(
    () =>
      filteredDanmakus.reduce(
        (sum, item) => sum + (item.price && item.price > 0 ? item.price : 0),
        0,
      ),
    [filteredDanmakus],
  )

  const totalPages = Math.max(1, Math.ceil(filteredDanmakus.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDanmakus = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredDanmakus.slice(start, start + PAGE_SIZE)
  }, [filteredDanmakus, safePage])

  const handleNameClick = (uId: number | null | undefined, ouId: string | undefined) => {
    if (isInModal) {
      if (!uId) {
        toast.error('从开放平台获取的弹幕已不再支持前往用户空间')
        return
      }
      window.open(`https://space.bilibili.com/${uId}`, '_blank', 'noopener,noreferrer')
      return
    }
    const items = danmakus.filter((d) => (uId ? d.uId === uId : Boolean(ouId) && d.ouId === ouId))
    setUserModalTarget({
      uName: items[0]?.uName || '未知用户',
      items,
    })
  }

  const handleExport = () => {
    try {
      const source = onlyExportFiltered ? filteredDanmakus : danmakus
      const content = buildDanmakuExportString(account, currentLive, source, exportType)
      const safeTitle = (currentLive.title || 'live').replace(/[/\\]/g, '-')
      const filename = `${Date.now()}_${currentLive.startAt}_${safeTitle}_${account?.name ?? 'live'}.${exportType}`
      downloadTextFile(content, filename, exportType === 'csv')
      setExportOpen(false)
      toast.success('弹幕导出成功')
    } catch {
      toast.error('导出失败')
    }
  }

  return (
    <div className="flex flex-col gap-3 w-full">
      <SurfaceCard
        padding="sm"
        className="space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setPage(1)
                }}
                placeholder="搜索发言内容、用户名或 UID..."
                className="pl-8"
              />
            </div>

            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={enableRegex}
                onCheckedChange={(v) => {
                  setEnableRegex(Boolean(v))
                  setPage(1)
                }}
              />
              <span>正则</span>
            </label>

            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={deselect}
                onCheckedChange={(v) => {
                  setDeselect(Boolean(v))
                  setPage(1)
                }}
              />
              <span>反选</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={hideEmoji}
                onCheckedChange={(v) => {
                  setHideEmoji(Boolean(v))
                  setPage(1)
                }}
              />
              <span>隐藏表情</span>
            </label>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={hideAvatar}
                onCheckedChange={(v) => setHideAvatar(Boolean(v))}
              />
              <span>隐藏头像</span>
            </label>

            {!isInModal ? (
              <>
                <Separator
                  orientation="vertical"
                  className="h-4"
                />
                <Button
                  variant="outline"
                  onClick={() => setExportOpen(true)}
                >
                  <Download />
                  导出弹幕
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-muted-foreground">事件类型:</span>
            {TYPE_OPTIONS.map((opt) => (
              <label
                key={opt.type}
                className="flex items-center gap-1.5 text-xs cursor-pointer select-none"
              >
                <Checkbox
                  checked={selectedTypes.includes(opt.type)}
                  onCheckedChange={() => toggleType(opt.type)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-muted-foreground">最低打赏:</span>
            <ToggleGroup
              value={[minPrice !== undefined ? String(minPrice) : 'all']}
              onValueChange={(vals) => {
                const next = vals[0]
                if (!next) return
                setMinPrice(next === 'all' ? undefined : Number(next))
                setPage(1)
              }}
            >
              <ToggleGroupItem value="all">不限</ToggleGroupItem>
              <ToggleGroupItem value="0.1">≥0.1</ToggleGroupItem>
              <ToggleGroupItem value="1">≥1</ToggleGroupItem>
              <ToggleGroupItem value="30">≥30</ToggleGroupItem>
              <ToggleGroupItem value="100">≥100</ToggleGroupItem>
            </ToggleGroup>

            <Separator
              orientation="vertical"
              className="h-4"
            />

            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={orderDecreasing}
                onCheckedChange={(v) => {
                  setOrderDecreasing(Boolean(v))
                  setPage(1)
                }}
              />
              <span>时间倒序</span>
            </label>

            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={orderByPrice}
                onCheckedChange={(v) => {
                  setOrderByPrice(Boolean(v))
                  setPage(1)
                }}
              />
              <span>按金额排序</span>
            </label>
          </div>
        </div>

        <div className="pt-2 border-t border-border flex-between text-xs text-muted-foreground font-mono">
          <span>
            显示{' '}
            <strong className="text-foreground">{filteredDanmakus.length.toLocaleString()}</strong>{' '}
            / {danmakus.length.toLocaleString()} 条事件
          </span>
          {totalFilteredPrice > 0 ? (
            <span className="flex items-center gap-1 text-emerald-500">
              <Wallet className="size-3.5" />
              筛选范围打赏: <strong>¥{totalFilteredPrice.toLocaleString()}</strong>
            </span>
          ) : null}
        </div>
      </SurfaceCard>

      <SurfaceCard padding="sm">
        {pagedDanmakus.length > 0 ? (
          <div className="space-y-2">
            <div className="max-h-[560px] overflow-y-auto scrollbar-thin pr-1">
              {pagedDanmakus.map((item, idx) => (
                <DanmakuRow
                  key={`${item.time}-${item.type}-${item.uId ?? item.ouId ?? ''}-${idx}`}
                  danmaku={item}
                  accountBiliId={account?.biliId ?? 0}
                  showAvatar={!hideAvatar}
                  emojiMap={emojiMap}
                  onClickName={handleNameClick}
                />
              ))}
            </div>
            {totalPages > 1 ? (
              <div className="flex-between pt-2 border-t border-border text-xs text-muted-foreground">
                <span>
                  第 {(safePage - 1) * PAGE_SIZE + 1} ~{' '}
                  {Math.min(safePage * PAGE_SIZE, filteredDanmakus.length)} 条
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    上一页
                  </Button>
                  <span className="px-2 font-mono tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="py-12 flex-center">
            <Empty description="没有匹配的弹幕或事件记录" />
          </div>
        )}
      </SurfaceCard>

      <Dialog
        open={userModalTarget !== null}
        onOpenChange={(open) => {
          if (!open) setUserModalTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              观众「{userModalTarget?.uName ?? '未知用户'}」在本场的发言 (
              {userModalTarget?.items.length ?? 0} 条)
            </DialogTitle>
          </DialogHeader>
          {userModalTarget ? (
            <div className="flex-1 overflow-y-auto scrollbar-thin">
              <DanmakuPanel
                currentLive={currentLive}
                danmakus={userModalTarget.items}
                emojiMap={emojiMap}
                account={account}
                isInModal
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={exportOpen}
        onOpenChange={setExportOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>导出弹幕数据</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground">选择导出格式</div>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant={exportType === 'json' ? 'default' : 'outline'}
                  onClick={() => setExportType('json')}
                >
                  JSON 完整
                </Button>
                <Button
                  variant={exportType === 'xml' ? 'default' : 'outline'}
                  onClick={() => setExportType('xml')}
                >
                  XML 标准
                </Button>
                <Button
                  variant={exportType === 'csv' ? 'default' : 'outline'}
                  onClick={() => setExportType('csv')}
                >
                  CSV 表格
                </Button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <Checkbox
                checked={onlyExportFiltered}
                onCheckedChange={(v) => setOnlyExportFiltered(Boolean(v))}
              />
              <span>仅导出当前筛选后的弹幕 (当前 {filteredDanmakus.length} 条)</span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExportOpen(false)}
            >
              取消
            </Button>
            <Button onClick={handleExport}>立即导出</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
