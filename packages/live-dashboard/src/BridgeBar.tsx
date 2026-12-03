import { usePlatform, type LiveRoomStatsSnapshot } from '@vtsuru/platform'
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  Bookmark,
  Clapperboard,
  Laptop,
  PencilLine,
  Radio,
  Send,
  Sparkles,
  Video,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'

export interface BridgeBarProps {
  roomId: number
  roomTitle: string
  onRoomTitleChange: (title: string) => void
  onLocalDanmakuSent: (message: string) => void
  onQuickMark: (label: string) => void
}

const STREAMDECK_ACTIONS: ReadonlyArray<{
  id: string
  label: string
  kind: 'hotkey' | 'expression' | 'replay' | 'mark'
  payload: string
}> = [
  { id: 'act-mark', label: '高光打点', kind: 'mark', payload: '快捷高光' },
  { id: 'act-replay', label: '保存回放', kind: 'replay', payload: 'replay' },
  { id: 'act-wave', label: 'VTS 挥手', kind: 'hotkey', payload: 'wave_greeting' },
  { id: 'act-sing', label: 'VTS 唱歌表情', kind: 'expression', payload: 'singing.exp3.json' },
]

export function BridgeBar({
  roomId,
  roomTitle,
  onRoomTitleChange,
  onLocalDanmakuSent,
  onQuickMark,
}: BridgeBarProps) {
  const platform = usePlatform()
  const bridge = platform.liveBridge
  const [, setProbeVersion] = useState(0)
  const capabilities = bridge?.getCapabilities()
  const hasLiveControl = Boolean(
    capabilities &&
    (capabilities.canSendDanmaku ||
      capabilities.canManageRoom ||
      capabilities.canControlObs ||
      capabilities.canControlVts ||
      capabilities.canSaveClip ||
      capabilities.canTranscript),
  )

  useEffect(() => {
    if (!bridge?.pingDesktopRpc) return
    let active = true
    void bridge
      .pingDesktopRpc()
      .then((connected) => {
        if (active && connected) {
          setProbeVersion((v) => v + 1)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [bridge])

  const [danmakuDraft, setDanmakuDraft] = useState('')
  const [titleDraft, setTitleDraft] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [updatingTitle, setUpdatingTitle] = useState(false)
  const [stats, setStats] = useState<LiveRoomStatsSnapshot | null>(null)
  const [activeScene, setActiveScene] = useState('主舞台')
  const [activeExpression, setActiveExpression] = useState(false)

  const displayedTitle = titleDraft ?? roomTitle

  useEffect(() => {
    if (!bridge?.getLiveRoomStats || roomId <= 0) return
    let active = true
    const loadStats = async () => {
      try {
        const snapshot = await bridge.getLiveRoomStats?.(roomId, 0)
        if (!active || !snapshot) return
        setStats(snapshot)
        if (snapshot.obsCurrentScene) {
          setActiveScene(snapshot.obsCurrentScene)
        }
      } catch {
        // 桥接未就绪时保持默认展示
      }
    }
    void loadStats()
    return () => {
      active = false
    }
  }, [bridge, roomId])

  const scenes =
    stats?.obsScenes && stats.obsScenes.length > 0
      ? stats.obsScenes
      : ['主舞台', '歌会景别', '聊天全屏', '中场休息']

  const handleSendDanmaku = async () => {
    const trimmed = danmakuDraft.trim()
    if (!trimmed || !bridge?.sendDanmaku) return
    setSending(true)
    try {
      await bridge.sendDanmaku(roomId, trimmed)
      onLocalDanmakuSent(trimmed)
      setDanmakuDraft('')
      toast.success('弹幕已发送')
    } catch {
      toast.error('发送弹幕失败，请确认桌面端房间连接状态')
    } finally {
      setSending(false)
    }
  }

  const handleUpdateTitle = async () => {
    const trimmed = displayedTitle.trim()
    if (!trimmed || !bridge?.updateRoomTitle) return
    setUpdatingTitle(true)
    try {
      await bridge.updateRoomTitle(roomId, trimmed)
      onRoomTitleChange(trimmed)
      setTitleDraft(null)
      toast.success('直播间标题已更新')
    } catch {
      toast.error('更新标题失败')
    } finally {
      setUpdatingTitle(false)
    }
  }

  const handleSwitchScene = async (sceneName: string | null) => {
    if (!sceneName || !bridge?.obsSwitchScene) return
    try {
      await bridge.obsSwitchScene(sceneName)
      setActiveScene(sceneName)
      toast.success(`OBS 已切换至场景「${sceneName}」`)
    } catch {
      toast.error('OBS 场景切换失败')
    }
  }

  const handleToggleStream = async () => {
    if (!bridge?.obsToggleStream) return
    const nextState = !(stats?.obsStreaming ?? false)
    try {
      await bridge.obsToggleStream(nextState)
      setStats((prev) => ({
        isLive: prev?.isLive ?? nextState,
        title: prev?.title ?? roomTitle,
        onlineCount: prev?.onlineCount ?? 0,
        ...prev,
        obsStreaming: nextState,
      }))
      toast.success(nextState ? '已向 OBS 发送开播指令' : '已向 OBS 发送停播指令')
    } catch {
      toast.error('OBS 推流切换失败')
    }
  }

  const handleAction = async (action: (typeof STREAMDECK_ACTIONS)[number]) => {
    if (action.kind === 'mark') {
      onQuickMark(action.payload)
      return
    }
    if (action.kind === 'replay') {
      if (!bridge?.obsSaveReplayBuffer) {
        toast.info('当前桥接未开启回放缓存能力')
        return
      }
      try {
        await bridge.obsSaveReplayBuffer()
        toast.success('已触发 OBS 回放保存')
      } catch {
        toast.error('保存回放失败')
      }
      return
    }
    if (action.kind === 'hotkey') {
      if (!bridge?.vtsTriggerHotkey) {
        toast.info('当前桥接未连接 VTube Studio')
        return
      }
      try {
        await bridge.vtsTriggerHotkey(action.payload)
        toast.success(`已触发动作「${action.label}」`)
      } catch {
        toast.error('触发 VTS 热键失败')
      }
      return
    }
    if (action.kind === 'expression') {
      if (!bridge?.vtsTriggerExpression) {
        toast.info('当前桥接未连接 VTube Studio')
        return
      }
      const next = !activeExpression
      try {
        await bridge.vtsTriggerExpression(action.payload, next)
        setActiveExpression(next)
        toast.success(next ? '已开启 VTS 表情' : '已关闭 VTS 表情')
      } catch {
        toast.error('切换 VTS 表情失败')
      }
    }
  }

  if (!bridge || !capabilities || !hasLiveControl) {
    return (
      <SurfaceCard
        padding="sm"
        className="flex flex-wrap items-center justify-between gap-3 border-dashed bg-muted/25"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex-center size-8 shrink-0 rounded-md bg-muted text-muted-foreground">
            <Laptop className="size-4" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-foreground">桌面端播控桥接未连接</span>
              <StatusBadge tone="neutral">Web 只读监控模式</StatusBadge>
            </div>
            <p className="m-0 text-[11px] text-muted-foreground">
              发送直播间弹幕、修改房间标题、OBS 场景切换与 VTS / StreamDeck 快捷动作需在 VTsuru
              桌面客户端中启用。
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">弹幕发送</Badge>
          <Badge variant="outline">房间标题</Badge>
          <Badge variant="outline">OBS 场控</Badge>
          <Badge variant="outline">VTS / StreamDeck</Badge>
        </div>
      </SurfaceCard>
    )
  }

  return (
    <SurfaceCard
      padding="sm"
      className="flex flex-col gap-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone="success"
            pulse
          >
            桌面桥接已就绪
          </StatusBadge>
          {stats?.obsConnected && (
            <Badge variant="secondary">
              OBS {stats.obsFps ? `${Math.round(stats.obsFps)}fps` : '在线'}
              {stats.obsKbps ? ` · ${Math.round(stats.obsKbps)}kbps` : ''}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STREAMDECK_ACTIONS.map((action) => (
            <Button
              key={action.id}
              variant={action.kind === 'expression' && activeExpression ? 'brand' : 'outline'}
              size="xs"
              onClick={() => void handleAction(action)}
            >
              {action.kind === 'mark' && <Bookmark />}
              {action.kind === 'replay' && <Clapperboard />}
              {action.kind === 'hotkey' && <Zap />}
              {action.kind === 'expression' && <Sparkles />}
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
        <div className="flex items-center gap-1.5">
          <Input
            value={danmakuDraft}
            onChange={(event) => setDanmakuDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void handleSendDanmaku()
              }
            }}
            placeholder={
              capabilities.canSendDanmaku
                ? '向直播间发送弹幕，按 Enter 发送'
                : '当前账号未授权发弹幕'
            }
            disabled={!capabilities.canSendDanmaku || sending}
          />
          <SimpleTooltip content="发送弹幕到直播间">
            <Button
              variant="brand"
              size="sm"
              disabled={!capabilities.canSendDanmaku || !danmakuDraft.trim() || sending}
              onClick={() => void handleSendDanmaku()}
            >
              <Send />
              发送
            </Button>
          </SimpleTooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <Input
            value={displayedTitle}
            onChange={(event) => setTitleDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void handleUpdateTitle()
              }
            }}
            placeholder="编辑直播间标题"
            disabled={!capabilities.canManageRoom || updatingTitle}
          />
          <SimpleTooltip content="更新直播间标题">
            <Button
              variant="outline"
              size="sm"
              disabled={!capabilities.canManageRoom || !displayedTitle.trim() || updatingTitle}
              onClick={() => void handleUpdateTitle()}
            >
              <PencilLine />
              改标题
            </Button>
          </SimpleTooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <Select
            value={activeScene}
            onValueChange={(value) => void handleSwitchScene(value)}
            disabled={!capabilities.canControlObs}
          >
            <SelectTrigger
              size="sm"
              className="flex-1"
            >
              <Video className="size-3.5 text-muted-foreground" />
              <SelectValue placeholder="切换 OBS 场景" />
            </SelectTrigger>
            <SelectContent>
              {scenes.map((scene) => (
                <SelectItem
                  key={scene}
                  value={scene}
                >
                  {scene}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant={stats?.obsStreaming ? 'destructive' : 'outline'}
            size="sm"
            disabled={!capabilities.canControlObs || !bridge.obsToggleStream}
            onClick={() => void handleToggleStream()}
          >
            <Radio />
            {stats?.obsStreaming ? '停播' : '推流'}
          </Button>
        </div>
      </div>
    </SurfaceCard>
  )
}
