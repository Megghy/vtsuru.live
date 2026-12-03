import { useQuery } from '@tanstack/react-query'
import type {
  GetApiHistoryGuardsListParams,
  GuardMemberModel,
  GuardStatsModel,
} from '@vtsuru/api/generated'
import {
  Button,
  StatMetric,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { Loader2, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { DEMO_GUARD_LIST, DEMO_GUARD_STATS } from './demoData'
import { formatOuidOrUid } from './utils'

const GUARD_PAGE_SIZE = 20

export function CurrentCaptainsTab({
  accountId,
  enabled,
  isDemoMode,
}: {
  accountId: number
  enabled: boolean
  isDemoMode: boolean
}) {
  const [guardPage, setGuardPage] = useState(1)

  const guardsQuery = useQuery({
    queryKey: ['analytics', 'current-captains', accountId, isDemoMode],
    enabled,
    queryFn: async (): Promise<{ list: GuardMemberModel[]; stats: GuardStatsModel | null }> => {
      if (isDemoMode) {
        return { list: DEMO_GUARD_LIST, stats: DEMO_GUARD_STATS }
      }
      const [list, stats] = await Promise.all([
        studioGet<GuardMemberModel[]>('/api/history/guards-list', {
          params: { activeOnly: true } satisfies GetApiHistoryGuardsListParams,
        }),
        studioGet<GuardStatsModel>('/api/history/guards/stats'),
      ])
      return {
        list: list ?? [],
        stats: stats ?? null,
      }
    },
  })

  const guardList = useMemo(() => guardsQuery.data?.list ?? [], [guardsQuery.data?.list])
  const guardStats = guardsQuery.data?.stats ?? null
  const totalGuardPages = Math.max(1, Math.ceil(guardList.length / GUARD_PAGE_SIZE))
  const safeGuardPage = Math.min(guardPage, totalGuardPages)

  const pagedGuardList = useMemo(() => {
    const start = (safeGuardPage - 1) * GUARD_PAGE_SIZE
    return guardList.slice(start, start + GUARD_PAGE_SIZE)
  }, [guardList, safeGuardPage])

  return (
    <div className="space-y-4">
      {guardStats ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatMetric
            label="舰长总数"
            value={guardStats.totalCount}
          />
          <StatMetric
            label="总督"
            value={<span className="text-[#ff6b9d]">{guardStats.governorCount}</span>}
          />
          <StatMetric
            label="提督"
            value={<span className="text-[#c59aff]">{guardStats.admiralCount}</span>}
          />
          <StatMetric
            label="舰长"
            value={<span className="text-[#00d1ff]">{guardStats.captainCount}</span>}
          />
        </div>
      ) : null}

      <div className="flex justify-end">
        <Button
          variant="outline"
          disabled={guardsQuery.isFetching}
          onClick={() => void guardsQuery.refetch()}
        >
          {guardsQuery.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          刷新在舰列表
        </Button>
      </div>

      <div className="rounded-md border border-border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>OUID / 账号</TableHead>
              <TableHead>用户名</TableHead>
              <TableHead>等级</TableHead>
              <TableHead className="text-right">陪伴天数</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {guardList.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="py-8 text-center text-muted-foreground"
                >
                  暂无在舰用户记录
                </TableCell>
              </TableRow>
            ) : (
              pagedGuardList.map((row) => (
                <TableRow key={row.guardOUId}>
                  <TableCell className="font-mono font-bold">
                    {formatOuidOrUid(row.guardOUId)}
                  </TableCell>
                  <TableCell>{row.username}</TableCell>
                  <TableCell>
                    <span
                      className={`text-xs font-bold ${
                        row.guardLevel === '总督'
                          ? 'text-[#ff6b9d]'
                          : row.guardLevel === '提督'
                            ? 'text-[#c59aff]'
                            : 'text-[#00d1ff]'
                      }`}
                    >
                      {row.guardLevel}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-muted-foreground">
                    {row.accompanyDays} 天
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {guardList.length > GUARD_PAGE_SIZE ? (
        <div className="flex-between text-xs text-muted-foreground pt-1">
          <span>共 {guardList.length} 位在舰用户</span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              disabled={safeGuardPage <= 1}
              onClick={() => setGuardPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </Button>
            <span className="px-2 font-mono tabular-nums">
              {safeGuardPage} / {totalGuardPages}
            </span>
            <Button
              variant="outline"
              disabled={safeGuardPage >= totalGuardPages}
              onClick={() => setGuardPage((p) => Math.min(totalGuardPages, p + 1))}
            >
              下一页
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
