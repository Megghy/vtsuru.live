import {
  VoteResultMode,
  type ResponseVoteSession,
  type VoteConfig,
  type VoteOBSData,
} from '@vtsuru/api/generated'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  FormField,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import {
  Clock,
  Dices,
  Eye,
  EyeOff,
  Infinity as InfinityIcon,
  Pause,
  RotateCcw,
  Save,
  Trophy,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { buildObsUrl } from '../_helpers'
import { createVotePreviewScene, type VotePreviewScene } from './types'
import { VotePreviewStageCard } from './VotePreviewStageCard'

const THEME_OPTIONS = [
  { value: 'glass', label: '毛玻璃 (Glass)' },
  { value: 'duel', label: '红蓝对决 (Duel)' },
  { value: 'minimal', label: '极简深色 (Minimal)' },
  { value: 'light', label: '浅色通透 (Light)' },
  { value: 'transparent', label: '透明无底 (Transparent)' },
] as const

const POSITION_OPTIONS = [
  { value: 'top-left', label: '左上' },
  { value: 'top-center', label: '顶部居中' },
  { value: 'top-right', label: '右上' },
  { value: 'center-left', label: '左中' },
  { value: 'center', label: '正中' },
  { value: 'center-right', label: '右中' },
  { value: 'bottom-left', label: '左下' },
  { value: 'bottom-center', label: '底部居中' },
  { value: 'bottom-right', label: '右下' },
  { value: 'fill', label: '铺满容器 (OBS 单源)' },
] as const

export function VotePreviewPanel({
  config,
  activeSession,
  nowMs,
  userId,
  savingConfig,
  onApplyVisualToConfig,
}: {
  config: VoteConfig
  activeSession: ResponseVoteSession | null
  nowMs: number
  userId: number
  savingConfig: boolean
  onApplyVisualToConfig: (patch: Partial<VoteConfig>) => void
}) {
  const [stageBg, setStageBg] = useState<'grid' | 'dark' | 'light' | 'stream'>('grid')
  const [dataSource, setDataSource] = useState<'mock' | 'live'>('mock')
  const [previewTheme, setPreviewTheme] = useState(config.theme || 'glass')
  const [previewPosition, setPreviewPosition] = useState(config.displayPosition || 'center')
  const [previewLayout, setPreviewLayout] = useState<'auto' | 'card' | 'banner'>('auto')
  const [previewMaxDisplay, setPreviewMaxDisplay] = useState(6)
  const [activeScene, setActiveScene] = useState<VotePreviewScene>('standard')
  const [mockData, setMockData] = useState<VoteOBSData>(() =>
    createVotePreviewScene('standard', config.displayPosition || 'center', config),
  )

  const [lastConfigVisualSig, setLastConfigVisualSig] = useState(
    `${config.theme}|${config.displayPosition}`,
  )
  const nextVisualSig = `${config.theme}|${config.displayPosition}`
  if (nextVisualSig !== lastConfigVisualSig) {
    setLastConfigVisualSig(nextVisualSig)
    if (config.theme) setPreviewTheme(config.theme)
    if (config.displayPosition) setPreviewPosition(config.displayPosition)
  }

  const applyConfigPresentation = (raw: VoteOBSData): VoteOBSData => ({
    ...raw,
    theme: previewTheme,
    displayPosition: previewPosition,
    roundedCorners: config.roundedCorners,
    borderRadius: config.roundedCorners ? config.borderRadius : 0,
    fontFamily: config.fontFamily,
    fontScale: config.fontScale,
    cardOpacity: config.cardOpacity,
    backdropBlur: config.backdropBlur,
    accentColor: config.accentColor,
    leadingColor: config.leadingColor,
    duelLeftColor: config.duelLeftColor,
    duelRightColor: config.duelRightColor,
    showRecentVoter: config.showRecentVoter,
    resultMode: config.voteResultMode,
  })

  const liveCardData = useMemo<VoteOBSData | null>(() => {
    if (!activeSession) return null
    const totalVotes = activeSession.totalVotes || 0
    const totalContrib = activeSession.totalContribution || 0
    const useContrib = config.voteResultMode === VoteResultMode.ByContribution && totalContrib > 0
    return {
      sessionId: activeSession.id,
      title: activeSession.title,
      isActive: activeSession.isActive,
      isPaused: Boolean(activeSession.isPaused),
      isUnlimited: Boolean(activeSession.isUnlimited),
      isEnding: !activeSession.isActive,
      showResults: config.showResults,
      winnerOption: activeSession.winnerOverride ?? null,
      winnerByDraw: Boolean(activeSession.winnerOverride),
      theme: previewTheme,
      roundedCorners: config.roundedCorners,
      displayPosition: previewPosition,
      totalVotes,
      totalContribution: totalContrib,
      startTime: activeSession.startTime,
      endTime: activeSession.endTime,
      fontFamily: config.fontFamily,
      fontScale: config.fontScale,
      borderRadius: config.roundedCorners ? config.borderRadius : 0,
      cardOpacity: config.cardOpacity,
      backdropBlur: config.backdropBlur,
      accentColor: config.accentColor,
      leadingColor: config.leadingColor,
      duelLeftColor: config.duelLeftColor,
      duelRightColor: config.duelRightColor,
      showRecentVoter: config.showRecentVoter,
      resultMode: config.voteResultMode,
      options: (activeSession.options ?? []).map((opt, idx) => ({
        index: idx + 1,
        text: opt.text,
        count: opt.count,
        contribution: opt.contribution ?? 0,
        percentage: useContrib
          ? ((opt.contribution ?? 0) / totalContrib) * 100
          : totalVotes > 0
            ? (opt.count / totalVotes) * 100
            : 0,
      })),
    }
  }, [activeSession, config, previewPosition, previewTheme])

  const renderedData =
    dataSource === 'live' && liveCardData ? liveCardData : applyConfigPresentation(mockData)

  const previewObsUrl = buildObsUrl('/obs/danmaku-vote', {
    id: userId > 0 ? userId : 10001,
    theme: previewTheme,
    position: previewPosition,
    max: previewMaxDisplay,
    layout: previewTheme === 'duel' && previewLayout !== 'auto' ? previewLayout : undefined,
  })

  const recalcMock = (next: VoteOBSData): VoteOBSData => {
    const totalVotes = next.options.reduce((sum, o) => sum + o.count, 0)
    const totalContrib = next.options.reduce((sum, o) => sum + (o.contribution ?? 0), 0)
    const useContrib = config.voteResultMode === VoteResultMode.ByContribution && totalContrib > 0
    return {
      ...next,
      totalVotes,
      totalContribution: totalContrib,
      options: next.options.map((o) => ({
        ...o,
        percentage: useContrib
          ? ((o.contribution ?? 0) / totalContrib) * 100
          : totalVotes > 0
            ? (o.count / totalVotes) * 100
            : 0,
      })),
    }
  }

  const loadScene = (scene: VotePreviewScene) => {
    setActiveScene(scene)
    setDataSource('mock')
    const next = createVotePreviewScene(scene, previewPosition, config)
    setMockData(next)
    setPreviewTheme(next.theme)
    if (scene === 'duel-top') {
      setPreviewPosition('top-center')
      setPreviewLayout('banner')
    } else if (scene === 'duel') {
      setPreviewPosition('center')
      setPreviewLayout('card')
    } else {
      setPreviewLayout('auto')
    }
  }

  const addMockVotes = (optionIndex: number, delta: number) => {
    setDataSource('mock')
    const names = ['星月旅人', '小橘子', '白露未晞', '夜樱']
    setMockData((prev) => {
      const target = prev.options.find((o) => o.index === optionIndex)
      if (!target) return prev
      return recalcMock({
        ...prev,
        isEnding: false,
        winnerOption: null,
        winnerByDraw: false,
        recentVoterName: names[Math.floor(Math.random() * names.length)],
        recentVoterOption: target.text,
        recentVoteTime: Math.floor(Date.now() / 1000),
        options: prev.options.map((o) =>
          o.index === optionIndex
            ? { ...o, count: o.count + delta, contribution: (o.contribution ?? 0) + delta * 5 }
            : o,
        ),
      })
    })
  }

  const triggerOvertake = (optionIndex: number) => {
    setDataSource('mock')
    setMockData((prev) => {
      const target = prev.options.find((o) => o.index === optionIndex)
      if (!target) return prev
      const maxCount = Math.max(...prev.options.map((o) => o.count))
      const maxContrib = Math.max(...prev.options.map((o) => o.contribution ?? 0))
      return recalcMock({
        ...prev,
        isEnding: false,
        winnerOption: null,
        winnerByDraw: false,
        recentVoterName: '翻盘推手',
        recentVoterOption: target.text,
        options: prev.options.map((o) =>
          o.index === optionIndex
            ? { ...o, count: maxCount + 3, contribution: maxContrib + 15 }
            : o,
        ),
      })
    })
  }

  const applySpecialState = (
    kind: 'close' | 'tie' | 'zero' | 'urgent' | 'pause' | 'unlimited' | 'end' | 'draw',
  ) => {
    setDataSource('mock')
    setMockData((prev) => {
      if (kind === 'zero') {
        return recalcMock({
          ...prev,
          isEnding: false,
          isPaused: false,
          winnerOption: null,
          winnerByDraw: false,
          options: prev.options.map((o) => ({ ...o, count: 0, contribution: 0 })),
        })
      }
      if (kind === 'tie') {
        return recalcMock({
          ...prev,
          isEnding: false,
          winnerOption: null,
          winnerByDraw: false,
          options: prev.options.map((o, i) => ({
            ...o,
            count: i < 2 ? 25 : 8,
            contribution: i < 2 ? 100 : 20,
          })),
        })
      }
      if (kind === 'close') {
        return recalcMock({
          ...prev,
          isEnding: false,
          winnerOption: null,
          winnerByDraw: false,
          options: prev.options.map((o, i) => ({
            ...o,
            count: i === 0 ? 26 : i === 1 ? 25 : 8,
            contribution: i === 0 ? 105 : i === 1 ? 100 : 20,
          })),
        })
      }
      if (kind === 'urgent') {
        return {
          ...prev,
          isEnding: false,
          isPaused: false,
          isUnlimited: false,
          endTime: Date.now() + 8000,
        }
      }
      if (kind === 'pause') return { ...prev, isEnding: false, isPaused: !prev.isPaused }
      if (kind === 'unlimited') {
        const nextUnlimited = !prev.isUnlimited
        return {
          ...prev,
          isEnding: false,
          isPaused: false,
          isUnlimited: nextUnlimited,
          endTime: nextUnlimited ? null : Date.now() + 45_000,
        }
      }
      if (kind === 'end') {
        const top = [...prev.options].toSorted((a, b) => b.count - a.count)[0]
        return {
          ...prev,
          isEnding: true,
          isPaused: false,
          winnerByDraw: false,
          winnerOption: top && top.count > 0 ? top.text : null,
        }
      }
      const picked = prev.options[Math.floor(Math.random() * Math.min(2, prev.options.length))]
      return {
        ...prev,
        isEnding: true,
        isPaused: false,
        winnerByDraw: true,
        winnerOption: picked?.text ?? null,
      }
    })
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px] items-start">
      <Card className="border-border bg-card overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm font-semibold">OBS 画面实时预览</CardTitle>
              {activeSession ? (
                <ToggleGroup
                  value={[dataSource]}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next === 'mock' || next === 'live') setDataSource(next)
                  }}
                >
                  <ToggleGroupItem
                    value="mock"
                    variant="outline"
                    size="sm"
                  >
                    示例调试
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="live"
                    variant="outline"
                    size="sm"
                  >
                    真实数据
                  </ToggleGroupItem>
                </ToggleGroup>
              ) : null}
            </div>

            <ToggleGroup
              value={[stageBg]}
              onValueChange={(vals) => {
                const next = vals[0]
                if (next === 'grid' || next === 'dark' || next === 'light' || next === 'stream') {
                  setStageBg(next)
                }
              }}
            >
              <ToggleGroupItem
                value="grid"
                variant="outline"
                size="sm"
              >
                透明网格
              </ToggleGroupItem>
              <ToggleGroupItem
                value="dark"
                variant="outline"
                size="sm"
              >
                深黑
              </ToggleGroupItem>
              <ToggleGroupItem
                value="light"
                variant="outline"
                size="sm"
              >
                浅白
              </ToggleGroupItem>
              <ToggleGroupItem
                value="stream"
                variant="outline"
                size="sm"
              >
                游戏画面
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          <div
            className={`relative aspect-video w-full overflow-hidden rounded-lg border border-border p-4 ${
              stageBg === 'grid'
                ? 'bg-zinc-900 bg-[radial-gradient(#3f3f46_1px,transparent_1px)] [background-size:16px_16px]'
                : stageBg === 'dark'
                  ? 'bg-zinc-950'
                  : stageBg === 'light'
                    ? 'bg-zinc-100'
                    : 'bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-900'
            }`}
          >
            <VotePreviewStageCard
              data={renderedData}
              theme={previewTheme}
              position={previewPosition}
              layout={previewLayout}
              maxDisplay={previewMaxDisplay}
              nowMs={nowMs}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
            <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {previewObsUrl}
            </code>
            <CopyButton
              text={previewObsUrl}
              label="复制链接"
              toastMessage="已复制带参数的 OBS 浏览器源链接"
            />
            <Button
              variant="outline"
              size="xs"
              disabled={savingConfig}
              onClick={() =>
                onApplyVisualToConfig({ theme: previewTheme, displayPosition: previewPosition })
              }
            >
              <Save className="size-3.5" />
              设为默认主题与位置
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">画面参数与仿真调试</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <FormField label="主题风格">
            <Select
              value={previewTheme}
              onValueChange={(v) => {
                if (v !== null) setPreviewTheme(String(v))
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {THEME_OPTIONS.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid grid-cols-2 gap-2">
            <FormField label="停靠位置">
              <Select
                value={previewPosition}
                onValueChange={(v) => {
                  if (v !== null) setPreviewPosition(String(v))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {POSITION_OPTIONS.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="最多显示项数">
              <NumberField
                value={previewMaxDisplay}
                min={2}
                max={20}
                onValueChange={(v) => {
                  if (v !== null) setPreviewMaxDisplay(Math.max(2, Math.min(20, v)))
                }}
              />
            </FormField>
          </div>

          {previewTheme === 'duel' ? (
            <FormField label="对决布局形态">
              <ToggleGroup
                value={[previewLayout]}
                onValueChange={(vals) => {
                  const next = vals[0]
                  if (next === 'auto' || next === 'card' || next === 'banner')
                    setPreviewLayout(next)
                }}
              >
                <ToggleGroupItem
                  value="auto"
                  variant="outline"
                  size="sm"
                >
                  自动
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="card"
                  variant="outline"
                  size="sm"
                >
                  卡片
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="banner"
                  variant="outline"
                  size="sm"
                >
                  横幅
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          ) : null}

          <Separator />

          <FormField label="快速示例场景">
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'standard', label: '常规四选一' },
                  { id: 'duel-top', label: '对决顶栏' },
                  { id: 'duel', label: '对决卡片' },
                  { id: 'leaderboard', label: '多选项榜单' },
                ] as const
              ).map((item) => (
                <Button
                  key={item.id}
                  variant={
                    activeScene === item.id && dataSource === 'mock' ? 'secondary' : 'outline'
                  }
                  size="xs"
                  onClick={() => loadScene(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </FormField>

          <FormField label="状态与动效测试">
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('close')}
              >
                差 1 票
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('tie')}
              >
                平票
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('zero')}
              >
                归零
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('urgent')}
              >
                <Clock className="size-3" />
                剩 8s
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('pause')}
              >
                <Pause className="size-3" />
                暂停
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => applySpecialState('unlimited')}
              >
                <InfinityIcon className="size-3" />
                不限时
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setDataSource('mock')
                  setMockData((prev) => ({ ...prev, showResults: !prev.showResults }))
                }}
              >
                {mockData.showResults ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                {mockData.showResults ? '隐藏票数' : '公开票数'}
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => applySpecialState('end')}
              >
                <Trophy className="size-3" />
                结算
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => applySpecialState('draw')}
              >
                <Dices className="size-3" />
                抽签胜出
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => loadScene(activeScene)}
              >
                <RotateCcw className="size-3" />
                重置
              </Button>
            </div>
          </FormField>

          <FormField label="模拟单选项加票 / 反超">
            <div className="space-y-1 max-h-40 overflow-y-auto pr-1 scrollbar-thin">
              {mockData.options.slice(0, 6).map((opt) => (
                <div
                  key={opt.index}
                  className="flex-between gap-1.5 rounded border border-border px-2 py-1 text-xs"
                >
                  <span className="truncate">
                    {opt.index}. {opt.text}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => addMockVotes(opt.index, 1)}
                    >
                      +1
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => addMockVotes(opt.index, 10)}
                    >
                      +10
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => triggerOvertake(opt.index)}
                    >
                      反超
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </FormField>
        </CardContent>
      </Card>
    </div>
  )
}
