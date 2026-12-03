import { unwrapOk } from '@vtsuru/api'
import {
  VoteMultiMode,
  VoteResultMode,
  type ResponseVoteSession,
  type VoteConfig,
} from '@vtsuru/api/generated'
import {
  getApiVoteGetActive,
  getApiVoteGetConfig,
  getApiVoteHistory,
  postApiVoteCreate,
  postApiVoteEnd,
  postApiVoteExtend,
  postApiVotePause,
  postApiVoteResume,
  postApiVoteTiebreakDraw,
  postApiVoteTiebreakOvertime,
} from '@vtsuru/api/generated/bullet-vote'
import {
  Badge,
  Button,
  Input,
  NumberField,
  Popconfirm,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatusBadge,
  Textarea,
  cn,
  toast,
} from '@vtsuru/ui'
import { Dices, ExternalLink, Pause, Play, RefreshCw, RotateCcw, Square, Timer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { hasAuthToken } from '../api'
import { INITIAL_VOTE_OPTIONS } from '../demoStream'
import type { DashboardEvent } from '../types'

const VOTE_MODES: ReadonlyArray<{ value: VoteMultiMode; label: string }> = [
  { value: VoteMultiMode.Single, label: '单选锁定' },
  { value: VoteMultiMode.SingleReplace, label: '单选改票' },
  { value: VoteMultiMode.MultiOncePerOption, label: '多选防刷' },
  { value: VoteMultiMode.MultiUnlimited, label: '不限次数' },
]

const QUICK_PRESETS = [
  { name: '红蓝 PK', title: '阵营对抗', options: ['红方', '蓝方'], duration: 60 },
  { name: '正反判断', title: '是否赞同', options: ['支持', '反对'], duration: 60 },
  {
    name: '三选一',
    title: '下轮玩什么',
    options: ['继续唱歌', '切杂谈念棉', '水友赛'],
    duration: 90,
  },
]

function createDemoSession(): ResponseVoteSession {
  return {
    id: 1,
    title: '下个环节安排投票',
    options: INITIAL_VOTE_OPTIONS.map((o) => ({
      text: o.label,
      count: o.votes,
      contribution: 0,
      voters: [],
      voterDetails: [],
    })),
    startTime: Date.now() - 20_000,
    endTime: Date.now() + 90_000,
    isActive: true,
    isPaused: false,
    isUnlimited: false,
    allowMultipleVotes: false,
    multiVoteMode: VoteMultiMode.SingleReplace,
    totalVotes: INITIAL_VOTE_OPTIONS.reduce((s, o) => s + o.votes, 0),
    totalContribution: 0,
  }
}

export function VotePanel({
  isDemoMode,
  events,
  onNavigateManage,
}: {
  isDemoMode: boolean
  events: readonly DashboardEvent[]
  onNavigateManage?: (path: string) => void
}) {
  const [session, setSession] = useState<ResponseVoteSession | null>(() =>
    isDemoMode ? createDemoSession() : null,
  )
  const [config, setConfig] = useState<VoteConfig | null>(null)
  const [busy, setBusy] = useState(false)
  const [pollError, setPollError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [title, setTitle] = useState('')
  const [optionsText, setOptionsText] = useState('')
  const [duration, setDuration] = useState(60)
  const [multiVoteMode, setMultiVoteMode] = useState<VoteMultiMode>(VoteMultiMode.Single)

  const seenEventIdsRef = useRef(new Set<string>())
  const isLocalOffline = isDemoMode || !hasAuthToken()

  const refresh = useCallback(async () => {
    if (isLocalOffline) return
    try {
      const [active, cfg] = await Promise.all([
        getApiVoteGetActive()
          .then(unwrapOk)
          .catch(() => null),
        getApiVoteGetConfig()
          .then(unwrapOk)
          .catch(() => null),
      ])
      if (cfg) setConfig(cfg)
      if (active) {
        setSession(active)
      } else {
        const histList =
          (await getApiVoteHistory({ limit: 1 })
            .then(unwrapOk)
            .catch(() => [])) ?? []
        setSession((prev) => {
          if (prev?.isActive) {
            return histList[0]?.id === prev.id ? histList[0] : { ...prev, isActive: false }
          }
          return prev ?? histList[0] ?? null
        })
      }
      setPollError(null)
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '同步失败')
    }
  }, [isLocalOffline])

  useEffect(() => {
    if (isLocalOffline) return
    const timer = window.setTimeout(() => void refresh(), 0)
    const interval = window.setInterval(() => void refresh(), 3000)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(interval)
    }
  }, [isLocalOffline, refresh])

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // 演示模式或离线状态下，支持根据最新弹幕关键词自动计票
  useEffect(() => {
    if (!isLocalOffline) return
    const timer = window.setTimeout(() => {
      setSession((prev) => {
        if (!prev || !prev.isActive || prev.isPaused) return prev
        let changed = false
        const nextOptions = prev.options.map((o) => ({ ...o }))
        let added = 0
        for (const ev of events) {
          if (ev.type !== 'danmaku' || !ev.message || seenEventIdsRef.current.has(ev.id)) continue
          seenEventIdsRef.current.add(ev.id)
          const msg = ev.message.trim()
          const matchedIdx = nextOptions.findIndex((opt, i) => {
            if (msg === String(i + 1)) return true
            return msg.toLowerCase() === opt.text.toLowerCase()
          })
          if (matchedIdx >= 0 && nextOptions[matchedIdx]) {
            nextOptions[matchedIdx].count += 1
            added += 1
            changed = true
          }
        }
        if (!changed) return prev
        return {
          ...prev,
          options: nextOptions,
          totalVotes: prev.totalVotes + added,
        }
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [events, isLocalOffline])

  const active = Boolean(session?.isActive)
  const paused = Boolean(session?.isPaused)

  const remainingText = useMemo(() => {
    if (!session || !session.isActive) return '已结束'
    if (session.isPaused) return '已暂停'
    if (session.isUnlimited || !session.endTime) return '不限时'
    const ms = Math.max(0, session.endTime - nowMs)
    const sec = Math.ceil(ms / 1000)
    const mm = String(Math.floor(sec / 60)).padStart(2, '0')
    const ss = String(sec % 60).padStart(2, '0')
    return `${mm}:${ss}`
  }, [nowMs, session])

  const draftOptions = useMemo(
    () =>
      optionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [optionsText],
  )

  const handleCreate = async () => {
    if (!title.trim() || draftOptions.length < 2 || busy) return
    if (isLocalOffline) {
      seenEventIdsRef.current = new Set(events.map((e) => e.id))
      setSession({
        id: Date.now(),
        title: title.trim(),
        options: draftOptions.map((text) => ({
          text,
          count: 0,
          contribution: 0,
          voters: [],
          voterDetails: [],
        })),
        startTime: Date.now(),
        endTime: duration > 0 ? Date.now() + duration * 1000 : null,
        isActive: true,
        isPaused: false,
        isUnlimited: duration <= 0,
        allowMultipleVotes: multiVoteMode !== VoteMultiMode.Single,
        multiVoteMode,
        totalVotes: 0,
        totalContribution: 0,
      })
      toast.success('已发起本地演示投票（弹幕发送序号 1/2... 即可计票）')
      return
    }
    setBusy(true)
    try {
      const created = unwrapOk(
        await postApiVoteCreate({
          title: title.trim(),
          options: draftOptions,
          allowMultipleVotes: multiVoteMode !== VoteMultiMode.Single,
          multiVoteMode,
          durationSeconds: duration > 0 ? duration : null,
        }),
      )
      setSession(created)
      toast.success('投票已发起')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发起投票失败')
    } finally {
      setBusy(false)
    }
  }

  const runAction = async (
    action: () => Promise<ResponseVoteSession>,
    localMutate: (prev: ResponseVoteSession) => ResponseVoteSession,
    okMsg: string,
  ) => {
    if (isLocalOffline) {
      setSession((prev) => (prev ? localMutate(prev) : prev))
      toast.success(okMsg)
      return
    }
    setBusy(true)
    try {
      const next = await action()
      setSession(next)
      toast.success(okMsg)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '投票操作失败')
    } finally {
      setBusy(false)
    }
  }

  const totalVotes = session?.totalVotes ?? 0
  const useContrib =
    config?.voteResultMode === VoteResultMode.ByContribution &&
    (session?.totalContribution ?? 0) > 0

  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {pollError && <StatusBadge tone="danger">{pollError}</StatusBadge>}
          {session && (
            <StatusBadge
              tone={active ? (paused ? 'warning' : 'success') : 'neutral'}
              pulse={active && !paused}
            >
              {remainingText} · {totalVotes} 票
            </StatusBadge>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!isLocalOffline && (
            <SimpleTooltip content="刷新投票状态">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void refresh()}
                aria-label="刷新投票状态"
              >
                <RefreshCw />
              </Button>
            </SimpleTooltip>
          )}
          <SimpleTooltip content="打开投票完整管理页">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() =>
                onNavigateManage
                  ? onNavigateManage('/manage/vote')
                  : window.open('/manage/vote', '_blank', 'noopener,noreferrer')
              }
              aria-label="打开投票管理"
            >
              <ExternalLink />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {session && (
        <div className="space-y-2 rounded-md border border-border bg-card/70 p-2.5">
          <div className="flex-between gap-2">
            <span className="truncate font-semibold text-foreground">{session.title}</span>
            {session.winnerOverride && (
              <Badge
                variant="warning"
                size="xs"
              >
                抽签胜出：{session.winnerOverride}
              </Badge>
            )}
          </div>

          <div className="space-y-1.5">
            {session.options.map((opt, idx) => {
              const pct = useContrib
                ? ((opt.contribution ?? 0) / Math.max(1, session.totalContribution)) * 100
                : totalVotes > 0
                  ? (opt.count / totalVotes) * 100
                  : 0
              return (
                <div
                  key={opt.text}
                  className="space-y-1 rounded border border-border/70 bg-muted/20 p-1.5"
                >
                  <div className="flex-between gap-2">
                    <span className="truncate font-medium text-foreground">
                      {idx + 1}. {opt.text}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {opt.count} 票 ({Math.round(pct)}%)
                    </span>
                  </div>
                  <Progress value={pct} />
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {active ? (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () => (paused ? postApiVoteResume() : postApiVotePause()).then(unwrapOk),
                      (prev) => ({ ...prev, isPaused: !prev.isPaused }),
                      paused ? '投票已恢复' : '投票已暂停',
                    )
                  }
                >
                  {paused ? <Play /> : <Pause />}
                  {paused ? '恢复' : '暂停'}
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () => postApiVoteExtend({ seconds: 30 }).then(unwrapOk),
                      (prev) => ({
                        ...prev,
                        endTime: (prev.endTime ?? Date.now()) + 30_000,
                      }),
                      '已延长 30 秒',
                    )
                  }
                >
                  +30s
                </Button>
                <Popconfirm
                  title="提前结束并结算当前投票？"
                  onConfirm={() =>
                    void runAction(
                      () =>
                        postApiVoteEnd({
                          id: session.id,
                        }).then(unwrapOk),
                      (prev) => ({ ...prev, isActive: false }),
                      '投票已结束',
                    )
                  }
                >
                  <Button
                    size="xs"
                    variant="destructive"
                    disabled={busy}
                  >
                    <Square />
                    结束
                  </Button>
                </Popconfirm>
              </>
            ) : (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        postApiVoteTiebreakDraw({
                          sessionId: session.id,
                        }).then(unwrapOk),
                      (prev) => {
                        const picked =
                          prev.options[Math.floor(Math.random() * prev.options.length)]?.text ?? ''
                        return { ...prev, winnerOverride: picked }
                      },
                      '已完成平票抽签',
                    )
                  }
                >
                  <Dices />
                  抽签
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        postApiVoteTiebreakOvertime({
                          seconds: 60,
                        }).then(unwrapOk),
                      (prev) => ({ ...prev, isActive: true, endTime: Date.now() + 60_000 }),
                      '已开启 60s 加时赛',
                    )
                  }
                >
                  <Timer />
                  加时
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    setTitle(session.title)
                    setOptionsText(session.options.map((o) => o.text).join('\n'))
                  }}
                >
                  <RotateCcw />
                  复用选项
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {!active && (
        <div className="space-y-2 rounded-md border border-border bg-card/50 p-2.5">
          <div className="flex flex-wrap gap-1">
            {QUICK_PRESETS.map((preset) => (
              <Button
                key={preset.name}
                size="xs"
                variant="ghost"
                onClick={() => {
                  setTitle(preset.title)
                  setOptionsText(preset.options.join('\n'))
                  setDuration(preset.duration)
                }}
              >
                {preset.name}
              </Button>
            ))}
          </div>

          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="投票标题"
            maxLength={50}
          />
          <Textarea
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
            placeholder="每行一个选项，观众发送序号或选项文字参与投票"
            className="min-h-16"
          />

          <div className="grid grid-cols-[96px_1fr_auto] items-center gap-1.5">
            <NumberField
              value={duration}
              min={0}
              step={30}
              onValueChange={(v) => setDuration(v ?? 0)}
            />
            <Select
              value={String(multiVoteMode)}
              onValueChange={(v) => {
                if (v !== null) setMultiVoteMode(Number(v) as VoteMultiMode)
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VOTE_MODES.map((m) => (
                  <SelectItem
                    key={m.value}
                    value={String(m.value)}
                  >
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="brand"
              size="sm"
              disabled={busy || !title.trim() || draftOptions.length < 2}
              onClick={() => void handleCreate()}
            >
              发起
            </Button>
          </div>
          <div className={cn('text-[11px] text-muted-foreground')}>时长 0 秒表示不限时</div>
        </div>
      )}
    </div>
  )
}
