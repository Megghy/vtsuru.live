import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SimpleTooltip,
  cn,
} from '@vtsuru/ui'
import { Mic, Pause, Play, SkipForward, Square } from 'lucide-react'

import type { SpeechControlActions, SpeechControlState } from './types'

export function SpeechStatusPill({
  speech,
  actions,
}: {
  speech?: SpeechControlState
  actions?: SpeechControlActions
}) {
  if (!speech || !actions) return null

  if (!speech.canSpeech) {
    return (
      <SimpleTooltip content="开启语音读弹幕">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void actions.start()}
        >
          <Mic />
          读弹幕
        </Button>
      </SimpleTooltip>
    )
  }

  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-[var(--radius)] border border-border bg-muted/50 px-1 py-0.5">
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="xs"
              className="gap-1.5"
              aria-label="展开语音播报详情"
            />
          }
        >
          <span
            className={cn(
              'size-2 shrink-0 rounded-full',
              speech.isSpeaking && !speech.isPaused && 'animate-pulse bg-emerald-500',
              speech.isPaused && 'bg-amber-500',
              !speech.isSpeaking && !speech.isPaused && 'bg-muted-foreground/50',
            )}
          />
          <Mic className="size-3.5 text-muted-foreground xl:hidden" />
          <span className="hidden max-w-[110px] truncate text-xs xl:inline">
            {speech.isSpeaking ? speech.speakingText : speech.isPaused ? '朗读暂停' : '语音待机'}
          </span>
          {speech.queueCount > 0 && (
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums"
            >
              {speech.queueCount}
            </Badge>
          )}
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-64 space-y-2.5 p-3 text-xs"
        >
          <div className="flex-between">
            <span className="font-semibold text-foreground">语音读弹幕</span>
            {speech.queueCount > 0 && (
              <Badge
                variant="secondary"
                size="xs"
                className="tabular-nums"
              >
                排队 {speech.queueCount}
              </Badge>
            )}
          </div>

          <div className="break-words rounded-md bg-muted/60 px-2.5 py-2 leading-relaxed text-muted-foreground">
            {speech.isSpeaking
              ? speech.speakingText
              : speech.isPaused
                ? '已暂停朗读'
                : '当前无朗读任务，等待新弹幕...'}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <Button
              size="xs"
              variant="outline"
              onClick={actions.togglePause}
            >
              {speech.isPaused ? <Play /> : <Pause />}
              {speech.isPaused ? '恢复' : '暂停'}
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={!speech.isSpeaking}
              onClick={actions.skipCurrent}
            >
              <SkipForward />
              跳过
            </Button>
            <Button
              size="xs"
              variant="ghost"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={actions.stop}
            >
              <Square />
              停止
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <SimpleTooltip content={speech.isPaused ? '恢复朗读' : '暂停朗读'}>
        <Button
          size="icon-xs"
          variant="ghost"
          onClick={actions.togglePause}
          aria-label={speech.isPaused ? '恢复朗读' : '暂停朗读'}
        >
          {speech.isPaused ? <Play /> : <Pause />}
        </Button>
      </SimpleTooltip>

      <SimpleTooltip content="跳过当前朗读">
        <Button
          size="icon-xs"
          variant="ghost"
          disabled={!speech.isSpeaking}
          onClick={actions.skipCurrent}
          aria-label="跳过当前朗读"
        >
          <SkipForward />
        </Button>
      </SimpleTooltip>
    </div>
  )
}
