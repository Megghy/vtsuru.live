import type { ResponseQAInfo } from '@vtsuru/api/generated'
import { Badge, Button, Empty, Skeleton, SurfaceCard } from '@vtsuru/ui'
import { MessageSquareHeart } from 'lucide-react'
import { useState } from 'react'

import { extractErrorMessage } from '../user-center/userCenterApi'
import { QuestionFollowUpComposer } from './QuestionFollowUpComposer'
import { QuestionThreadEntries } from './QuestionThreadEntries'
import { groupQuestionThreads } from './questionThreads'
import { formatRelativeTime } from './types'

interface SentTabProps {
  questions: ResponseQAInfo[]
  isLoading: boolean
  error: Error | null
  isDemoMode: boolean
  onSent: (created: ResponseQAInfo) => void
}

function SentQuestionHeader({ root }: { root: ResponseQAInfo }) {
  return (
    <div className="flex-between flex-wrap gap-2 text-xs">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-muted-foreground">发给</span>
        <span className="font-semibold [overflow-wrap:anywhere]">{root.target.name}</span>
        {root.isAnonymous && <Badge variant="secondary">匿名发送</Badge>}
        {root.tag && <Badge variant="outline">#{root.tag}</Badge>}
        <Badge variant="outline">{root.answer ? '已回复' : '待回复'}</Badge>
      </div>
      <span className="tabular-nums text-muted-foreground">{formatRelativeTime(root.sendAt)}</span>
    </div>
  )
}

export function QuestionBoxSentTab({
  questions,
  isLoading,
  error,
  isDemoMode,
  onSent,
}: SentTabProps) {
  const [composing, setComposing] = useState<number | null>(null)
  if (isLoading) return <Skeleton className="h-24 w-full rounded-lg" />
  if (!questions.length) {
    return (
      <SurfaceCard>
        <Empty
          icon={<MessageSquareHeart />}
          title={error ? '无法加载已发提问' : '暂无发出的提问'}
          description={error ? extractErrorMessage(error) : '发出的提问与收到的回复会显示在这里。'}
        />
      </SurfaceCard>
    )
  }

  return (
    <div className="space-y-3">
      {groupQuestionThreads(questions).map(({ root, followUps }) => (
        <SurfaceCard
          key={root.id}
          padding="md"
          className="min-w-0 space-y-3"
        >
          <SentQuestionHeader root={root} />
          <QuestionThreadEntries entries={[root, ...followUps]} />
          {root.canFollowUp && composing !== root.id && (
            <Button
              variant="outline"
              onClick={() => setComposing(root.id)}
            >
              继续追问
            </Button>
          )}
          {root.canFollowUp && composing === root.id && (
            <QuestionFollowUpComposer
              root={root}
              isDemoMode={isDemoMode}
              hasStationSession
              onCancel={() => setComposing(null)}
              onSent={(created) => {
                setComposing(null)
                onSent(created)
              }}
            />
          )}
        </SurfaceCard>
      ))}
    </div>
  )
}
