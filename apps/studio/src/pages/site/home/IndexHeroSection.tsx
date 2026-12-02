import { useNavigate } from '@tanstack/react-router'
import { Button, SimpleTooltip, Tabs, TabsList, TabsTrigger, VtsuruLogo } from '@vtsuru/ui'
import {
  ArrowRight,
  Clapperboard,
  Coins,
  ExternalLink,
  Heart,
  Layers,
  LayoutGrid,
  Mic,
  Music2,
  Play,
  Sparkles,
  Tv,
  Users,
} from 'lucide-react'
import { useEffect, useState, type PointerEvent } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { EXTERNAL_LINKS } from './indexData'
import { useAnimatedNumber } from './useHomeMotion'

interface IndexHeroSectionProps {
  userCount: number
  liveCount: number
  isReduced: boolean
}

type HeroSceneId = 'chat' | 'sing' | 'game'

interface HeroScenePreset {
  id: HeroSceneId
  label: string
  badge: string
  title: string
  widgetTitle: string
  widgetValue: string
  widgetProgress: number
  danmaku: readonly { user: string; role?: 'guard' | 'sc'; text: string }[]
}

const HERO_SCENES: readonly HeroScenePreset[] = [
  {
    id: 'chat',
    label: '杂谈',
    badge: 'OBS 场景 · 杂谈间',
    title: '今晚来聊新衣服和下周歌回安排~',
    widgetTitle: '弹幕投票',
    widgetValue: '新歌试唱 64%',
    widgetProgress: 64,
    danmaku: [
      { user: '星屑砂糖', role: 'guard', text: '今天这个主页的 OC 色卡太好看了！' },
      { user: '晴空小雨', text: '投一票新歌试唱，想听抒情曲！' },
      { user: '夜航船长', role: 'sc', text: 'SC ￥30：祝开播顺利，已去约稿页填单啦' },
    ],
  },
  {
    id: 'sing',
    label: '歌回',
    badge: 'OBS 场景 · 歌回舞台',
    title: '正在演唱：星茶会 · 点歌队列 4 首',
    widgetTitle: '点歌进度',
    widgetValue: '02:14 / 04:08',
    widgetProgress: 54,
    danmaku: [
      { user: '风铃草', role: 'guard', text: '点歌 富士山下，终于抢到麦位了！' },
      { user: '柠檬气泡', text: 'OBS 歌词和歌单卡片联动响应很快' },
      { user: '白昼梦', role: 'sc', text: 'SC ￥50：这首高音太稳了，再来一首！' },
    ],
  },
  {
    id: 'game',
    label: '游戏',
    badge: 'OBS 场景 · 耐久挑战',
    title: '无伤通关耐久 · 死亡计数 #14',
    widgetTitle: '耐久目标',
    widgetValue: '82 / 100 舰',
    widgetProgress: 82,
    danmaku: [
      { user: '手柄达人', text: '左下角手柄投屏能看到操作细节哈哈' },
      { user: '可可豆', role: 'guard', text: '刚用积分换了签名语音包！' },
      { user: '小橘猫', text: '加钟了加钟了，今晚不睡啦' },
    ],
  },
]

const DEFAULT_SCENE: HeroScenePreset = HERO_SCENES[0]!

