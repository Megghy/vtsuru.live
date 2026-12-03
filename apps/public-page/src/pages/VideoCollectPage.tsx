import { useQuery } from '@tanstack/react-query'
import { Alert, AlertDescription, Button, Empty, Spin, VideoCollectCampaignList } from '@vtsuru/ui'
import { Video } from 'lucide-react'

import { videoCollectsQueryOptions } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

export default function VideoCollectPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const query = useQuery(videoCollectsQueryOptions(userInfo.id, isDemoFallback))
  return (
    <div className="min-w-0 space-y-4">
      <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
        <Video className="size-5 text-primary" />
        视频征集
      </h1>
      {query.isLoading && <Spin label="正在加载征集活动…" />}
      {query.isError && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            无法获取视频征集活动
            <Button
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {query.data &&
        (query.data.length > 0 ? (
          <VideoCollectCampaignList items={query.data} />
        ) : (
          <Empty
            icon={<Video className="size-5" />}
            title="暂无进行中的视频征集"
          />
        ))}
    </div>
  )
}
