import {
  GuardLevel,
  VoteResultMode,
  type ResponseVoteSession,
  type VoteConfig,
  type VoteOption,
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
  Popconfirm,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Progress,
  SimpleTooltip,
} from '@vtsuru/ui'
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Dices,
  GitMerge,
  Infinity as InfinityIcon,
  Pause,
  Play,
  Plus,
  Radio,
  Square,
  Timer,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  formatContribution,
  formatCountdown,
  getMultiVoteModeLabel,
  getOptionVoters,
  getVoteStandings,
  remainingMs,
} from './types'

const VOTER_PREVIEW_LIMIT = 8

function guardLabel(level?: number): string | null {
  if (level === GuardLevel.Zongdu) return '总督'
  if (level === GuardLevel.Tidu) return '提督'
  if (level === GuardLevel.Jianzhang) return '舰长'
  return null
}

export function VoteActivePanel({
  session,
  config,
  nowMs,
  busy,
  isDemoMode,
  channelStatus,
  onExtend,
  onPause,
  onResume,
  onEnd,
  onRemoveOption,
  onMergeOption,
  onTiebreakDraw,
  onTiebreakOvertime,
  onDemoAddVote,
}: {
  session: ResponseVoteSession
  config: VoteConfig
  nowMs: number
  busy: boolean
  isDemoMode: boolean
  channelStatus: { label: string; tone: 'online' | 'web' | 'offline' }
  onExtend: (seconds: number) => void
  onPause: () => void
  onResume: () => void
  onEnd: (id: number) => void
  onRemoveOption: (optionText: string) => void
  onMergeOption: (sourceText: string, targetText: string) => void
  onTiebreakDraw: (sessionId: number) => void
  onTiebreakOvertime: (seconds: number) => void
  onDemoAddVote?: (optionText: string) => void
}) {
  const [expandedOptions, setExpandedOptions] = useState<Record<string, boolean>>({})
  const [mergeOpenText, setMergeOpenText] = useState<string | null>(null)
  const [endConfirmOpen, setEndConfirmOpen] = useState(false)

  const optionDtos = useMemo<VoteOptionDto[]>(() => {
    const totalVotes = session.totalVotes || 0
    const totalContribution = session.totalContribution || 0
    const useContrib =
      config.voteResultMode === VoteResultMode.ByContribution && totalContribution > 0
    return (session.options ?? []).map((opt, index) => ({
      index: index + 1,
      text: opt.text,
      count: opt.count,
      contribution: opt.contribution ?? 0,
      percentage: useContrib
        ? ((opt.contribution ?? 0) / totalContribution) * 100
        : totalVotes > 0
          ? (opt.count / totalVotes) * 100
          : 0,
    }))
  }, [config.voteResultMode, session.options, session.totalContribution, session.totalVotes])

  const standings = useMemo(
    () => getVoteStandings(optionDtos, config.voteResultMode, session.winnerOverride),
    [config.voteResultMode, optionDtos, session.winnerOverride],
  )

  const timeLeftMs = useMemo(() => {
    if (session.isUnlimited) return null
    if (session.isPaused) {
      return session.pausedRemainingSeconds ? session.pausedRemainingSeconds * 1000 : null
    }
    return remainingMs(session.endTime, nowMs)
  }, [
    nowMs,
    session.endTime,
    session.isPaused,
    session.isUnlimited,
    session.pausedRemainingSeconds,
  ])

  const isUrgent = Boolean(
    !session.isPaused &&
    !session.isUnlimited &&
    timeLeftMs !== null &&
    timeLeftMs > 0 &&
    timeLeftMs <= 10_000,
  )

  const getRatio = (option: VoteOption) => {
    if (standings.useContribution && standings.totalContribution > 0) {
      return ((option.contribution ?? 0) / standings.totalContribution) * 100
    }
    return standings.total > 0 ? (option.count / standings.total) * 100 : 0
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {session.isPaused ? (
                <Badge variant="warning">
                  <Pause className="size-3" />
                  已暂停
                </Badge>
              ) : (
                <Badge variant="success">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  进行中
                </Badge>
              )}

              <Badge
                variant={isUrgent ? 'destructive' : 'outline'}
                className="tabular-nums"
              >
                {session.isUnlimited ? (
                  <>
                    <InfinityIcon className="size-3" />
                    不限时
                  </>
                ) : timeLeftMs !== null ? (
                  <>
                    <Clock className="size-3" />
                    {session.isPaused
                      ? `剩余 ${formatCountdown(timeLeftMs)}`
                      : formatCountdown(timeLeftMs)}
                  </>
                ) : (
                  '进行中'
                )}
              </Badge>

              <Badge variant="outline">
                {getMultiVoteModeLabel(session.multiVoteMode, session.allowMultipleVotes)}
              </Badge>

              <Badge
                variant={
                  channelStatus.tone === 'online'
                    ? 'success'
                    : channelStatus.tone === 'web'
                      ? 'brand'
                      : 'warning'
                }
              >
                <Radio className="size-3" />
                {channelStatus.label}
              </Badge>
            </div>

            <CardTitle className="text-base font-semibold leading-snug break-words">
              {session.title}
            </CardTitle>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {session.isPaused ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={onResume}
              >
                <Play className="size-3.5" />
                恢复
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled={busy}
                onClick={onPause}
              >
                <Pause className="size-3.5" />
                暂停
              </Button>
            )}

            {[30, 60, 120].map((sec) => (
              <Button
                key={sec}
                variant="outline"
                disabled={busy}
                onClick={() => onExtend(sec)}
              >
                +{sec >= 120 ? `${sec / 60}m` : `${sec}s`}
              </Button>
            ))}

            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => setEndConfirmOpen(true)}
            >
              <Square className="size-3.5" />
              结束投票
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* 统计概览与平票破局 */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-muted-foreground tabular-nums">
            <span>
              总票数 <strong className="text-foreground">{session.totalVotes}</strong>
            </span>
            {(session.totalContribution ?? 0) > 0 ? (
              <span>
                总贡献{' '}
                <strong className="text-amber-600 dark:text-amber-400">
                  {formatContribution(session.totalContribution)}
                </strong>
              </span>
            ) : null}
            <span>
              选项数 <strong className="text-foreground">{session.options.length}</strong>
            </span>
            {!config.showResults ? (
              <span className="text-amber-600 dark:text-amber-400">
                OBS 实时票数已隐藏（防从众）
              </span>
            ) : null}
          </div>

          {standings.isTied ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                当前 {standings.leaders.length} 项并列第一
              </span>
              <Popconfirm
                title="抽签定胜负"
                description="立即在并列第一的选项中随机抽取胜出项并结算？"
                onConfirm={() => onTiebreakDraw(session.id)}
              >
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={busy}
                >
                  <Dices className="size-3.5" />
                  抽签定胜负
                </Button>
              </Popconfirm>
              <Popconfirm
                title="开启平票加时赛"
                description="仅保留当前并列第一的选项，立即开启 60 秒决胜加时赛？"
                onConfirm={() => onTiebreakOvertime(60)}
              >
                <Button
                  variant="outline"
                  size="xs"
                  disabled={busy}
                >
                  <Timer className="size-3.5" />
                  平票加时 60s
                </Button>
              </Popconfirm>
            </div>
          ) : null}
        </div>

        {/* 选项列表 */}
        <div className="space-y-2">
          {session.options.map((option, idx) => {
            const isLeader = standings.leaders.some((l) => l.text === option.text)
            const pct = getRatio(option)
            const voters = getOptionVoters(option)
            const expanded = Boolean(expandedOptions[option.text])
            const visibleVoters = expanded ? voters : voters.slice(0, VOTER_PREVIEW_LIMIT)

            return (
              <div
                key={option.text}
                className={`rounded-lg border p-3 transition-colors ${
                  isLeader ? 'border-amber-500/45 bg-amber-500/5' : 'border-border bg-background/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex-center size-5 shrink-0 rounded bg-muted text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {idx + 1}
                    </span>
                    <SimpleTooltip content={option.text}>
                      <span className="font-medium text-sm truncate">{option.text}</span>
                    </SimpleTooltip>
                    {isLeader ? (
                      <Badge
                        variant="warning"
                        size="xs"
                      >
                        <Trophy className="size-3" />
                        {standings.isTied ? '并列领先' : '领先'}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums text-xs">
                      <strong className="text-sm text-foreground">{option.count}</strong>
                      <span className="text-muted-foreground ml-0.5">票</span>
                      {(option.contribution ?? 0) > 0 ? (
                        <span className="ml-1.5 text-amber-600 dark:text-amber-400 font-medium">
                          {formatContribution(option.contribution)}
                        </span>
                      ) : null}
                      <span className="ml-1.5 text-muted-foreground">{pct.toFixed(1)}%</span>
                    </div>

                    {isDemoMode && onDemoAddVote ? (
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => onDemoAddVote(option.text)}
                      >
                        <Plus className="size-3" />1 票
                      </Button>
                    ) : null}

                    {session.options.length > 2 ? (
                      <div className="flex items-center gap-1">
                        <Popover
                          open={mergeOpenText === option.text}
                          onOpenChange={(open) => setMergeOpenText(open ? option.text : null)}
                        >
                          <PopoverTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                disabled={busy}
                                aria-label="合并到其他选项"
                              />
                            }
                          >
                            <GitMerge className="size-3.5 text-muted-foreground" />
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-52 p-2"
                            align="end"
                          >
                            <p className="px-1.5 py-1 text-[11px] font-medium text-muted-foreground">
                              将「{option.text}」并入：
                            </p>
                            <div className="mt-1 space-y-0.5 max-h-48 overflow-y-auto scrollbar-thin">
                              {session.options
                                .filter((o) => o.text !== option.text)
                                .map((target) => (
                                  <Button
                                    key={target.text}
                                    variant="ghost"
                                    className="w-full justify-start font-normal truncate"
                                    onClick={() => {
                                      setMergeOpenText(null)
                                      onMergeOption(option.text, target.text)
                                    }}
                                  >
                                    <span className="truncate">{target.text}</span>
                                  </Button>
                                ))}
                            </div>
                          </PopoverContent>
                        </Popover>

                        <Popconfirm
                          title="移除选项"
                          description={`确定移除选项「${option.text}」及其票数？`}
                          destructive
                          onConfirm={() => onRemoveOption(option.text)}
                        >
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={busy}
                            aria-label="移除该选项"
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </Popconfirm>
                      </div>
                    ) : null}
                  </div>
                </div>

                <Progress value={pct} />

                {voters.length > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <Users className="size-3 text-muted-foreground mr-0.5 shrink-0" />
                    {visibleVoters.map((voter) => {
                      const guard = guardLabel(voter.guardLevel)
                      return (
                        <Badge
                          key={voter.voterId}
                          variant="secondary"
                          size="xs"
                          className="font-normal"
                        >
                          {guard ? (
                            <SimpleTooltip content={guard}>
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
                    {voters.length > VOTER_PREVIEW_LIMIT ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          setExpandedOptions((prev) => ({
                            ...prev,
                            [option.text]: !prev[option.text],
                          }))
                        }
                      >
                        {expanded ? (
                          <>
                            收起 <ChevronUp className="size-3" />
                          </>
                        ) : (
                          <>
                            展开全部 {voters.length} 人 <ChevronDown className="size-3" />
                          </>
                        )}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </CardContent>

      <AlertDialog
        open={endConfirmOpen}
        onOpenChange={setEndConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认提前结束投票？</AlertDialogTitle>
            <AlertDialogDescription>
              结束后将立即停止计票，并在 OBS 画面展示最终结算与胜出结果。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setEndConfirmOpen(false)
                onEnd(session.id)
              }}
            >
              确认结束
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
