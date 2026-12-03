import { Badge, Button, Empty, Spin, SurfaceCard, ZoomableImage } from '@vtsuru/ui'
import { Heart, MessageCircleQuestion } from 'lucide-react'
import { useState } from 'react'

import type { PublicQuestionItem } from '../api/types'
import { formatDateTime } from './question-box-storage'

interface QuestionFeedProps {
  tags: string[]
  questions: PublicQuestionItem[]
  isLoading: boolean
  likedIds: ReadonlySet<number>
  handleLike: (item: PublicQuestionItem) => Promise<void>
  streamerName: string
}

export function PublicQuestionFeed({
  tags,
  questions,
  isLoading,
  likedIds,
  handleLike,
  streamerName,
}: QuestionFeedProps) {
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const filteredQuestions =
    activeTag === null ? questions : questions.filter((question) => question.tag === activeTag)
  return (
    <>
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant={activeTag === null ? 'default' : 'outline'}
            size="xs"
            onClick={() => setActiveTag(null)}
          >
            全部公开问答 ({questions.length})
          </Button>
          {tags.map((tag) => (
            <Button
              key={tag}
              variant={activeTag === tag ? 'default' : 'outline'}
              size="xs"
              onClick={() => setActiveTag(tag)}
            >
              {tag}
            </Button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载公开问答..." />
        </div>
      ) : filteredQuestions.length === 0 ? (
        <Empty
          icon={<MessageCircleQuestion className="size-5" />}
          title="暂无公开问答"
          description="成为第一位向主播投递问题的观众。"
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredQuestions.map((item) => {
            const isLiked = Boolean(item.liked || likedIds.has(item.id))
            return (
              <SurfaceCard
                key={item.id}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{item.senderName}</span>
                    {item.tag && <Badge variant="secondary">{item.tag}</Badge>}
                    <span className="tabular-nums">{formatDateTime(item.sendAt)}</span>
                  </div>
                  <Button
                    variant={isLiked ? 'default' : 'ghost'}
                    size="xs"
                    disabled={isLiked}
                    onClick={() => void handleLike(item)}
                  >
                    <Heart className="size-3.5" />
                    <span className="tabular-nums">{item.likes ?? 0}</span>
                  </Button>
                </div>

                <p className="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {item.question.message}
                </p>

                {item.questionImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {item.questionImages.map((img, idx) => (
                      <ZoomableImage
                        key={idx}
                        src={img.path}
                        alt={`提问附图 ${idx + 1}`}
                        className="aspect-video border border-border"
                      />
                    ))}
                  </div>
                )}

                {item.answer && (
                  <div className="space-y-2 rounded-[var(--radius)] border border-border bg-muted/45 p-3">
                    <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                      <span className="font-semibold text-primary">{streamerName} 的回复</span>
                      {item.answer.createdAt && (
                        <span className="tabular-nums">
                          {formatDateTime(item.answer.createdAt)}
                        </span>
                      )}
                    </div>
                    <p className="m-0 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                      {item.answer.message}
                    </p>
                    {item.answerImages.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {item.answerImages.map((img, idx) => (
                          <ZoomableImage
                            key={idx}
                            src={img.path}
                            alt={`回复附图 ${idx + 1}`}
                            className="aspect-video border border-border"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </SurfaceCard>
            )
          })}
        </div>
      )}
    </>
  )
}
