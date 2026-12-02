import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  PageHeader,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Check, CheckCheck, ExternalLink, Plus, Video, X } from 'lucide-react'
import { useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'

interface CollectCampaign {
  id: number
  title: string
  description: string
  active: boolean
  createdAt: string
}

interface VideoSubmission {
  id: number
  campaignId: number
  bvid: string
  title: string
  author: string
  note: string
  status: 'pending' | 'approved' | 'rejected' | 'watched'
  submittedAt: string
}

const INITIAL_CAMPAIGNS: CollectCampaign[] = [
  {
    id: 1,
    title: '周年庆二创与名场面切片征集',
    description: '欢迎投稿近半年直播高光切片、手书或翻唱混剪，直播间统一鉴赏。',
    active: true,
    createdAt: '2026-11-20',
  },
  {
    id: 2,
    title: '冬季歌回伴奏与翻唱推荐',
    description: '推荐适合冬季歌回演唱的歌曲视频链接。',
    active: false,
    createdAt: '2026-10-12',
  },
]

const INITIAL_SUBMISSIONS: VideoSubmission[] = [
  {
    id: 101,
    campaignId: 1,
    bvid: 'BV1xx411c7mD',
    title: '【高光切片】五分钟合集：高音挑战名场面',
    author: '星尘剪辑组',
    note: '已做好时间轴与字幕',
    status: 'approved',
    submittedAt: '今天 16:30',
  },
  {
    id: 102,
    campaignId: 1,
    bvid: 'BV1yy411c9kA',
    title: '【手书】周年纪念群像短片',
    author: '画画的白雾',
    note: '画了两周，请查收',
    status: 'pending',
    submittedAt: '今天 18:45',
  },
  {
    id: 103,
    campaignId: 1,
    bvid: 'BV1zz411c2pQ',
    title: '【鬼畜】开播迟到五秒钟',
    author: '晚风',
    note: '纯属娱乐',
    status: 'watched',
    submittedAt: '昨天 22:10',
  },
]

export default function VideoCollectManagePage() {
  const { account } = useAccount()
  const [campaigns, setCampaigns] = useState<CollectCampaign[]>(INITIAL_CAMPAIGNS)
  const [selectedCampaignId, setSelectedCampaignId] = useState<number>(1)
  const [submissions, setSubmissions] = useState<VideoSubmission[]>(INITIAL_SUBMISSIONS)
  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')

  const activeCampaign = campaigns.find((c) => c.id === selectedCampaignId) ?? campaigns[0]
  const campaignSubmissions = submissions.filter((s) => s.campaignId === (activeCampaign?.id ?? -1))
  const publicUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/video-collect`

  const handleCreateCampaign = () => {
    const title = newTitle.trim()
    if (!title) {
      toast.warning('请填写征集活动标题')
      return
    }
    const created: CollectCampaign = {
      id: Date.now(),
      title,
      description: newDesc.trim() || '欢迎观众提交 B 站视频 BV 号参与征集。',
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    }
    setCampaigns((prev) => [created, ...prev])
    setSelectedCampaignId(created.id)
    setNewTitle('')
    setNewDesc('')
    setCreateOpen(false)
    toast.success('视频征集活动已创建')
  }

  const updateSubmissionStatus = (id: number, status: VideoSubmission['status']) => {
    setSubmissions((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)))
    const labels: Record<VideoSubmission['status'], string> = {
      pending: '已重置为待审核',
      approved: '已审核通过',
      rejected: '已拒绝该投稿',
      watched: '已标记为已观看',
    }
    toast.success(labels[status])
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="视频征集活动管理"
        description="发起主题投稿活动，审核观众提交的 B 站视频并记录直播间观看进度。"
        actions={
          <>
            <CopyButton
              text={publicUrl}
              label="复制公开投稿链接"
              toastMessage="投稿页面链接已复制"
            />
            <Button
              variant="brand"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" />
              新建征集活动
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="征集活动数"
          value={campaigns.length}
          icon={<Video className="size-3.5" />}
        />
        <StatMetric
          label="待审核投稿"
          value={campaignSubmissions.filter((s) => s.status === 'pending').length}
        />
        <StatMetric
          label="已通过待看"
          value={campaignSubmissions.filter((s) => s.status === 'approved').length}
        />
        <StatMetric
          label="已观看归档"
          value={campaignSubmissions.filter((s) => s.status === 'watched').length}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4">
        <SurfaceCard
          padding="sm"
          className="space-y-2"
        >
          <div className="px-2 py-1 text-xs font-semibold text-foreground">活动列表</div>
          {campaigns.map((camp) => {
            const selected = camp.id === activeCampaign?.id
            return (
              <SurfaceCard
                key={camp.id}
                variant={selected ? 'default' : 'muted'}
                padding="sm"
                interactive
                className={selected ? 'border-[var(--brand)]' : ''}
              >
                <div className="space-y-1.5">
                  <div className="flex-between gap-1">
                    <span className="text-xs font-medium text-foreground truncate">
                      {camp.title}
                    </span>
                    <StatusBadge tone={camp.active ? 'success' : 'neutral'}>
                      {camp.active ? '进行中' : '已归档'}
                    </StatusBadge>
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-2">
                    {camp.description}
                  </p>
                  <div className="flex-between pt-1">
                    <span className="text-[11px] text-muted-foreground">{camp.createdAt}</span>
                    <Button
                      variant="ghost"
                      onClick={() => setSelectedCampaignId(camp.id)}
                    >
                      查看投稿
                    </Button>
                  </div>
                </div>
              </SurfaceCard>
            )
          })}
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex-between flex-wrap gap-2 border-b border-border/60 pb-2.5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {activeCampaign?.title ?? '未选择活动'}
              </h2>
              <p className="text-[11px] text-muted-foreground">{activeCampaign?.description}</p>
            </div>
            <Badge variant="outline">共 {campaignSubmissions.length} 条投稿</Badge>
          </div>

          {campaignSubmissions.length === 0 ? (
            <Empty
              icon={<Video className="size-7" />}
              title="该活动尚无投稿"
              description="复制公开投稿链接分享给观众即可开始征集。"
            />
          ) : (
            <div className="space-y-2.5">
              {campaignSubmissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-md border border-border p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{sub.title}</span>
                      <Badge
                        variant="outline"
                        className="font-mono"
                      >
                        {sub.bvid}
                      </Badge>
                      <StatusBadge
                        tone={
                          sub.status === 'approved'
                            ? 'info'
                            : sub.status === 'watched'
                              ? 'success'
                              : sub.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                        }
                      >
                        {sub.status === 'pending'
                          ? '待审核'
                          : sub.status === 'approved'
                            ? '已通过'
                            : sub.status === 'watched'
                              ? '已观看'
                              : '已拒绝'}
                      </StatusBadge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      投稿人：{sub.author} · {sub.submittedAt}
                      {sub.note ? ` · 备注：${sub.note}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <SimpleTooltip content="前往 B 站观看视频">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="打开视频"
                        onClick={() =>
                          window.open(
                            `https://www.bilibili.com/video/${sub.bvid}`,
                            '_blank',
                            'noopener,noreferrer',
                          )
                        }
                      >
                        <ExternalLink className="size-3.5" />
                      </Button>
                    </SimpleTooltip>
                    {sub.status !== 'approved' && sub.status !== 'watched' ? (
                      <Button
                        variant="secondary"
                        onClick={() => updateSubmissionStatus(sub.id, 'approved')}
                      >
                        <Check className="size-3.5" />
                        通过
                      </Button>
                    ) : null}
                    {sub.status !== 'watched' ? (
                      <Button
                        variant="outline"
                        onClick={() => updateSubmissionStatus(sub.id, 'watched')}
                      >
                        <CheckCheck className="size-3.5" />
                        标为已看
                      </Button>
                    ) : null}
                    {sub.status !== 'rejected' ? (
                      <SimpleTooltip content="拒绝投稿">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="拒绝投稿"
                          onClick={() => updateSubmissionStatus(sub.id, 'rejected')}
                        >
                          <X className="size-3.5 text-destructive" />
                        </Button>
                      </SimpleTooltip>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新建视频征集活动</DialogTitle>
            <DialogDescription>创建后观众即可通过公开投稿页提交 B 站视频链接。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="活动标题"
              required
            >
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="例如：圣诞特别切片征集"
              />
            </FormField>
            <FormField label="活动说明">
              <Textarea
                rows={4}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="说明投稿要求、时长建议与截稿日期..."
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleCreateCampaign}
            >
              创建活动
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
