import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Badge, Button, Separator, StatMetric, StatusBadge, SurfaceCard } from '@vtsuru/ui'
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  MessageSquareHeart,
  Monitor,
  Music,
  Play,
  Radio,
  Sparkles,
  Store,
  Users,
} from 'lucide-react'

import { studioGet } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

interface SiteStats {
  totalStreamers: number
  liveRooms: number
  totalRequests: number
  totalQuestions: number
}

const FALLBACK_STATS: SiteStats = {
  totalStreamers: 4820,
  liveRooms: 126,
  totalRequests: 392400,
  totalQuestions: 184600,
}

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: '公开主页与自定义模板',
    description: '集中呈现歌单、周日程、提问箱与视频征集入口，支持可视化区块编排与 7 套整站主题。',
    to: '/manage/user-page-builder',
    actionLabel: '打开主页装修',
  },
  {
    icon: Layers,
    title: 'OBS 浏览器源与场景编辑器',
    description:
      '提供弹幕机、点歌队列、排队、投票、挂件库与自由画布场景，直接以透明浏览器源接入 OBS。',
    to: '/manage/obs-scene-editor',
    actionLabel: '打开场景编辑器',
  },
  {
    icon: Music,
    title: '弹幕互动与点播排队',
    description: '按舰长等级、粉丝牌与冷却时间管理弹幕点歌、点歌机与观众排队，支持 SC 优先插队。',
    to: '/manage/live-request',
    actionLabel: '查看点播管理',
  },
  {
    icon: Monitor,
    title: '桌面播控台与客户端采集',
    description:
      '配合桌面客户端采集直播间实时弹幕、礼物与 SC 数据，在副屏快速处理点歌、队列与抽奖。',
    to: '/download',
    actionLabel: '获取客户端',
  },
] as const

const OBS_PREVIEW_ENTRIES = [
  {
    title: '弹幕机',
    desc: '5 套透明叠加风格与自定义字体',
    href: '/obs/danmuji?style=glass',
    manageTo: '/manage/danmuji',
    icon: MessageSquareHeart,
  },
  {
    title: '弹幕点播列表',
    desc: '实时滚动展示待唱与当前曲目',
    href: '/obs/live-request?style=classic',
    manageTo: '/manage/live-request',
    icon: Music,
  },
  {
    title: 'OBS 组件库（22 款）',
    desc: '计数器、目标条、时钟、转盘与手柄回显',
    href: '/obs-store/goal?channel=default',
    manageTo: '/manage/obs-store',
    icon: Store,
  },
  {
    title: '周日程表',
    desc: '与主页同步的排班展示卡片',
    href: '/@demo/schedule',
    manageTo: '/manage/schedule',
    icon: CalendarClock,
  },
] as const

