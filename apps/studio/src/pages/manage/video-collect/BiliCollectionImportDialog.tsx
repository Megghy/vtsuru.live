import type {
  ParseCollectionRequest,
  BiliCollectionParseResult,
  BiliCollectionVideoItem,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  ScrollArea,
  Spin,
  toast,
} from '@vtsuru/ui'
import { CheckSquare, Download, Play, Search, Square } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { formatVideoDuration, normalizeBiliCoverUrl } from './utils'

interface BiliCollectionImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
  confirmLabel?: string
  maxSelect?: number
  isDemoMode?: boolean
  onConfirm: (items: BiliCollectionVideoItem[]) => void | Promise<void>
}

function formatPlay(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万`
  return String(n || 0)
}

function buildDemoParsedCollection(input: string): BiliCollectionParseResult {
  const now = Date.now()
  return {
    sourceType: 'fav',
    title: `演示收藏夹（${input.slice(0, 16)}）`,
    items: [
      {
        bvid: 'BV1ff411c1aB',
        aid: 100001,
        title: '【演示收藏夹】直播高能片段合辑 Vol.1',
        cover: '',
        ownerName: '演示剪辑组',
        ownerMid: 2233001,
        duration: 215,
        play: 42300,
        like: 3100,
        coin: 980,
        favorite: 1450,
        pubdate: Math.floor((now - 5 * 86400_000) / 1000),
        pages: [{ page: 1, cid: 1, part: '正片', duration: 215 }],
        tags: ['切片', '直播'],
      },
      {
        bvid: 'BV1gg411c2bC',
        aid: 100002,
        title: '【演示收藏夹】歌回翻唱精选双P合集',
        cover: '',
        ownerName: '星夜电台',
        ownerMid: 2233002,
        duration: 342,
        play: 18900,
        like: 1620,
        coin: 420,
        favorite: 880,
        pubdate: Math.floor((now - 9 * 86400_000) / 1000),
        pages: [
          { page: 1, cid: 1, part: 'Part 1', duration: 170 },
          { page: 2, cid: 2, part: 'Part 2', duration: 172 },
        ],
        tags: ['翻唱'],
      },
    ],
  }
}

export function BiliCollectionImportDialog({
  open,
  onOpenChange,
  title = '从 B 站收藏夹 / 合集批量导入',
  description = '支持粘贴公开收藏夹链接（ml / fid）、UP 主合集链接（space + sid）或一个/多个 BV 号',
  confirmLabel,
  maxSelect = 100,
  isDemoMode = false,
  onConfirm,
}: BiliCollectionImportDialogProps) {
  const [urlInput, setUrlInput] = useState('')
  const [parsing, setParsing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [sourceTitle, setSourceTitle] = useState('')
  const [items, setItems] = useState<BiliCollectionVideoItem[]>([])
  const [selectedBvids, setSelectedBvids] = useState<Set<string>>(new Set())

  const selectedItems = useMemo(
    () => items.filter((item) => selectedBvids.has(item.bvid)),
    [items, selectedBvids],
  )

  const handleParse = async () => {
    if (parsing || importing) return
    const trimmed = urlInput.trim()
    if (!trimmed) {
      toast.error('请粘贴 B 站公开收藏夹、合集链接或 BV 号')
      return
    }
    setParsing(true)
    try {
      const res = isDemoMode
        ? buildDemoParsedCollection(trimmed)
        : await studioPost<BiliCollectionParseResult>('/api/bili/parse-collection', {
            input: trimmed,
          } satisfies ParseCollectionRequest)
      setSourceTitle(res.title)
      setItems(res.items)
      const limit = maxSelect > 0 ? maxSelect : res.items.length
      setSelectedBvids(new Set(res.items.slice(0, limit).map((i) => i.bvid)))
      if (res.items.length === 0) {
        toast.info('未解析到可用视频')
      } else if (maxSelect > 0 && res.items.length > maxSelect) {
        toast.success(
          `解析到 ${res.items.length} 个视频，已默认勾选前 ${maxSelect} 个（单次导入上限）`,
        )
      } else {
        toast.success(`解析到 ${res.items.length} 个视频（${res.title}）`)
      }
    } catch (err) {
      toast.error('解析失败', {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setParsing(false)
    }
  }

  const toggleSelect = (bvid: string) => {
    setSelectedBvids((prev) => {
      const next = new Set(prev)
      if (next.has(bvid)) {
        next.delete(bvid)
      } else {
        if (maxSelect > 0 && next.size >= maxSelect) {
          toast.warning(`单次最多选择 ${maxSelect} 个视频`)
          return prev
        }
        next.add(bvid)
      }
      return next
    })
  }

  const selectAll = (checked: boolean) => {
    if (!checked) {
      setSelectedBvids(new Set())
      return
    }
    const limit = maxSelect > 0 ? maxSelect : items.length
    setSelectedBvids(new Set(items.slice(0, limit).map((i) => i.bvid)))
    if (maxSelect > 0 && items.length > maxSelect) {
      toast.info(`单次最多导入 ${maxSelect} 个，已选中前 ${maxSelect} 个`)
    }
  }

  const handleConfirm = async () => {
    if (!selectedItems.length || importing || parsing) return
    setImporting(true)
    try {
      await onConfirm(selectedItems)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '批量导入失败')
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!importing) onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <FormField label="B 站链接或 BV 号">
            <div className="flex items-center gap-2">
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleParse()
                  }
                }}
                className="flex-1"
                placeholder="例如 https://space.bilibili.com/.../favlist?fid=123456 或 BV1xx..."
              />
              <Button
                type="button"
                disabled={parsing}
                onClick={() => void handleParse()}
              >
                {parsing ? <Spin /> : <Search className="size-3.5" />}
                解析
              </Button>
            </div>
          </FormField>

          {items.length > 0 ? (
            <div className="space-y-2">
              <div className="flex-between text-xs text-muted-foreground">
                <span>
                  {sourceTitle} · 已选 {selectedItems.length} / {items.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => selectAll(true)}
                  >
                    <CheckSquare className="size-3.5" />
                    全选
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => selectAll(false)}
                  >
                    <Square className="size-3.5" />
                    清空
                  </Button>
                </div>
              </div>

              <ScrollArea className="h-72 pr-2">
                <div className="space-y-1.5">
                  {items.map((item) => {
                    const checked = selectedBvids.has(item.bvid)
                    const coverUrl = normalizeBiliCoverUrl(item.cover)
                    return (
                      <div
                        key={item.bvid}
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleSelect(item.bvid)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleSelect(item.bvid)
                          }
                        }}
                        className="flex items-center gap-2.5 rounded-md border border-border bg-muted/20 px-2.5 py-2 cursor-pointer hover:border-primary/40 transition-colors"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleSelect(item.bvid)}
                          onClick={(e) => e.stopPropagation()}
                        />
                        {coverUrl ? (
                          <img
                            src={coverUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-16 aspect-video rounded-sm object-cover shrink-0 bg-muted"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{item.title}</div>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5 flex-wrap">
                            <span className="font-mono">{item.bvid}</span>
                            <span>{formatVideoDuration(item.duration)}</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Play className="size-3" />
                              {formatPlay(item.play)}
                            </span>
                            {item.ownerName ? <span>UP: {item.ownerName}</span> : null}
                            {item.pages.length > 1 ? (
                              <Badge
                                variant="outline"
                                size="xs"
                              >
                                {item.pages.length}P
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          ) : (
            <Empty description="粘贴链接点击「解析」即可预览并勾选导入" />
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={importing}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type="button"
            variant="brand"
            disabled={selectedItems.length === 0 || importing || parsing}
            onClick={() => void handleConfirm()}
          >
            <Download className="size-3.5" />
            {importing ? '导入中…' : confirmLabel || `确认导入 (${selectedItems.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
