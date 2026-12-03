import { QueueFrom } from '@vtsuru/api/generated'
import { Avatar, AvatarFallback, AvatarImage, Badge, SurfaceCard } from '@vtsuru/ui'

import type { PublicQueueEntry } from '../../api/types'

const sourceLabel: Record<QueueFrom, string> = {
  [QueueFrom.Manual]: '主播添加',
  [QueueFrom.Danmaku]: '弹幕',
  [QueueFrom.Gift]: '礼物',
  [QueueFrom.Web]: '网页排队',
  [QueueFrom.SC]: 'SC',
}

const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' })

function QueueRow({ item, position }: { item: PublicQueueEntry; position?: number }) {
  return (
    <SurfaceCard
      padding="sm"
      className="flex min-w-0 flex-wrap items-center justify-between gap-2"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {position !== undefined && <Badge variant="secondary">#{position}</Badge>}
        <Avatar className="size-7 shrink-0 border border-border">
          {item.avatar && (
            <AvatarImage
              src={item.avatar}
              alt=""
            />
          )}
          <AvatarFallback>{item.name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-foreground">{item.name}</span>
            {(item.priorityLevel ?? 0) > 0 && <Badge variant="default">插队</Badge>}
            {(item.pointCost ?? 0) > 0 && <Badge variant="secondary">{item.pointCost} 积分</Badge>}
          </div>
          <div className="wrap-anywhere text-[11px] text-muted-foreground tabular-nums">
            加入时间 {timeFormat.format(item.joinAt < 1e12 ? item.joinAt * 1000 : item.joinAt)}
            {item.note && ` · ${item.note}`}
          </div>
        </div>
      </div>
      <Badge
        variant="outline"
        className="shrink-0"
      >
        {sourceLabel[item.from]}
      </Badge>
    </SurfaceCard>
  )
}

export function QueueEntries({
  progressing,
  waiting,
  teamSize,
}: {
  progressing: PublicQueueEntry[]
  waiting: PublicQueueEntry[]
  teamSize: number
}) {
  const isTeamMode = teamSize > 1
  const groups = Array.from({ length: Math.ceil(waiting.length / teamSize) }, (_, index) => {
    const start = index * teamSize
    return { start, entries: waiting.slice(start, start + teamSize) }
  })
  const batchNo = progressing[0]?.batchNo

  return (
    <div className="space-y-4">
      {progressing.length > 0 && (
        <SurfaceCard className="space-y-2.5 border-primary/40 bg-primary/6">
          <div className="flex-between gap-2 text-xs font-semibold text-primary">
            <h2>{isTeamMode ? `本局车队 (${progressing.length}/${teamSize})` : '正在进行中'}</h2>
            {batchNo != null && <Badge variant="default">第 {batchNo} 车</Badge>}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {progressing.map((item) => (
              <QueueRow
                key={item.id}
                item={item}
              />
            ))}
          </div>
        </SurfaceCard>
      )}
      <section
        aria-label="等待队列"
        className="space-y-2"
      >
        {isTeamMode
          ? groups.map(({ start, entries }) => {
              const label = start === 0 ? '下一车准备中' : `第 ${start / teamSize + 1} 车`
              return (
                <SurfaceCard
                  role="region"
                  key={start}
                  aria-label={label}
                  className="space-y-2"
                >
                  <h2 className="flex items-center gap-2 text-xs">
                    <Badge variant={start === 0 ? 'default' : 'secondary'}>{label}</Badge>
                    <span className="text-muted-foreground tabular-nums">
                      {entries.length} / {teamSize} 人
                    </span>
                  </h2>
                  {entries.map((item, index) => (
                    <QueueRow
                      key={item.id}
                      item={item}
                      position={start + index + 1}
                    />
                  ))}
                </SurfaceCard>
              )
            })
          : waiting.map((item, index) => (
              <QueueRow
                key={item.id}
                item={item}
                position={index + 1}
              />
            ))}
      </section>
    </div>
  )
}
