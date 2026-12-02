import { useNavigate, useParams } from '@tanstack/react-router'
import { Badge, Button, Empty, Input, ScrollArea, Separator, SurfaceCard } from '@vtsuru/ui'
import {
  ArrowRight,
  BookOpen,
  Building2,
  Code2,
  Layers,
  MessageSquareMore,
  Monitor,
  Rocket,
  Search,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

interface DocArticle {
  slug: string
  title: string
  summary: string
  categoryId: string
  sections: Array<{
    heading: string
    body: string
    code?: string
  }>
  manageTo?: string
  manageLabel?: string
}

interface DocCategory {
  id: string
  title: string
  icon: LucideIcon
}

const DOC_CATEGORIES: DocCategory[] = [
  { id: 'getting-started', title: '入门指南', icon: Rocket },
  { id: 'obs-widgets', title: 'OBS 挂件与场景', icon: Layers },
  { id: 'live-interact', title: '直播互动管理', icon: MessageSquareMore },
  { id: 'desktop-client', title: '桌面客户端', icon: Monitor },
  { id: 'public-page', title: '公开主页与 .tsx 沙箱', icon: Code2 },
  { id: 'org-ops', title: '组织与运维', icon: Building2 },
]

const DOC_ARTICLES: DocArticle[] = [
  {
    slug: 'getting-started/quick-start',
    categoryId: 'getting-started',
    title: '快速开始：账号注册与 B 站身份绑定',
    summary: '在 3 分钟内完成主播工作台初始化、绑定主播身份码并开启公开主页。',
    manageTo: '/manage',
    manageLabel: '前往控制台总览',
    sections: [
      {
        heading: '1. 创建账号并验证邮箱',
        body: '注册主播账号后，系统会向绑定邮箱发送验证链接。完成邮箱验证即可解锁歌单、日程表与提问箱管理；若仅希望先行体验，可在登录入口点击「演示账号」进入本地会话模式。',
      },
      {
        heading: '2. 绑定 B 站主播身份码',
        body: '在控制台总览填写来自 B 站直播中心的身份码（Auth Code），系统将自动关联房间号并解锁弹幕点播、弹幕机、实时播控台与弹幕抽奖等实时功能。',
      },
      {
        heading: '3. 分享你的公开主页',
        body: '所有已启用的功能模块会自动挂载至 /@你的用户名 页面，可将链接直接配置到 B 站个人简介或直播间公告中。',
      },
    ],
  },
  {
    slug: 'getting-started/audience-auth',
    categoryId: 'getting-started',
    title: '观众快捷认证机制说明',
    summary: '观众无需注册密码，通过直播间发送指定验证弹幕即可完成跨频道身份认领。',
    manageTo: '/bili-auth',
    manageLabel: '打开观众认证页',
    sections: [
      {
        heading: '验证原理',
        body: '系统会为当前会话生成一次性 6 位验证码。观众前往指定验证直播间发送该验证码弹幕，服务端在数秒内确认 UID 归属并签发只读观众凭证。',
      },
      {
        heading: '观众中心能力',
        body: '完成认证后，观众可在 /manage/user/points 查看自己在各个主播处的积分余额、待领取礼物、兑换订单以及历史点歌记录。',
      },
    ],
  },
  {
    slug: 'obs-widgets/browser-source',
    categoryId: 'obs-widgets',
    title: '在 OBS 中添加透明浏览器源',
    summary: '统一说明弹幕机、点播队列、投票与组件库在 OBS Studio 中的推荐尺寸与刷新配置。',
    manageTo: '/manage/danmuji',
    manageLabel: '打开弹幕机配置',
    sections: [
      {
        heading: '添加步骤',
        body: '在 OBS 来源面板点击「+」选择「浏览器」，将工作台生成的 /obs/... 或 /obs-store/... 地址粘贴到 URL 框内。建议宽度 480–800，高度按实际列表条数设置为 600–900，勾选「不可见时关闭源」可降低空载占用。',
      },
      {
        heading: '样式与通道同步',
        body: 'OBS 组件库支持按 channel 频道名隔离多个同类挂件实例（例如同时挂两个不同目标的计数器）。修改配置后通过 SignalR 与本地 BroadcastChannel 实时推送，无需重启浏览器源。',
        code: 'https://vtsuru.live/obs-store/goal?uid=10001&channel=guard-monthly',
      },
    ],
  },
  {
    slug: 'obs-widgets/scene-editor',
    categoryId: 'obs-widgets',
    title: 'OBS 场景编辑器与自由画布',
    summary: '在一个浏览器源内组合背景层、媒体层、文本框、粒子特效与多个实时挂件。',
    manageTo: '/manage/obs-scene-editor',
    manageLabel: '进入场景编辑器',
    sections: [
      {
        heading: '多图层编排',
        body: '场景编辑器提供 1920x1080 基准画布，支持拖拽定位、等比缩放、图层置顶与显隐切换，并在右侧属性面板微调位置坐标与透明度。',
      },
      {
        heading: '独立播放页',
        body: '保存场景后复制对应的场景播放链接，仅需在 OBS 中添加一个 1920x1080 浏览器源即可承载整套直播画面叠加层。',
      },
    ],
  },
  {
    slug: 'live-interact/song-request',
    categoryId: 'live-interact',
    title: '弹幕点播、歌单与点歌机配置',
    summary: '梳理点歌指令前缀、SC 优先排序、舰长门槛以及冷却防刷规则。',
    manageTo: '/manage/live-request',
    manageLabel: '打开弹幕点播',
    sections: [
      {
        heading: '弹幕点播 vs 点歌机',
        body: '「弹幕点播」面向主播清唱或伴奏翻唱，可限制仅允许点取歌单内的已录曲目；「点歌机」面向音频自动连播场景，支持网易云等音源时长限制与音量控制。',
      },
      {
        heading: '防刷与优先级',
        body: '可单独设定每人同时在队列中的上限、同一用户点歌冷却秒数与最低粉丝牌等级。开启「SC 优先」后，醒目留言附带的点歌指令会自动排至普通弹幕点歌之前。',
      },
    ],
  },
  {
    slug: 'live-interact/points-and-queue',
    categoryId: 'live-interact',
    title: '积分商城、签到与弹幕排队',
    summary: '配置礼物换算比例、每日签到连签奖励、商城兑换审核以及水友赛排队。',
    manageTo: '/manage/point',
    manageLabel: '打开积分与商城',
    sections: [
      {
        heading: '积分获取来源',
        body: '支持直播间签到、礼物投喂、SC 以及上舰（舰长/提督/总督）自动入账，也支持管理员在流水页手动补发或扣减积分。',
      },
      {
        heading: '弹幕排队轮换',
        body: '在队列规则中设定每批上车人数（如 4 人车队），直播过程中点击「完成并下一批」即可自动将当前批次标记完成并推进下一批观众。',
      },
    ],
  },
  {
    slug: 'desktop-client/overview',
    categoryId: 'desktop-client',
    title: '桌面客户端安装与事件采集',
    summary: '了解桌面端如何稳定拉取直播间弹幕、礼物事件并同步至网页工作台与 OBS。',
    manageTo: '/download',
    manageLabel: '前往下载页',
    sections: [
      {
        heading: '为什么推荐配合桌面客户端',
        body: '桌面客户端直接在本机建立直播间长连接，支持低延迟本地播控台、键鼠回显采集、本地 TTS 语音播报以及与 OBS WebSocket 的原生联动。',
      },
      {
        heading: '内置实时播控台',
        body: '网页端 /live-dashboard 与桌面客户端共用同一套播控组件，可在第二块显示器上同时监控弹幕流、点歌队列与高价值 SC。',
      },
    ],
  },
  {
    slug: 'public-page/tsx-sandbox',
    categoryId: 'public-page',
    title: '公开主页装修与自定义 .tsx 区块沙箱',
    summary: '使用内置区块快速搭页，或通过受控 .tsx 沙箱编写自定义互动组件。',
    manageTo: '/manage/user-page-builder',
    manageLabel: '进入主页装修',
    sections: [
      {
        heading: '整站主题与语义令牌',
        body: '公开页内置 7 套整站视觉主题，所有区块自动继承对比度校验后的语义色板（背景、卡片、主色与边框），无需在组件内硬编码亮暗灰阶。',
      },
      {
        heading: '自定义 .tsx 沙箱约束',
        body: '沙箱代码在隔离 Worker/Iframe 中编译执行，可读取当前主播的只读公开上下文（歌单、日程、基础资料），但无法访问登录 Cookie 或发起跨域越权请求。',
        code: 'export default function GreetingBlock({ streamer }) {\n  return <div className="p-4 rounded-lg border">欢迎来到 {streamer.name} 的主页</div>\n}',
      },
    ],
  },
  {
    slug: 'org-ops/organization',
    categoryId: 'org-ops',
    title: '组织协作、成员权限与代管模式',
    summary: '面向公会与多主播社团的统一管理：角色分工、积分代管与审计日志。',
    manageTo: '/org',
    manageLabel: '打开组织协作',
    sections: [
      {
        heading: '角色与权限边界',
        body: '组织支持所有者（Owner）、管理员（Admin）与普通成员三级角色。只有所有者与管理员可见主播管理、成员审批、积分代管、订单代管与审计日志标签页。',
      },
      {
        heading: '邀请链接与安全审计',
        body: '通过 /org/join?code=... 邀请主播或运营人员加入组织。所有代管模式（?as=目标主播）下的积分调整与订单处理均会写入组织审计日志，便于事后核对。',
      },
    ],
  },
]

export default function DocsPage() {
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { _splat?: string }
  const splat = params._splat ?? ''

  const [keyword, setKeyword] = useState('')
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const filteredArticles = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return DOC_ARTICLES
    return DOC_ARTICLES.filter(
      (article) =>
        article.title.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q) ||
        article.sections.some(
          (s) => s.heading.toLowerCase().includes(q) || s.body.toLowerCase().includes(q),
        ),
    )
  }, [keyword])

  const activeArticle = useMemo(() => {
    if (splat) {
      const exact = DOC_ARTICLES.find((a) => a.slug === splat)
      if (exact) return exact
    }
    return filteredArticles[0] ?? DOC_ARTICLES[0]
  }, [splat, filteredArticles])

  const openArticle = (slug: string) => {
    void navigate({ to: '/docs/$', params: { _splat: slug } })
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-6xl mx-auto w-full flex-1 px-4 py-6 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6">
        <aside className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索文档（按 / 聚焦）..."
              className="pl-8"
            />
          </div>

          <SurfaceCard padding="sm">
            <ScrollArea className="max-h-[70vh]">
              <nav
                aria-label="文档目录"
                className="space-y-4 pr-2"
              >
                {DOC_CATEGORIES.map((category) => {
                  const Icon = category.icon
                  const items = filteredArticles.filter((a) => a.categoryId === category.id)
                  if (items.length === 0) return null
                  return (
                    <div
                      key={category.id}
                      className="space-y-1"
                    >
                      <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <Icon className="size-3.5 shrink-0" />
                        <span>{category.title}</span>
                      </div>
                      <div className="space-y-0.5">
                        {items.map((article) => {
                          const isActive = activeArticle?.slug === article.slug
                          return (
                            <Button
                              key={article.slug}
                              variant={isActive ? 'secondary' : 'ghost'}
                              className="w-full justify-start text-left font-normal"
                              onClick={() => openArticle(article.slug)}
                            >
                              <span className="truncate">{article.title}</span>
                            </Button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
                {filteredArticles.length === 0 ? (
                  <Empty
                    icon={<BookOpen className="size-6" />}
                    title="无匹配文档"
                    description="请尝试换一个关键词。"
                  />
                ) : null}
              </nav>
            </ScrollArea>
          </SurfaceCard>
        </aside>

        <main className="min-w-0">
          {activeArticle ? (
            <SurfaceCard
              padding="lg"
              className="space-y-6"
            >
              <div className="space-y-2 border-b border-border/70 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline">
                    {DOC_CATEGORIES.find((c) => c.id === activeArticle.categoryId)?.title ?? '文档'}
                  </Badge>
                  {activeArticle.manageTo ? (
                    <Button
                      variant="brand"
                      onClick={() => void navigate({ to: activeArticle.manageTo as never })}
                    >
                      {activeArticle.manageLabel ?? '前往对应功能'}
                      <ArrowRight className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
                <h1 className="text-xl font-semibold text-foreground">{activeArticle.title}</h1>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {activeArticle.summary}
                </p>
              </div>

              <div className="space-y-6">
                {activeArticle.sections.map((section, idx) => (
                  <div
                    key={section.heading}
                    className="space-y-2"
                  >
                    <h2 className="text-sm font-semibold text-foreground">{section.heading}</h2>
                    <p className="text-xs text-muted-foreground leading-6">{section.body}</p>
                    {section.code ? (
                      <pre className="rounded-md border border-border bg-muted/60 p-3 text-xs font-mono text-foreground overflow-x-auto">
                        <code>{section.code}</code>
                      </pre>
                    ) : null}
                    {idx < activeArticle.sections.length - 1 ? (
                      <Separator className="mt-4" />
                    ) : null}
                  </div>
                ))}
              </div>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              <Empty
                icon={<BookOpen className="size-8" />}
                title="请选择一篇文档"
                description="在左侧目录选择章节以查看完整说明。"
              />
            </SurfaceCard>
          )}
        </main>
      </div>
    </div>
  )
}
