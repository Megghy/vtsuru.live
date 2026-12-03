import { useQuery } from '@tanstack/react-query'
import type { ResponseOrgAuditLogItem } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  toast,
} from '@vtsuru/ui'
import { Search } from 'lucide-react'
import { useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { orgGetAudit } from './api'
import { createDemoOrgAudits, formatOrgDateTime, getOrgAuditActionLabel } from './types'

const PAGE_SIZE = 50

const ACTION_PRESETS = [
  { label: '全部操作', value: 'all' },
  { label: '组织管理 (org.)', value: 'org.' },
  { label: '成员与邀请 (org.member)', value: 'org.member' },
  { label: '主播授权 (org.streamer)', value: 'org.streamer' },
  { label: '积分与订单 (points.)', value: 'points.' },
]

interface OrgAuditTabProps {
  orgId: number
  refreshTick: number
}

export function OrgAuditTab({ orgId, refreshTick }: OrgAuditTabProps) {
  const isDemoMode = useAccountDemoMode()
  const [preset, setPreset] = useState('all')
  const [customPrefix, setCustomPrefix] = useState('')
  const [appliedCustom, setAppliedCustom] = useState('')
  const [extraItems, setExtraItems] = useState<ResponseOrgAuditLogItem[]>([])
  const [loadingMore, setLoadingMore] = useState(false)

  const effectivePrefix = appliedCustom.trim() || (preset === 'all' ? undefined : preset)

  const auditQuery = useQuery<{ items: ResponseOrgAuditLogItem[]; total: number }>({
    queryKey: ['org', orgId, 'audit', effectivePrefix ?? '', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        const all = createDemoOrgAudits()
        const filtered = effectivePrefix
          ? all.filter((i) => i.action.startsWith(effectivePrefix))
          : all
        return { items: filtered, total: filtered.length }
      }
      return orgGetAudit(orgId, {
        take: PAGE_SIZE,
        skip: 0,
        actionPrefix: effectivePrefix,
      })
    },
    staleTime: 15_000,
  })

  const logs = [...(auditQuery.data?.items ?? []), ...extraItems]
  const total = auditQuery.data?.total ?? 0
  const hasMore = logs.length < total

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore || isDemoMode) return
    setLoadingMore(true)
    try {
      const next = await orgGetAudit(orgId, {
        take: PAGE_SIZE,
        skip: logs.length,
        actionPrefix: effectivePrefix,
      })
      setExtraItems((prev) => [...prev, ...(next.items ?? [])])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载更多失败')
    } finally {
      setLoadingMore(false)
    }
  }

  const applyFilter = () => {
    setExtraItems([])
    setAppliedCustom(customPrefix)
    void auditQuery.refetch()
  }

  return (
    <Card>
      <CardHeader className="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-xs font-semibold">操作审计</CardTitle>
        {auditQuery.data ? (
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
            已加载 {logs.length} / {total} 条
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onValueChange={(v) => {
              if (!v) return
              setPreset(v)
              setCustomPrefix('')
              setAppliedCustom('')
              setExtraItems([])
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTION_PRESETS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative min-w-[200px] flex-1">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={customPrefix}
              onChange={(e) => setCustomPrefix(e.target.value)}
              placeholder="或输入自定义 action 前缀（如 points.orders.）"
              className="pl-8"
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyFilter()
              }}
            />
          </div>

          <Button
            variant="brand"
            disabled={auditQuery.isFetching}
            onClick={applyFilter}
          >
            查询
          </Button>
        </div>

        {auditQuery.error ? (
          <Alert variant="destructive">
            <AlertDescription className="flex-between gap-2">
              <span>
                {auditQuery.error instanceof Error ? auditQuery.error.message : '获取审计日志失败'}
              </span>
              <Button
                variant="outline"
                onClick={() => void auditQuery.refetch()}
              >
                重试
              </Button>
            </AlertDescription>
          </Alert>
        ) : auditQuery.isLoading && logs.length === 0 ? (
          <div className="py-8 flex-center">
            <Spin />
          </div>
        ) : logs.length === 0 ? (
          <Empty
            description="暂无操作记录"
            className="py-8"
          />
        ) : (
          <>
            <div className="divide-y divide-border/60 border border-border/80 rounded-lg bg-card text-xs">
              {logs.map((log) => {
                const label = getOrgAuditActionLabel(log.action)
                return (
                  <div
                    key={log.id}
                    className="p-3 flex items-start justify-between gap-3 flex-wrap hover:bg-muted/30 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <strong className="font-medium text-foreground text-xs block">{label}</strong>
                      <p className="text-[11px] text-muted-foreground break-all m-0">
                        {log.detail || '-'}
                        {log.action !== label ? (
                          <span className="opacity-60 font-mono"> · {log.action}</span>
                        ) : null}
                      </p>
                    </div>
                    <div className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0 font-mono tabular-nums">
                      {log.userName || `UID ${log.userId}`} · {formatOrgDateTime(log.createdAt)}
                    </div>
                  </div>
                )
              })}
            </div>

            {hasMore ? (
              <div className="pt-2 flex-center">
                <Button
                  variant="outline"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  {loadingMore ? '加载中...' : '加载更多'}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  )
}
