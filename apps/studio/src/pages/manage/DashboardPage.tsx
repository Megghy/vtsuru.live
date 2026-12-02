import { useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  confirm,
  CopyButton,
  Empty,
  FormField,
  Input,
  PageHeader,
  Separator,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  toast,
} from '@vtsuru/ui'
import {
  ArrowRight,
  CalendarClock,
  Coins,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  MessageSquareHeart,
  Music,
  Palette,
  Plus,
  RefreshCw,
  ShieldBan,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'

import { studioPost, updateEnableFunctions } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'

const FUNCTION_TOGGLES = [
  { key: 'SongList', title: '公开歌单', desc: '在公开主页展示可搜索的歌单列表' },
  { key: 'SongRequest', title: '弹幕点播', desc: '接收直播间观众弹幕点歌与队列管理' },
  { key: 'Schedule', title: '直播日程表', desc: '公开展示每周排班计划与开播预告' },
  { key: 'QuestionBox', title: '提问箱 (棉花糖)', desc: '接收观众匿名或实名提问并支持直播投屏' },
  { key: 'Point', title: '积分与商城', desc: '签到、礼物换算积分以及积分兑换商城' },
  { key: 'Queue', title: '弹幕排队', desc: '水友赛与连麦互动队列编排' },
  { key: 'CheckInRanking', title: '签到排行榜', desc: '公开展示频道内连续签到与积分排行' },
  { key: 'VideoCollect', title: '视频征集', desc: '向观众征集二创或切片投稿并在线审核' },
] as const

const QUICK_ENTRIES = [
  {
    to: '/manage/user-page-builder',
    title: '主页装修',
    desc: '编排公开主页区块与整站主题',
    icon: Palette,
  },
  {
    to: '/manage/obs-scene-editor',
    title: 'OBS 场景编辑器',
    desc: '可视化编排多图层透明叠加画面',
    icon: LayoutGrid,
  },
  { to: '/manage/song-list', title: '歌单管理', desc: '维护曲库、语言标签与 SC 标价', icon: Music },
  {
    to: '/manage/question-box',
    title: '提问箱管理',
    desc: '审核回复提问并一键投屏到 OBS',
    icon: MessageSquareHeart,
  },
  {
    to: '/manage/schedule',
    title: '周日程表',
    desc: '规划本周直播时间并同步预约',
    icon: CalendarClock,
  },
  { to: '/manage/obs-store', title: 'OBS 组件库', desc: '配置 22 款实时同步透明挂件', icon: Store },
] as const

interface BlacklistEntry {
  uid: string
  name: string
  reason: string
  addedAt: string
}

const INITIAL_BLACKLIST: BlacklistEntry[] = [
  {
    uid: '40912833',
    name: '刷屏账号示例',
    reason: '直播间重复发送广告弹幕',
    addedAt: '2026-11-28 21:14',
  },
]

export default function DashboardPage() {
  const navigate = useNavigate()
  const { account, isDemoMode, patchLocalAccount, patchLocalSettings } = useAccount()

  const [authCode, setAuthCode] = useState('')
  const [bindingBili, setBindingBili] = useState(false)
  const [resettingToken, setResettingToken] = useState(false)
  const [savingFunc, setSavingFunc] = useState<string | null>(null)
  const [showToken, setShowToken] = useState(false)

  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>(INITIAL_BLACKLIST)
  const [blockUid, setBlockUid] = useState('')
  const [blockReason, setBlockReason] = useState('')

  const enabledFunctions = account?.settings.enableFunctions ?? []
  const publicUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}`
  const maskedToken = account?.token
    ? showToken
      ? account.token
      : `${account.token.slice(0, 8)}••••••••••••`
    : '未签发'

  const handleBindBiliCode = async () => {
    const code = authCode.trim()
    if (!code) {
      toast.warning('请输入 B 站直播中心获取的主播身份码')
      return
    }
    setBindingBili(true)
    try {
      if (!isDemoMode) {
        const res = await studioPost<{ roomId?: number; biliId?: number }>(
          '/api/account/bind-bili-code',
          {
            code,
          },
        )
        patchLocalAccount({
          isBiliVerified: true,
          roomId: res.roomId ?? account?.roomId ?? 223344,
          biliId: res.biliId ?? account?.biliId ?? 2233001,
        })
      } else {
        patchLocalAccount({ isBiliVerified: true, roomId: 223344, biliId: 2233001 })
      }
      setAuthCode('')
      toast.success('B 站主播身份码已绑定更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '身份码校验失败，请检查后重试')
    } finally {
      setBindingBili(false)
    }
  }

  const handleResetToken = async () => {
    const ok = await confirm({
      title: '重置 API Token？',
      description: '重置后旧的桌面客户端与已配置的 OBS 浏览器源链接将立即失效，需替换为新 Token。',
      confirmText: '确认重置',
      destructive: true,
    })
    if (!ok) return
    setResettingToken(true)
    try {
      const nextToken = isDemoMode
        ? `demo-token-${Math.random().toString(36).slice(2, 12)}`
        : ((await studioPost<{ token?: string }>('/api/account/reset-token')).token ?? '')
      if (nextToken) {
        patchLocalAccount({ token: nextToken })
      }
      toast.success('API Token 已重置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置失败')
    } finally {
      setResettingToken(false)
    }
  }

  const handleToggleFunction = async (key: string, checked: boolean) => {
    const next = checked
      ? Array.from(new Set([...enabledFunctions, key]))
      : enabledFunctions.filter((item) => item !== key)
    setSavingFunc(key)
    try {
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(checked ? '已开启该功能模块' : '已关闭该功能模块')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新开关失败')
    } finally {
      setSavingFunc(null)
    }
  }

  const handleAddBlacklist = async () => {
    const uid = blockUid.trim()
    if (!uid) {
      toast.warning('请输入要屏蔽的用户 UID')
      return
    }
    if (blacklist.some((item) => item.uid === uid)) {
      toast.warning('该 UID 已在黑名单中')
      return
    }
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/blacklist/add', { uid, reason: blockReason.trim() })
      }
      setBlacklist((prev) => [
        {
          uid,
          name: `UID ${uid}`,
          reason: blockReason.trim() || '手动屏蔽',
          addedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        },
        ...prev,
      ])
      setBlockUid('')
      setBlockReason('')
      toast.success('已加入互动黑名单')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加失败')
    }
  }

  const handleRemoveBlacklist = async (uid: string) => {
    const ok = await confirm({
      title: `移出黑名单（UID: ${uid}）？`,
      description: '移出后该用户将恢复参与点歌、排队与提问箱投递。',
      confirmText: '确认移出',
    })
    if (!ok) return
    if (!isDemoMode) {
      await studioPost('/api/account/blacklist/remove', { uid }).catch(() => {})
    }
    setBlacklist((prev) => prev.filter((item) => item.uid !== uid))
    toast.success('已从黑名单移出')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="控制台总览"
        description="管理主播账号凭据、B 站身份绑定、公开主页入口以及各互动模块总开关。"
        badge={
          <StatusBadge tone={account?.isBiliVerified ? 'success' : 'warning'}>
            {account?.isBiliVerified ? 'B 站身份已绑定' : '未绑定 B 站身份码'}
          </StatusBadge>
        }
        actions={
          <Button
            variant="outline"
            onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="size-3.5" />
            访问公开主页
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="账号名称"
          value={account?.name || '未登录'}
          hint={account?.email || '未设置邮箱'}
        />
        <StatMetric
          label="绑定直播间"
          value={account?.roomId ? String(account.roomId) : '未绑定'}
          hint={account?.biliId ? `UID ${account.biliId}` : '绑定后解锁弹幕实时功能'}
        />
        <StatMetric
          label="已启用模块"
          value={`${enabledFunctions.length} / ${FUNCTION_TOGGLES.length}`}
          hint="在公开主页自动挂载"
          icon={<Coins className="size-3.5" />}
        />
        <StatMetric
          label="黑名单条目"
          value={blacklist.length}
          hint="跨点播、排队与提问箱生效"
          icon={<ShieldBan className="size-3.5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-[var(--brand)]" />
              <span>B 站主播身份码与公开主页</span>
            </div>
            <Badge variant="outline">房间 {account?.roomId || '未绑定'}</Badge>
          </div>

          <FormField
            label="公开主页地址"
            description="可放置于直播间简介或动态置顶"
          >
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={publicUrl}
                className="font-mono"
              />
              <CopyButton
                text={publicUrl}
                toastMessage="公开主页链接已复制"
              />
            </div>
          </FormField>

          <Separator />

          <FormField
            label="绑定或更新主播身份码"
            description="在 B 站开播助手 / 直播中心复制身份码后粘贴提交"
          >
            <div className="flex items-center gap-2">
              <Input
                value={authCode}
                onChange={(e) => setAuthCode(e.target.value)}
                placeholder="输入 B 站主播身份码..."
              />
              <Button
                variant="brand"
                disabled={bindingBili}
                onClick={() => void handleBindBiliCode()}
              >
                {bindingBili ? '验证中...' : '绑定更新'}
              </Button>
            </div>
          </FormField>
        </SurfaceCard>

        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-[var(--brand)]" />
              <span>API Token 与客户端凭据</span>
            </div>
            <StatusBadge tone="info">只读/推流专用</StatusBadge>
          </div>

          <FormField
            label="当前 API Token"
            description="用于桌面客户端登录以及 OBS 浏览器源鉴权，切勿泄露给他人"
          >
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={maskedToken}
                className="font-mono"
              />
              <Button
                variant="outline"
                onClick={() => setShowToken((v) => !v)}
              >
                {showToken ? '隐藏' : '显示'}
              </Button>
              <CopyButton
                text={account?.token ?? ''}
                toastMessage="API Token 已复制"
              />
            </div>
          </FormField>

          <div className="flex-between pt-2 border-t border-border/60">
            <span className="text-[11px] text-muted-foreground">
              若 Token 疑似泄露，请立即重置并更新 OBS 地址。
            </span>
            <Button
              variant="destructive"
              disabled={resettingToken}
              onClick={() => void handleResetToken()}
            >
              <RefreshCw className={`size-3.5 ${resettingToken ? 'animate-spin' : ''}`} />
              重置 Token
            </Button>
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-3"
      >
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-foreground">功能开关总览</h2>
          <p className="text-[11px] text-muted-foreground">
            控制公开主页与互动服务的功能可见性，变更立即生效。
          </p>
        </div>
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
                  disabled={savingFunc === item.key}
                  onCheckedChange={(val) => void handleToggleFunction(item.key, val)}
                  aria-label={`切换 ${item.title}`}
                />
              </SettingRow>
            )
          })}
        </div>
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard
          padding="lg"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-foreground">互动黑名单</h2>
            <p className="text-[11px] text-muted-foreground">
              屏蔽指定 B 站 UID 的弹幕点播、排队入队及提问箱投递。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              value={blockUid}
              onChange={(e) => setBlockUid(e.target.value)}
              placeholder="输入 B 站 UID"
              className="w-36"
            />
            <Input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="备注原因（选填）"
              className="flex-1 min-w-36"
            />
            <Button
              variant="outline"
              onClick={() => void handleAddBlacklist()}
            >
              <Plus className="size-3.5" />
              添加
            </Button>
          </div>
          {blacklist.length === 0 ? (
            <Empty
              title="黑名单为空"
              description="尚未屏蔽任何观众 UID。"
            />
          ) : (
            <div className="space-y-2">
              {blacklist.map((item) => (
                <div
                  key={item.uid}
                  className="flex-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">
                      {item.name}{' '}
                      <span className="font-mono text-muted-foreground">({item.uid})</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {item.reason} · {item.addedAt}
                    </div>
                  </div>
                  <SimpleTooltip content="移出黑名单">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`移出 ${item.uid}`}
                      onClick={() => void handleRemoveBlacklist(item.uid)}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </SimpleTooltip>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard
          padding="lg"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-foreground">常用工作台入口</h2>
            <p className="text-[11px] text-muted-foreground">直达高频管理与可视化编辑页面。</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {QUICK_ENTRIES.map((entry) => {
              const Icon = entry.icon
              return (
                <SurfaceCard
                  key={entry.to}
                  variant="muted"
                  padding="sm"
                  interactive
                  className="flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start gap-2">
                    <Icon className="size-4 text-[var(--brand)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground truncate">
                        {entry.title}
                      </div>
                      <div className="text-[11px] text-muted-foreground line-clamp-2">
                        {entry.desc}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant="ghost"
                      onClick={() => void navigate({ to: entry.to })}
                    >
                      打开
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                </SurfaceCard>
              )
            })}
          </div>
        </SurfaceCard>
      </div>
    </div>
  )
}
