import { useParams } from '@tanstack/react-router'

import { FanProfileConsole } from './community/fans/FanProfileConsole'
import { ForumConsole } from './community/forum/ForumConsole'
import { QqBotConsole } from './community/qq-bot/QqBotConsole'
import { SpeechConsole } from './community/speech/SpeechConsole'
import { ToolDetailView, ToolsCatalogView } from './tools/ToolsHub'

export function FanProfileManagePage() {
  return <FanProfileConsole />
}

export function ForumManagePage() {
  return <ForumConsole />
}

export function SpeechManagePage() {
  return <SpeechConsole />
}

export function QqBotManagePage() {
  return <QqBotConsole />
}

export function ToolsDashboardPage() {
  return <ToolsCatalogView basePath="/manage/tools" />
}

export function ToolDetailManagePage() {
  const params = useParams({ strict: false }) as { tool?: string }
  return (
    <ToolDetailView
      toolId={params.tool ?? ''}
      backPath="/manage/tools"
    />
  )
}
