import { unwrapOk } from '@vtsuru/api'
import {
  LiveLotteryTypes,
  type LiveLotteryUserInfo,
  type UpdateLiveLotteryUsersModel,
} from '@vtsuru/api/generated'
import { postApiLotteryLiveUpdateUsers } from '@vtsuru/api/generated/lottery'
import {
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  SettingRow,
  SimpleTooltip,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Dices, ExternalLink, Play, RotateCcw, Square, Trophy, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { hasAuthToken } from '../api'
import { userKeyOf, type DashboardEvent } from '../types'

export function LotteryPanel({
  events,
  biliAuthCode,
  isDemoMode,
  onNavigateManage,
}: {
  events: readonly DashboardEvent[]
  biliAuthCode?: string | null
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [keyword, setKeyword] = useState('抽奖')
  const [drawCount, setDrawCount] = useState(1)
  const [needMedal, setNeedMedal] = useState(false)
  const [needGuard, setNeedGuard] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [collectedPool, setCollectedPool] = useState<LiveLotteryUserInfo[]>([])
  const [winners, setWinners] = useState<LiveLotteryUserInfo[]>([])

  const seenEventIdsRef = useRef(new Set<string>())
  const isLocalOffline = isDemoMode || !hasAuthToken()

  const syncObs = async (
    users: LiveLotteryUserInfo[],
    resultUsers: LiveLotteryUserInfo[],
    type: LiveLotteryTypes,
  ) => {
    if (isLocalOffline || !biliAuthCode) return
    const payload: UpdateLiveLotteryUsersModel = {
      code: biliAuthCode,
      type,
      users,
      resultUsers,
    }
    try {
      unwrapOk(await postApiLotteryLiveUpdateUsers(payload))
    } catch {
      // OBS 同步失败不阻断本地开奖
    }
  }

  useEffect(() => {
    if (!collecting) return
    const timer = window.setTimeout(() => {
      const kw = keyword.trim().toLowerCase()
      const additions: LiveLotteryUserInfo[] = []
      for (const ev of events) {
        if (ev.type !== 'danmaku' || !ev.message || seenEventIdsRef.current.has(ev.id)) continue
        seenEventIdsRef.current.add(ev.id)
        if (needGuard && !(ev.guardLevel && ev.guardLevel > 0)) continue
        if (needMedal && !(ev.medalLevel && ev.medalLevel > 0)) continue
        if (kw && !ev.message.toLowerCase().includes(kw)) continue
        additions.push({
          name: ev.username,
          uId: ev.uid,
          openId: ev.ouid || userKeyOf(ev),
          avatar: ev.avatar ?? '',
          fans_medal_level: ev.medalLevel ?? 0,
          fans_medal_name: ev.medalName ?? '',
          fans_medal_wearing_status: Boolean(ev.medalWearing),
          guard_level: ev.guardLevel ?? 0,
        })
      }
      if (additions.length === 0) return
      setCollectedPool((prev) => {
        const existing = new Set(prev.map((u) => u.openId || String(u.uId)))
        const next = [...prev]
        for (const u of additions) {
          const key = u.openId || String(u.uId)
          if (!existing.has(key)) {
            existing.add(key)
            next.push(u)
          }
        }
        return next
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [collecting, events, keyword, needGuard, needMedal])

  // 若尚未手动收集，允许直接基于当前场次历史弹幕快速匹配预览池
  const fallbackPool = useMemo<LiveLotteryUserInfo[]>(() => {
    const kw = keyword.trim().toLowerCase()
    const map = new Map<string, LiveLotteryUserInfo>()
    for (const ev of events) {
      if (ev.type !== 'danmaku' || !ev.message) continue
      if (needGuard && !(ev.guardLevel && ev.guardLevel > 0)) continue
      if (needMedal && !(ev.medalLevel && ev.medalLevel > 0)) continue
      if (kw && !ev.message.toLowerCase().includes(kw)) continue
      const key = userKeyOf(ev)
      if (!map.has(key)) {
        map.set(key, {
          name: ev.username,
          uId: ev.uid,
          openId: ev.ouid || key,
          avatar: ev.avatar ?? '',
          fans_medal_level: ev.medalLevel ?? 0,
          fans_medal_name: ev.medalName ?? '',
          fans_medal_wearing_status: Boolean(ev.medalWearing),
          guard_level: ev.guardLevel ?? 0,
        })
      }
    }
    return Array.from(map.values())
  }, [events, keyword, needGuard, needMedal])

  const activePool = collecting || collectedPool.length > 0 ? collectedPool : fallbackPool

  const handleToggleCollect = () => {
    if (collecting) {
      setCollecting(false)
      void syncObs(collectedPool, winners, LiveLotteryTypes.Waiting)
      return
    }
    seenEventIdsRef.current = new Set(events.map((e) => e.id))
    setCollectedPool([])
    setWinners([])
    setCollecting(true)
    void syncObs([], [], LiveLotteryTypes.Waiting)
    toast.success('已开始监听新弹幕收集参与池')
  }

  const handleDraw = async () => {
    const winnerKeys = new Set(winners.map((w) => w.openId || String(w.uId)))
    const candidates = activePool.filter((p) => !winnerKeys.has(p.openId || String(p.uId)))
    if (candidates.length === 0) {
      toast.info('当前符合条件的未中奖观众为空')
      return
    }
    const count = Math.min(Math.max(1, drawCount), candidates.length)
    const shuffled = [...candidates]
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = shuffled[i]!
      shuffled[i] = shuffled[j]!
      shuffled[j] = tmp
    }
    const picked = shuffled.slice(0, count)
    const nextWinners = [...picked, ...winners]
    setCollecting(false)
    setWinners(nextWinners)
    await syncObs(activePool, nextWinners, LiveLotteryTypes.Result)
    toast.success(`已抽出 ${picked.length} 位中奖观众`)
  }

  const handleReset = () => {
    setCollecting(false)
    setCollectedPool([])
    setWinners([])
    void syncObs([], [], LiveLotteryTypes.Waiting)
  }

  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <Badge
          variant="secondary"
          className="tabular-nums"
        >
          参与池 {activePool.length} 人
        </Badge>
        <SimpleTooltip content="打开完整抽奖页">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() =>
              onNavigateManage
                ? onNavigateManage('/manage/lottery')
                : window.open('/manage/lottery', '_blank', 'noopener,noreferrer')
            }
            aria-label="打开完整抽奖页"
          >
            <ExternalLink />
          </Button>
        </SimpleTooltip>
      </div>

      <div className="space-y-2 rounded-md border border-border bg-card/70 p-2.5">
        <FormField label="参与弹幕口令（留空表示任意弹幕）">
          <Input
            value={keyword}
            disabled={collecting}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="例如：抽奖 / 好听"
          />
        </FormField>

        <div className="grid grid-cols-[100px_1fr] items-end gap-2">
          <FormField label="抽取人数">
            <NumberField
              value={drawCount}
              min={1}
              max={50}
              disabled={collecting}
              onValueChange={(v) => setDrawCount(v ?? 1)}
            />
          </FormField>
          <Button
            variant={collecting ? 'destructive' : 'outline'}
            size="sm"
            onClick={handleToggleCollect}
          >
            {collecting ? <Square /> : <Play />}
            {collecting ? '停止收集' : '监听收集'}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-1.5">
          <SettingRow
            variant="none"
            title="需有粉丝牌"
          >
            <Switch
              checked={needMedal}
              disabled={collecting}
              onCheckedChange={setNeedMedal}
            />
          </SettingRow>
          <SettingRow
            variant="none"
            title="仅限大航海"
          >
            <Switch
              checked={needGuard}
              disabled={collecting}
              onCheckedChange={setNeedGuard}
            />
          </SettingRow>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant="brand"
          size="sm"
          className="flex-1"
          disabled={activePool.length === 0}
          onClick={() => void handleDraw()}
        >
          <Dices />
          立即开奖（{activePool.length} 人）
        </Button>
        <SimpleTooltip content="清空奖池与中奖结果">
          <Button
            variant="outline"
            size="icon"
            disabled={activePool.length === 0 && winners.length === 0}
            onClick={handleReset}
            aria-label="重置奖池"
          >
            <RotateCcw />
          </Button>
        </SimpleTooltip>
      </div>

      {winners.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2">
          <div className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
            <Trophy className="size-3.5" />
            <span>中奖名单 ({winners.length})</span>
          </div>
          {winners.map((w, idx) => (
            <div
              key={`${w.openId || w.uId || w.name}`}
              className="flex-between rounded bg-card/85 px-2 py-1"
            >
              <span className="truncate font-medium text-foreground">
                #{winners.length - idx} {w.name}
              </span>
              {w.fans_medal_name && (
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  {w.fans_medal_name} {w.fans_medal_level}
                </Badge>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1">
        <div className="flex-between text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3" />
            参与池预览
          </span>
          {collecting && <span className="text-emerald-500">正在实时收集...</span>}
        </div>
        {activePool.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {activePool.slice(-30).map((u) => (
              <Badge
                key={u.openId || u.uId}
                variant="outline"
                size="xs"
              >
                {u.name}
              </Badge>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border py-4 text-center text-[11px] text-muted-foreground">
            设置口令后可直接从本场弹幕抽取，或点击「监听收集」开启新一轮奖池
          </div>
        )}
      </div>
    </div>
  )
}
