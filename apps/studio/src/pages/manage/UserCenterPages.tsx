import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  CopyButton,
  Empty,
  FormField,
  Input,
  PageHeader,
  SettingRow,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Check,
  Clapperboard,
  Gift,
  History,
  IdCard,
  ListMusic,
  MessageSquareHeart,
  Receipt,
  Save,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'

import { useAccount } from '../../auth/useAccount'

const DEMO_CHANNEL_POINTS = [
  {
    streamer: '星野璃音',
    slug: 'demo',
    pointName: '星尘分',
    balance: 1420,
    streak: 14,
    lastActive: '今天 20:05',
  },
  {
    streamer: '白雾 Kirika',
    slug: 'kiri',
    pointName: '雾点',
    balance: 680,
    streak: 5,
    lastActive: '昨天 21:30',
  },
  {
    streamer: '苍空 Sora',
    slug: 'sora_vt',
    pointName: '积分',
    balance: 350,
    streak: 2,
    lastActive: '3 天前',
  },
]

export function UserPointsPage() {
  const totalBalance = DEMO_CHANNEL_POINTS.reduce((sum, item) => sum + item.balance, 0)

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的积分"
        description="汇总你在各个主播频道的积分余额、连签天数与兑换入口。"
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatMetric
          label="已参与频道"
          value={DEMO_CHANNEL_POINTS.length}
          icon={<Wallet className="size-3.5" />}
        />
        <StatMetric
          label="全站累计余额"
          value={totalBalance.toLocaleString()}
        />
        <StatMetric
          label="最长连续签到"
          value={`${Math.max(...DEMO_CHANNEL_POINTS.map((c) => c.streak))} 天`}
        />
      </div>

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>主播频道</TableHead>
              <TableHead>积分名称</TableHead>
              <TableHead>当前余额</TableHead>
              <TableHead>连续签到</TableHead>
              <TableHead>最近互动</TableHead>
              <TableHead className="text-right">商城入口</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DEMO_CHANNEL_POINTS.map((row) => (
              <TableRow key={row.slug}>
                <TableCell className="font-medium">{row.streamer}</TableCell>
                <TableCell>{row.pointName}</TableCell>
                <TableCell className="tabular-nums font-semibold">{row.balance}</TableCell>
                <TableCell className="tabular-nums">{row.streak} 天</TableCell>
                <TableCell className="text-muted-foreground">{row.lastActive}</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    onClick={() => window.open(`/@${row.slug}`, '_blank', 'noopener,noreferrer')}
                  >
                    访问主页
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>
    </div>
  )
}

export function UserGrantsPage() {
  const [grants, setGrants] = useState([
    {
      id: 1,
      streamer: '星野璃音',
      title: '月度舰长礼盒登记资格',
      expireAt: '2026-12-31',
      claimed: false,
    },
    {
      id: 2,
      streamer: '白雾 Kirika',
      title: '周年庆纪念徽章',
      expireAt: '2026-12-20',
      claimed: true,
    },
  ])

  return (
    <div className="space-y-5">
      <PageHeader
        title="待领取礼物"
        description="查看主播定向发放的舰长回礼、抽奖奖品与活动福利。"
      />

      <SurfaceCard padding="md">
        {grants.length === 0 ? (
          <Empty
            icon={<Gift className="size-7" />}
            title="暂无待领取礼物"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>发放主播</TableHead>
                <TableHead>礼物名称</TableHead>
                <TableHead>有效期至</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grants.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.streamer}</TableCell>
                  <TableCell>{item.title}</TableCell>
                  <TableCell className="font-mono text-muted-foreground">{item.expireAt}</TableCell>
                  <TableCell>
                    <StatusBadge tone={item.claimed ? 'success' : 'warning'}>
                      {item.claimed ? '已领取' : '待领取'}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    {item.claimed ? (
                      <span className="text-xs text-muted-foreground">已登记</span>
                    ) : (
                      <Button
                        variant="brand"
                        onClick={() => {
                          setGrants((prev) =>
                            prev.map((g) => (g.id === item.id ? { ...g, claimed: true } : g)),
                          )
                          toast.success(`已领取「${item.title}」`)
                        }}
                      >
                        <Check className="size-3.5" />
                        确认领取
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SurfaceCard>
    </div>
  )
}

export function UserOrdersPage() {
  const orders = [
    {
      id: 'ORD-20261201',
      streamer: '星野璃音',
      good: '专属语音晚安祝福',
      cost: 500,
      status: '待核销',
      time: '今天 19:40',
    },
    {
      id: 'ORD-20261124',
      streamer: '星野璃音',
      good: '歌回插队券',
      cost: 300,
      status: '已完成',
      time: '11-24 21:12',
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的兑换订单"
        description="追踪在各主播积分商城提交的商品兑换记录与核销进度。"
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatMetric
          label="全部订单"
          value={orders.length}
          icon={<Receipt className="size-3.5" />}
        />
        <StatMetric
          label="待核销"
          value={orders.filter((o) => o.status === '待核销').length}
        />
        <StatMetric
          label="累计消耗积分"
          value={orders.reduce((s, o) => s + o.cost, 0)}
        />
      </div>

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>订单号</TableHead>
              <TableHead>所属主播</TableHead>
              <TableHead>兑换商品</TableHead>
              <TableHead>消耗积分</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>下单时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="font-mono">{o.id}</TableCell>
                <TableCell className="font-medium">{o.streamer}</TableCell>
                <TableCell>{o.good}</TableCell>
                <TableCell className="tabular-nums">{o.cost}</TableCell>
                <TableCell>
                  <StatusBadge tone={o.status === '已完成' ? 'success' : 'warning'}>
                    {o.status}
                  </StatusBadge>
                </TableCell>
                <TableCell className="text-muted-foreground">{o.time}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>
    </div>
  )
}

export function UserHistoryPage() {
  const logs = [
    {
      id: 1,
      streamer: '星野璃音',
      delta: -500,
      reason: '兑换商品：专属语音晚安祝福',
      time: '今天 19:40',
    },
    { id: 2, streamer: '星野璃音', delta: 16, reason: '直播间每日签到', time: '今天 18:02' },
    { id: 3, streamer: '白雾 Kirika', delta: 1380, reason: '开通大航海舰长', time: '昨天 21:15' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="积分流水明细"
        description="按时间顺序展示跨频道积分入账与消费记录。"
      />

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>主播频道</TableHead>
              <TableHead>分值变动</TableHead>
              <TableHead>变动说明</TableHead>
              <TableHead>发生时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.streamer}</TableCell>
                <TableCell
                  className={`tabular-nums font-medium ${row.delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}`}
                >
                  {row.delta >= 0 ? `+${row.delta}` : row.delta}
                </TableCell>
                <TableCell className="text-muted-foreground">{row.reason}</TableCell>
                <TableCell className="text-muted-foreground">{row.time}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>
    </div>
  )
}

export function UserQaPage() {
  const qaList = [
    {
      id: 1,
      streamer: '星野璃音',
      question: '周末歌回会开放日语动漫曲目点歌吗？',
      reply: '会的，周末歌回不限制语种，欢迎准时来点歌。',
      status: '已回复',
      time: '今天 18:20',
    },
    {
      id: 2,
      streamer: '白雾 Kirika',
      question: '下周二晚上的杂谈会有新日程图公布吗？',
      reply: '',
      status: '待主播查看',
      time: '昨天 22:05',
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的棉花糖"
        description="查看历史向主播投递的提问以及对应的回复进度。"
      />

      <div className="space-y-3">
        {qaList.map((item) => (
          <SurfaceCard
            key={item.id}
            padding="md"
            className="space-y-2.5"
          >
            <div className="flex-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <MessageSquareHeart className="size-3.5 text-[var(--brand)]" />
                <span className="font-semibold">投递给：{item.streamer}</span>
                <span className="text-muted-foreground">{item.time}</span>
              </div>
              <StatusBadge tone={item.reply ? 'success' : 'neutral'}>{item.status}</StatusBadge>
            </div>
            <p className="text-xs text-foreground bg-muted/40 rounded-md p-2.5">{item.question}</p>
            {item.reply ? (
              <div className="text-xs text-muted-foreground border-l-2 border-[var(--brand)] pl-3">
                主播回复：{item.reply}
              </div>
            ) : null}
          </SurfaceCard>
        ))}
      </div>
    </div>
  )
}

export function UserVideoCollectPage() {
  const submissions = [
    {
      id: 1,
      streamer: '星野璃音',
      campaign: '周年庆二创切片征集',
      bvid: 'BV1xx411c7mD',
      status: '已通过',
      time: '今天 16:30',
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的视频投稿"
        description="查看参与各主播视频征集活动的投稿审核状态。"
      />

      <SurfaceCard padding="md">
        {submissions.length === 0 ? (
          <Empty
            icon={<Clapperboard className="size-7" />}
            title="暂无视频投稿记录"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>主播</TableHead>
                <TableHead>征集活动</TableHead>
                <TableHead>视频 BV 号</TableHead>
                <TableHead>审核状态</TableHead>
                <TableHead>投稿时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.streamer}</TableCell>
                  <TableCell>{row.campaign}</TableCell>
                  <TableCell className="font-mono">{row.bvid}</TableCell>
                  <TableCell>
                    <StatusBadge tone="success">{row.status}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{row.time}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SurfaceCard>
    </div>
  )
}

export function UserRequestsPage() {
  const requests = [
    {
      id: 1,
      kind: '弹幕点播',
      streamer: '星野璃音',
      detail: '点播曲目：群青',
      status: '已演唱',
      time: '今天 20:12',
    },
    {
      id: 2,
      kind: '弹幕排队',
      streamer: '苍空 Sora',
      detail: '水友赛队列 #3',
      status: '已完成',
      time: '昨天 21:45',
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="点播与排队记录"
        description="回顾在各直播间参与的弹幕点歌与排队互动状态。"
      />

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>互动类型</TableHead>
              <TableHead>主播</TableHead>
              <TableHead>内容</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Badge variant="outline">
                    <ListMusic className="size-3 mr-1" />
                    {row.kind}
                  </Badge>
                </TableCell>
                <TableCell className="font-medium">{row.streamer}</TableCell>
                <TableCell>{row.detail}</TableCell>
                <TableCell>
                  <StatusBadge tone="success">{row.status}</StatusBadge>
                </TableCell>
                <TableCell className="text-muted-foreground">{row.time}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>
    </div>
  )
}

export function UserFanCardPage() {
  const { biliAuth, account } = useAccount()
  const displayName = biliAuth?.name || account?.name || '演示观众'
  const uid = String(biliAuth?.uid || account?.biliId || 8899001)
  const [signature, setSignature] = useState('常驻歌回与杂谈直播间，欢迎交流。')

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的粉丝名片"
        description="展示已认证的 B 站观众名片与跨频道活跃徽章。"
        actions={
          <CopyButton
            text={`VTsuru 观众名片 | ${displayName} (UID: ${uid})`}
            label="复制名片文本"
            toastMessage="名片信息已复制"
          />
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex items-center gap-3">
            <Avatar className="size-12">
              <AvatarFallback className="text-sm font-semibold">
                {displayName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground truncate">{displayName}</div>
              <div className="text-xs font-mono text-muted-foreground">UID {uid}</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{signature}</p>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary">认证观众</Badge>
            <Badge variant="outline">连签 14 天</Badge>
            <Badge variant="outline">活跃点歌</Badge>
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <IdCard className="size-4 text-[var(--brand)]" />
            <span>自定义名片简介</span>
          </div>
          <FormField label="个人签名">
            <Textarea
              rows={3}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end">
            <Button
              variant="brand"
              onClick={() => toast.success('粉丝名片已保存')}
            >
              <Save className="size-3.5" />
              保存名片
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  )
}

export function UserSettingsPage() {
  const { biliAuth, account } = useAccount()
  const [nickname, setNickname] = useState(biliAuth?.name || account?.name || '演示观众')
  const [contactEmail, setContactEmail] = useState(account?.email || '')
  const [notifyReply, setNotifyReply] = useState(true)
  const [notifyOrder, setNotifyOrder] = useState(true)
  const [showPublicRank, setShowPublicRank] = useState(true)

  return (
    <div className="space-y-5">
      <PageHeader
        title="观众账户设置"
        description="管理个人展示昵称、联系邮箱与消息提醒偏好。"
      />

      <SurfaceCard
        padding="lg"
        className="space-y-4 max-w-2xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="展示昵称">
            <Input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </FormField>
          <FormField label="通知邮箱（选填）">
            <Input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </FormField>
        </div>

        <SettingRow
          title="棉花糖收到回复时提醒"
          description="主播公开或回复你的提问时发送通知"
          variant="line"
        >
          <Switch
            checked={notifyReply}
            onCheckedChange={setNotifyReply}
          />
        </SettingRow>
        <SettingRow
          title="商城订单核销状态提醒"
          description="兑换商品完成或退回时通知"
          variant="line"
        >
          <Switch
            checked={notifyOrder}
            onCheckedChange={setNotifyOrder}
          />
        </SettingRow>
        <SettingRow
          title="在公开签到榜单展示昵称"
          description="关闭后在公开榜单中以脱敏方式显示"
          variant="none"
        >
          <Switch
            checked={showPublicRank}
            onCheckedChange={setShowPublicRank}
          />
        </SettingRow>

        <div className="flex justify-end pt-2">
          <Button
            variant="brand"
            onClick={() => toast.success('观众账户设置已保存')}
          >
            <History className="size-3.5" />
            保存设置
          </Button>
        </div>
      </SurfaceCard>
    </div>
  )
}
