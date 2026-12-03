import { useQuery } from '@tanstack/react-query'
import type { ResponseOrgLiveInfoModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  ZoomableImage,
} from '@vtsuru/ui'
import { Clock, Download, MessageSquare, Search, Users, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { orgGetLives } from './api'
import {
  createDemoLives,
  exportOrgCsv,
  formatHHMM,
  formatShortDateTime,
  withImageSize,
  type StreamerOption,
} from './types'

type LiveSortKey = 'startAt' | 'income' | 'interaction' | 'danmaku'

interface OrgLivesTabProps {
  orgId: number
  canViewRevenue: boolean
  streamerOptions: StreamerOption[]
  refreshTick: number
}

export function OrgLivesTab({
  orgId,
  canViewRevenue,
  streamerOptions,
  refreshTick,
}: OrgLivesTabProps) {
  const isDemoMode = useAccountDemoMode()
  const [rangeDays, setRangeDays] = useState<number>(60)
  const [streamerFilter, setStreamerFilter] = useState<number>(0)
  const [sortKey, setSortKey] = useState<LiveSortKey>('startAt')
  const [search, setSearch] = useState('')

  const livesQuery = useQuery<ResponseOrgLiveInfoModel[]>({
    queryKey: ['org', orgId, 'lives', rangeDays, refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoLives()
      const nowMs = Date.now()
      return orgGetLives(orgId, { from: nowMs - rangeDays * 86_400_000, to: nowMs })
    },
    staleTime: 30_000,
  })

  const effectiveSortKey: LiveSortKey =
    !canViewRevenue && sortKey === 'income' ? 'startAt' : sortKey

  const view = useMemo(() => {
    let list = livesQuery.data ?? []
    if (streamerFilter > 0) {
      list = list.filter((i) => i.streamer.id === streamerFilter)
    }
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (i) => i.live.title.toLowerCase().includes(q) || i.streamer.name.toLowerCase().includes(q),
      )
    }
    return [...list].toSorted((a, b) => {
      switch (effectiveSortKey) {
        case 'income':
          return b.live.totalIncomeWithGuard - a.live.totalIncomeWithGuard
        case 'interaction':
          return b.live.interactionCount - a.live.interactionCount
        case 'danmaku':
          return b.live.danmakusCount - a.live.danmakusCount
        default:
          return b.live.startAt - a.live.startAt
      }
    })
  }, [effectiveSortKey, livesQuery.data, search, streamerFilter])

  const handleExport = () => {
    const headers = canViewRevenue
      ? ['主播', '标题', '分区', '开始时间', '营收', '互动', '弹幕', '点赞']
      : ['主播', '标题', '分区', '开始时间', '互动', '弹幕', '点赞']
    exportOrgCsv(
      `直播记录_近${rangeDays}天_${Date.now()}.csv`,
      headers,
      view.map(({ streamer, live }) =>
        canViewRevenue
          ? [
              streamer.name,
              live.title,
              `${live.parentArea}/${live.area}`,
              new Date(live.startAt).toLocaleString(),
              live.totalIncomeWithGuard.toFixed(2),
              live.interactionCount,
              live.danmakusCount,
              live.likeCount,
            ]
          : [
              streamer.name,
              live.title,
              `${live.parentArea}/${live.area}`,
              new Date(live.startAt).toLocaleString(),
              live.interactionCount,
              live.danmakusCount,
              live.likeCount,
            ],
      ),
    )
  }

  return (
    <div className="space-y-3.5 text-xs">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative w-52 max-w-full">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索标题 / 主播"
            className="pl-8"
          />
        </div>

        <Select
          value={String(streamerFilter)}
          onValueChange={(v) => {
            if (v) setStreamerFilter(Number(v))
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-56">
            <SelectItem value="0">全部主播</SelectItem>
            {streamerOptions.map((opt) => (
              <SelectItem
                key={opt.value}
                value={String(opt.value)}
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={String(rangeDays)}
          onValueChange={(v) => {
            if (v) setRangeDays(Number(v))
          }}
        >
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">近 7 天</SelectItem>
            <SelectItem value="30">近 30 天</SelectItem>
            <SelectItem value="60">近 60 天</SelectItem>
            <SelectItem value="180">近 180 天</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={effectiveSortKey}
          onValueChange={(v) => {
            if (v) setSortKey(v as LiveSortKey)
          }}
        >
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="startAt">按时间</SelectItem>
            {canViewRevenue ? <SelectItem value="income">按营收</SelectItem> : null}
            <SelectItem value="interaction">按互动</SelectItem>
            <SelectItem value="danmaku">按弹幕</SelectItem>
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          disabled={view.length === 0}
          onClick={handleExport}
        >
          <Download className="size-3.5" />
          导出 CSV
        </Button>

        <span className="text-[11px] text-muted-foreground font-mono tabular-nums ml-auto">
          共 {view.length} 场
        </span>
      </div>

      {livesQuery.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>
              {livesQuery.error instanceof Error ? livesQuery.error.message : '加载直播记录失败'}
            </span>
            <Button
              variant="outline"
              onClick={() => void livesQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : livesQuery.isLoading && !livesQuery.data ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : view.length === 0 ? (
        <Empty
          description="暂无直播记录"
          className="py-10"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {view.map(({ streamer, live }) => (
            <Card
              key={live.liveId}
              className="overflow-hidden flex flex-col hover:border-primary/50 transition-colors"
            >
              <div className="h-36 overflow-hidden relative bg-muted/40">
                {live.coverUrl ? (
                  <ZoomableImage
                    src={live.coverUrl}
                    alt={live.title}
                    caption={`${streamer.name} · ${live.title}`}
                    className="size-full rounded-none"
                  />
                ) : (
                  <div className="w-full h-full flex-center text-muted-foreground">
                    <Clock className="size-8 opacity-50" />
                  </div>
                )}

                <div className="pointer-events-none absolute top-2 right-2">
                  {!live.isFinish ? (
                    <Badge
                      variant="success"
                      size="xs"
                    >
                      LIVE
                    </Badge>
                  ) : (
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      已结束
                    </Badge>
                  )}
                </div>

                <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[11px]">
                  <Avatar className="size-4 border border-white/60">
                    <AvatarImage src={withImageSize(streamer.faceUrl, '@20w')} />
                    <AvatarFallback className="text-[9px]">
                      {streamer.name.slice(0, 1)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate max-w-[120px]">{streamer.name}</span>
                </div>
              </div>

              <CardContent className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                <div>
                  <SimpleTooltip content={live.title}>
                    <h4 className="font-medium text-xs text-foreground line-clamp-2 leading-snug m-0">
                      {live.title}
                    </h4>
                  </SimpleTooltip>
                  <div className="flex-between gap-2 text-[11px] text-muted-foreground mt-1.5">
                    <span className="truncate">
                      {live.parentArea} / {live.area}
                    </span>
                    <span className="whitespace-nowrap font-mono tabular-nums">
                      {formatShortDateTime(live.startAt)}
                      {live.stopAt
                        ? ` - ${formatHHMM(live.stopAt)}`
                        : !live.isFinish
                          ? ' - 直播中'
                          : ''}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 flex-between text-[11px] text-muted-foreground font-mono tabular-nums">
                  {canViewRevenue ? (
                    <SimpleTooltip content="营收（含航海）">
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="size-3" />¥{live.totalIncomeWithGuard.toFixed(0)}
                      </span>
                    </SimpleTooltip>
                  ) : null}
                  <SimpleTooltip content="互动人数">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" />
                      {live.interactionCount}
                    </span>
                  </SimpleTooltip>
                  <SimpleTooltip content="弹幕数量">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="size-3" />
                      {live.danmakusCount}
                    </span>
                  </SimpleTooltip>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
