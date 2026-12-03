import { useLocation, useParams } from '@tanstack/react-router'
import type { WidgetPanelProps } from '@vtsuru/obs-controls/panel-utils'
import { PngtuberPanel } from '@vtsuru/obs-controls/pngtuber'
import {
  buildObsSourceUrl,
  isValidObsChannel,
  normalizeObsChannel,
  useObsStoreSync,
} from '@vtsuru/obs-controls/sync'
import {
  Badge,
  Button,
  CopyButton,
  Input,
  PageHeader,
  Popconfirm,
  ScrollArea,
  SimpleTooltip,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  Bell,
  ExternalLink,
  Gift,
  Heart,
  MessageSquare,
  Radio,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { AssistantTrigger } from '../../assistant/AssistantHost'
import { subscribeToAssistantChanges } from '../../assistant/proposal-events'
import { useAccount } from '../../auth/useAccount'
import { useStudioDanmakuBridge } from '../../realtime/useStudioDanmakuBridge'
import { goalEventPatch } from './obs-store/goalState'
import { hypeEventAction } from './obs-store/hypeEvents'
import { ObsWidgetPreview } from './obs-store/ObsWidgetPreview'
import {
  ChecklistPanel,
  ClockPanel,
  CounterPanel,
  GoalPanel,
  SubtitlePanel,
} from './obs-store/panels/BasicOverlayPanels'
import {
  GiftBoardPanel,
  LiveHudPanel,
  NowPlayingPanel,
  PointShowcasePanel,
  SchedulePanel,
  VideoCollectPanel,
} from './obs-store/panels/BroadcastDisplayPanels'
import { GamepadPanel, KeycastPanel, TypingCatPanel } from './obs-store/panels/InputDevicePanels'
import { AlertBoxPanel, EmoteHypePanel } from './obs-store/panels/InteractivePanels'
import { MysteryBoxPanel } from './obs-store/panels/MysteryBoxPanel'
import { SongPickerPanel } from './obs-store/panels/SongPickerPanel'
import { VoiceAvatarsPanel } from './obs-store/panels/VoiceAvatarsPanel'
import { WheelPanel } from './obs-store/panels/WheelPanel'
import { OBS_CATEGORIES, OBS_WIDGET_CATALOG, type ObsWidgetCategory } from './obs-store/types'
import { useAlertBoxEvents } from './obs-store/useAlertBoxEvents'
import { useMysteryBoxTracking } from './obs-store/useMysteryBoxTracking'

function resolveWidgetFromRouteParam(rawParam?: string): string {
  if (!rawParam) return 'goal'
  const stripped = rawParam.endsWith('-manage') ? rawParam.slice(0, -7) : rawParam
  return OBS_WIDGET_CATALOG.some((w) => w.id === stripped) ? stripped : 'goal'
}

const CHANNEL_PRESETS = ['default', 'scene-a', 'scene-b', 'collab']

function renderWidgetConfigPanel(widgetId: string, props: WidgetPanelProps) {
  switch (widgetId) {
    case 'goal':
      return <GoalPanel {...props} />
    case 'alert-box':
      return <AlertBoxPanel {...props} />
    case 'live-hud':
      return <LiveHudPanel {...props} />
    case 'gift-board':
      return <GiftBoardPanel {...props} />
    case 'schedule':
      return <SchedulePanel {...props} />
    case 'now-playing':
      return <NowPlayingPanel {...props} />
    case 'checklist':
      return <ChecklistPanel {...props} />
    case 'mystery-box':
      return <MysteryBoxPanel {...props} />
    case 'emote-hype':
      return <EmoteHypePanel {...props} />
    case 'point-showcase':
      return <PointShowcasePanel {...props} />
    case 'video-collect':
      return <VideoCollectPanel {...props} />
    case 'song-picker':
      return <SongPickerPanel {...props} />
    case 'voice-avatars':
      return (
        <VoiceAvatarsPanel
          key={`${props.userId}:${props.channel}`}
          {...props}
        />
      )
    case 'gamepad':
      return <GamepadPanel {...props} />
    case 'keycast':
      return <KeycastPanel {...props} />
    case 'typing-cat':
      return <TypingCatPanel {...props} />
    case 'counter':
      return <CounterPanel {...props} />
    case 'clock':
      return <ClockPanel {...props} />
    case 'wheel':
      return <WheelPanel {...props} />
    case 'subtitle':
      return <SubtitlePanel {...props} />
    case 'pngtuber':
      return (
        <PngtuberPanel
          key={`${props.userId}:${props.channel}`}
          {...props}
        />
      )
    default:
      return null
  }
}

export default function ObsStoreManagePage() {
  const { widgetManage } = useParams({ strict: false }) as { widgetManage?: string }
  const searchStr = useLocation({ select: (location) => location.searchStr })
  const search = new URLSearchParams(searchStr)
  const { account, isDemoMode } = useAccount()
  const userId = String(account?.id ?? 0)

  const [selectedId, setSelectedId] = useState<string>(() =>
    resolveWidgetFromRouteParam(widgetManage ?? search.get('component') ?? undefined),
  )
  const [category, setCategory] = useState<ObsWidgetCategory>('all')
  const [searchText, setSearchText] = useState('')
  const [channelInput, setChannelInput] = useState(() =>
    normalizeObsChannel(search.get('channel') ?? 'default'),
  )
  const [danmakuStreamEnabled, setDanmakuStreamEnabled] = useState(false)

  const channelValid = isValidObsChannel(channelInput)
  const activeChannel = normalizeObsChannel(channelInput)

  const sync = useObsStoreSync({
    widgetId: selectedId,
    userId,
    channel: activeChannel,
    isDemoMode,
  })

  const danmakuBridge = useStudioDanmakuBridge({ autoConnect: false })

  const refreshState = sync.refreshState
  useEffect(
    () =>
      subscribeToAssistantChanges((proposal) => {
        if (!proposal.kind.startsWith('obs.')) return
        void refreshState().catch(() => toast.error('OBS 云端配置已更新，读取最新配置失败'))
      }),
    [refreshState],
  )

  const activeWidget = useMemo(
    () => OBS_WIDGET_CATALOG.find((w) => w.id === selectedId) ?? OBS_WIDGET_CATALOG[0]!,
    [selectedId],
  )

  const filteredCatalog = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return OBS_WIDGET_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [category, searchText])

  const sourceUrl = useMemo(() => {
    if (selectedId === 'gamepad') {
      return buildObsSourceUrl('gamepad', userId, activeChannel, {
        demo: isDemoMode || undefined,
        type: typeof sync.state.type === 'string' ? sync.state.type : 'xbox',
        bodyId: typeof sync.state.bodyId === 'string' ? sync.state.bodyId : 'xsx-black',
        pressedColor:
          typeof sync.state.pressedColor === 'string' ? sync.state.pressedColor : '#38bdf8',
        viewBox: typeof sync.state.viewBox === 'string' ? sync.state.viewBox : undefined,
        stickSensitivity:
          typeof sync.state.stickSensitivity === 'number' ? sync.state.stickSensitivity : 1,
        deadzone: typeof sync.state.deadzone === 'number' ? sync.state.deadzone : 0.08,
      })
    }
    return buildObsSourceUrl(selectedId, userId, activeChannel, { demo: isDemoMode || undefined })
  }, [activeChannel, isDemoMode, selectedId, sync.state, userId])

  const {
    state: widgetState,
    loading,
    loadFailed,
    syncing,
    realtimeConnected,
    lastSyncedAt,
    updateLocal,
    pushState,
    pushPatch,
    resetDefault,
    sendAction,
  } = sync

  const alertTopic =
    selectedId === 'alert-box' && danmakuStreamEnabled && !isDemoMode && account?.id
      ? `user:events:${account.id}`
      : null
  useAlertBoxEvents(alertTopic, sendAction)

  const trackingMysteryBox = selectedId === 'mystery-box' && danmakuStreamEnabled && !isDemoMode
  const mysteryBoxServerTopic =
    trackingMysteryBox && danmakuBridge.isServerFetcherOnline && account?.id
      ? `user:events:${account.id}`
      : null
  const trackMysteryGift = useMysteryBoxTracking({
    topic: mysteryBoxServerTopic,
    scope: `${userId}:${activeChannel}`,
    updateLocal,
    pushPatch,
    sendAction,
  })

  const patchState = useCallback(
    (patch: Record<string, unknown>) => {
      updateLocal((prev) => ({ ...prev, ...patch }))
    },
    [updateLocal],
  )

  const applySimulatedOrLiveEvent = useCallback(
    (evt: {
      kind: 'danmaku' | 'gift' | 'sc' | 'guard' | 'follow' | 'like'
      user: string
      message?: string
      item?: string
      count?: number
      priceYuan?: number
      guardLevel?: number
      emojiUrl?: string
      id?: string
      avatar?: string
    }) => {
      const cur = widgetState
      const count = evt.count ?? 1
      const price = evt.priceYuan ?? 0

      if (selectedId === 'alert-box') {
        if (
          evt.kind !== 'guard' &&
          evt.kind !== 'sc' &&
          evt.kind !== 'gift' &&
          evt.kind !== 'follow'
        )
          return
        sendAction({
          type: 'TRIGGER_ALERT',
          payload: {
            id: evt.id ? `live:${evt.kind}:${evt.id}` : crypto.randomUUID(),
            kind: evt.kind,
            user: evt.user,
            avatar: evt.avatar,
            item: evt.item || '礼物',
            count,
            price,
            extra: evt.message || '',
            timestamp: Date.now(),
          },
        })
      } else if (selectedId === 'emote-hype') {
        const action = hypeEventAction(cur, evt)
        if (action) sendAction(action)
      } else if (selectedId === 'typing-cat') {
        const reactions = cur.liveReactions as Record<string, unknown> | undefined
        if (!reactions?.enabled) return
        if (evt.kind === 'danmaku' && reactions.onDanmaku !== false) {
          sendAction({ type: 'KEY_TAP', code: 'KeyF' })
        } else if (evt.kind === 'gift' && reactions.onGift !== false) {
          sendAction({ type: 'PET' })
          if (price >= 10) sendAction({ type: 'SPIN' })
        } else if ((evt.kind === 'guard' || evt.kind === 'sc') && reactions.onGuardOrSc !== false) {
          sendAction({ type: 'SPIN' })
          sendAction({ type: 'POUNCE' })
        }
      } else if (selectedId === 'goal') {
        let patch: ReturnType<typeof goalEventPatch> = null
        updateLocal((previous) => {
          patch = goalEventPatch(previous, evt)
          return patch ? { ...previous, ...patch } : previous
        })
        if (patch) void pushPatch(patch, true)
      } else if (
        selectedId === 'gift-board' &&
        (evt.kind === 'gift' || evt.kind === 'sc' || evt.kind === 'guard')
      ) {
        const ranking = Array.isArray(cur.ranking)
          ? ([...cur.ranking] as Array<{ name: string; totalYuan: number }>)
          : []
        const existingIdx = ranking.findIndex((r) => r.name === evt.user)
        if (existingIdx >= 0) {
          ranking[existingIdx] = {
            ...ranking[existingIdx]!,
            totalYuan: ranking[existingIdx]!.totalYuan + price,
          }
        } else {
          ranking.push({ name: evt.user, totalYuan: price })
        }
        ranking.sort((a, b) => b.totalYuan - a.totalYuan)

        const thanks = Array.isArray(cur.thanks)
          ? ([...cur.thanks] as Array<Record<string, unknown>>)
          : []
        thanks.unshift({
          id: `thx-${Date.now()}`,
          user: evt.user,
          item: evt.item || (evt.kind === 'sc' ? '醒目留言' : '大航海'),
          count,
          priceYuan: price,
          at: Date.now(),
        })
        patchState({
          ranking: ranking.slice(0, 30),
          thanks: thanks.slice(0, 30),
        })
      } else {
        sendAction({ type: 'DANMAKU_EVENT', ...evt })
      }
    },
    [patchState, pushPatch, selectedId, sendAction, updateLocal, widgetState],
  )

  useEffect(() => {
    if (!danmakuStreamEnabled) return
    return danmakuBridge.onEvent((raw) => {
      if (raw.kind === 'like' || raw.kind === 'follow') {
        applySimulatedOrLiveEvent({
          kind: raw.kind,
          user: raw.uname,
          id: raw.id,
          avatar: raw.uface,
          count: raw.num,
        })
        return
      }
      if (raw.kind === 'danmaku') {
        applySimulatedOrLiveEvent({
          kind: 'danmaku',
          user: raw.uname,
          message: raw.msg,
          emojiUrl: raw.emojiUrl,
        })
      } else if (raw.kind === 'gift') {
        if (trackingMysteryBox) {
          if (mysteryBoxServerTopic) return
          trackMysteryGift({
            id: raw.id,
            userKey: raw.openId || String(raw.uid || raw.uname),
            uname: raw.uname,
            uface: raw.uface,
            giftName: raw.giftName,
            name: raw.mysteryBoxName,
            totalCost: raw.mysteryBoxCost,
            value: raw.price,
            num: raw.num,
            timestamp: raw.timestamp,
          })
          return
        }
        applySimulatedOrLiveEvent({
          kind: 'gift',
          id: raw.id,
          user: raw.uname,
          avatar: raw.uface,
          item: raw.giftName,
          count: raw.num,
          priceYuan: raw.price,
        })
      } else if (raw.kind === 'sc') {
        applySimulatedOrLiveEvent({
          kind: 'sc',
          id: raw.id,
          user: raw.uname,
          avatar: raw.uface,
          message: raw.msg,
          priceYuan: raw.price,
        })
      } else if (raw.kind === 'guard') {
        applySimulatedOrLiveEvent({
          kind: 'guard',
          id: raw.id,
          user: raw.uname,
          avatar: raw.uface,
          item: raw.giftName || '舰长',
          count: raw.num,
          priceYuan: raw.price,
          guardLevel: raw.guardLevel,
        })
      }
    })
  }, [
    applySimulatedOrLiveEvent,
    danmakuBridge,
    danmakuStreamEnabled,
    mysteryBoxServerTopic,
    trackMysteryGift,
    trackingMysteryBox,
  ])

  const handleToggleDanmakuBridge = async () => {
    if (danmakuStreamEnabled) {
      setDanmakuStreamEnabled(false)
      danmakuBridge.disconnect()
      return
    }
    setDanmakuStreamEnabled(true)
    if (!isDemoMode) {
      if (selectedId !== 'mystery-box' || !danmakuBridge.isServerFetcherOnline)
        await danmakuBridge.connect()
    } else {
      toast.info('当前为演示模式，可使用下方模拟事件按钮触发组件联动')
    }
  }

  const panelProps: WidgetPanelProps = {
    state: widgetState,
    userId,
    channel: activeChannel,
    isDemoMode,
    patchState,
    pushState,
    pushPatch,
    sendAction,
  }

  const realtimeReady = realtimeConnected && !loading && !loadFailed
  const syncStatus = (() => {
    if (isDemoMode) return '演示模式（本地缓存）'
    if (loadFailed) return '云端配置加载失败，推送时重试'
    if (loading) return '正在读取云端配置'
    if (realtimeConnected) return 'SignalR 实时连通'
    return 'HTTP 同步'
  })()

  return (
    <div className="space-y-4">
      <PageHeader
        title="OBS 组件商店"
        description="共 21 款独立 OBS 浏览器源挂件，支持多通道隔离配置、实时画布预览与状态云端同步"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AssistantTrigger
              label="AI 配转盘/盲盒/目标"
              docked
              entity={{
                entityType: 'obs_store',
                entityLabel: 'OBS 组件商店',
                extra: { channel: activeChannel },
              }}
              prompt={`请帮我设计并配置一个 OBS 互动组件（大转盘、盲盒或目标进度），频道为「${activeChannel}」，我的直播主题是：`}
            />
            <StatusBadge tone={isDemoMode ? 'neutral' : realtimeReady ? 'success' : 'warning'}>
              {syncStatus}
            </StatusBadge>
            {lastSyncedAt ? (
              <Badge variant="outline">
                上次同步 {new Date(lastSyncedAt).toLocaleTimeString()}
              </Badge>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 items-start">
        <SurfaceCard className="p-3 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-2.5 top-2.5 pointer-events-none" />
            <Input
              className="pl-8"
              placeholder="搜索挂件名称、ID 或标签..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {OBS_CATEGORIES.map((cat) => {
              const Icon = cat.icon
              return (
                <Button
                  key={cat.id}
                  variant={category === cat.id ? 'default' : 'outline'}
                  onClick={() => setCategory(cat.id)}
                >
                  <Icon className="w-3.5 h-3.5 mr-1" />
                  {cat.name}
                </Button>
              )
            })}
          </div>

          <ScrollArea className="h-[580px] pr-2">
            <div className="space-y-1.5">
              {filteredCatalog.map((item) => {
                const Icon = item.icon
                const isSelected = item.id === activeWidget.id
                return (
                  <Button
                    key={item.id}
                    variant={isSelected ? 'default' : 'ghost'}
                    className="w-full justify-start h-auto py-2 px-2.5 text-left"
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="flex items-start gap-2.5 w-full min-w-0">
                      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium truncate">{item.name}</span>
                          {item.urlOnly ? <Badge variant="secondary">URL</Badge> : null}
                        </div>
                        <div className="text-[11px] opacity-75 line-clamp-1 font-normal">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  </Button>
                )
              })}
            </div>
          </ScrollArea>
        </SurfaceCard>

        <div className="space-y-4 min-w-0">
          <SurfaceCard className="p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <activeWidget.icon className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-semibold">{activeWidget.name}</h2>
                  <Badge variant="outline">{activeWidget.id}</Badge>
                  {activeWidget.urlOnly ? <Badge variant="secondary">纯 URL 参数驱动</Badge> : null}
                  {['wheel', 'mystery-box', 'goal'].includes(activeWidget.id) && channelValid && (
                    <AssistantTrigger
                      label="AI 配组件"
                      docked
                      entity={{
                        entityType: 'obs_store',
                        entityId: activeWidget.id,
                        entityLabel: activeWidget.name,
                        extra: { channel: activeChannel },
                      }}
                      prompt={`请先读取「${activeWidget.name}」（${activeWidget.id}）在「${activeChannel}」频道的配置，我想按下面的需求调整：`}
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{activeWidget.desc}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CopyButton
                  text={sourceUrl}
                  label="复制 OBS URL"
                  toastMessage="已复制浏览器源链接"
                />
                <Button
                  variant="outline"
                  onClick={() => window.open(sourceUrl, '_blank', 'noopener,noreferrer')}
                >
                  <ExternalLink className="w-4 h-4 mr-1" />
                  新标签页打开
                </Button>
                <Popconfirm
                  title="恢复当前挂件默认配置"
                  description="将覆盖当前通道下的本地与云端配置，确认重置？"
                  destructive
                  onConfirm={resetDefault}
                >
                  <Button
                    variant="outline"
                    disabled={syncing || !channelValid}
                  >
                    <RotateCcw className="w-4 h-4 mr-1" />
                    恢复默认
                  </Button>
                </Popconfirm>
                {!activeWidget.urlOnly ? (
                  <Button
                    variant="default"
                    disabled={syncing || !channelValid}
                    onClick={() => void pushState()}
                  >
                    <Save className="w-4 h-4 mr-1" />
                    {syncing ? '推送中...' : '推送同步到 OBS'}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
              <span className="text-xs text-muted-foreground">实例通道：</span>
              <div className="w-40">
                <Input
                  value={channelInput}
                  placeholder="default"
                  onChange={(e) => setChannelInput(e.target.value)}
                />
              </div>
              {CHANNEL_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  variant={channelInput === preset ? 'secondary' : 'outline'}
                  onClick={() => setChannelInput(preset)}
                >
                  {preset}
                </Button>
              ))}
              {!channelValid ? (
                <Badge variant="destructive">仅允许字母/数字/_/-（1~64位）</Badge>
              ) : null}
              <SimpleTooltip content={sourceUrl}>
                <span className="text-[11px] text-muted-foreground truncate max-w-[260px] ml-auto">
                  {sourceUrl}
                </span>
              </SimpleTooltip>
            </div>
          </SurfaceCard>

          <ObsWidgetPreview
            widgetId={activeWidget.id}
            widgetName={activeWidget.name}
            sourceUrl={sourceUrl}
            isDemoMode={isDemoMode}
          />

          {activeWidget.supportsDanmaku ? (
            <SurfaceCard className="p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <span className="text-xs font-medium">直播事件联动测试</span>
                <Button
                  variant={danmakuStreamEnabled ? 'default' : 'outline'}
                  onClick={() => void handleToggleDanmakuBridge()}
                >
                  <Radio className="w-3.5 h-3.5 mr-1" />
                  {danmakuStreamEnabled ? '已连接实时弹幕流' : '连接实时弹幕流'}
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  variant="outline"
                  onClick={() =>
                    applySimulatedOrLiveEvent({
                      kind: 'danmaku',
                      user: '路过观众',
                      message: '666 主播太强了！',
                    })
                  }
                >
                  <MessageSquare className="w-3.5 h-3.5 mr-1" />
                  模拟弹幕
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    applySimulatedOrLiveEvent({
                      kind: 'gift',
                      user: '暖心投喂君',
                      item: '小花花',
                      count: 10,
                      priceYuan: 10,
                    })
                  }
                >
                  <Gift className="w-3.5 h-3.5 mr-1" />
                  模拟礼物 (￥10)
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    applySimulatedOrLiveEvent({
                      kind: 'sc',
                      user: '醒目粉丝',
                      message: '支持一波，加油！',
                      priceYuan: 30,
                    })
                  }
                >
                  <Bell className="w-3.5 h-3.5 mr-1" />
                  模拟 SC (￥30)
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    applySimulatedOrLiveEvent({
                      kind: 'guard',
                      user: '新晋舰长',
                      item: '舰长',
                      count: 1,
                      priceYuan: 198,
                      guardLevel: 3,
                    })
                  }
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1" />
                  模拟上舰
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    applySimulatedOrLiveEvent({
                      kind: 'follow',
                      user: '新关注萌新',
                    })
                  }
                >
                  <Heart className="w-3.5 h-3.5 mr-1" />
                  模拟关注
                </Button>
                {selectedId === 'goal' && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      applySimulatedOrLiveEvent({ kind: 'like', user: '点赞观众', count: 5 })
                    }
                  >
                    <Heart className="size-3.5" />
                    模拟点赞
                  </Button>
                )}
              </div>
            </SurfaceCard>
          ) : null}

          <SurfaceCard className="p-4">
            {renderWidgetConfigPanel(activeWidget.id, panelProps)}
          </SurfaceCard>
        </div>
      </div>
    </div>
  )
}
