import { skipToken, useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { ResponseLiveRankingEntryModel } from '@vtsuru/api/generated'
import { getApiLiveGetAll, getApiLiveRanking } from '@vtsuru/api/generated/live'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Empty,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { SectionCard } from './SectionCard'

const currency = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  maximumFractionDigits: 2,
})

function RankingTable({ entries }: { entries: ResponseLiveRankingEntryModel[] }) {
  const hideIncome = useDesktopSettings((state) => state.settings.hideIncomeAmount)
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-20">名次</TableHead>
          <TableHead>观众</TableHead>
          {!hideIncome && <TableHead className="text-right">打赏金额</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map(({ ouId, uName, uFace, totalPaid }, index) => (
          <TableRow key={ouId || `${uName}-${index + 1}`}>
            <TableCell className="tabular-nums">{index + 1}</TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Avatar className="size-6">
                  <AvatarImage
                    src={uFace ?? undefined}
                    referrerPolicy="no-referrer"
                  />
                  <AvatarFallback>{uName.slice(0, 1)}</AvatarFallback>
                </Avatar>
                <span className="wrap-anywhere">{uName}</span>
              </div>
            </TableCell>
            {!hideIncome && (
              <TableCell className="text-right tabular-nums">
                {currency.format(totalPaid)}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function useGiftHistory() {
  const accountId = useDesktopAuth((state) => state.account?.id)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const [selection, setSelection] = useState<string | null>(null)
  const lives = useQuery({
    queryKey: ['desktop-gift-history', accountId],
    queryFn: async ({ signal }) =>
      (unwrapOk(await getApiLiveGetAll({ signal }), '读取直播场次失败') ?? [])
        .filter((live) => live.isFinish)
        .toSorted((left, right) => right.startAt - left.startAt),
    enabled: Boolean(accountId) && !demo,
  })
  const sessions = lives.data ?? []
  const liveId = sessions.some((session) => session.liveId === selection)
    ? selection
    : (sessions[0]?.liveId ?? null)
  const ranking = useQuery({
    queryKey: ['desktop-gift-ranking', accountId, liveId],
    queryFn: liveId
      ? async ({ signal }) =>
          unwrapOk(await getApiLiveRanking({ liveId, limit: 100 }, { signal }), '读取往期榜单失败')
      : skipToken,
  })
  const pending = lives.isFetching || ranking.isFetching
  const failure = lives.error ?? ranking.error
  const options = sessions.map((session) => ({
    value: session.liveId,
    label: `${new Date(session.startAt).toLocaleString()} · ${session.title.trim() || '未命名直播'}`,
  }))

  async function refresh() {
    const result = await lives.refetch()
    if (liveId && result.isSuccess && result.data.some((session) => session.liveId === liveId)) {
      await ranking.refetch()
    }
  }

  return { demo, liveId, setSelection, options, pending, failure, refresh, entries: ranking.data }
}

export function GiftWindowHistoryPanel() {
  const { demo, liveId, setSelection, options, pending, failure, refresh, entries } =
    useGiftHistory()
  return (
    <SectionCard title="往期直播打赏榜单">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={liveId}
          onValueChange={setSelection}
          items={options}
        >
          <SelectTrigger
            aria-label="直播场次"
            disabled={options.length === 0}
            className="min-w-0 flex-1 sm:max-w-md"
          >
            <SelectValue placeholder="选择已结束的直播场次" />
          </SelectTrigger>
          <SelectContent>
            {options.map(({ value, label }) => (
              <SelectItem
                key={value}
                value={value}
              >
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          disabled={demo || pending}
          onClick={() => void refresh()}
        >
          <RefreshCw />
          刷新场次
        </Button>
      </div>
      <div
        className="mt-3"
        aria-busy={pending}
      >
        {failure && (
          <Alert variant="destructive">
            <AlertDescription>{failure.message}</AlertDescription>
          </Alert>
        )}
        {pending && (
          <div role="status">
            <Spin label="正在读取往期榜单" />
          </div>
        )}
        {!pending && !failure && !liveId && (
          <Empty description={demo ? '登录后可查询已结束的直播场次' : '暂无已结束的直播'} />
        )}
        {!pending &&
          !failure &&
          liveId &&
          (entries?.length ? (
            <RankingTable entries={entries} />
          ) : (
            <Empty description="该场次暂无打赏记录" />
          ))}
      </div>
    </SectionCard>
  )
}
