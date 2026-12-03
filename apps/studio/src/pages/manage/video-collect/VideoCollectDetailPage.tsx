import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import type {
  GetApiVideoCollectGetParams,
  PostApiVideoCollectDeleteParams,
  PostApiVideoCollectFinishParams,
  PostApiVideoCollectRemoveVideoParams,
  PostApiVideoCollectSetStatusParams,
  RequestBatchImportVideos,
  RequestBatchSetStatus,
  RequestRemoveSender,
} from '@vtsuru/api/generated'
import {
  VideoStatus,
  type BiliCollectionVideoItem,
  type RequestVideoTable,
  type ResponseBatchImportVideos,
  type ResponseBatchSetStatus,
  type ResponseVideoCollectDetail,
  type ResponseVideoCollectModel,
  type VideoCollectInfo,
} from '@vtsuru/api/generated'
import { Button, Checkbox, confirm, Empty, Skeleton, SurfaceCard, toast } from '@vtsuru/ui'
import { Check, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { useAccountDemoMode } from '../../../auth/useAccount'
import { getStudioOrigin } from '../_helpers'
import { BiliCollectionImportDialog } from './BiliCollectionImportDialog'
import { BiliVideoPreviewDialog } from './BiliVideoPreviewDialog'
import {
  demoBatchImport,
  demoDeleteTable,
  demoFinishTable,
  demoRemoveSender,
  demoRemoveVideo,
  demoSetVideoStatus,
  demoUpdateTable,
  getDemoDetail,
  isDemoTableId,
} from './demoStore'
import { buildBiliVideoUrl, downloadCsvFile, getLatestSubmitTime } from './utils'
import { VideoCollectDetailHeader } from './VideoCollectDetailHeader'
import { VideoCollectFormDialog } from './VideoCollectFormDialog'
import {
  VideoCollectModerationToolbar,
  type VideoCollectSortOption,
  type VideoCollectViewMode,
} from './VideoCollectModerationToolbar'
import { VideoCollectShareDialog } from './VideoCollectShareDialog'
import { VideoItemCard } from './VideoItemCard'
import { VideoRejectReasonDialog } from './VideoRejectReasonDialog'

const VIEW_MODE_KEY = 'vtsuru-vc-viewmode'

function readSavedViewMode(): VideoCollectViewMode {
  if (typeof localStorage === 'undefined') return 'list'
  return localStorage.getItem(VIEW_MODE_KEY) === 'grid' ? 'grid' : 'list'
}

async function copyTextToClipboard(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(message)
  } catch {
    toast.error('剪贴板写入失败')
  }
}

