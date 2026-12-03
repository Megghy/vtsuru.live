import {
  Badge,
  Button,
  Empty,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SurfaceCard,
} from '@vtsuru/ui'
import { History, Trash2 } from 'lucide-react'

import { formatDateTime, type LocalQuestionRecord } from './question-box-storage'

interface QuestionHistoryProps {
  historyOpen: boolean
  setHistoryOpen: (open: boolean) => void
  historyList: LocalQuestionRecord[]
  removeRecord: (id: string) => void
}

export function QuestionBoxHistory({
  historyOpen,
  setHistoryOpen,
  historyList,
  removeRecord,
}: QuestionHistoryProps) {
  return (
    <Sheet
      open={historyOpen}
      onOpenChange={setHistoryOpen}
    >
      <SheetContent
        side="right"
        className="flex w-88 max-w-[92vw] flex-col p-0"
      >
        <SheetHeader className="border-b border-border px-4 py-3 text-left">
          <SheetTitle className="flex items-center gap-2 text-sm">
            <History className="size-4 text-primary" />
            <span>本地投递记录 ({historyList.length})</span>
          </SheetTitle>
          <SheetDescription>仅保存在当前浏览器，方便回顾近期投递的问题。</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4 scrollbar-thin">
          {historyList.length === 0 ? (
            <Empty
              icon={<History className="size-5" />}
              title="暂无投递记录"
            />
          ) : (
            historyList.map((rec) => (
              <SurfaceCard
                key={rec.id}
                padding="sm"
                className="space-y-1.5"
              >
                <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate font-medium text-foreground">
                    致 {rec.targetUserName}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatDateTime(rec.sendAt)}</span>
                </div>
                <p className="m-0 whitespace-pre-wrap break-words text-xs text-foreground">
                  {rec.message}
                </p>
                <div className="flex-between gap-2 pt-1">
                  <div className="flex gap-1">
                    {rec.tag && <Badge variant="secondary">{rec.tag}</Badge>}
                    {rec.hasImage && <Badge variant="outline">含附图</Badge>}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="删除本地记录"
                    onClick={() => removeRecord(rec.id)}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </SurfaceCard>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
