import {
  ClipboardCheck,
  Dices,
  Film,
  HelpCircle,
  ListChecks,
  Mic,
  Music,
  Ticket,
  Users,
  Vote,
} from 'lucide-react'
import type { MouseEvent } from 'react'

import { ChecklistPanel } from './panels/ChecklistPanel'
import { LotteryPanel } from './panels/LotteryPanel'
import { PointRedeemPanel } from './panels/PointRedeemPanel'
import { QuestionBoxPanel } from './panels/QuestionBoxPanel'
import { QueuePanel } from './panels/QueuePanel'
import { SongRequestPanel } from './panels/SongRequestPanel'
import { TodoPanel } from './panels/TodoPanel'
import { TranscriptPanel } from './panels/TranscriptPanel'
import { VideoCollectPanel } from './panels/VideoCollectPanel'
import { VotePanel } from './panels/VotePanel'
import type { DashboardEvent, PanelId, TranscriptEntry } from './types'

export type ToolPanelId = Exclude<PanelId, 'danmaku' | 'sc' | 'gift'>

export interface ToolPanelBodyProps {
  panelId: ToolPanelId
  events: readonly DashboardEvent[]
  accountId?: number
  biliAuthCode?: string | null
  isDemoMode: boolean
  transcripts?: readonly TranscriptEntry[]
  onQuickMark: (label: string, note?: string) => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onOpenUserMenu: (event: DashboardEvent, e?: MouseEvent) => void
  onNavigateManage?: (path: string) => void
}

export function getToolPanelIcon(panelId: ToolPanelId) {
  switch (panelId) {
    case 'vote':
      return <Vote className="size-3.5" />
    case 'song_request':
      return <Music className="size-3.5" />
    case 'queue':
      return <Users className="size-3.5" />
    case 'todo':
      return <ListChecks className="size-3.5" />
    case 'question_box':
      return <HelpCircle className="size-3.5" />
    case 'point_redeem':
      return <Ticket className="size-3.5" />
    case 'video_collect':
      return <Film className="size-3.5" />
    case 'lottery':
      return <Dices className="size-3.5" />
    case 'checklist':
      return <ClipboardCheck className="size-3.5" />
    case 'transcript':
      return <Mic className="size-3.5" />
  }
}

export function ToolPanelBody({
  panelId,
  events,
  accountId,
  biliAuthCode,
  isDemoMode,
  transcripts,
  onQuickMark,
  onMarkRead,
  onOpenUserMenu,
  onNavigateManage,
}: ToolPanelBodyProps) {
  switch (panelId) {
    case 'vote':
      return (
        <VotePanel
          isDemoMode={isDemoMode}
          events={events}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'song_request':
      return (
        <SongRequestPanel
          accountId={accountId}
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'queue':
      return (
        <QueuePanel
          accountId={accountId}
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'todo':
      return (
        <TodoPanel
          events={events}
          onMarkRead={onMarkRead}
          onOpenUserMenu={onOpenUserMenu}
        />
      )
    case 'question_box':
      return (
        <QuestionBoxPanel
          accountId={accountId}
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'point_redeem':
      return (
        <PointRedeemPanel
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'video_collect':
      return (
        <VideoCollectPanel
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'lottery':
      return (
        <LotteryPanel
          events={events}
          biliAuthCode={biliAuthCode}
          isDemoMode={isDemoMode}
          onNavigateManage={onNavigateManage}
        />
      )
    case 'checklist':
      return (
        <ChecklistPanel
          accountId={accountId}
          isDemoMode={isDemoMode}
        />
      )
    case 'transcript':
      return (
        <TranscriptPanel
          externalTranscripts={transcripts}
          isDemoMode={isDemoMode}
          onQuickMark={onQuickMark}
        />
      )
  }
}
