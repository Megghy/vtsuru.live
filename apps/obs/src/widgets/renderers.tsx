import { OverlaySurface } from '@vtsuru/ui/lite'

import { ClockWidget } from './clock-widget'
import {
  ChecklistWidget,
  CounterWidget,
  GiftBoardWidget,
  LiveHudWidget,
  NowPlayingWidget,
  PointShowcaseWidget,
  ScheduleWidget,
  SubtitleWidget,
  VideoCollectWidget,
} from './display-widgets'
import { EmoteHypeWidget } from './emote-hype-widget'
import { GamepadWidget } from './gamepad-widget'
import { GoalWidget } from './goal-widget'
import { AlertBoxWidget } from './interactive-widgets'
import { KeycastWidget } from './keycast-widget'
import { MysteryBoxWidget } from './mystery-box-widget'
import { PngTuberCollabWidget } from './pngtuber-collab-widget'
import { PngTuberWidget } from './pngtuber-widget'
import { SongPickerWidget } from './song-picker-widget'
import { TypingCatWidget } from './typing-cat-widget'
import { VoiceAvatarsWidget } from './voice-avatars-widget'
import { WheelWidget } from './wheel-widget'
import type { ObsWidgetRenderProps } from './widget-types'

export function ObsWidgetRenderer({ widgetId, ...props }: ObsWidgetRenderProps) {
  const fullProps: ObsWidgetRenderProps = { widgetId, ...props }
  switch (widgetId.trim().toLowerCase()) {
    case 'gamepad':
      return <GamepadWidget {...fullProps} />
    case 'counter':
      return <CounterWidget {...fullProps} />
    case 'clock':
      return <ClockWidget {...fullProps} />
    case 'goal':
      return <GoalWidget {...fullProps} />
    case 'wheel':
      return <WheelWidget {...fullProps} />
    case 'subtitle':
      return <SubtitleWidget {...fullProps} />
    case 'pngtuber':
      return <PngTuberWidget {...fullProps} />
    case 'pngtuber-collab':
      return <PngTuberCollabWidget {...fullProps} />
    case 'keycast':
      return <KeycastWidget {...fullProps} />
    case 'typing-cat':
      return <TypingCatWidget {...fullProps} />
    case 'alert-box':
      return <AlertBoxWidget {...fullProps} />
    case 'live-hud':
      return <LiveHudWidget {...fullProps} />
    case 'gift-board':
      return <GiftBoardWidget {...fullProps} />
    case 'schedule':
      return <ScheduleWidget {...fullProps} />
    case 'point-showcase':
      return <PointShowcaseWidget {...fullProps} />
    case 'video-collect':
      return <VideoCollectWidget {...fullProps} />
    case 'now-playing':
      return <NowPlayingWidget {...fullProps} />
    case 'checklist':
      return <ChecklistWidget {...fullProps} />
    case 'song-picker':
      return <SongPickerWidget {...fullProps} />
    case 'mystery-box':
      return <MysteryBoxWidget {...fullProps} />
    case 'emote-hype':
      return <EmoteHypeWidget {...fullProps} />
    case 'voice-avatars':
      return (
        <VoiceAvatarsWidget
          key={`${props.userId}:${props.channel}`}
          {...fullProps}
        />
      )
    default:
      return (
        <OverlaySurface
          overlayStyle="classic"
          padding="md"
          className="w-full max-w-[340px]"
        >
          <div className="mb-1 text-xs font-semibold">未知挂件：{widgetId}</div>
          <div className="text-xs text-slate-400">请检查 OBS 链接中的挂件标识是否正确。</div>
        </OverlaySurface>
      )
  }
}
