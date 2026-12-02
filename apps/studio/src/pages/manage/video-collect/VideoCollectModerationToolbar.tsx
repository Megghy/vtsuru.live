import { VideoStatus } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { LayoutGrid, List, RefreshCw, Search } from 'lucide-react'

export type VideoCollectSortOption =
  | 'submitted-desc'
  | 'senders-desc'
  | 'duration-desc'
  | 'duration-asc'
  | 'title'
export type VideoCollectViewMode = 'list' | 'grid'

interface VideoCollectModerationToolbarProps {
  activeStatus: VideoStatus
  pendingCount: number
  acceptedCount: number
  rejectedCount: number
  keyword: string
  partitionFilter: string
  availablePartitions: string[]
  sortOption: VideoCollectSortOption
  viewMode: VideoCollectViewMode
  isFetching: boolean
  onStatusChange: (status: VideoStatus) => void
  onKeywordChange: (val: string) => void
  onPartitionChange: (val: string) => void
  onSortChange: (val: VideoCollectSortOption) => void
  onViewModeChange: (mode: VideoCollectViewMode) => void
  onRefresh: () => void
}

export function VideoCollectModerationToolbar({
  activeStatus,
  pendingCount,
  acceptedCount,
  rejectedCount,
  keyword,
  partitionFilter,
  availablePartitions,
  sortOption,
  viewMode,
  isFetching,
  onStatusChange,
  onKeywordChange,
  onPartitionChange,
  onSortChange,
  onViewModeChange,
  onRefresh,
}: VideoCollectModerationToolbarProps) {
  return (
    <SurfaceCard
      padding="sm"
      className="flex-between flex-wrap gap-3"
    >
      <Tabs
        value={String(activeStatus)}
        onValueChange={(val) => onStatusChange(Number(val) as VideoStatus)}
      >
        <TabsList>
          <TabsTrigger value={String(VideoStatus.Pending)}>
            <span>待审核</span>
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums"
            >
              {pendingCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value={String(VideoStatus.Accepted)}>
            <span>已通过</span>
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums"
            >
              {acceptedCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value={String(VideoStatus.Rejected)}>
            <span>已拒绝</span>
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums"
            >
              {rejectedCount}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
        <div className="relative w-full sm:w-52">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            placeholder="搜索标题、BV、UP、推荐人..."
            className="pl-8"
          />
        </div>

        {availablePartitions.length > 1 ? (
          <div className="w-32">
            <Select
              value={partitionFilter}
              onValueChange={(val) => {
                if (val) onPartitionChange(val)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="全部分区" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部分区</SelectItem>
                {availablePartitions.map((p) => (
                  <SelectItem
                    key={p}
                    value={p}
                  >
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="w-36">
          <Select
            value={sortOption}
            onValueChange={(val) => {
              if (val) onSortChange(val as VideoCollectSortOption)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="submitted-desc">最新提交</SelectItem>
              <SelectItem value="senders-desc">推荐人数: 多→少</SelectItem>
              <SelectItem value="duration-desc">时长: 长→短</SelectItem>
              <SelectItem value="duration-asc">时长: 短→长</SelectItem>
              <SelectItem value="title">标题排序</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ToggleGroup
          value={[viewMode]}
          onValueChange={(vals) => {
            const next = vals[0]
            if (next === 'list' || next === 'grid') {
              onViewModeChange(next)
            }
          }}
          size="sm"
        >
          <SimpleTooltip content="列表视图">
            <ToggleGroupItem
              value="list"
              aria-label="列表视图"
            >
              <List className="size-3.5" />
            </ToggleGroupItem>
          </SimpleTooltip>
          <SimpleTooltip content="网格视图">
            <ToggleGroupItem
              value="grid"
              aria-label="网格视图"
            >
              <LayoutGrid className="size-3.5" />
            </ToggleGroupItem>
          </SimpleTooltip>
        </ToggleGroup>

        <SimpleTooltip content="刷新投稿列表">
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            disabled={isFetching}
            aria-label="刷新投稿列表"
            onClick={onRefresh}
          >
            <RefreshCw className="size-3.5" />
          </Button>
        </SimpleTooltip>
      </div>
    </SurfaceCard>
  )
}