function formatElapsed(totalSeconds: number): string {
  const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, '0')
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0')
  const ss = String(totalSeconds % 60).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export function IndexHeroSection({ userCount, liveCount, isReduced }: IndexHeroSectionProps) {
  const navigate = useNavigate()
  const { account, enterDemoMode } = useAccount()
  const animatedUsers = useAnimatedNumber(userCount, isReduced)

  const [activeSceneId, setActiveSceneId] = useState<HeroSceneId>('chat')
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const [elapsedSeconds, setElapsedSeconds] = useState(5058)

  const activeScene = HERO_SCENES.find((s) => s.id === activeSceneId) ?? DEFAULT_SCENE

  useEffect(() => {
    if (isReduced) return
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isReduced])

  const handleStageMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isReduced || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    setTilt({ x: -ny * 4, y: nx * 5 })
  }

  const resetStageTilt = () => {
    setTilt({ x: 0, y: 0 })
  }

  const handleTryDemo = () => {
    enterDemoMode()
    void navigate({ to: '/manage' })
  }

  const stageTransformStyle = isReduced
    ? undefined
    : {
        transform: `perspective(1200px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg)`,
      }

  return (
    <section className="relative overflow-x-clip pt-8 pb-16 sm:pt-12 sm:pb-24 lg:pt-16 lg:pb-28">
      <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* 左侧核心叙事与双角色分流入口 */}
        <div className="lg:col-span-6 flex flex-col items-start min-w-0">
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 text-xs text-muted-foreground backdrop-blur-sm shadow-[var(--shadow-1)]">
            <span className="relative flex size-2">
              <span
                className={`absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 ${
                  isReduced ? '' : 'animate-ping'
                }`}
              />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span className="tabular-nums">
              {liveCount > 0 ? (
                <>
                  当前 <strong className="font-semibold text-foreground">{liveCount}</strong>{' '}
                  位主播正在开播 ·{' '}
                </>
              ) : null}
              已服务{' '}
              <strong className="font-semibold text-foreground">
                {animatedUsers.toLocaleString()}
              </strong>{' '}
              位创作者
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-[46px] xl:text-[50px] lg:leading-[1.16]">
            B 站直播互动、<span className="inline-block">OBS 编排</span>与个人主页工作台
          </h1>

          <p className="mt-5 max-w-[54ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
            面向 B 站主播与虚拟主播的直播辅助平台：整合弹幕互动、单源 OBS
            场景编排、积木式个人主页与桌面客户端，打开浏览器即可配置使用。
          </p>

          {/* 双角色入口 */}
          <div className="mt-7 grid w-full max-w-[540px] grid-cols-1 gap-3 sm:grid-cols-2">
            <SimpleTooltip
              content="进入主播工作台，管理直播互动、OBS 场景与个人主页"
              side="bottom"
            >
              <Button
                variant="ghost"
                className="group h-auto w-full justify-start items-center gap-3.5 rounded-xl border border-brand/45 bg-gradient-to-br from-brand/14 via-card to-card p-4 text-left whitespace-normal shadow-[var(--shadow-1)] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand hover:bg-card hover:shadow-[var(--shadow-2)]"
                onClick={() => void navigate({ to: '/manage' })}
              >
                <span className="flex-center size-11 shrink-0 rounded-lg bg-brand text-brand-foreground shadow-[var(--shadow-1)]">
                  <Sparkles className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                    主播工作台
                    <ArrowRight className="size-3.5 text-brand transition-transform duration-200 group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {account ? '继续管理直播与主页' : '进入主播后台开始配置'}
                  </span>
                </span>
              </Button>
            </SimpleTooltip>

            <SimpleTooltip
              content="使用 B 站弹幕快捷认证查看跨频道积分、订单与棉花糖"
              side="bottom"
            >
              <Button
                variant="ghost"
                className="group h-auto w-full justify-start items-center gap-3.5 rounded-xl border border-border bg-card/95 p-4 text-left whitespace-normal shadow-[var(--shadow-1)] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/70 hover:bg-card hover:shadow-[var(--shadow-2)]"
                onClick={() =>
                  void navigate({ to: account ? '/manage/user/points' : '/bili-auth' })
                }
              >
                <span className="flex-center size-11 shrink-0 rounded-lg bg-amber-500/14 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/25">
                  <Coins className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                    观众中心
                    <ArrowRight className="size-3.5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-amber-500" />
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    B 站认证免注册查积分
                  </span>
                </span>
              </Button>
            </SimpleTooltip>
          </div>

          {/* 辅助入口 */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleTryDemo}
            >
              <Play className="size-3.5" />
              体验演示工作台
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open('/@demo', '_blank', 'noopener,noreferrer')}
            >
              <LayoutGrid className="size-3.5" />
              查看示范主页
              <ExternalLink className="size-3 opacity-60" />
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(EXTERNAL_LINKS.huanxing, '_blank', 'noopener,noreferrer')}
            >
              <Tv className="size-3.5 text-brand" />
              幻星平台
              <ExternalLink className="size-3 opacity-60" />
            </Button>
            <Button
              variant="ghost"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => void navigate({ to: '/about' })}
            >
              关于项目
            </Button>
          </div>

          {/* 紧凑能力数字条 */}
          <dl className="mt-8 grid w-full max-w-[540px] grid-cols-3 gap-4 border-t border-border/70 pt-5">
            <div>
              <dt className="text-[11px] text-muted-foreground">主页积木区块</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground tabular-nums">44 种</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">OBS 独立挂件</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground tabular-nums">8 大类</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">整站风格主题</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground tabular-nums">7 套</dd>
            </div>
          </dl>
        </div>

        {/* 右侧 3D 轻倾角 Live Studio 实时交互舞台 */}
        <div
          className="lg:col-span-6 relative mx-auto w-full max-w-[580px] lg:max-w-none min-w-0"
          onPointerMove={handleStageMove}
          onPointerLeave={resetStageTilt}
        >
          {/* 右上景深悬浮胶囊 */}
          <div className="pointer-events-none hidden sm:flex items-center gap-2 rounded-full border border-border/80 bg-card/95 px-3 py-1.5 text-xs shadow-[var(--shadow-2)] backdrop-blur-md absolute -top-4 right-4 z-20">
            <span className="size-2 rounded-full bg-rose-500" />
            <span className="font-semibold text-foreground">ON AIR</span>
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {formatElapsed(elapsedSeconds)}
            </span>
          </div>

          {/* 主舞台卡 */}
          <div
            className="relative z-10 overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[var(--shadow-popover)] backdrop-blur-md transition-transform duration-150 ease-out will-change-transform"
            style={stageTransformStyle}
          >
            {/* 窗口顶栏 + 场景切换 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="size-2.5 rounded-full bg-rose-400/80 shrink-0" />
                <span className="size-2.5 rounded-full bg-amber-400/80 shrink-0" />
                <span className="size-2.5 rounded-full bg-emerald-400/80 shrink-0" />
                <span className="ml-1 text-[11px] font-medium text-muted-foreground truncate">
                  {activeScene.badge}
                </span>
              </div>

              <Tabs
                value={activeSceneId}
                onValueChange={(val) => {
                  if (val === 'chat' || val === 'sing' || val === 'game') {
                    setActiveSceneId(val)
                  }
                }}
              >
                <TabsList aria-label="预览直播场景">
                  {HERO_SCENES.map((scene) => (
                    <TabsTrigger
                      key={scene.id}
                      value={scene.id}
                    >
                      {scene.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            {/* 舞台内部画布 */}
            <div className="relative p-4 sm:p-5">
              <div
                className="pointer-events-none absolute inset-3 rounded-xl border border-dashed border-brand/20"
                aria-hidden="true"
              />

              <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-12">
                {/* 吉祥物形象卡 + 实时进度挂件 */}
                <div className="sm:col-span-5 flex flex-col justify-between rounded-xl border border-border/75 bg-gradient-to-b from-brand/12 via-pink-400/8 to-inset/75 p-3.5 min-w-0">
                  <div className="flex-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium text-brand ring-1 ring-brand/25">
                      <Clapperboard className="size-3" />
                      单源同步中
                    </span>
                    <Heart className="size-3.5 text-pink-400 shrink-0" />
                  </div>

                  <div className="my-3 flex flex-col items-center">
                    <div className="relative flex-center size-24 rounded-2xl bg-background/85 p-3 shadow-[var(--shadow-1)] ring-1 ring-brand/20">
                      <VtsuruLogo className={`size-full ${isReduced ? '' : 'home-mascot-float'}`} />
                    </div>
                    <div className="mt-2.5 text-center w-full min-w-0">
                      <div className="text-xs font-semibold text-foreground">VTsuru Studio</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                        {activeScene.title}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background/85 p-2.5">
                    <div className="flex-between text-[11px] gap-1">
                      <span className="text-muted-foreground truncate">
                        {activeScene.widgetTitle}
                      </span>
                      <span className="font-semibold text-foreground tabular-nums shrink-0">
                        {activeScene.widgetValue}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand to-pink-400 transition-all duration-300"
                        style={{ width: `${activeScene.widgetProgress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* 右侧实时弹幕与模块条 */}
                <div className="sm:col-span-7 flex flex-col justify-between gap-3 min-w-0">
                  <div className="rounded-xl border border-border/70 bg-inset/75 p-3">
                    <div className="mb-2.5 flex-between gap-2">
                      <span className="text-[11px] font-semibold text-foreground">实时互动流</span>
                      <span className="text-[10px] text-muted-foreground">
                        OBS 弹幕机 · 播控台同步
                      </span>
                    </div>

                    <div className="space-y-2">
                      {activeScene.danmaku.map((item) => (
                        <div
                          key={`${activeScene.id}-${item.user}`}
                          className={`rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                            item.role === 'sc'
                              ? 'border-amber-400/40 bg-amber-500/10'
                              : item.role === 'guard'
                                ? 'border-brand/30 bg-brand-soft'
                                : 'border-border/75 bg-card/90'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[11px] font-semibold ${
                                item.role === 'sc'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : item.role === 'guard'
                                    ? 'text-brand'
                                    : 'text-foreground'
                              }`}
                            >
                              {item.user}
                            </span>
                            {item.role === 'guard' ? (
                              <span className="rounded bg-brand/15 px-1 py-0.5 text-[10px] leading-none font-medium text-brand">
                                舰长
                              </span>
                            ) : item.role === 'sc' ? (
                              <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] leading-none font-medium text-amber-700 dark:text-amber-300">
                                SC
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                            {item.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/85 px-2.5 py-1.5 text-[11px] text-foreground whitespace-nowrap">
                      <Layers className="size-3.5 text-brand shrink-0" />
                      <span>图层编排</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/85 px-2.5 py-1.5 text-[11px] text-foreground whitespace-nowrap">
                      <Mic className="size-3.5 text-pink-500 shrink-0" />
                      <span>多引擎 TTS</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/85 px-2.5 py-1.5 text-[11px] text-foreground whitespace-nowrap">
                      <Music2 className="size-3.5 text-amber-500 shrink-0" />
                      <span>歌单点歌</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 左下景深悬浮胶囊 */}
          <div className="pointer-events-none hidden sm:flex items-center gap-2.5 rounded-xl border border-border/80 bg-card/95 px-3.5 py-2 text-xs shadow-[var(--shadow-2)] backdrop-blur-md absolute -bottom-10 left-4 z-20">
            <span className="flex-center size-7 rounded-lg bg-pink-500/12 text-pink-500 shrink-0">
              <Users className="size-3.5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-foreground">主页装修 · 实时联动</div>
              <div className="text-[10px] text-muted-foreground">开播态切换 · OC 设定 · 约稿表</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
