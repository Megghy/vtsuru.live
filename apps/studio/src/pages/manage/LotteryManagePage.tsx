import {
  Badge,
  Button,
  CopyButton,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  SettingRow,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  toast,
} from '@vtsuru/ui'
import {
  ExternalLink,
  Gift,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

interface Candidate {
  id: number
  name: string
  uid: string
  isGuard: boolean
  medalLevel: number
  message: string
}

interface DrawRecord {
  id: number
  prize: string
  winners: string[]
  drawnAt: string
}

const DEMO_CANDIDATES: Candidate[] = [
  {
    id: 1,
    name: '星尘旅人',
    uid: '100101',
    isGuard: true,
    medalLevel: 21,
    message: '参与抽奖！祝直播越来越好',
  },
  {
    id: 2,
    name: '白雾',
    uid: '100202',
    isGuard: true,
    medalLevel: 16,
    message: '分母来了，参与抽奖',
  },
  {
    id: 3,
    name: '林间雪',
    uid: '100303',
    isGuard: false,
    medalLevel: 11,
    message: '参与抽奖，想要明信片',
  },
  { id: 4, name: '青柚子', uid: '100404', isGuard: false, medalLevel: 6, message: '冒泡支持' },
  { id: 5, name: '深夜听众', uid: '100505', isGuard: true, medalLevel: 25, message: '参与抽奖 +1' },
  { id: 6, name: '晚风', uid: '100606', isGuard: false, medalLevel: 0, message: '参与抽奖' },
]

function LotteryWorkbench({ mode }: { mode: 'dynamic' | 'live' }) {
  const { account } = useAccount()
  const isLive = mode === 'live'

  const [sourceId, setSourceId] = useState(isLive ? '' : 'https://t.bilibili.com/9876543210')
  const [prizeName, setPrizeName] = useState(isLive ? '限定周边立牌' : '亲签明信片套装')
  const [winnerCount, setWinnerCount] = useState(1)
  const [keyword, setKeyword] = useState(isLive ? '参与抽奖' : '')
  const [guardOnly, setGuardOnly] = useState(false)
  const [minMedalLevel, setMinMedalLevel] = useState(0)
  const [excludeDrawn, setExcludeDrawn] = useState(true)

  const [candidates, setCandidates] = useState<Candidate[]>(DEMO_CANDIDATES)
  const [manualCandidate, setManualCandidate] = useState('')
  const [rolling, setRolling] = useState(false)
  const [rollingName, setRollingName] = useState('')
  const [records, setRecords] = useState<DrawRecord[]>([])
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
    }
  }, [])

  const drawnNames = useMemo(() => {
    const set = new Set<string>()
    for (const r of records) {
      for (const w of r.winners) set.add(w)
    }
    return set
  }, [records])

  const eligibleCandidates = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return candidates.filter((c) => {
      if (guardOnly && !c.isGuard) return false
      if (c.medalLevel < minMedalLevel) return false
      if (kw && !c.message.toLowerCase().includes(kw)) return false
      if (excludeDrawn && drawnNames.has(c.name)) return false
      return true
    })
  }, [candidates, guardOnly, minMedalLevel, keyword, excludeDrawn, drawnNames])

  const obsUrl = buildObsUrl('/obs/live-lottery', {
    token: account?.token || 'demo',
    style: 'slate',
  })

  const handleDraw = () => {
    if (rolling) return
    if (eligibleCandidates.length === 0) {
      toast.warning('当前没有符合筛选条件的候选人')
      return
    }
    const count = Math.min(winnerCount, eligibleCandidates.length)
    setRolling(true)
    let ticks = 0
    timerRef.current = window.setInterval(() => {
      ticks += 1
      const sample = eligibleCandidates[Math.floor(Math.random() * eligibleCandidates.length)]
      setRollingName(sample?.name ?? '')
      if (ticks >= 16) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current)
        timerRef.current = null
        const pool = [...eligibleCandidates]
        const picked: string[] = []
        for (let i = 0; i < count; i += 1) {
          const idx = Math.floor(Math.random() * pool.length)
          const item = pool.splice(idx, 1)[0]
          if (item) picked.push(item.name)
        }
        setRolling(false)
        setRollingName(picked.join('、'))
        setRecords((prev) => [
          {
            id: Date.now(),
            prize: prizeName.trim() || '抽奖奖品',
            winners: picked,
            drawnAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
          },
          ...prev,
        ])
        toast.success(`开奖完成：${picked.join('、')}`)
      }
    }, 80)
  }

  const handleAddCandidate = () => {
    const name = manualCandidate.trim()
    if (!name) return
    setCandidates((prev) => [
      {
        id: Date.now(),
        name,
        uid: String(Math.floor(100000 + Math.random() * 899999)),
        isGuard: false,
        medalLevel: minMedalLevel,
        message: keyword.trim() || '参与抽奖',
      },
      ...prev,
    ])
    setManualCandidate('')
    toast.success(`已添加候选人「${name}」`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={isLive ? '弹幕抽奖' : '动态抽奖'}
        description={
          isLive
            ? '基于直播间实时弹幕筛选候选人、配置舰长与粉丝牌条件并同步结果到 OBS。'
            : '解析 B 站动态转发/评论用户并按条件过滤开奖，保留开奖历史记录。'
        }
        actions={
          isLive ? (
            <>
              <CopyButton
                text={obsUrl}
                label="复制 OBS 地址"
                toastMessage="OBS 抽奖地址已复制"
              />
              <Button
                variant="outline"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                预览 OBS
              </Button>
            </>
          ) : null
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="原始候选人"
          value={candidates.length}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="符合条件"
          value={eligibleCandidates.length}
          icon={isLive ? <Gift className="size-3.5" /> : <Ticket className="size-3.5" />}
        />
        <StatMetric
          label="已开奖轮次"
          value={records.length}
          icon={<Trophy className="size-3.5" />}
        />
        <StatMetric
          label="单次抽取人数"
          value={`${winnerCount} 人`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5">
        <SurfaceCard
          padding="lg"
          className="space-y-3.5"
        >
          <h2 className="text-sm font-semibold">抽奖条件与奖品设置</h2>
          {!isLive ? (
            <FormField label="动态链接或动态 ID">
              <div className="flex gap-2">
                <Input
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  placeholder="粘贴 B 站动态链接"
                />
                <Button
                  variant="outline"
                  onClick={() => toast.success(`已载入 ${candidates.length} 位互动用户`)}
                >
                  拉取
                </Button>
              </div>
            </FormField>
          ) : null}

          <FormField label="奖品名称">
            <Input
              value={prizeName}
              onChange={(e) => setPrizeName(e.target.value)}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="抽取人数">
              <NumberField
                min={1}
                max={50}
                value={winnerCount}
                onValueChange={(v) => {
                  if (v !== null) setWinnerCount(v)
                }}
              />
            </FormField>
            <FormField label="最低粉丝牌等级">
              <NumberField
                min={0}
                max={40}
                value={minMedalLevel}
                onValueChange={(v) => {
                  if (v !== null) setMinMedalLevel(v)
                }}
              />
            </FormField>
          </div>

          <FormField
            label="关键词过滤"
            description="留空则不限制内容"
          >
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="例如：参与抽奖"
            />
          </FormField>

          <SettingRow
            title="仅限舰长参与"
            variant="compact"
          >
            <Switch
              checked={guardOnly}
              onCheckedChange={setGuardOnly}
            />
          </SettingRow>
          <SettingRow
            title="排除已中奖用户"
            variant="compact"
          >
            <Switch
              checked={excludeDrawn}
              onCheckedChange={setExcludeDrawn}
            />
          </SettingRow>

          <div className="flex gap-2 pt-2">
            <Button
              variant="brand"
              className="flex-1"
              disabled={rolling}
              onClick={handleDraw}
            >
              <Play className="size-3.5" />
              {rolling ? '正在抽取...' : '开始开奖'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setRecords([])
                setRollingName('')
                toast.info('已清空历史开奖记录')
              }}
            >
              <RotateCcw className="size-3.5" />
              重置
            </Button>
          </div>
        </SurfaceCard>

        <div className="space-y-4">
          <SurfaceCard
            padding="lg"
            className="text-center space-y-2"
          >
            <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-[var(--brand)]" />
              <span>{rolling ? '正在随机滚动候选名单' : '本轮中奖结果'}</span>
            </div>
            <div className="text-2xl font-bold text-foreground min-h-9 flex-center">
              {rollingName || '等待开奖'}
            </div>
            <div className="text-[11px] text-muted-foreground">
              奖品：{prizeName || '未命名奖品'} · 当前合格池 {eligibleCandidates.length} 人
            </div>
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="space-y-3"
          >
            <div className="flex-between flex-wrap gap-2">
              <h3 className="text-xs font-semibold">
                候选人列表（合格 {eligibleCandidates.length}）
              </h3>
              <div className="flex items-center gap-2">
                <Input
                  value={manualCandidate}
                  onChange={(e) => setManualCandidate(e.target.value)}
                  placeholder="手动补充候选人"
                  className="w-40"
                />
                <Button
                  variant="outline"
                  onClick={handleAddCandidate}
                >
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>
            </div>

            {eligibleCandidates.length === 0 ? (
              <Empty title="暂无符合条件的候选人" />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {eligibleCandidates.map((c) => (
                  <div
                    key={c.id}
                    className="flex-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{c.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{c.message}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {c.isGuard ? <Badge variant="secondary">舰长</Badge> : null}
                      {c.medalLevel > 0 ? <Badge variant="outline">Lv.{c.medalLevel}</Badge> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="space-y-2.5"
          >
            <h3 className="text-xs font-semibold">开奖历史记录</h3>
            {records.length === 0 ? (
              <Empty title="尚未产生中奖记录" />
            ) : (
              <div className="space-y-2">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-foreground">
                        {rec.prize}：{rec.winners.join('、')}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{rec.drawnAt}</div>
                    </div>
                    <StatusBadge tone="success">已归档</StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  )
}

export function DynamicLotteryPage() {
  return <LotteryWorkbench mode="dynamic" />
}

export function LiveLotteryPage() {
  return <LotteryWorkbench mode="live" />
}
