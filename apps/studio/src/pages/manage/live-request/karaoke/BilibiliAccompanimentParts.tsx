import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import { getApiMusicBilibiliPages } from '@vtsuru/api/generated/music'
import { Button, Empty, Spin } from '@vtsuru/ui'
import { ChevronDown, Play } from 'lucide-react'
import { useId, useState } from 'react'

import type { Accompaniment } from './requests'

export function BilibiliAccompanimentParts({
  candidate,
  bvid,
  disabled,
  onPlay,
}: {
  candidate: Accompaniment
  bvid: string
  disabled: boolean
  onPlay: (source: Accompaniment) => void
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const pages = useQuery({
    queryKey: ['karaoke', 'bilibili-parts', bvid],
    queryFn: async ({ signal }) =>
      unwrapOk(await getApiMusicBilibiliPages({ bvid }, { signal })) ?? [],
    enabled: expanded,
    staleTime: 10 * 60_000,
    retry: false,
  })
  return (
    <div className="border-t border-border px-2.5 py-1.5">
      <Button
        variant="ghost"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronDown /> 分 P
      </Button>
      {expanded && (
        <div
          id={id}
          className="space-y-1 pb-1"
        >
          {pages.isFetching && <Spin />}
          {pages.isError && (
            <Empty
              title="分 P 加载失败"
              action={
                <Button
                  variant="outline"
                  onClick={() => void pages.refetch()}
                >
                  重试
                </Button>
              }
            />
          )}
          {pages.isSuccess && !pages.data.length && <Empty title="暂无分 P" />}
          {pages.data?.map((part) => (
            <Button
              key={part.cid}
              variant="outline"
              className="w-full justify-start"
              disabled={disabled}
              onClick={() =>
                onPlay({
                  ...candidate,
                  sourceId: `${bvid}:${part.cid}`,
                  durationMs: part.durationMs,
                  name: `${candidate.name} · P${part.page} ${part.part}`,
                })
              }
            >
              <Play />{' '}
              <span className="min-w-0 truncate">
                P{part.page} {part.part}
              </span>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
