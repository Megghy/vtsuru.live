import {
  GuardLevel,
  VoteResultMode,
  type ResponseVoteSession,
  type VoteOptionDto,
} from '@vtsuru/api/generated'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Popconfirm,
  ScrollArea,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import { Copy, Crown, Dices, Download, Eye, RefreshCw, Search, Trash2, Trophy } from 'lucide-react'
import { useState } from 'react'

import { formatContribution, formatVoteTime, getOptionVoters, getVoteStandings } from './types'

function guardLabel(level?: number): string {
  if (level === GuardLevel.Zongdu) return '总督'
  if (level === GuardLevel.Tidu) return '提督'
  if (level === GuardLevel.Jianzhang) return '舰长'
  return ''
}

function escapeCsvCell(val: string | number): string {
  return `"${String(val).replace(/"/g, '""')}"`
}

function exportSessionCsv(session: ResponseVoteSession) {
  const rows: string[] = [
    ['选项', '票数', '贡献金额(元)', '占比', '投票人数', '投票人明细'].map(escapeCsvCell).join(','),
  ]
  const total = session.totalVotes || 0
  for (const opt of session.options ?? []) {
    const voters = getOptionVoters(opt)
    const pct = total > 0 ? `${((opt.count / total) * 100).toFixed(1)}%` : '0.0%'
    const voterText = voters
      .map(
        (v) =>
          `${v.name}${v.count > 1 ? `×${v.count}` : ''}${(v.contribution ?? 0) > 0 ? `(¥${v.contribution})` : ''}`,
      )
      .join(' / ')
    rows.push(
      [opt.text, opt.count, opt.contribution ?? 0, pct, voters.length, voterText]
        .map(escapeCsvCell)
        .join(','),
    )
  }

  const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `vote-${session.id}-${session.title.replace(/[\\/:*?"<>|]/g, '_')}.csv`
  link.click()
  URL.revokeObjectURL(url)
  toast.success('已导出 CSV 投票明细')
}

