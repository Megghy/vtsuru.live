import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  CopyButton,
  Empty,
  Spin,
  StatMetric,
  SurfaceCard,
} from '@vtsuru/ui'
import { Clock, Radio, Users } from 'lucide-react'

import { fetchPublicQueueState } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function QueuePage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const query = useQuery({
    queryKey: ['public-page', 'queue-state', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicQueueState(userInfo.id, isDemoFallback, signal),
    refetchInterval: isDemoFallback ? false : 15_000,
  })

  const state = query.data
  const items = state?.items ?? []

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Users className="size-5 text-primary" />
            <span>{state?.title || '实时排队'}</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            {state?.description || '实时查看当前直播间排队顺序与状态。'}
          </p>
        </div>
        <Badge
          variant={state?.isOpen ? 'default' : 'secondary'}
          className="gap-1"
        >
          <Radio className="size-3" />
          <span>{state?.isOpen ? '排队开放中' : '暂未开放'}</span>
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <StatMetric
          label="排队状态"
          value={state?.isOpen ? '开放加入' : '已暂停'}
          icon={<Radio className="size-3.5" />}
        />
        <StatMetric
          label="当前排队人数"
          value={items.length}
          hint={state?.maxSize ? `上限 ${state.maxSize} 人` : undefined}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="排队口令"
          value={state?.keyword || '排队'}
          icon={<Clock className="size-3.5" />}
        />
      </div>

      {state?.keyword && (
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-foreground">
            发送弹幕口令{' '}
            <Badge
              variant="secondary"
              className="mx-1 font-mono"
            >
              {state.keyword}
            </Badge>{' '}
            加入排队。
          </div>
          <CopyButton
            text={state.keyword}
            size="xs"
            label="复制口令"
            copiedLabel="已复制"
            toastMessage={`已复制排队口令：${state.keyword}`}
          />
        </SurfaceCard>
      )}

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载实时队列..." />
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Users className="size-5" />}
          title={state?.isOpen ? '当前队列空闲' : '排队暂未开启'}
          description={
            state?.isOpen ? '发送排队口令即可成为第一位排队的观众。' : '请等待主播开启下一场排队。'
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item, idx) => {
            const isActive = idx === 0 || item.status === 1
            return (
              <SurfaceCard
                key={item.id}
                padding="sm"
                className={`flex items-center justify-between gap-3 ${
                  isActive ? 'border-primary/50 bg-primary/8' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Badge
                    variant={isActive ? 'default' : 'secondary'}
                    className="tabular-nums"
                  >
                    #{idx + 1}
                  </Badge>
                  <Avatar className="size-7 shrink-0 border border-border">
                    {item.avatar && (
                      <AvatarImage
                        src={item.avatar}
                        alt={item.name}
                      />
                    )}
                    <AvatarFallback>{item.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-foreground">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      加入时间 {formatTime(item.joinAt)}
                    </div>
                  </div>
                </div>
                <Badge variant={isActive ? 'default' : 'outline'}>
                  {item.note || (isActive ? '正在进行' : '候补中')}
                </Badge>
              </SurfaceCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default QueuePage
