import { useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import {
  ForumUserLevels,
  type ForumSetting,
  type ForumUserInfo,
  type ResponseForumModel,
  type ResponseUserBasicInfo,
} from '@vtsuru/api/generated'
import {
  getApiForumGetForum,
  getApiForumGetManagedForums,
  postApiForumCreate,
  postApiForumManageAddAdmin,
  postApiForumManageBan,
  postApiForumManageConfirmApply,
  postApiForumManageDeleteAdmin,
  postApiForumManageDeleteMember,
  postApiForumManageUnban,
  postApiForumManageUpdateSetting,
} from '@vtsuru/api/generated/forum'
import { getApiUserBasicValue } from '@vtsuru/api/generated/user'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Spin,
  StatMetric,
  SurfaceCard,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useAccount, useAccountDemoMode } from '../../../../auth/useAccount'

const FORUM_LEVEL_OPTIONS: ReadonlyArray<{ label: string; value: string; level: ForumUserLevels }> =
  [
    { label: '1. 所有人', value: String(ForumUserLevels.Guest), level: ForumUserLevels.Guest },
    { label: '2. 已注册用户', value: String(ForumUserLevels.User), level: ForumUserLevels.User },
    {
      label: '3. 已加入的用户',
      value: String(ForumUserLevels.Member),
      level: ForumUserLevels.Member,
    },
    {
      label: '4. 加入并绑定B站的用户',
      value: String(ForumUserLevels.AuthedMember),
      level: ForumUserLevels.AuthedMember,
    },
    { label: '5. 仅管理员', value: String(ForumUserLevels.Admin), level: ForumUserLevels.Admin },
  ]

const AGREEMENT_SECTIONS = [
  {
    title: '1. 用户行为规则',
    content:
      '用户必须以适当和尊重的言语交换观点和想法。禁止在讨论区发布任何色情、恶心、仇恨、歧视、威胁或骚扰的内容。此外，禁止发布任何可能侵犯他人知识产权、隐私权或其他权利的内容。',
  },
  {
    title: '2. 内容所有权',
    content:
      '发布在讨论区中的所有内容，包括文字、图片、视频等，版权均属于原作者。用户需保证拥有发布内容的全部权利或已取得必要许可。',
  },
  {
    title: '3. 隐私政策',
    content:
      '我们维护所有注册用户的隐私，将严格遵守我们的隐私政策。严禁未经许可收集、发布或使用其他用户的个人信息。',
  },
  {
    title: '4. 违规处理',
    content:
      '如果发现用户违反本协议，我们将保留采取包括但不限于删除内容、禁言、封号等一切必要行动的权利。',
  },
  {
    title: '5. 免责声明',
    content: '本站对涉及讨论区的任何争议和纠纷不承担任何责任。',
  },
]

function createDemoForums(ownerId: number, ownerName: string): ResponseForumModel[] {
  return [
    {
      owner: {
        id: ownerId,
        name: ownerName,
        isAdmin: true,
        isBiliAuthed: true,
        faceUrl: '',
      },
      name: `${ownerName} 的粉丝根据地`,
      description: '欢迎分享直播 repo、二创作品与歌单建议，请保持友善交流。',
      topicCount: 42,
      createAt: Date.now() - 120 * 86_400_000,
      level: ForumUserLevels.Admin,
      isApplied: false,
      isAdmin: true,
      isMember: true,
      settings: {
        allowedViewerLevel: ForumUserLevels.Guest,
        allowPost: true,
        allowedPostLevel: ForumUserLevels.Member,
        requireApply: true,
        requireAuthedToJoin: true,
        sendTopicDelay: 5,
      },
      applying: [{ id: 3001, name: '新来的星辰', isAdmin: false, isBiliAuthed: true, faceUrl: '' }],
      members: [
        { id: 2001, name: '星尘旅人', isAdmin: false, isBiliAuthed: true, faceUrl: '' },
        { id: 2002, name: '白雾', isAdmin: false, isBiliAuthed: true, faceUrl: '' },
        { id: 2003, name: '林间雪', isAdmin: false, isBiliAuthed: false, faceUrl: '' },
      ],
      admins: [{ id: 2001, name: '星尘旅人', isAdmin: true, isBiliAuthed: true, faceUrl: '' }],
      blackList: [
        { id: 9001, name: '广告机器人', isAdmin: false, isBiliAuthed: false, faceUrl: '' },
      ],
    },
  ]
}

