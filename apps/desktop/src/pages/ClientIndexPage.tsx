import { useNavigate } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  Button,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatMetric,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  Layers,
  Lock,
  MessageSquare,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Unlock,
  Users,
  Video,
} from 'lucide-react'

import { SectionCard } from '../components/SectionCard'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { useDanmakuClientStore } from '../stores/danmakuClientStore'
import { useDesktopInfo } from '../stores/infoStore'
import { useObsStore } from '../stores/obsStore'
import { useOpsStore } from '../stores/opsStore'
import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { useVtsStore } from '../stores/vtsStore'
import { useWebFetcherStore } from '../stores/webFetcherStore'

export function ClientIndexPage() {
  const navigate = useNavigate()
  const roomInfo = useDesktopInfo((s) => s.roomInfo)
  const isLive = useDesktopInfo((s) => s.isLiveStreaming)
  const officialStats = useDesktopInfo((s) => s.officialStats)
  const todayStats = useDesktopInfo((s) => s.todayStats)

  const accounts = useBiliAccountStore((s) => s.accounts)
  const danmakuPhase = useDanmakuClientStore((s) => s.phase)
  const fetcherState = useWebFetcherStore((s) => s.state)

  const obsConnected = useObsStore((s) => s.connected)
  const obsCurrentScene = useObsStore((s) => s.currentScene)
  const cloudProjects = useObsStore((s) => s.cloudProjects)
  const selectedProjectId = useObsStore((s) => s.selectedCloudProjectId)
  const refreshCloudProjects = useObsStore((s) => s.refreshCloudProjects)
  const switchCloudSubScene = useObsStore((s) => s.switchCloudSubScene)

  const vtsConnected = useVtsStore((s) => s.connected)
  const vtsModelName = useVtsStore((s) => s.currentModelName)

  const routineRunning = useOpsStore((s) => s.routineRunning)
  const routineLogs = useOpsStore((s) => s.routineLogs)
  const executeStartRoutine = useOpsStore((s) => s.executeStartRoutine)
  const executeStopRoutine = useOpsStore((s) => s.executeStopRoutine)

  const danmakuOpen = useOverlayWindowStore((s) => s.danmakuOpen)
  const dmInteractive = useOverlayWindowStore((s) => s.danmakuSettings.interactive)
  const giftOpen = useOverlayWindowStore((s) => s.giftOpen)
  const giftInteractive = useOverlayWindowStore((s) => s.giftSettings.interactive)
  const toggleWindow = useOverlayWindowStore((s) => s.toggleWindow)
  const toggleInteractive = useOverlayWindowStore((s) => s.toggleInteractive)
  const resetPosition = useOverlayWindowStore((s) => s.resetPosition)

  const mainAccountId = useBiliAccountStore((s) => s.routing.mainAccountId)
  const invalidAccounts = accounts.filter((a) => !a.isValid)
  const validMainAccount = accounts.find((a) => a.id === mainAccountId) ?? accounts[0] ?? null
  const activeCloudProject =
    cloudProjects.find((p) => p.id === selectedProjectId) ?? cloudProjects[0] ?? null

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="桌面工作台"
        description="集中调度开播流水线、OBS/VTS 设备链路、弹幕采集与桌面透明浮窗"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={routineRunning}
              onClick={() =>
                void executeStartRoutine().then(() => toast.success('一键开播流水线执行完成'))
              }
            >
              <Play className="size-3.5 mr-1.5" />
              {routineRunning ? '执行中...' : '一键开播准备'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={routineRunning}
              onClick={() =>
                void executeStopRoutine().then(() => toast.success('一键下播收尾执行完成'))
              }
            >
              <Square className="size-3.5 mr-1.5" />
              一键下播收尾
            </Button>
          </div>
        }
      />

      {invalidAccounts.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>
              检测到 {invalidAccounts.length} 个 B 站账号 Cookie 已失效（
              {invalidAccounts.map((a) => a.name || a.alias || a.mid).join('、')}
              ），请及时续期或扫码重登。
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void navigate({ to: '/accounts' })}
            >
              前往账号管理
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <SectionCard
          className="p-3"
          title="弹幕与采集"
          actions={
            <StatusBadge
              tone={
                danmakuPhase === 'connected' && fetcherState === 'connected'
                  ? 'success'
                  : danmakuPhase === 'connected'
                    ? 'info'
                    : 'neutral'
              }
            >
              {danmakuPhase === 'connected' ? '已连接' : '离线'}
            </StatusBadge>
          }
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>今日统计事件：{todayStats.count}</span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void navigate({ to: '/fetcher' })}
            >
              详情
            </Button>
          </div>
        </SectionCard>

        <SectionCard
          className="p-3"
          title="B 站主发信账号"
          actions={
            <StatusBadge tone={validMainAccount?.isValid ? 'success' : 'warning'}>
              {validMainAccount ? (validMainAccount.isValid ? '有效' : '待验证') : '未绑定'}
            </StatusBadge>
          }
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="truncate">
              {validMainAccount?.name || validMainAccount?.alias || '尚未添加账号'}
            </span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void navigate({ to: '/accounts' })}
            >
              管理
            </Button>
          </div>
        </SectionCard>

        <SectionCard
          className="p-3"
          title="OBS WebSocket"
          actions={
            <StatusBadge tone={obsConnected ? 'success' : 'neutral'}>
              {obsConnected ? '已连接' : '未连接'}
            </StatusBadge>
          }
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="truncate">{obsCurrentScene || '无当前场景'}</span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void navigate({ to: '/live-manage' })}
            >
              控制
            </Button>
          </div>
        </SectionCard>

        <SectionCard
          className="p-3"
          title="VTube Studio"
          actions={
            <StatusBadge tone={vtsConnected ? 'success' : 'neutral'}>
              {vtsConnected ? '已连接' : '未连接'}
            </StatusBadge>
          }
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="truncate">{vtsModelName || '等待连接 VTS'}</span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void navigate({ to: '/vts' })}
            >
              操控台
            </Button>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard
          className="lg:col-span-2"
          title="直播间实时概况"
          description={
            roomInfo
              ? `房间号 ${roomInfo.roomId} · ${roomInfo.areaName || '未分区'}`
              : '等待绑定房间'
          }
          actions={
            <div className="flex items-center gap-2">
              <StatusBadge tone={isLive ? 'success' : 'neutral'}>
                <Radio className="size-3 mr-1" />
                {isLive ? '正在直播' : '未开播'}
              </StatusBadge>
              <Button
                size="xs"
                variant="outline"
                onClick={() => void navigate({ to: '/dashboard' })}
              >
                <ExternalLink className="size-3.5 mr-1" />
                进入播控台
              </Button>
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <StatMetric
              label="房间标题"
              value={roomInfo?.title || '未命名直播间'}
            />
            <StatMetric
              label="高能/人气"
              value={officialStats.onlineCount}
              icon={<Users className="size-4" />}
            />
            <StatMetric
              label="获赞数"
              value={officialStats.likeCount}
            />
            <StatMetric
              label="关注数"
              value={roomInfo?.attention ?? 0}
            />
          </div>

          <div className="rounded-md border border-border p-3 bg-muted/20 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium flex items-center gap-1.5">
                <Layers className="size-3.5 text-brand" />
                云端 OBS 编排快捷切场
              </span>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => void refreshCloudProjects()}
              >
                <RefreshCw className="size-3 mr-1" />
                同步项目
              </Button>
            </div>

            {activeCloudProject ? (
              <div className="flex flex-wrap items-center gap-2">
                {cloudProjects.length > 1 && (
                  <Select
                    value={String(activeCloudProject.id)}
                    onValueChange={(v) => {
                      const sub = cloudProjects.find((p) => String(p.id) === v)?.subScenes?.[0]
                      if (sub) void switchCloudSubScene(Number(v), sub.id)
                    }}
                  >
                    <SelectTrigger className="w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {cloudProjects.map((p) => (
                        <SelectItem
                          key={p.id}
                          value={String(p.id)}
                        >
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {(activeCloudProject.subScenes ?? []).map((sub) => (
                  <Button
                    key={sub.id}
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      void switchCloudSubScene(activeCloudProject.id, sub.id).then(() =>
                        toast.success(`已切换至子场景「${sub.name}」`),
                      )
                    }
                  >
                    {sub.name}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                暂无云端 OBS 场景项目（可在主站场景编辑器创建并一键下发到本地 OBS）
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="桌面透明浮窗与工具入口"
          description="控制系统级置顶穿透浮窗及本地工作流"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                <MessageSquare className="size-3.5 text-brand" />
                弹幕浮窗
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="xs"
                  variant={danmakuOpen ? 'secondary' : 'outline'}
                  onClick={() => void toggleWindow('danmaku')}
                >
                  {danmakuOpen ? '关闭' : '打开'}
                </Button>
                {danmakuOpen && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => void toggleInteractive('danmaku')}
                  >
                    {dmInteractive ? (
                      <Unlock className="size-3.5" />
                    ) : (
                      <Lock className="size-3.5 text-brand" />
                    )}
                  </Button>
                )}
                <Button
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => void resetPosition('danmaku')}
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                <Sparkles className="size-3.5 text-amber-500" />
                礼物统计浮窗
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="xs"
                  variant={giftOpen ? 'secondary' : 'outline'}
                  onClick={() => void toggleWindow('gift')}
                >
                  {giftOpen ? '关闭' : '打开'}
                </Button>
                {giftOpen && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => void toggleInteractive('gift')}
                  >
                    {giftInteractive ? (
                      <Unlock className="size-3.5" />
                    ) : (
                      <Lock className="size-3.5 text-brand" />
                    )}
                  </Button>
                )}
                <Button
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => void resetPosition('gift')}
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigate({ to: '/auto-action' })}
              >
                AutoAction 编排
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigate({ to: '/tools' })}
              >
                <FolderOpen className="size-3.5 mr-1" />
                工具中心
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigate({ to: '/music-request' })}
              >
                点歌与同步
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigate({ to: '/transcription' })}
              >
                <Video className="size-3.5 mr-1" />
                语音转写
              </Button>
            </div>
          </div>
        </SectionCard>
      </div>

      {routineLogs.length > 0 && (
        <SectionCard title="最近一次流水线执行日志">
          <div className="flex flex-col gap-1 font-mono text-xs text-muted-foreground">
            {routineLogs.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  )
}