export default function VideoCollectDetailPage() {
  const params = useParams({ strict: false }) as { id?: string }
  const id = params.id ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isDemoMode = useAccountDemoMode()

  const useDemoData = isDemoMode || isDemoTableId(id)

  const [demoRevision, setDemoRevision] = useState(0)
  const [activeStatus, setActiveStatus] = useState<VideoStatus>(VideoStatus.Pending)
  const [keyword, setKeyword] = useState('')
  const [partitionFilter, setPartitionFilter] = useState('all')
  const [sortOption, setSortOption] = useState<VideoCollectSortOption>('submitted-desc')
  const [viewMode, setViewMode] = useState<VideoCollectViewMode>(readSavedViewMode)
  const [selectedBvids, setSelectedBvids] = useState<string[]>([])

  const [videoOperation, setVideoOperation] = useState<string>()
  const [isBatchUpdating, setIsBatchUpdating] = useState(false)
  const [isBiliImporting, setIsBiliImporting] = useState(false)
  const [isUpdatingTable, setIsUpdatingTable] = useState(false)

  const [shareOpen, setShareOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [biliImportOpen, setBiliImportOpen] = useState(false)

  const [previewState, setPreviewState] = useState<{
    open: boolean
    bvid: string
    title: string
    page: number
  }>({ open: false, bvid: '', title: '', page: 1 })

  const [rejectState, setRejectState] = useState<{
    open: boolean
    targets: VideoCollectInfo[]
    title: string
  }>({ open: false, targets: [], title: '' })

  const detailQuery = useQuery({
    queryKey: ['video-collect', 'detail', id],
    queryFn: () =>
      studioGet<ResponseVideoCollectDetail>('/api/video-collect/get', {
        params: { id } satisfies GetApiVideoCollectGetParams,
      }),
    enabled: !useDemoData && Boolean(id),
    staleTime: 15_000,
    retry: false,
  })

  const videoDetail = useMemo(
    () => (useDemoData ? (void demoRevision, getDemoDetail(id)) : (detailQuery.data ?? null)),
    [useDemoData, demoRevision, id, detailQuery.data],
  )
  const isLoading = !useDemoData && detailQuery.isPending
  const table = videoDetail?.table
  const videos = useMemo(() => videoDetail?.videos ?? [], [videoDetail])
  const shareUrl = table ? `${getStudioOrigin()}/video-collect/${table.shortId}` : ''

  const pendingVideos = useMemo(
    () => videos.filter((v) => v.info.status === VideoStatus.Pending),
    [videos],
  )
  const acceptedVideos = useMemo(
    () => videos.filter((v) => v.info.status === VideoStatus.Accepted),
    [videos],
  )
  const rejectedVideos = useMemo(
    () => videos.filter((v) => v.info.status === VideoStatus.Rejected),
    [videos],
  )
  const acceptedDuration = useMemo(
    () => acceptedVideos.reduce((sum, item) => sum + item.video.length, 0),
    [acceptedVideos],
  )

  const availablePartitions = useMemo(() => {
    const set = new Set<string>()
    for (const item of videos) {
      if (item.video.partitionName) set.add(item.video.partitionName)
    }
    return [...set].toSorted((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [videos])

  const visibleVideos = useMemo(() => {
    const search = keyword.trim().toLowerCase()
    const filtered = videos.filter((item) => {
      if (item.info.status !== activeStatus) return false
      if (partitionFilter !== 'all' && item.video.partitionName !== partitionFilter) return false
      if (!search) return true
      const senders = item.info.senders
        .map((s) => `${s.sender ?? ''} ${s.senderId ?? ''} ${s.description ?? ''}`)
        .join(' ')
      return `${item.info.bvid ?? ''} ${item.video.title} ${item.video.ownerName} ${item.video.partitionName ?? ''} ${senders}`
        .toLowerCase()
        .includes(search)
    })

    return filtered.toSorted((a, b) => {
      if (sortOption === 'senders-desc') return b.info.senders.length - a.info.senders.length
      if (sortOption === 'duration-desc') return b.video.length - a.video.length
      if (sortOption === 'duration-asc') return a.video.length - b.video.length
      if (sortOption === 'title') return a.video.title.localeCompare(b.video.title, 'zh-CN')
      return getLatestSubmitTime(b.info) - getLatestSubmitTime(a.info)
    })
  }, [videos, activeStatus, partitionFilter, keyword, sortOption])

  const editInitialValue = useMemo<RequestVideoTable | undefined>(() => {
    if (!table) return undefined
    return {
      id: table.id,
      name: table.name,
      description: table.description,
      startAt: table.startAt,
      endAt: table.endAt,
      maxVideoCount: table.maxVideoCount,
      minVideoDuration: table.minVideoDuration,
      maxVideoDuration: table.maxVideoDuration,
      allowedPartitions: [...(table.allowedPartitions ?? [])],
      allowUnregisteredUser: table.allowUnregisteredUser,
      maxVideoPerUser: table.maxVideoPerUser,
      requireDescription: table.requireDescription,
      duplicatePolicy: table.duplicatePolicy,
    }
  }, [table])

  const visibleBvids = useMemo(
    () => visibleVideos.map((v) => v.info.bvid ?? '').filter(Boolean),
    [visibleVideos],
  )
  const selectedInVisibleCount = useMemo(
    () => visibleBvids.filter((b) => selectedBvids.includes(b)).length,
    [visibleBvids, selectedBvids],
  )
  const isAllSelected = visibleBvids.length > 0 && selectedInVisibleCount === visibleBvids.length
  const isIndeterminate = selectedInVisibleCount > 0 && selectedInVisibleCount < visibleBvids.length

  const refreshDetail = async () => {
    if (useDemoData) {
      setDemoRevision((v) => v + 1)
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['video-collect', 'detail', id] })
  }

  const handleSetViewMode = (mode: VideoCollectViewMode) => {
    setViewMode(mode)
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VIEW_MODE_KEY, mode)
    }
  }

  const handleSetStatus = async (status: VideoStatus, video: VideoCollectInfo, reason?: string) => {
    const bvid = video.bvid ?? ''
    if (!bvid || !table) return
    setVideoOperation(bvid)
    try {
      if (useDemoData) {
        demoSetVideoStatus(table.id, [bvid], status, reason)
        setDemoRevision((v) => v + 1)
      } else {
        await studioPost('/api/video-collect/set-status', undefined, {
          params: {
            id: table.id,
            bvid,
            status,
            reason: reason || undefined,
          } satisfies PostApiVideoCollectSetStatusParams,
        })
        queryClient.setQueryData<ResponseVideoCollectDetail>(
          ['video-collect', 'detail', id],
          (prev) => {
            if (!prev) return prev
            const occupiedBefore = video.status !== VideoStatus.Rejected
            const occupiedAfter = status !== VideoStatus.Rejected
            return {
              table: {
                ...prev.table,
                videoCount:
                  prev.table.videoCount + (Number(occupiedAfter) - Number(occupiedBefore)),
              },
              videos: prev.videos.map((v) =>
                v.info.bvid === bvid
                  ? {
                      ...v,
                      info: {
                        ...v.info,
                        status,
                        rejectReason: status === VideoStatus.Rejected ? reason || null : null,
                      },
                    }
                  : v,
              ),
            }
          },
        )
      }
      setSelectedBvids((prev) => prev.filter((item) => item !== bvid))
      toast.success('审核状态已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '审核操作失败')
    } finally {
      setVideoOperation(undefined)
    }
  }

  const executeBatchSetStatus = async (
    status: VideoStatus,
    targets: VideoCollectInfo[],
    rejectReason?: string,
  ) => {
    if (!table) return
    const bvids = targets.map((v) => v.bvid).filter((b): b is string => Boolean(b))
    if (bvids.length === 0) return
    setIsBatchUpdating(true)
    try {
      const res = useDemoData
        ? demoSetVideoStatus(table.id, bvids, status, rejectReason)
        : await studioPost<ResponseBatchSetStatus>('/api/video-collect/batch-set-status', {
            id: table.id,
            bvids,
            status,
            rejectReason: rejectReason || undefined,
          } satisfies RequestBatchSetStatus)
      setSelectedBvids([])
      if (res.failed.length === 0) {
        toast.success(`已批量更新 ${res.updated} 条`)
      } else {
        toast.warning(`已更新 ${res.updated} 条，${res.failed.length} 条失败（可能超出征集上限）`)
      }
      await refreshDetail()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量更新失败')
    } finally {
      setIsBatchUpdating(false)
    }
  }

  const handleBatchAction = (status: VideoStatus) => {
    const targets = visibleVideos
      .filter((item) => selectedBvids.includes(item.info.bvid ?? ''))
      .map((item) => item.info)
    if (targets.length === 0) {
      toast.warning('请先选择视频')
      return
    }
    if (status === VideoStatus.Rejected) {
      setRejectState({ open: true, targets, title: '' })
      return
    }
    void executeBatchSetStatus(status, targets)
  }

  const handleConfirmReject = async (reason: string) => {
    const targets = rejectState.targets
    if (targets.length === 0) return
    const first = targets[0]
    if (targets.length === 1 && first) {
      await handleSetStatus(VideoStatus.Rejected, first, reason)
    } else {
      await executeBatchSetStatus(VideoStatus.Rejected, targets, reason)
    }
    setRejectState({ open: false, targets: [], title: '' })
  }

  const handleRemoveVideo = async (video: VideoCollectInfo) => {
    const bvid = video.bvid ?? ''
    if (!bvid || !table) return
    setVideoOperation(bvid)
    try {
      if (useDemoData) {
        demoRemoveVideo(table.id, bvid)
        setDemoRevision((v) => v + 1)
      } else {
        await studioPost('/api/video-collect/remove-video', undefined, {
          params: { id: table.id, bvid } satisfies PostApiVideoCollectRemoveVideoParams,
        })
        await refreshDetail()
      }
      setSelectedBvids((prev) => prev.filter((item) => item !== bvid))
      toast.success('投稿已删除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除投稿失败')
    } finally {
      setVideoOperation(undefined)
    }
  }

  const handleRemoveSender = async (video: VideoCollectInfo, senderIndex: number) => {
    const bvid = video.bvid ?? ''
    if (!bvid || !table) return
    setVideoOperation(bvid)
    try {
      if (useDemoData) {
        demoRemoveSender(table.id, bvid, senderIndex)
        setDemoRevision((v) => v + 1)
      } else {
        await studioPost('/api/video-collect/remove-sender', {
          id: table.id,
          bvid,
          senderIndex,
        } satisfies RequestRemoveSender)
        await refreshDetail()
      }
      toast.success('推荐记录已移除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除推荐记录失败')
    } finally {
      setVideoOperation(undefined)
    }
  }

  const handleBiliCollectionImport = async (items: BiliCollectionVideoItem[]) => {
    if (!table || items.length === 0) return
    setIsBiliImporting(true)
    try {
      const bvids = items.map((i) => i.bvid)
      const res = useDemoData
        ? demoBatchImport(table.id, bvids)
        : await studioPost<ResponseBatchImportVideos>('/api/video-collect/batch-import', {
            tableId: table.id,
            bvids,
          } satisfies RequestBatchImportVideos)
      const parts = [`新增 ${res.imported} 个`]
      if (res.skipped > 0) parts.push(`跳过重复 ${res.skipped} 个`)
      if (res.failed.length > 0) parts.push(`失败 ${res.failed.length} 个`)
      toast.success(`导入完成：${parts.join('，')}`)
      await refreshDetail()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量导入失败')
    } finally {
      setIsBiliImporting(false)
    }
  }

  const handleUpdateTable = async (model: RequestVideoTable) => {
    if (!table) return
    setIsUpdatingTable(true)
    try {
      const payload = { ...model, id: table.id }
      if (useDemoData) {
        demoUpdateTable(payload)
        setDemoRevision((v) => v + 1)
      } else {
        const updated = await studioPost<ResponseVideoCollectModel>(
          '/api/video-collect/update',
          payload satisfies RequestVideoTable,
        )
        queryClient.setQueryData<ResponseVideoCollectDetail>(
          ['video-collect', 'detail', id],
          (prev) => (prev ? { ...prev, table: updated } : prev),
        )
      }
      setEditOpen(false)
      toast.success('征集信息已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    } finally {
      setIsUpdatingTable(false)
    }
  }

  const handleToggleCollection = async () => {
    if (!table) return
    const finish = !table.isFinish
    try {
      if (useDemoData) {
        demoFinishTable(table.id, finish)
        setDemoRevision((v) => v + 1)
      } else {
        await studioPost('/api/video-collect/finish', undefined, {
          params: { id: table.id, finish } satisfies PostApiVideoCollectFinishParams,
        })
        queryClient.setQueryData<ResponseVideoCollectDetail>(
          ['video-collect', 'detail', id],
          (prev) => (prev ? { ...prev, table: { ...prev.table, isFinish: finish } } : prev),
        )
      }
      toast.success(finish ? '征集已结束' : '征集已重新开启')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '状态更新失败')
    }
  }

  const handleDeleteTable = async () => {
    if (!table) return
    const ok = await confirm({
      title: '删除视频征集',
      description: `确定删除“${table.name}”吗？此操作无法撤销。`,
      confirmText: '确定删除',
      destructive: true,
    })
    if (!ok) return
    try {
      if (useDemoData) {
        demoDeleteTable(table.id)
      } else {
        await studioPost('/api/video-collect/delete', undefined, {
          params: { id: table.id } satisfies PostApiVideoCollectDeleteParams,
        })
      }
      toast.success('征集已删除')
      void navigate({ to: '/manage/video-collect' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleExportCsv = () => {
    if (!table || acceptedVideos.length === 0) return
    const rows = acceptedVideos.map(({ info, video }) => ({
      BV号: info.bvid ?? '',
      分P: info.page && info.page > 1 ? `P${info.page}` : 'P1',
      标题: video.title,
      分区: video.partitionName || '',
      UP主: video.ownerName,
      时长秒: video.length,
      是否已看: info.watched ? '已看' : '未看',
      推荐人数: info.senders.length,
      推荐人: info.senders.map((s) => s.sender || '匿名用户').join('、'),
      推荐理由: info.senders
        .map((s) => s.description)
        .filter(Boolean)
        .join(' | '),
    }))
    downloadCsvFile(`${table.name}-通过结果-${Date.now()}.csv`, rows)
    toast.success(`已导出 ${rows.length} 条通过结果`)
  }

  if (isLoading && !videoDetail) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    )
  }

  if (!videoDetail || !table) {
    return (
      <SurfaceCard
        padding="lg"
        className="py-12"
      >
        <Empty
          title="无法加载视频征集"
          description="征集不存在，或无访问权限。"
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => void navigate({ to: '/manage/video-collect' })}
            >
              返回征集列表
            </Button>
          }
        />
      </SurfaceCard>
    )
  }

  return (
    <div className="space-y-4">
      <VideoCollectDetailHeader
        table={table}
        acceptedCount={acceptedVideos.length}
        acceptedDuration={acceptedDuration}
        isBiliImporting={isBiliImporting}
        onBack={() => void navigate({ to: '/manage/video-collect' })}
        onOpenImport={() => setBiliImportOpen(true)}
        onOpenShare={() => setShareOpen(true)}
        onOpenStage={() =>
          void navigate({
            to: '/video-collect/list/$id',
            params: { id: table.id },
          })
        }
        onOpenEdit={() => setEditOpen(true)}
        onToggleFinish={() => void handleToggleCollection()}
        onCopyBvids={() =>
          void copyTextToClipboard(
            acceptedVideos.map((item) => item.info.bvid ?? '').join('\n'),
            `已复制 ${acceptedVideos.length} 个通过的 BV 号`,
          )
        }
        onCopyLinks={() =>
          void copyTextToClipboard(
            acceptedVideos
              .map((item) => buildBiliVideoUrl(item.info.bvid, item.info.page))
              .join('\n'),
            `已复制 ${acceptedVideos.length} 个通过的视频链接`,
          )
        }
        onExportCsv={handleExportCsv}
        onDelete={() => void handleDeleteTable()}
      />

      <div className="space-y-3">
        <VideoCollectModerationToolbar
          activeStatus={activeStatus}
          pendingCount={pendingVideos.length}
          acceptedCount={acceptedVideos.length}
          rejectedCount={rejectedVideos.length}
          keyword={keyword}
          partitionFilter={partitionFilter}
          availablePartitions={availablePartitions}
          sortOption={sortOption}
          viewMode={viewMode}
          isFetching={detailQuery.isFetching}
          onStatusChange={(next) => {
            setActiveStatus(next)
            setSelectedBvids([])
          }}
          onKeywordChange={(val) => {
            setKeyword(val)
            setSelectedBvids([])
          }}
          onPartitionChange={(val) => {
            setPartitionFilter(val)
            setSelectedBvids([])
          }}
          onSortChange={setSortOption}
          onViewModeChange={handleSetViewMode}
          onRefresh={() => void refreshDetail()}
        />

        {selectedBvids.length > 0 ? (
          <div className="p-2.5 rounded-lg border border-brand/40 bg-brand-soft/30 flex-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">
                已选中 {selectedBvids.length} 项
              </span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="text-muted-foreground"
                onClick={() => setSelectedBvids([])}
              >
                取消勾选
              </Button>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              {activeStatus !== VideoStatus.Accepted ? (
                <Button
                  type="button"
                  size="xs"
                  variant="brand"
                  disabled={isBatchUpdating}
                  onClick={() => handleBatchAction(VideoStatus.Accepted)}
                >
                  <Check className="size-3.5" />
                  批量通过 ({selectedBvids.length})
                </Button>
              ) : null}

              {activeStatus !== VideoStatus.Rejected ? (
                <Button
                  type="button"
                  size="xs"
                  variant="destructive"
                  disabled={isBatchUpdating}
                  onClick={() => handleBatchAction(VideoStatus.Rejected)}
                >
                  <X className="size-3.5" />
                  批量拒绝 ({selectedBvids.length})
                </Button>
              ) : null}

              {activeStatus !== VideoStatus.Pending ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={isBatchUpdating}
                  onClick={() => handleBatchAction(VideoStatus.Pending)}
                >
                  批量退回待审
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {visibleVideos.length > 0 ? (
          <div className="flex-between text-xs text-muted-foreground px-1">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={isAllSelected}
                indeterminate={isIndeterminate}
                onCheckedChange={(checked) => {
                  setSelectedBvids(checked ? visibleBvids : [])
                }}
              />
              <span>全选当前 (共 {visibleVideos.length} 条)</span>
            </div>
            <span className="text-[11px] hidden sm:inline">点击封面可就地预览播放</span>
          </div>
        ) : null}

        {visibleVideos.length === 0 ? (
          <SurfaceCard
            padding="lg"
            className="py-10"
          >
            <Empty
              title={
                keyword || partitionFilter !== 'all'
                  ? '未搜索到符合条件的视频'
                  : '当前状态下暂无投稿视频'
              }
            />
          </SurfaceCard>
        ) : viewMode === 'list' ? (
          <div className="space-y-2">
            {visibleVideos.map((item) => {
              const bvid = item.info.bvid ?? ''
              return (
                <VideoItemCard
                  key={bvid}
                  videoInfo={item.info}
                  videoData={item.video}
                  loading={videoOperation === bvid || isBatchUpdating}
                  viewMode="list"
                  selected={selectedBvids.includes(bvid)}
                  onUpdateStatus={(status, v) => void handleSetStatus(status, v)}
                  onReject={(v, title) => setRejectState({ open: true, targets: [v], title })}
                  onRemoveVideo={handleRemoveVideo}
                  onRemoveSender={handleRemoveSender}
                  onToggleSelect={(targetBvid) =>
                    setSelectedBvids((prev) =>
                      prev.includes(targetBvid)
                        ? prev.filter((itemBvid) => itemBvid !== targetBvid)
                        : [...prev, targetBvid],
                    )
                  }
                  onPreview={(pBvid, pTitle, pPage) =>
                    setPreviewState({ open: true, bvid: pBvid, title: pTitle, page: pPage })
                  }
                />
              )
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleVideos.map((item) => {
              const bvid = item.info.bvid ?? ''
              return (
                <VideoItemCard
                  key={bvid}
                  videoInfo={item.info}
                  videoData={item.video}
                  loading={videoOperation === bvid || isBatchUpdating}
                  viewMode="grid"
                  selected={selectedBvids.includes(bvid)}
                  onUpdateStatus={(status, v) => void handleSetStatus(status, v)}
                  onReject={(v, title) => setRejectState({ open: true, targets: [v], title })}
                  onRemoveVideo={handleRemoveVideo}
                  onRemoveSender={handleRemoveSender}
                  onToggleSelect={(targetBvid) =>
                    setSelectedBvids((prev) =>
                      prev.includes(targetBvid)
                        ? prev.filter((itemBvid) => itemBvid !== targetBvid)
                        : [...prev, targetBvid],
                    )
                  }
                  onPreview={(pBvid, pTitle, pPage) =>
                    setPreviewState({ open: true, bvid: pBvid, title: pTitle, page: pPage })
                  }
                />
              )
            })}
          </div>
        )}
      </div>

      <VideoCollectShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        shareUrl={shareUrl}
        tableName={table.name}
      />

      <VideoCollectFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        title="编辑视频征集规则"
        initialValue={editInitialValue}
        loading={isUpdatingTable}
        isDemoMode={useDemoData}
        onSubmit={handleUpdateTable}
      />

      <BiliCollectionImportDialog
        open={biliImportOpen}
        onOpenChange={setBiliImportOpen}
        title="从 B 站收藏夹 / 合集批量导入征集表"
        description="支持公开收藏夹、UP 主合集链接或 BV 号，单次最多勾选 100 个视频导入当前征集表"
        maxSelect={100}
        isDemoMode={useDemoData}
        onConfirm={handleBiliCollectionImport}
      />

      <BiliVideoPreviewDialog
        open={previewState.open}
        onOpenChange={(open) => setPreviewState((prev) => ({ ...prev, open }))}
        bvid={previewState.bvid}
        title={previewState.title}
        page={previewState.page}
      />

      <VideoRejectReasonDialog
        open={rejectState.open}
        onOpenChange={(open) => setRejectState((prev) => ({ ...prev, open }))}
        count={rejectState.targets.length}
        targetTitle={rejectState.title}
        loading={Boolean(videoOperation) || isBatchUpdating}
        onConfirm={handleConfirmReject}
      />
    </div>
  )
}
