import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getDefaultApiEndpoints, useSettingDraft, type ApiEndpointKey } from '@vtsuru/api'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  confirm,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DraftSaveBar,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  SimpleTooltip,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  Image,
  KeyRound,
  LogOut,
  Palette,
  Pencil,
  Plug,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Unplug,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { saveAccountSetting, studioPost, updateEnableFunctions } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'
import { BlacklistTab, type SiteBlacklistUser } from './dashboard/BlacklistTab'
import { QuickAccessCard } from './dashboard/QuickAccessCard'
import { SecurityTab } from './dashboard/SecurityTab'

interface SendEmailDraft {
  recieveQA: boolean
  recieveQAReply: boolean
  receiveOrder: boolean
}

interface RawSelfExtras {
  bindEmail?: string | null
  hasPassword?: boolean
  createAt?: number
  biliAuthCodeStatus?: number
  isServerFetcherOnline?: boolean
  biliRoomId?: number | null
  biliBlackList?: Record<string, string>
  blackList?: SiteBlacklistUser[]
  eventFetcherState?: {
    online?: boolean
    type?: number
    version?: string | null
    todayReceive?: number
    status?: Record<string, string>
  }
  settings?: {
    sendEmail?: Partial<SendEmailDraft>
  }
}

const FUNCTION_TOGGLES = [
  { key: 'SongList', title: '公开歌单', desc: '在公开主页展示可搜索的歌单列表' },
  { key: 'SongRequest', title: '弹幕点播', desc: '接收直播间观众弹幕点歌与队列管理' },
  { key: 'Schedule', title: '直播日程表', desc: '公开展示每周排班计划与开播预告' },
  { key: 'QuestionBox', title: '提问箱（棉花糖）', desc: '接收观众匿名或实名提问并支持投屏' },
  { key: 'Point', title: '积分与商城', desc: '签到、礼物换算积分与礼遇兑换' },
  { key: 'Queue', title: '弹幕排队', desc: '水友赛与连麦互动队列编排' },
  { key: 'CheckInRanking', title: '签到排行榜', desc: '展示频道内连续签到与积分排行' },
  { key: 'VideoCollect', title: '视频征集', desc: '征集切片与二创投稿并在线审核' },
] as const

const API_ENDPOINT_OPTIONS: Array<{ key: ApiEndpointKey; label: string }> = [
  { key: 'main', label: '主 API 节点（默认）' },
  { key: 'failover', label: '备用 API 节点（加速容灾）' },
]

const DEMO_BILI_BLACKLIST: Record<string, string> = {
  '00000000-0000-0000-0000-000002705739': '刷屏广告号示例',
}

const DEMO_SITE_BLACKLIST: SiteBlacklistUser[] = [{ id: 88210, name: '匿名骚扰账号示例' }]

function normalizeSendEmail(raw: Partial<SendEmailDraft> | null | undefined): SendEmailDraft {
  return {
    recieveQA: raw?.recieveQA ?? true,
    recieveQAReply: raw?.recieveQAReply ?? true,
    receiveOrder: raw?.receiveOrder ?? true,
  }
}

