import type { VtsuruWidgetLayer } from '@vtsuru/scene-core/obs-scene'
import {
  Badge,
  Button,
  Popconfirm,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@vtsuru/ui'
import { RotateCcw, Save } from 'lucide-react'
import { useCallback } from 'react'

import { useAccount } from '../../auth/useAccount'
import {
  ChecklistPanel,
  ClockPanel,
  CounterPanel,
  GoalPanel,
  SubtitlePanel,
} from '../../pages/manage/obs-store/panels/BasicOverlayPanels'
import {
  GiftBoardPanel,
  LiveHudPanel,
  NowPlayingPanel,
  PointShowcasePanel,
  SchedulePanel,
  VideoCollectPanel,
} from '../../pages/manage/obs-store/panels/BroadcastDisplayPanels'
import {
  GamepadPanel,
  KeycastPanel,
  TypingCatPanel,
} from '../../pages/manage/obs-store/panels/InputDevicePanels'
import {
  AlertBoxPanel,
  EmoteHypePanel,
} from '../../pages/manage/obs-store/panels/InteractivePanels'
import { MysteryBoxPanel } from '../../pages/manage/obs-store/panels/MysteryBoxPanel'
import type { WidgetPanelProps } from '../../pages/manage/obs-store/panels/panel-utils'
import { PngtuberPanel } from '../../pages/manage/obs-store/panels/PngtuberPanel'
import { SongPickerPanel } from '../../pages/manage/obs-store/panels/SongPickerPanel'
import { VoiceAvatarsPanel } from '../../pages/manage/obs-store/panels/VoiceAvatarsPanel'
import { WheelPanel } from '../../pages/manage/obs-store/panels/WheelPanel'
import { OBS_WIDGET_CATALOG } from '../../pages/manage/obs-store/types'
import { useObsStoreSync } from '../../pages/manage/obs-store/useObsStoreSync'

interface WidgetConfigDrawerProps {
  open: boolean
  layer: VtsuruWidgetLayer | null
  ownerUserId?: number
  onOpenChange: (open: boolean) => void
}

function renderPanel(widgetId: string, props: WidgetPanelProps) {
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
      return <PngtuberPanel {...props} />
    default:
      return (
        <div className="py-8 text-center text-xs text-muted-foreground">
          暂未找到组件「{widgetId}」的配置面板
        </div>
      )
  }
}

export function WidgetConfigDrawer({
  open,
  layer,
  ownerUserId,
  onOpenChange,
}: WidgetConfigDrawerProps) {
  const { account, isDemoMode } = useAccount()
  const widgetId = layer?.widget.componentId ?? 'goal'
  const channel = layer?.widget.channelId || 'default'
  const userId = String(ownerUserId ?? account?.id ?? 0)

  const sync = useObsStoreSync({
    widgetId,
    userId,
    channel,
    isDemoMode,
  })

  const { updateLocal, state, syncing, pushState, pushPatch, resetDefault, sendAction } = sync

  const patchState = useCallback(
    (patch: Record<string, unknown>) => {
      updateLocal((prev) => ({ ...prev, ...patch }))
    },
    [updateLocal],
  )

  const widgetMeta = OBS_WIDGET_CATALOG.find((w) => w.id === widgetId)

  const panelProps: WidgetPanelProps = {
    state,
    userId,
    channel,
    isDemoMode,
    patchState,
    pushState,
    pushPatch,
    sendAction,
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <SheetContent
        side="right"
        className="w-[92vw] sm:max-w-3xl p-0 flex flex-col gap-0"
      >
        <SheetHeader className="px-5 py-3.5 border-b border-border shrink-0 pr-12">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle className="flex items-center gap-2 text-sm">
                <span className="truncate">{widgetMeta?.name ?? widgetId}</span>
                {layer ? (
                  <Badge variant="secondary">
                    {layer.widget.configMode === 'isolated'
                      ? `独立通道: ${layer.widget.channelId}`
                      : `复用通道: ${layer.widget.channelId}`}
                  </Badge>
                ) : null}
              </SheetTitle>
              <SheetDescription className="text-xs">
                修改后点击「推送同步」即可更新画布实例与 OBS 浏览器源。
              </SheetDescription>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Popconfirm
                title="恢复默认配置？"
                description="将覆盖当前通道下的本地与云端配置。"
                destructive
                onConfirm={resetDefault}
              >
                <Button
                  variant="outline"
                  size="xs"
                >
                  <RotateCcw className="size-3.5" />
                  <span>恢复默认</span>
                </Button>
              </Popconfirm>
              {!widgetMeta?.urlOnly ? (
                <Button
                  variant="brand"
                  size="xs"
                  disabled={syncing}
                  onClick={() => void pushState()}
                >
                  <Save className="size-3.5" />
                  <span>{syncing ? '推送中...' : '推送同步到 OBS'}</span>
                </Button>
              ) : null}
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4">{layer ? renderPanel(widgetId, panelProps) : null}</div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
