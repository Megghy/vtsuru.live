import { Badge, Button, confirm, Empty, Skeleton, SurfaceCard } from '@vtsuru/ui'
import { Ban, CheckCircle2, Trash2 } from 'lucide-react'

import { formatRelativeTime, getQuestionSenderLabel, type QAItem } from './types'

function canBlacklistQuestion(item: QAItem): boolean {
  return (!item.isAnonymous && Boolean(item.sender?.id)) || Boolean(item.canBlacklistAnonymous)
}

export function QuestionBoxTrashTab({
  questions,
  isLoading,
  onMarkNormal,
  onBlacklist,
  onDelete,
}: {
  questions: QAItem[]
  isLoading: boolean
  onMarkNormal: (item: QAItem) => void
  onBlacklist: (item: QAItem) => void
  onDelete: (item: QAItem) => void
}) {
  if (isLoading && questions.length === 0) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton
            key={i}
            className="h-24 w-full rounded-lg"
          />
        ))}
      </div>
    )
  }

  if (questions.length === 0) {
    return (
      <SurfaceCard>
        <Empty
          icon={<Trash2 className="size-7" />}
          title="暂无被过滤的提问"
          description="被 AI 内容安全拦截或手动移入垃圾站的提问会暂存在这里。"
        />
      </SurfaceCard>
    )
  }

  return (
    <div className="space-y-3">
      {questions.map((item) => (
        <SurfaceCard
          key={item.id}
          padding="md"
          className="space-y-2.5"
        >
          <div className="flex-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-foreground">{getQuestionSenderLabel(item)}</span>
              {item.tag ? <Badge variant="secondary">#{item.tag}</Badge> : null}
              {item.reviewResult?.reason ? (
                <Badge variant="warning">{item.reviewResult.reason}</Badge>
              ) : null}
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {formatRelativeTime(item.sendAt)}
            </span>
          </div>
          <p className="text-xs text-foreground leading-relaxed bg-muted/40 rounded-md p-3 whitespace-pre-wrap break-words">
            {item.question.message}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="xs"
              variant="outline"
              className="text-emerald-600 dark:text-emerald-400"
              onClick={() => onMarkNormal(item)}
            >
              <CheckCircle2 className="size-3.5" />
              标为正常
            </Button>
            {canBlacklistQuestion(item) ? (
              <Button
                size="xs"
                variant="outline"
                className="text-amber-600 dark:text-amber-400"
                onClick={async () => {
                  const ok = await confirm({
                    title: '确认拉黑来源并删除？',
                    confirmText: '确认拉黑',
                    destructive: true,
                  })
                  if (ok) onBlacklist(item)
                }}
              >
                <Ban className="size-3.5" />
                {item.isAnonymous ? '拉黑匿名来源' : '拉黑提问者'}
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="outline"
              className="text-destructive"
              onClick={async () => {
                const ok = await confirm({
                  title: '确认彻底删除？',
                  description: '删除后无法恢复。',
                  confirmText: '确认删除',
                  destructive: true,
                })
                if (ok) onDelete(item)
              }}
            >
              <Trash2 className="size-3.5" />
              彻底删除
            </Button>
          </div>
        </SurfaceCard>
      ))}
    </div>
  )
}