function formatCreateDate(ts?: number): string {
  if (!ts) return ''
  const ms = ts < 1e12 ? ts * 1000 : ts
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

function resolveFetcherTypeName(type?: number, version?: string | null): string {
  switch (type) {
    case 0:
      return 'OBS / 网页端'
    case 1:
      return '控制台应用'
    case 2:
      return '托管监听'
    case 3:
      return 'Tauri 客户端'
    default:
      return version || '桌面客户端'
  }
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, logout, patchLocalAccount, patchLocalSettings, refreshAccount } =
    useAccount()

  const [activeTab, setActiveTab] = useState('overview')
  const [showToken, setShowToken] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [bindBiliOpen, setBindBiliOpen] = useState(false)
  const [biliCode, setBiliCode] = useState('')
  const [isMutating, setIsMutating] = useState(false)
  const [savingFuncKey, setSavingFuncKey] = useState<string | null>(null)

  const [demoBiliBlackList, setDemoBiliBlackList] =
    useState<Record<string, string>>(DEMO_BILI_BLACKLIST)
  const [demoSiteBlackList, setDemoSiteBlackList] =
    useState<SiteBlacklistUser[]>(DEMO_SITE_BLACKLIST)
  const [demoSendEmail, setDemoSendEmail] = useState<SendEmailDraft>({
    recieveQA: true,
    recieveQAReply: true,
    receiveOrder: true,
  })
  const [demoAuthCodeStatus, setDemoAuthCodeStatus] = useState<number>(1)

  const endpoints = getDefaultApiEndpoints()
  const [apiKey, setApiKey] = useState<ApiEndpointKey>(() => endpoints.activeKey)

  const selfExtrasQuery = useQuery({
    queryKey: ['account', 'self-extras', account?.id],
    queryFn: () => studioPost<RawSelfExtras>('/api/account/self'),
    enabled: !isDemoMode && Boolean(account?.id),
    staleTime: 30_000,
    retry: false,
  })

  const extras = selfExtrasQuery.data
  const biliAuthCodeStatus = isDemoMode
    ? account?.isBiliVerified
      ? demoAuthCodeStatus
      : 0
    : (extras?.biliAuthCodeStatus ?? (account?.isBiliVerified ? 1 : 0))

  const biliBlackList = isDemoMode ? demoBiliBlackList : (extras?.biliBlackList ?? {})
  const siteBlackList = isDemoMode ? demoSiteBlackList : (extras?.blackList ?? [])
  const resolvedEmail = isDemoMode
    ? (account?.email ?? '')
    : (extras?.bindEmail ?? account?.email ?? '')
  const hasPassword = isDemoMode ? true : (extras?.hasPassword ?? true)
  const createdAtText = formatCreateDate(isDemoMode ? 1728000000000 : extras?.createAt)
  const resolvedRoomId = extras?.biliRoomId ?? account?.roomId ?? 0

  const extrasSendEmail = extras?.settings?.sendEmail
  const accountSendEmail = account?.settings.sendEmail
  const sendEmailSource = useMemo<SendEmailDraft>(
    () =>
      isDemoMode
        ? demoSendEmail
        : normalizeSendEmail({
            recieveQA: extrasSendEmail?.recieveQA ?? accountSendEmail?.receiveQuestion ?? true,
            recieveQAReply: extrasSendEmail?.recieveQAReply ?? true,
            receiveOrder: extrasSendEmail?.receiveOrder ?? accountSendEmail?.receiveOrder ?? true,
          }),
    [isDemoMode, demoSendEmail, extrasSendEmail, accountSendEmail],
  )

  const emailDraft = useSettingDraft({
    source: sendEmailSource,
    normalize: normalizeSendEmail,
    onSave: async (normalized) => {
      await saveAccountSetting('SendEmail', normalized, isDemoMode)
      if (isDemoMode) {
        setDemoSendEmail(normalized)
      } else {
        queryClient.setQueryData<RawSelfExtras | undefined>(
          ['account', 'self-extras', account?.id],
          (prev) =>
            prev
              ? {
                  ...prev,
                  settings: { ...prev.settings, sendEmail: normalized },
                }
              : prev,
        )
      }
      patchLocalSettings('sendEmail', {
        receiveQuestion: normalized.recieveQA,
        receiveOrder: normalized.receiveOrder,
      })
      toast.success('邮件通知设置已保存')
      return true
    },
  })

  const enabledFunctions = account?.settings.enableFunctions ?? []
  const publicUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}`

  const fetcherState = isDemoMode
    ? {
        online: Boolean(account?.isBiliVerified),
        type: 3,
        version: 'v2.4.0',
        todayReceive: 1284,
        status: {} as Record<string, string>,
      }
    : extras?.eventFetcherState

  const fetcherStatus: 'not-bound' | 'online' | 'warning' | 'offline' = !account?.isBiliVerified
    ? 'not-bound'
    : fetcherState?.online
      ? !fetcherState.status || Object.keys(fetcherState.status).length === 0
        ? 'online'
        : 'warning'
      : 'offline'

  const handleRename = async () => {
    const trimmed = newName.trim()
    if (!trimmed) {
      toast.warning('用户名不能为空')
      return
    }
    setIsMutating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/change-name', undefined, { params: { name: trimmed } })
        await refreshAccount()
      } else {
        patchLocalAccount({ name: trimmed })
      }
      setRenameOpen(false)
      setNewName('')
      toast.success('用户名已修改')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '修改用户名失败')
    } finally {
      setIsMutating(false)
    }
  }

  const handleSubmitBiliCode = async () => {
    const code = biliCode.trim()
    if (!code) {
      toast.warning('请输入 B 站主播身份码')
      return
    }
    const isUpdate = Boolean(account?.isBiliVerified)
    setIsMutating(true)
    try {
      if (!isDemoMode) {
        const endpoint = isUpdate ? '/api/account/change-bili' : '/api/account/bind-bili'
        await studioPost(endpoint, undefined, { params: { code } })
        await refreshAccount()
        await queryClient.invalidateQueries({ queryKey: ['account', 'self-extras'] })
      } else {
        patchLocalAccount({ isBiliVerified: true, biliId: 2233001, roomId: 223344 })
        setDemoAuthCodeStatus(1)
      }
      setBindBiliOpen(false)
      setBiliCode('')
      toast.success(isUpdate ? 'B 站身份码已更新' : 'B 站主播账号已绑定')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '身份码验证失败，请核对后重试')
    } finally {
      setIsMutating(false)
    }
  }

  const handleResetBili = async () => {
    const ok = await confirm({
      title: '解除 B 站主播认证？',
      description: '解除后直播间弹幕监听与实时互动关联将立即中断，可随时重新绑定身份码恢复。',
      confirmText: '确认解除',
      destructive: true,
    })
    if (!ok) return
    setIsMutating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/reset-bili')
        await refreshAccount()
        await queryClient.invalidateQueries({ queryKey: ['account', 'self-extras'] })
      } else {
        patchLocalAccount({ isBiliVerified: false, biliId: 0, roomId: 0 })
        setDemoAuthCodeStatus(0)
      }
      toast.success('已解除 B 站主播认证')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解除认证失败')
    } finally {
      setIsMutating(false)
    }
  }

  const handleResetToken = async () => {
    const ok = await confirm({
      title: '重新生成 API Token？',
      description:
        '重置后已配置的桌面客户端 EventFetcher 与 OBS 浏览器源链接将立即失效，需替换为新 Token。',
      confirmText: '确认重置',
      destructive: true,
    })
    if (!ok) return
    setIsMutating(true)
    try {
      const nextToken = isDemoMode
        ? `demo-token-${Math.random().toString(36).slice(2, 12)}`
        : await studioPost<string>('/api/account/reset-token')
      const resolved =
        typeof nextToken === 'string'
          ? nextToken
          : ((nextToken as { token?: string } | null)?.token ?? '')
      if (resolved) {
        patchLocalAccount({ token: resolved })
      }
      toast.success('API Token 已重新生成')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置 Token 失败')
    } finally {
      setIsMutating(false)
    }
  }

  const handleApiEndpointChange = (value: string) => {
    const nextKey: ApiEndpointKey = value === 'failover' ? 'failover' : 'main'
    setApiKey(nextKey)
    endpoints.selectEndpoint(nextKey, true)
    toast.success(`已切换至${nextKey === 'failover' ? '备用 API 节点' : '主 API 节点'}`)
    if (!isDemoMode && typeof window !== 'undefined') {
      window.setTimeout(() => window.location.reload(), 300)
    }
  }

  const handleToggleFunction = async (key: string, checked: boolean) => {
    const next = checked
      ? Array.from(new Set([...enabledFunctions, key]))
      : enabledFunctions.filter((item) => item !== key)
    setSavingFuncKey(key)
    try {
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(checked ? '功能模块已启用' : '功能模块已关闭')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新开关失败')
    } finally {
      setSavingFuncKey(null)
    }
  }

  const handleLogoutClick = async () => {
    const ok = await confirm({
      title: '确定退出登录？',
      description: '退出后需重新验证身份才能访问管理后台。',
      confirmText: '确认退出',
      destructive: true,
    })
    if (ok) logout()
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3.5">
      {biliAuthCodeStatus === 3 ? (
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/10"
        >
          <div className="flex-between flex-wrap gap-3">
            <div className="space-y-0.5">
              <AlertTitle className="flex items-center gap-1.5">
                <ShieldAlert className="size-4" />
                B 站主播身份码已失效
              </AlertTitle>
              <AlertDescription>
                当前身份码已过期或被重置，直播间弹幕点播、排队与数据记录将暂停，请尽快更新。
              </AlertDescription>
            </div>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => setBindBiliOpen(true)}
            >
              立即更新身份码
            </Button>
          </div>
        </Alert>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(String(val))}
      >
        <div className="flex-between flex-wrap gap-2">
          <TabsList>
            <TabsTrigger value="overview">总览与账号</TabsTrigger>
            <TabsTrigger value="features">功能与通知</TabsTrigger>
            <TabsTrigger value="blacklist">
              互动黑名单
              {Object.keys(biliBlackList).length + siteBlackList.length > 0 ? (
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  {Object.keys(biliBlackList).length + siteBlackList.length}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="security">账号安全</TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-1.5">
            <StatusBadge tone={account?.isBiliVerified ? 'success' : 'warning'}>
              {account?.isBiliVerified
                ? `B 站已绑定 · 房间 ${resolvedRoomId || '-'}`
                : '未绑定 B 站身份码'}
            </StatusBadge>
          </div>
        </div>

        <TabsContent
          value="overview"
          className="space-y-3 pt-1"
        >
          <QuickAccessCard
            isBiliVerified={Boolean(account?.isBiliVerified)}
            onRequireBiliAuth={() => setBindBiliOpen(true)}
          />

          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
                      {account?.name || '未登录'}
                    </h1>
                    <code className="px-1.5 py-0.5 rounded bg-muted text-[11px] text-muted-foreground font-mono">
                      #{account?.id ?? 0}
                    </code>
                    {isDemoMode ? <Badge variant="brand">演示模式</Badge> : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                    {createdAtText ? <span>注册于 {createdAtText}</span> : null}
                    {resolvedEmail ? <span>· {resolvedEmail}</span> : null}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void navigate({ to: '/manage/user-page-builder' })}
                  >
                    <Image />
                    更换背景
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void navigate({ to: '/manage/user-page-builder' })}
                  >
                    <Palette />
                    主页装修
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
                  >
                    <ExternalLink />
                    查看主页
                  </Button>
                  <CopyButton
                    text={publicUrl}
                    size="xs"
                    label="复制主页"
                    toastMessage="公开主页链接已复制"
                  />
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setNewName(account?.name ?? '')
                      setRenameOpen(true)
                    }}
                  >
                    <Pencil />
                    修改用户名
                  </Button>
                  <Button
                    size="xs"
                    variant="destructive"
                    onClick={() => void handleLogoutClick()}
                  >
                    <LogOut />
                    登出
                  </Button>
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded-lg border border-border bg-card p-3.5 space-y-2.5">
                  <div className="flex-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ShieldCheck className="size-3.5 text-brand" />
                      <span>主播 Bilibili 账户</span>
                    </div>
                    {account?.isBiliVerified ? (
                      <Badge
                        variant={
                          biliAuthCodeStatus === 1
                            ? 'success'
                            : biliAuthCodeStatus === 3
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {biliAuthCodeStatus === 1
                          ? '身份码有效'
                          : biliAuthCodeStatus === 3
                            ? '身份码需更新'
                            : '身份码待绑定'}
                      </Badge>
                    ) : (
                      <Badge variant="destructive">未绑定</Badge>
                    )}
                  </div>

                  {account?.isBiliVerified ? (
                    <div className="flex-between gap-2 flex-wrap">
                      <div className="text-xs text-muted-foreground space-y-0.5">
                        <div>
                          UID：
                          <span className="font-mono text-foreground font-medium">
                            {account.biliId || '-'}
                          </span>
                        </div>
                        <div>
                          直播间：
                          <span className="font-mono text-foreground font-medium">
                            {resolvedRoomId || '-'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setBindBiliOpen(true)}
                        >
                          更新身份码
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={isMutating}
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => void handleResetBili()}
                        >
                          解除认证
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-between gap-2 flex-wrap">
                      <span className="text-xs text-muted-foreground">
                        绑定 B 站身份码后可启用弹幕点播、排队与直播数据采集。
                      </span>
                      <Button
                        size="xs"
                        variant="brand"
                        onClick={() => setBindBiliOpen(true)}
                      >
                        进行绑定
                      </Button>
                    </div>
                  )}
                </div>

                <div
                  className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                    fetcherStatus === 'not-bound' || fetcherStatus === 'offline'
                      ? 'border-amber-500/35 bg-amber-500/5'
                      : 'border-border bg-card'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {fetcherStatus === 'online' ? (
                      <CheckCircle2 className="size-5 text-emerald-500 shrink-0" />
                    ) : fetcherStatus === 'warning' || fetcherStatus === 'not-bound' ? (
                      <AlertCircle className="size-5 text-amber-500 shrink-0" />
                    ) : (
                      <Unplug className="size-5 text-muted-foreground shrink-0" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <span>Event Fetcher 采集器</span>
                        <SimpleTooltip content="用于实时采集直播间弹幕、SC 与上舰事件并同步至点播、积分与 OBS 挂件">
                          <span className="inline-flex text-muted-foreground cursor-help">
                            <HelpCircle className="size-3.5" />
                          </span>
                        </SimpleTooltip>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground">
                        <span>
                          {fetcherStatus === 'not-bound'
                            ? '需要先绑定 B 站主播账号'
                            : fetcherStatus === 'online'
                              ? extras?.isServerFetcherOnline
                                ? '托管监听运行中'
                                : '运行中'
                              : fetcherStatus === 'warning'
                                ? '存在版本或连接异常'
                                : '当前未连接客户端'}
                        </span>
                        {fetcherStatus === 'online' ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            <Plug className="size-2.5" />
                            {resolveFetcherTypeName(fetcherState?.type, fetcherState?.version)}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {fetcherStatus === 'online' ? (
                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-muted-foreground">今日接收</div>
                      <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight">
                        {fetcherState?.todayReceive ?? 0}
                      </div>
                    </div>
                  ) : fetcherStatus === 'not-bound' ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setBindBiliOpen(true)}
                    >
                      去绑定
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => void navigate({ to: '/download' })}
                      >
                        <Download />
                        下载客户端
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3.5 space-y-2.5">
                <div className="flex-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <KeyRound className="size-3.5 text-brand" />
                    <span>API Token</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    敏感凭据，用于桌面端 EventFetcher 与 OBS 浏览器源鉴权
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative flex-1 min-w-60 max-w-lg">
                    <Input
                      type={showToken ? 'text' : 'password'}
                      readOnly
                      value={account?.token ?? ''}
                      placeholder="未签发 Token"
                      className="pr-9 font-mono"
                    />
                    <SimpleTooltip content={showToken ? '隐藏 Token' : '显示 Token'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={showToken ? '隐藏 Token' : '显示 Token'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                        onClick={() => setShowToken((v) => !v)}
                      >
                        {showToken ? <EyeOff /> : <Eye />}
                      </Button>
                    </SimpleTooltip>
                  </div>

                  <CopyButton
                    text={account?.token ?? ''}
                    label="复制 Token"
                    toastMessage="API Token 已复制"
                  />

                  <Button
                    variant="destructive"
                    disabled={isMutating}
                    onClick={() => void handleResetToken()}
                  >
                    <RefreshCw className={isMutating ? 'animate-spin' : ''} />
                    重置 Token
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Server className="size-3.5 text-brand" />
                  <span>API 节点设置</span>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs text-muted-foreground">当前请求节点：</span>
                  <Select
                    value={apiKey}
                    onValueChange={(v) => {
                      if (v) handleApiEndpointChange(v)
                    }}
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="选择 API 节点" />
                    </SelectTrigger>
                    <SelectContent>
                      {API_ENDPOINT_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.key}
                          value={opt.key}
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-[11px] text-muted-foreground">
                    网络波动或请求较慢时可切换备用节点
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="features"
          className="space-y-3 pt-1"
        >
          <Card>
            <CardHeader className="p-4 pb-2 flex-row items-center justify-between space-y-0">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <Activity className="size-4 text-brand" />
                  功能模块总开关
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  控制公开主页与互动服务的模块启停，切换后立即同步生效
                </p>
              </div>
              <Badge variant="brand">
                已启用 {enabledFunctions.length} / {FUNCTION_TOGGLES.length}
              </Badge>
            </CardHeader>
            <CardContent className="p-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {FUNCTION_TOGGLES.map((item) => {
                  const checked = enabledFunctions.includes(item.key)
                  return (
                    <SettingRow
                      key={item.key}
                      title={item.title}
                      description={item.desc}
                      variant="compact"
                    >
                      <Switch
                        checked={checked}
                        disabled={savingFuncKey === item.key}
                        aria-label={`切换 ${item.title}`}
                        onCheckedChange={(val) => void handleToggleFunction(item.key, val)}
                      />
                    </SettingRow>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 pb-2 space-y-0.5">
              <CardTitle className="text-sm font-semibold">邮件通知设置</CardTitle>
              <p className="text-xs text-muted-foreground">
                需在「账号安全」中绑定并验证邮箱后方可接收邮件提醒
              </p>
            </CardHeader>
            <CardContent className="p-4 pt-2 space-y-2">
              <SettingRow
                title="收到新提问时发送邮件"
                description="观众向你的提问箱投递新问题时通知"
                variant="compact"
              >
                <Switch
                  checked={emailDraft.draft.recieveQA}
                  onCheckedChange={(checked) =>
                    emailDraft.updateDraft((d) => {
                      d.recieveQA = checked
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="提问收到回复时发送邮件"
                description="你作为观众发出的提问获得主播回复时通知"
                variant="compact"
              >
                <Switch
                  checked={emailDraft.draft.recieveQAReply}
                  onCheckedChange={(checked) =>
                    emailDraft.updateDraft((d) => {
                      d.recieveQAReply = checked
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="积分商城有新兑换时发送邮件"
                description="观众消耗积分兑换礼遇产生新订单时通知"
                variant="compact"
              >
                <Switch
                  checked={emailDraft.draft.receiveOrder}
                  onCheckedChange={(checked) =>
                    emailDraft.updateDraft((d) => {
                      d.receiveOrder = checked
                    })
                  }
                />
              </SettingRow>
            </CardContent>
          </Card>

          <DraftSaveBar
            isDirty={emailDraft.isDirty}
            isSaving={emailDraft.isSaving}
            statusText="邮件通知配置存在未保存修改"
            onSave={emailDraft.saveDraft}
            onReset={emailDraft.resetDraft}
          />
        </TabsContent>

        <TabsContent
          value="blacklist"
          className="pt-1"
        >
          <BlacklistTab
            isDemoMode={isDemoMode}
            biliBlackList={biliBlackList}
            siteBlackList={siteBlackList}
            onBiliBlackListChange={(next) => {
              if (isDemoMode) {
                setDemoBiliBlackList(next)
              } else {
                queryClient.setQueryData<RawSelfExtras | undefined>(
                  ['account', 'self-extras', account?.id],
                  (prev) => (prev ? { ...prev, biliBlackList: next } : prev),
                )
              }
            }}
            onSiteBlackListChange={(next) => {
              if (isDemoMode) {
                setDemoSiteBlackList(next)
              } else {
                queryClient.setQueryData<RawSelfExtras | undefined>(
                  ['account', 'self-extras', account?.id],
                  (prev) => (prev ? { ...prev, blackList: next } : prev),
                )
              }
            }}
          />
        </TabsContent>

        <TabsContent
          value="security"
          className="pt-1"
        >
          <SecurityTab
            email={resolvedEmail}
            isEmailVerified={Boolean(account?.isEmailVerified)}
            hasPassword={hasPassword}
            isDemoMode={isDemoMode}
            onEmailUpdated={(nextEmail) => {
              patchLocalAccount({ email: nextEmail, isEmailVerified: true })
              if (!isDemoMode) {
                void queryClient.invalidateQueries({ queryKey: ['account', 'self-extras'] })
              }
            }}
            onPasswordUpdated={() => {
              if (!isDemoMode) {
                void refreshAccount()
                void queryClient.invalidateQueries({ queryKey: ['account', 'self-extras'] })
              }
            }}
            onLogout={logout}
          />
        </TabsContent>
      </Tabs>

      <Dialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>修改用户名</DialogTitle>
            <DialogDescription>
              用户名将作为公开主页访问路径（/@用户名）及站内标识，修改后立即生效。
            </DialogDescription>
          </DialogHeader>
          <FormField
            label="新用户名"
            required
          >
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="输入新用户名"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleRename()
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRenameOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isMutating}
              onClick={() => void handleRename()}
            >
              {isMutating ? '保存中...' : '确认修改'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={bindBiliOpen}
        onOpenChange={setBindBiliOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {account?.isBiliVerified ? '更新 B 站身份码' : '绑定 B 站主播身份码'}
            </DialogTitle>
            <DialogDescription>
              用于连接 B 站直播间弹幕与 SC 事件；在 B 站刷新身份码后需在此同步更新。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <FormField
              label="主播身份码"
              required
            >
              <div className="flex items-center gap-2">
                <Input
                  value={biliCode}
                  onChange={(e) => setBiliCode(e.target.value)}
                  placeholder="粘贴 13 位主播身份码"
                  className="flex-1 font-mono"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSubmitBiliCode()
                  }}
                />
                <Button
                  variant="outline"
                  onClick={() =>
                    window.open('https://play-live.bilibili.com/', '_blank', 'noopener,noreferrer')
                  }
                >
                  <ExternalLink />
                  幻星页面
                </Button>
              </div>
            </FormField>
            <div className="rounded-md border border-border/60 bg-muted/35 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
              可在 B 站幻星互动玩法右侧栏，或前往 B 站直播中心开播页「直播信息」区域复制身份码。
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBindBiliOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isMutating || !biliCode.trim()}
              onClick={() => void handleSubmitBiliCode()}
            >
              {isMutating ? '验证中...' : '确认提交'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