function formatDate(ts: number): string {
  if (!ts) return '-'
  const d = new Date(ts > 1e12 ? ts : ts * 1000)
  return d.toISOString().slice(0, 10)
}

function UserLookupCard({
  query,
  resolved,
  onResolved,
}: {
  query: string
  resolved: ResponseUserBasicInfo | null
  onResolved: (info: ResponseUserBasicInfo | null) => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const q = query.trim()
    if (!q) {
      onResolved(null)
      return
    }
    const timer = window.setTimeout(() => {
      if (isDemoMode) {
        const numericId = Number(q)
        onResolved({
          id: Number.isInteger(numericId) && numericId > 0 ? numericId : 2099,
          name: Number.isInteger(numericId) && numericId > 0 ? `用户_${numericId}` : q,
          isBiliAuthed: true,
        })
        return
      }
      setLoading(true)
      void getApiUserBasicValue(encodeURIComponent(q))
        .then((res) => {
          onResolved(unwrapOk(res))
        })
        .catch(() => {
          onResolved(null)
        })
        .finally(() => {
          setLoading(false)
        })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [isDemoMode, onResolved, query])

  return (
    <SurfaceCard padding="sm">
      {loading ? (
        <div className="flex-center py-3">
          <Spin label="查询用户中..." />
        </div>
      ) : !resolved?.id ? (
        <Empty description={query.trim() ? '未找到用户' : '请输入用户名或 VTsuruId 查询'} />
      ) : (
        <div className="flex items-center gap-3">
          <Avatar className="size-8">
            <AvatarImage
              src={resolved.id ? `/api/user/avatar/${resolved.id}` : undefined}
              referrerPolicy="no-referrer"
            />
            <AvatarFallback>{resolved.name?.slice(0, 2) || '用户'}</AvatarFallback>
          </Avatar>
          <Separator
            orientation="vertical"
            className="h-4"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-foreground">{resolved.name}</div>
            <div className="font-mono text-[11px] text-muted-foreground">ID: {resolved.id}</div>
          </div>
        </div>
      )}
    </SurfaceCard>
  )
}

export function ForumConsole() {
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()
  const myId = account?.id ?? 10001
  const myName = account?.name ?? 'demo'

  const [demoForums, setDemoForums] = useState<ResponseForumModel[]>(() =>
    createDemoForums(myId, myName),
  )
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(() => String(myId))

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createDescription, setCreateDescription] = useState('')
  const [readAgreement, setReadAgreement] = useState(false)
  const [agreementOpen, setAgreementOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  const [addAdminOpen, setAddAdminOpen] = useState(false)
  const [addAdminQuery, setAddAdminQuery] = useState('')
  const [resolvedAdmin, setResolvedAdmin] = useState<ResponseUserBasicInfo | null>(null)

  const [banModalOpen, setBanModalOpen] = useState(false)
  const [banQuery, setBanQuery] = useState('')
  const [resolvedBanUser, setResolvedBanUser] = useState<ResponseUserBasicInfo | null>(null)

  const forumsQuery = useQuery({
    queryKey: ['forum', 'managed', isDemoMode, myId],
    queryFn: async (): Promise<ResponseForumModel[]> => {
      if (isDemoMode) return demoForums
      const res = await getApiForumGetManagedForums()
      return unwrapOk(res) ?? []
    },
    staleTime: 30_000,
  })

  const managedForums = useMemo(
    () => (isDemoMode ? demoForums : (forumsQuery.data ?? [])),
    [demoForums, forumsQuery.data, isDemoMode],
  )

  const currentForum = useMemo(() => {
    const idNum = Number(selectedOwnerId)
    return managedForums.find((f) => f.owner.id === idNum) ?? managedForums[0] ?? null
  }, [managedForums, selectedOwnerId])

  const detailQuery = useQuery({
    queryKey: ['forum', 'detail', currentForum?.owner.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode || !currentForum) return null
      const res = await getApiForumGetForum({ owner: String(currentForum.owner.id) })
      return unwrapOk(res)
    },
    enabled: !isDemoMode && Boolean(currentForum?.owner.id),
    staleTime: 30_000,
  })

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['forum'] })
  }

  const mutateDemoForum = (
    ownerId: number,
    updater: (forum: ResponseForumModel) => ResponseForumModel,
  ) => {
    setDemoForums((prev) => prev.map((f) => (f.owner.id === ownerId ? updater(f) : f)))
  }

  const handleCreateForum = async () => {
    if (!readAgreement) {
      toast.warning('请先阅读并同意服务协议')
      return
    }
    const name = createName.trim()
    if (!name) {
      toast.warning('请输入讨论区名称')
      return
    }
    setCreating(true)
    try {
      if (isDemoMode) {
        const created: ResponseForumModel = {
          owner: { id: myId, name: myName, isAdmin: true, isBiliAuthed: true, faceUrl: '' },
          name,
          description: createDescription.trim() || null,
          topicCount: 0,
          createAt: Date.now(),
          level: ForumUserLevels.Admin,
          isApplied: false,
          isAdmin: true,
          isMember: true,
          settings: {
            allowedViewerLevel: ForumUserLevels.Guest,
            allowPost: true,
            allowedPostLevel: ForumUserLevels.Member,
            requireApply: false,
            requireAuthedToJoin: false,
            sendTopicDelay: 0,
          },
          applying: [],
          members: [],
          admins: [],
          blackList: [],
        }
        setDemoForums((prev) => [created, ...prev.filter((f) => f.owner.id !== myId)])
      } else {
        const created = unwrapOk(
          await postApiForumCreate({
            name,
            description: createDescription.trim() || undefined,
          }),
        )
        setSelectedOwnerId(String(created.owner.id))
        refreshAll()
      }
      setCreateDialogOpen(false)
      setCreateName('')
      setCreateDescription('')
      toast.success('粉丝讨论区创建成功')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建失败')
    } finally {
      setCreating(false)
    }
  }

  const handleUpdateSetting = async (patch: Partial<ForumSetting>) => {
    if (!currentForum) return
    const nextSettings: ForumSetting = { ...currentForum.settings, ...patch }
    try {
      if (isDemoMode) {
        mutateDemoForum(currentForum.owner.id, (f) => ({ ...f, settings: nextSettings }))
      } else {
        unwrapOk(await postApiForumManageUpdateSetting(nextSettings))
        refreshAll()
      }
      toast.success('讨论区设置已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '修改失败')
    }
  }

  const handleConfirmApply = async (user: ForumUserInfo) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          applying: f.applying.filter((u) => u.id !== user.id),
          members: f.members.some((u) => u.id === user.id) ? f.members : [...f.members, user],
        }))
      } else {
        unwrapOk(
          await postApiForumManageConfirmApply({ forum: currentForum.owner.id, id: user.id }),
        )
        refreshAll()
      }
      toast.success(`已通过「${user.name}」的入区申请`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleDeleteMember = async (userId: number) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          applying: f.applying.filter((u) => u.id !== userId),
          members: f.members.filter((u) => u.id !== userId),
        }))
      } else {
        unwrapOk(await postApiForumManageDeleteMember({ forum: currentForum.owner.id, id: userId }))
        refreshAll()
      }
      toast.success('已移出成员')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  const handleAddAdmin = async (user: { id: number; name?: string }) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        const nextUser: ForumUserInfo = {
          id: user.id,
          name: user.name || `用户 ${user.id}`,
          isAdmin: true,
          isBiliAuthed: true,
          faceUrl: '',
        }
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          admins: f.admins.some((a) => a.id === user.id) ? f.admins : [...f.admins, nextUser],
        }))
      } else {
        unwrapOk(await postApiForumManageAddAdmin({ forum: currentForum.owner.id, id: user.id }))
        refreshAll()
      }
      setAddAdminOpen(false)
      setAddAdminQuery('')
      setResolvedAdmin(null)
      toast.success('已设置为管理员')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '设置管理员失败')
    }
  }

  const handleRemoveAdmin = async (userId: number) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          admins: f.admins.filter((a) => a.id !== userId),
        }))
      } else {
        unwrapOk(await postApiForumManageDeleteAdmin({ forum: currentForum.owner.id, id: userId }))
        refreshAll()
      }
      toast.success('已取消管理员权限')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleBanUser = async (user: { id: number; name?: string }) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        const nextUser: ForumUserInfo = {
          id: user.id,
          name: user.name || `用户 ${user.id}`,
          isAdmin: false,
          isBiliAuthed: false,
          faceUrl: '',
        }
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          members: f.members.filter((m) => m.id !== user.id),
          blackList: f.blackList.some((b) => b.id === user.id)
            ? f.blackList
            : [...f.blackList, nextUser],
        }))
      } else {
        unwrapOk(await postApiForumManageBan({ forum: currentForum.owner.id, id: user.id }))
        refreshAll()
      }
      setBanModalOpen(false)
      setBanQuery('')
      setResolvedBanUser(null)
      toast.success('已封禁用户')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '封禁失败')
    }
  }

  const handleUnbanUser = async (userId: number) => {
    if (!currentForum) return
    try {
      if (isDemoMode) {
        mutateDemoForum(currentForum.owner.id, (f) => ({
          ...f,
          blackList: f.blackList.filter((b) => b.id !== userId),
        }))
      } else {
        unwrapOk(await postApiForumManageUnban({ forum: currentForum.owner.id, id: userId }))
        refreshAll()
      }
      toast.success('已解禁')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解禁失败')
    }
  }

  const publicForumUrl = currentForum
    ? `/@${encodeURIComponent(currentForum.owner.name || String(currentForum.owner.id))}/forum`
    : ''

  const hasOwnForum = managedForums.some((f) => f.owner.id === myId)
  const isOwner = currentForum ? currentForum.owner.id === myId : false

  return (
    <div className="space-y-4">
      <PageHeader
        title="粉丝讨论区"
        description="创建与管理讨论区成员、权限、公告并前往公开讨论区进行内容管理。"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {currentForum ? (
              <Button
                variant="outline"
                onClick={() => window.open(publicForumUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                前往讨论区管理帖文
              </Button>
            ) : null}
            {!hasOwnForum ? (
              <Button
                variant="brand"
                onClick={() => setCreateDialogOpen(true)}
              >
                <Plus className="size-3.5" />
                开通我的讨论区
              </Button>
            ) : null}
            <Button
              variant="outline"
              disabled={forumsQuery.isFetching}
              onClick={refreshAll}
            >
              <RefreshCw className={`size-3.5 ${forumsQuery.isFetching ? 'animate-spin' : ''}`} />
              刷新
            </Button>
          </div>
        }
      />

      {managedForums.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-72">
            <Select
              value={currentForum ? String(currentForum.owner.id) : ''}
              onValueChange={(v) => {
                if (v) setSelectedOwnerId(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="选择要管理的粉丝讨论区" />
              </SelectTrigger>
              <SelectContent>
                {managedForums.map((f) => (
                  <SelectItem
                    key={f.owner.id}
                    value={String(f.owner.id)}
                  >
                    {(f.owner.id === myId ? '[我的] ' : '') + f.name} ({f.owner.name})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {hasOwnForum && currentForum?.owner.id !== myId ? (
            <Button
              variant="ghost"
              onClick={() => setSelectedOwnerId(String(myId))}
            >
              切换到我的讨论区
            </Button>
          ) : null}
        </div>
      ) : null}

      {forumsQuery.isPending && !isDemoMode ? (
        <div className="flex-center py-12">
          <Spin label="加载讨论区信息..." />
        </div>
      ) : !currentForum ? (
        <SurfaceCard
          padding="lg"
          className="mx-auto max-w-xl space-y-4"
        >
          <Alert variant="destructive">
            <AlertTitle className="text-xs">尚未开通</AlertTitle>
            <AlertDescription className="text-xs">
              你尚未创建粉丝讨论区。开通后可以在此管理专属社区、设置入群门槛与指派房管。
            </AlertDescription>
          </Alert>

          <div className="space-y-3 pt-1">
            <FormField label="讨论区名称">
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="例如：XX的粉丝根据地"
                maxLength={20}
              />
            </FormField>

            <FormField label="公告 / 描述 (可选)">
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="简要介绍讨论区的主题或入区规则"
                maxLength={200}
              />
            </FormField>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                checked={readAgreement}
                onCheckedChange={(v) => setReadAgreement(Boolean(v))}
              />
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                已阅读并同意
                <Button
                  variant="link"
                  size="xs"
                  className="px-0 text-[var(--brand)]"
                  onClick={() => setAgreementOpen(true)}
                >
                  《开通粉丝讨论区服务协议》
                </Button>
              </span>
            </div>

            <Button
              variant="brand"
              className="w-full"
              disabled={creating}
              onClick={() => void handleCreateForum()}
            >
              立即创建粉丝讨论区
            </Button>
          </div>
        </SurfaceCard>
      ) : (
        <Tabs
          key={currentForum.owner.id}
          defaultValue="info"
          className="w-full space-y-4"
        >
          <TabsList>
            <TabsTrigger value="info">基本信息与设置</TabsTrigger>
            <TabsTrigger value="member">
              成员与权限
              {currentForum.applying.length > 0 ? (
                <Badge
                  variant="secondary"
                  size="xs"
                  className="ml-1 tabular-nums"
                >
                  {currentForum.applying.length}
                </Badge>
              ) : null}
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="info"
            className="mt-0 space-y-4"
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatMetric
                label="讨论区名称"
                value={currentForum.name}
                icon={<MessageSquare className="size-3.5" />}
              />
              <StatMetric
                label="创建者"
                value={currentForum.owner.name}
                icon={<Users className="size-3.5" />}
              />
              <StatMetric
                label="帖子总数"
                value={detailQuery.data?.topicCount ?? currentForum.topicCount}
              />
              <StatMetric
                label="创建时间"
                value={formatDate(currentForum.createAt)}
              />
            </div>

            {currentForum.description ? (
              <SurfaceCard
                padding="md"
                className="text-xs text-muted-foreground"
              >
                <span className="font-semibold text-foreground">公告：</span>
                {currentForum.description}
              </SurfaceCard>
            ) : null}

            <SurfaceCard
              padding="lg"
              className="space-y-3"
            >
              <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                入区与发帖策略
              </div>

              <SettingRow
                variant="line"
                title="加入需要管理员审批"
                description="开启后，用户需申请并经由管理员在「成员与权限」面板同意后方可加入"
              >
                <Switch
                  checked={currentForum.settings.requireApply}
                  onCheckedChange={(v) => void handleUpdateSetting({ requireApply: v })}
                />
              </SettingRow>

              {currentForum.settings.requireApply ? (
                <SettingRow
                  variant="line"
                  title="仅允许已绑定 Bilibili 的用户申请"
                  description="过滤纯游客账号，提升粉丝群体真实度"
                >
                  <Switch
                    checked={currentForum.settings.requireAuthedToJoin}
                    onCheckedChange={(v) => void handleUpdateSetting({ requireAuthedToJoin: v })}
                  />
                </SettingRow>
              ) : null}

              <SettingRow
                variant="line"
                title="允许发布帖子"
                description="总开关，关闭后除管理员外全区禁止发表新帖"
              >
                <Switch
                  checked={currentForum.settings.allowPost}
                  onCheckedChange={(v) => void handleUpdateSetting({ allowPost: v })}
                />
              </SettingRow>

              <SettingRow
                variant="line"
                title="发帖间隔限制（分钟）"
                description="0 表示不限制；可有效防止连续刷帖"
              >
                <NumberField
                  value={currentForum.settings.sendTopicDelay}
                  min={0}
                  max={1440}
                  className="w-28"
                  onValueChange={(v) => {
                    if (v !== null) void handleUpdateSetting({ sendTopicDelay: v })
                  }}
                />
              </SettingRow>

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <FormField label="允许谁查看讨论区">
                  <Select
                    value={String(currentForum.settings.allowedViewerLevel)}
                    onValueChange={(v) => {
                      if (v) {
                        void handleUpdateSetting({
                          allowedViewerLevel: Number(v) as ForumUserLevels,
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FORUM_LEVEL_OPTIONS.map((l) => (
                        <SelectItem
                          key={l.value}
                          value={l.value}
                        >
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="允许谁发布帖子">
                  <Select
                    value={String(currentForum.settings.allowedPostLevel)}
                    onValueChange={(v) => {
                      if (v) {
                        void handleUpdateSetting({
                          allowedPostLevel: Number(v) as ForumUserLevels,
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FORUM_LEVEL_OPTIONS.map((l) => (
                        <SelectItem
                          key={l.value}
                          value={l.value}
                        >
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
            </SurfaceCard>
          </TabsContent>

          <TabsContent
            value="member"
            className="mt-0 space-y-6"
          >
            {/* 待审批申请 */}
            <div className="space-y-2">
              <div className="flex-between">
                <h4 className="text-xs font-semibold text-foreground">
                  入区申请 ({currentForum.applying?.length || 0})
                </h4>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>B站账号状态</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentForum.applying.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-6 text-center text-muted-foreground"
                        >
                          暂无待审批的入区申请
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentForum.applying.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="font-semibold">{user.name}</TableCell>
                          <TableCell>
                            <Badge variant={user.isBiliAuthed ? 'secondary' : 'outline'}>
                              {user.isBiliAuthed ? '已绑定' : '未绑定'}
                            </Badge>
                          </TableCell>
                          <TableCell className="space-x-2 text-right">
                            <Button
                              size="xs"
                              variant="brand"
                              onClick={() => void handleConfirmApply(user)}
                            >
                              通过申请
                            </Button>
                            <Popconfirm
                              title="拒绝入区申请"
                              description={`确定移除「${user.name}」的入区申请？`}
                              destructive
                              onConfirm={() => handleDeleteMember(user.id)}
                            >
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-destructive"
                              >
                                拒绝
                              </Button>
                            </Popconfirm>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* 讨论区成员 */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-foreground">
                成员列表 ({currentForum.members?.length || 0})
              </h4>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>B站账号</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentForum.members.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-6 text-center text-muted-foreground"
                        >
                          暂无成员
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentForum.members.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="font-semibold">{user.name}</TableCell>
                          <TableCell>
                            <Badge variant={user.isBiliAuthed ? 'secondary' : 'outline'}>
                              {user.isBiliAuthed ? '已绑定' : '未绑定'}
                            </Badge>
                          </TableCell>
                          <TableCell className="space-x-1 text-right">
                            {isOwner ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-[var(--brand)]"
                                onClick={() => void handleAddAdmin(user)}
                              >
                                设为管理员
                              </Button>
                            ) : null}
                            <Popconfirm
                              title="移出成员"
                              description={`确定将「${user.name}」移出讨论区？`}
                              destructive
                              onConfirm={() => handleDeleteMember(user.id)}
                            >
                              <Button
                                size="xs"
                                variant="ghost"
                              >
                                移出
                              </Button>
                            </Popconfirm>
                            <Popconfirm
                              title="封禁用户"
                              description={`封禁后「${user.name}」将无法查看或发言`}
                              destructive
                              onConfirm={() => handleBanUser(user)}
                            >
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-destructive"
                              >
                                封禁
                              </Button>
                            </Popconfirm>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* 管理员 */}
            <div className="space-y-2">
              <div className="flex-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ShieldCheck className="size-3.5 text-[var(--brand)]" />
                  管理员 ({currentForum.admins?.length || 0})
                </h4>
                <Button
                  size="xs"
                  variant="brand"
                  disabled={!isOwner}
                  onClick={() => setAddAdminOpen(true)}
                >
                  <UserPlus className="size-3.5" />
                  添加管理员
                </Button>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>B站账号</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentForum.admins.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-6 text-center text-muted-foreground"
                        >
                          暂无管理员
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentForum.admins.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="font-semibold">{user.name}</TableCell>
                          <TableCell>
                            <Badge variant={user.isBiliAuthed ? 'secondary' : 'outline'}>
                              {user.isBiliAuthed ? '已绑定' : '未绑定'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {isOwner ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => void handleRemoveAdmin(user.id)}
                              >
                                取消管理员
                              </Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* 封禁黑名单 */}
            <div className="space-y-2">
              <div className="flex-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ShieldAlert className="size-3.5 text-destructive" />
                  封禁用户 ({currentForum.blackList?.length || 0})
                </h4>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setBanModalOpen(true)}
                >
                  封禁用户
                </Button>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>B站账号</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentForum.blackList.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-6 text-center text-muted-foreground"
                        >
                          黑名单为空
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentForum.blackList.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="font-semibold">{user.name}</TableCell>
                          <TableCell>
                            <Badge variant={user.isBiliAuthed ? 'secondary' : 'outline'}>
                              {user.isBiliAuthed ? '已绑定' : '未绑定'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="xs"
                              variant="ghost"
                              className="text-[var(--brand)]"
                              onClick={() => void handleUnbanUser(user.id)}
                            >
                              解禁
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* 开通讨论区弹窗 */}
      <Dialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>开通粉丝讨论区</DialogTitle>
            <DialogDescription className="text-xs">
              创建后可在公开主页展示，并与粉丝一起交流互动。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <FormField label="讨论区名称">
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="例如：XX的粉丝根据地"
                maxLength={20}
              />
            </FormField>
            <FormField label="公告 / 描述 (可选)">
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="简要介绍讨论区的主题或入区规则"
                maxLength={200}
              />
            </FormField>
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                checked={readAgreement}
                onCheckedChange={(v) => setReadAgreement(Boolean(v))}
              />
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                已阅读并同意
                <Button
                  variant="link"
                  size="xs"
                  className="px-0 text-[var(--brand)]"
                  onClick={() => setAgreementOpen(true)}
                >
                  《开通粉丝讨论区服务协议》
                </Button>
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCreateDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={creating}
              onClick={() => void handleCreateForum()}
            >
              立即创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 服务协议弹窗 */}
      <Dialog
        open={agreementOpen}
        onOpenChange={setAgreementOpen}
      >
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>开通粉丝讨论区服务协议</DialogTitle>
            <DialogDescription className="text-xs">请详细阅读相关条款</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <p>
              以下是您需要遵守的规则和条件，只有在您同意并接受所有条款后，您才能获准在本站开通粉丝讨论区功能。
            </p>
            {AGREEMENT_SECTIONS.map((sec) => (
              <div
                key={sec.title}
                className="space-y-1"
              >
                <div className="font-semibold text-foreground">{sec.title}</div>
                <p>{sec.content}</p>
              </div>
            ))}
            <p>
              在进行任何活动之前，确保您理解并遵守这些规则。您确定开始使用我们的随附服务，即表示您已经阅读、理解并同意接受本协议的条款和条件。
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* 添加管理员弹窗 */}
      <Dialog
        open={addAdminOpen}
        onOpenChange={setAddAdminOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>添加管理员</DialogTitle>
            <DialogDescription className="text-xs">
              输入用户名或 VTsuruId，查询并指派讨论区管理员
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <UserLookupCard
              query={addAdminQuery}
              resolved={resolvedAdmin}
              onResolved={setResolvedAdmin}
            />
            <Input
              value={addAdminQuery}
              onChange={(e) => setAddAdminQuery(e.target.value)}
              placeholder="请输入用户名或 VTsuruId"
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setAddAdminOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={!resolvedAdmin?.id}
              onClick={() => {
                if (resolvedAdmin?.id) void handleAddAdmin(resolvedAdmin)
              }}
            >
              确认添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 封禁用户弹窗 */}
      <Dialog
        open={banModalOpen}
        onOpenChange={setBanModalOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>封禁用户</DialogTitle>
            <DialogDescription className="text-xs">
              封禁后该用户将无法在讨论区查看或发言
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <UserLookupCard
              query={banQuery}
              resolved={resolvedBanUser}
              onResolved={setResolvedBanUser}
            />
            <Input
              value={banQuery}
              onChange={(e) => setBanQuery(e.target.value)}
              placeholder="请输入用户名或 VTsuruId"
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setBanModalOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={!resolvedBanUser?.id}
              onClick={() => {
                if (resolvedBanUser?.id) void handleBanUser(resolvedBanUser)
              }}
            >
              确认封禁
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