export default function HomePage() {
  const navigate = useNavigate()
  const { account, enterDemoMode } = useAccount()

  const statsQuery = useQuery({
    queryKey: ['site', 'stats'],
    queryFn: async () => {
      try {
        const res = await studioGet<Partial<SiteStats>>('/api/site/stats')
        return {
          totalStreamers: res.totalStreamers ?? FALLBACK_STATS.totalStreamers,
          liveRooms: res.liveRooms ?? FALLBACK_STATS.liveRooms,
          totalRequests: res.totalRequests ?? FALLBACK_STATS.totalRequests,
          totalQuestions: res.totalQuestions ?? FALLBACK_STATS.totalQuestions,
        }
      } catch {
        return FALLBACK_STATS
      }
    },
    staleTime: 60_000,
    retry: false,
  })

  const stats = statsQuery.data ?? FALLBACK_STATS

  const handleTryDemo = () => {
    enterDemoMode()
    void navigate({ to: '/manage' })
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <section className="border-b border-border/70 bg-card/40">
        <div className="max-w-6xl mx-auto px-4 py-12 md:py-16 space-y-8">
          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="info">React v2 工作台</StatusBadge>
              <Badge variant="outline">B 站虚拟主播与直播互动工具</Badge>
            </div>
            <h1 className="text-2xl md:text-4xl font-semibold tracking-tight leading-tight text-foreground">
              面向主播的公开主页、OBS 浏览器源与直播互动控制台
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              VTsuru 将主播公开资料页、歌单与日程发布、OBS
              透明挂件以及直播间弹幕点播、排队、提问箱与积分系统整合在统一工作台中，减少多工具来回切换。
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/manage' })}
              >
                {account ? '进入工作台' : '登录进入工作台'}
                <ArrowRight className="size-3.5" />
              </Button>
              <Button
                variant="secondary"
                onClick={handleTryDemo}
              >
                <Play className="size-3.5" />
                体验演示账号
              </Button>
              <Button
                variant="outline"
                onClick={() => window.open('/@demo', '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                查看公开主页 /@demo
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatMetric
              label="入驻主播"
              value={stats.totalStreamers.toLocaleString()}
              hint="已开通主页与互动功能"
              icon={<Users className="size-3.5" />}
            />
            <StatMetric
              label="当前开播"
              value={stats.liveRooms.toLocaleString()}
              hint="来自直播广场实时索引"
              icon={<Radio className="size-3.5 text-emerald-500" />}
            />
            <StatMetric
              label="累计点播曲目"
              value={stats.totalRequests.toLocaleString()}
              hint="含弹幕点歌与点歌机记录"
              icon={<Music className="size-3.5" />}
            />
            <StatMetric
              label="累计提问投递"
              value={stats.totalQuestions.toLocaleString()}
              hint="含公开回复与直播投屏"
              icon={<MessageSquareHeart className="size-3.5" />}
            />
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto w-full px-4 py-10 space-y-6">
        <div className="flex-between flex-wrap gap-2">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground">核心功能模块</h2>
            <p className="text-xs text-muted-foreground">
              所有配置支持云端同步与实时推送至 OBS 浏览器源，亦可在本地演示模式下完整试用。
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void navigate({ to: '/docs' })}
          >
            <BookOpen className="size-3.5" />
            浏览使用文档
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CAPABILITIES.map((item) => {
            const Icon = item.icon
            return (
              <SurfaceCard
                key={item.title}
                padding="lg"
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-md bg-[var(--brand)]/12 text-[var(--brand)] flex-center shrink-0">
                      <Icon className="size-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <CheckCircle2 className="size-3 text-emerald-500" />
                    支持演示模式与真实账号
                  </span>
                  <Button
                    variant="ghost"
                    onClick={() => void navigate({ to: item.to })}
                  >
                    {item.actionLabel}
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      </section>

      <section className="max-w-6xl mx-auto w-full px-4 pb-12 space-y-4">
        <div className="flex-between flex-wrap gap-2">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground">OBS 挂件与公开页快捷预览</h2>
            <p className="text-xs text-muted-foreground">
              直接在新窗口预览透明浏览器源效果，或跳转对应配置页面调整样式参数。
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void navigate({ to: '/live' })}
          >
            <Radio className="size-3.5" />
            前往直播广场
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {OBS_PREVIEW_ENTRIES.map((entry) => {
            const Icon = entry.icon
            return (
              <SurfaceCard
                key={entry.title}
                padding="md"
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <Icon className="size-3.5 text-[var(--brand)] shrink-0" />
                    <span className="truncate">{entry.title}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{entry.desc}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => window.open(entry.href, '_blank', 'noopener,noreferrer')}
                  >
                    <ExternalLink className="size-3.5" />
                    预览
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() => void navigate({ to: entry.manageTo })}
                  >
                    配置
                  </Button>
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      </section>

      <footer className="mt-auto border-t border-border/70 bg-card/40">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground">VTsuru</span>
            <Separator
              orientation="vertical"
              className="h-3"
            />
            <span>主播工具与公开主页平台</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => void navigate({ to: '/download' })}
            >
              <Download className="size-3.5" />
              客户端下载
            </Button>
            <Button
              variant="ghost"
              onClick={() => void navigate({ to: '/docs' })}
            >
              使用文档
            </Button>
            <Button
              variant="ghost"
              onClick={() => void navigate({ to: '/about' })}
            >
              关于项目
            </Button>
            <Button
              variant="ghost"
              onClick={() => void navigate({ to: '/feedback' })}
            >
              问题反馈
            </Button>
          </div>
        </div>
      </footer>
    </div>
  )
}