export function VoteHistoryPanel({
  items,
  loading,
  hasMore,
  keyword,
  resultMode,
  onKeywordChange,
  onSearch,
  onLoadMore,
  onReuse,
  onDelete,
  onTiebreakDraw,
}: {
  items: ResponseVoteSession[]
  loading: boolean
  hasMore: boolean
  keyword: string
  resultMode: VoteResultMode
  onKeywordChange: (kw: string) => void
  onSearch: () => void
  onLoadMore: () => void
  onReuse: (session: ResponseVoteSession) => void
  onDelete: (id: number) => void
  onTiebreakDraw: (sessionId: number) => void
}) {
  const [detailSession, setDetailSession] = useState<ResponseVoteSession | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ResponseVoteSession | null>(null)

  const getStandingsFor = (session: ResponseVoteSession) => {
    const dtos: VoteOptionDto[] = (session.options ?? []).map((opt, idx) => ({
      index: idx + 1,
      text: opt.text,
      count: opt.count,
      contribution: opt.contribution ?? 0,
      percentage: session.totalVotes > 0 ? (opt.count / session.totalVotes) * 100 : 0,
    }))
    return getVoteStandings(dtos, resultMode, session.winnerOverride)
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">投票历史与复盘</CardTitle>
          <div className="flex items-center gap-1.5">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                placeholder="搜索投票标题..."
                className="pl-8"
                onChange={(e) => onKeywordChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSearch()
                }}
              />
            </div>
            <Button
              variant="outline"
              disabled={loading}
              onClick={onSearch}
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              查询
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5">
        {!loading && items.length === 0 ? (
          <Empty title="暂无历史投票记录" />
        ) : (
          <div className="space-y-2">
            {items.map((session) => {
              const st = getStandingsFor(session)
              return (
                <div
                  key={session.id}
                  className="rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm truncate">{session.title}</span>
                        {session.isActive ? (
                          <Badge variant="success">进行中</Badge>
                        ) : st.leader ? (
                          <Badge variant="warning">
                            {session.winnerOverride ? (
                              <Dices className="size-3" />
                            ) : (
                              <Trophy className="size-3" />
                            )}
                            {session.winnerOverride ? '抽签胜出' : '胜出'}：{st.leader.text}
                          </Badge>
                        ) : st.isTied ? (
                          <Badge variant="outline">并列第一</Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                        <span>{formatVoteTime(session.startTime)}</span>
                        <span>总票数 {session.totalVotes}</span>
                        {(session.totalContribution ?? 0) > 0 ? (
                          <span>贡献 {formatContribution(session.totalContribution)}</span>
                        ) : null}
                        <span>{session.options.length} 个选项</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {!session.isActive && !session.winnerOverride && st.isTied ? (
                        <Popconfirm
                          title="补抽签定胜负"
                          description="在并列第一的选项中随机抽取胜出者并同步至 OBS 结算画面？"
                          onConfirm={() => onTiebreakDraw(session.id)}
                        >
                          <Button
                            variant="secondary"
                            size="xs"
                          >
                            <Dices className="size-3.5" />
                            补抽签
                          </Button>
                        </Popconfirm>
                      ) : null}

                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setDetailSession(session)}
                      >
                        <Eye className="size-3.5" />
                        明细
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => exportSessionCsv(session)}
                      >
                        <Download className="size-3.5" />
                        导出
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => onReuse(session)}
                      >
                        <Copy className="size-3.5" />
                        复刻
                      </Button>
                      <SimpleTooltip content="删除记录">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="删除记录"
                          onClick={() => setDeleteTarget(session)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {hasMore ? (
          <div className="pt-1 text-center">
            <Button
              variant="outline"
              disabled={loading}
              onClick={onLoadMore}
            >
              加载更多历史记录
            </Button>
          </div>
        ) : null}
      </CardContent>

      {/* 明细弹窗 */}
      <Dialog
        open={Boolean(detailSession)}
        onOpenChange={(open) => {
          if (!open) setDetailSession(null)
        }}
      >
        <DialogContent className="sm:max-w-xl">
          {detailSession ? (
            <>
              <DialogHeader>
                <DialogTitle className="truncate">{detailSession.title}</DialogTitle>
                <DialogDescription className="tabular-nums">
                  {formatVoteTime(detailSession.startTime)} · 共 {detailSession.totalVotes} 票
                  {(detailSession.totalContribution ?? 0) > 0
                    ? ` · 总贡献 ${formatContribution(detailSession.totalContribution)}`
                    : ''}
                  {detailSession.winnerOverride
                    ? ` · 抽签胜出：${detailSession.winnerOverride}`
                    : ''}
                </DialogDescription>
              </DialogHeader>

              <ScrollArea className="max-h-[60vh] pr-2">
                <div className="space-y-3">
                  {detailSession.options.map((option, idx) => {
                    const voters = getOptionVoters(option)
                    return (
                      <div
                        key={option.text}
                        className="rounded-md border border-border p-3 space-y-2"
                      >
                        <div className="flex-between gap-2">
                          <span className="text-xs font-semibold">
                            {idx + 1}. {option.text}
                          </span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            <strong className="text-foreground">{option.count}</strong> 票
                            {(option.contribution ?? 0) > 0
                              ? ` · ${formatContribution(option.contribution)}`
                              : ''}
                            {' · '}
                            {detailSession.totalVotes > 0
                              ? ((option.count / detailSession.totalVotes) * 100).toFixed(1)
                              : '0.0'}
                            %
                          </span>
                        </div>

                        {voters.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {voters.map((voter) => {
                              const g = guardLabel(voter.guardLevel)
                              return (
                                <Badge
                                  key={voter.voterId}
                                  variant="secondary"
                                  size="xs"
                                  className="font-normal"
                                >
                                  {g ? (
                                    <SimpleTooltip content={g}>
                                      <Crown className="size-2.5 text-amber-500" />
                                    </SimpleTooltip>
                                  ) : null}
                                  <span>{voter.name}</span>
                                  {voter.count > 1 ? (
                                    <span className="font-medium tabular-nums">×{voter.count}</span>
                                  ) : null}
                                  {(voter.contribution ?? 0) > 0 ? (
                                    <span className="text-amber-600 dark:text-amber-400 tabular-nums">
                                      {formatContribution(voter.contribution)}
                                    </span>
                                  ) : null}
                                </Badge>
                              )
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">暂无投票人记录</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* 删除确认 */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除该投票记录？</AlertDialogTitle>
            <AlertDialogDescription>
              确定永久删除「{deleteTarget?.title}」及其投票明细？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleteTarget) onDelete(deleteTarget.id)
                setDeleteTarget(null)
              }}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
