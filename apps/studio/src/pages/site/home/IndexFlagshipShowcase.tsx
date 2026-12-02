import { useNavigate } from '@tanstack/react-router'
import { Badge, Button, SimpleTooltip, Tabs, TabsList, TabsTrigger, VtsuruLogo } from '@vtsuru/ui'
import {
  ArrowUpRight,
  CheckCircle2,
  Clapperboard,
  Code2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Layers,
  LayoutGrid,
  Monitor,
  Play,
  Radio,
  Sparkles,
  Volume2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { CLIENT_CAPABILITIES, EXTERNAL_LINKS, SITE_TEMPLATE_PREVIEWS } from './indexData'

type MockObsScene = 'talk' | 'sing' | 'brb'
type ClientPreviewTab = 'live' | 'auto' | 'subtitle'

interface MockObsLayer {
  id: string
  name: string
  visible: boolean
  global: boolean
}

const INITIAL_LAYERS: readonly MockObsLayer[] = [
  { id: 'danmu', name: 'OBS 弹幕机', visible: true, global: true },
  { id: 'vote', name: '弹幕投票条', visible: true, global: false },
  { id: 'frame', name: '立绘遮罩框', visible: true, global: false },
  { id: 'clock', name: '辉光管时钟', visible: true, global: true },
]

const MOCK_VOICES = ['早安打招呼', '感谢上舰！', '晚安摇篮曲'] as const
const OC_SWATCHES = ['#23ADE5', '#F472B6', '#FDE68A', '#1E293B'] as const
const DEFAULT_TEMPLATE = SITE_TEMPLATE_PREVIEWS[0]!

export function IndexFlagshipShowcase() {
  const navigate = useNavigate()

  // 展区 1：7 套个人主页整站模板 + 积木预览状态
  const [selectedTemplateId, setSelectedTemplateId] = useState(DEFAULT_TEMPLATE.id)
  const [mockPageStreaming, setMockPageStreaming] = useState(true)
  const [playingVoiceIndex, setPlayingVoiceIndex] = useState<number | null>(null)
  const voiceTimerRef = useRef<number>(0)

  // 展区 2：OBS 场景编排状态
  const [mockObsScene, setMockObsScene] = useState<MockObsScene>('talk')
  const [obsLayers, setObsLayers] = useState<MockObsLayer[]>(() => [...INITIAL_LAYERS])

  // 展区 3：桌面客户端运行态
  const [clientTab, setClientTab] = useState<ClientPreviewTab>('live')

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) window.clearTimeout(voiceTimerRef.current)
    }
  }, [])

  const activeTemplate =
    SITE_TEMPLATE_PREVIEWS.find((tpl) => tpl.id === selectedTemplateId) ?? DEFAULT_TEMPLATE

  const playMockVoice = (idx: number) => {
    if (voiceTimerRef.current) window.clearTimeout(voiceTimerRef.current)
    setPlayingVoiceIndex(idx)
    voiceTimerRef.current = window.setTimeout(() => {
      setPlayingVoiceIndex(null)
    }, 1500)
  }

  const toggleMockLayer = (id: string) => {
    setObsLayers((prev) =>
      prev.map((layer) => (layer.id === id ? { ...layer, visible: !layer.visible } : layer)),
    )
  }

  const isLayerVisible = (id: string) => obsLayers.find((layer) => layer.id === id)?.visible ?? true

  return (
    <section
      id="flagship"
      className="relative py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            三大核心能力，覆盖直播内外
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
            涵盖个人主页装修、OBS 场景编排与本地桌面播控支持，可在下方交互面板中直接体验效果。
          </p>
        </div>

        <div className="mt-14 space-y-20 lg:space-y-28">
          {/* ==================== 展区 1：可视化个人主页装修 + 7 套整站主题 ==================== */}
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5 flex flex-col items-start min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-500">
                  <LayoutGrid className="size-4" />
                  可视化个人主页装修
                </span>
                <Badge variant="outline">7 套整站主题 · 44 种区块</Badge>
              </div>

              <h3 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                高自由度的 Bento 风格个人主页
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                支持多子页面、Bento 跨列网格、开播与定时自动显隐以及 Google Fonts
                字体库。除常规链接与相册外，内置 OC 设定集、约稿价目表与声按钮语音板，并可一键切换 7
                套整站风格模板。
              </p>

              <ul className="mt-5 space-y-2 text-xs sm:text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-pink-500 shrink-0" />
                  <span>内置 OC 三视图色卡、约稿排单价目与可试听语音板</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-pink-500 shrink-0" />
                  <span>直连直播状态、10 套日程表、6 套歌单、弹幕投票与排队</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-pink-500 shrink-0" />
                  <span>支持 JSON 导入导出、个人模板保存与新标签草稿预览</span>
                </li>
              </ul>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Button
                  variant="brand"
                  onClick={() => void navigate({ to: '/manage/user-page-builder' })}
                >
                  打开主页编辑器
                  <ArrowUpRight className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => window.open('/@demo', '_blank', 'noopener,noreferrer')}
                >
                  查看示例主页
                  <ExternalLink className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-w-0">
              <div className="overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[var(--shadow-popover)] backdrop-blur-md">
                {/* 7 套模板切卡条 */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {SITE_TEMPLATE_PREVIEWS.map((tpl) => {
                      const active = tpl.id === activeTemplate.id
                      return (
                        <Button
                          key={tpl.id}
                          size="xs"
                          variant={active ? 'default' : 'ghost'}
                          className={
                            active
                              ? 'bg-brand text-brand-foreground hover:bg-brand/90'
                              : 'text-muted-foreground hover:text-foreground'
                          }
                          onClick={() => setSelectedTemplateId(tpl.id)}
                        >
                          {tpl.name}
                        </Button>
                      )
                    })}
                  </div>

                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setMockPageStreaming((v) => !v)}
                  >
                    <span
                      className={`size-1.5 rounded-full ${
                        mockPageStreaming ? 'bg-emerald-500' : 'bg-muted-foreground/50'
                      }`}
                    />
                    {mockPageStreaming ? '直播中' : '未开播预告'}
                  </Button>
                </div>

                {/* 模板主题预览画布 */}
                <div
                  className={`bg-gradient-to-br ${activeTemplate.surfaceClass} p-4 sm:p-5 space-y-3 transition-colors duration-200`}
                >
                  <div className="flex-between gap-2 rounded-lg border border-border/70 bg-card/85 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: activeTemplate.accentHex }}
                      />
                      <span className="font-semibold text-foreground shrink-0">
                        {activeTemplate.name}
                      </span>
                      <span className="text-muted-foreground truncate">
                        {activeTemplate.summary}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      {activeTemplate.badge}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-7 rounded-xl border border-border/80 bg-card/90 p-3.5 min-w-0">
                      <div className="flex items-center gap-3">
                        <div className="flex-center size-12 shrink-0 rounded-xl bg-brand-soft p-2 ring-1 ring-brand/25">
                          <VtsuruLogo className="size-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-foreground truncate">
                              小鹤 VTsuru
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                                mockPageStreaming
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-pink-500/12 text-pink-600 dark:text-pink-400'
                              }`}
                            >
                              {mockPageStreaming ? 'LIVE 直播中' : '明晚 20:00 预告'}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {mockPageStreaming
                              ? '正在直播：周五晚间歌回 + 弹幕点歌'
                              : '下播休息中，欢迎先来歌单预点或投递棉花糖~'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex-between rounded-lg bg-inset/75 px-3 py-2 border border-border/60">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          OC 设定集 · 角色配色
                        </span>
                        <div className="flex items-center gap-1.5">
                          {OC_SWATCHES.map((hex) => (
                            <SimpleTooltip
                              key={hex}
                              content={`色值 ${hex}`}
                            >
                              <span
                                className="size-4 rounded-full ring-1 ring-black/10 dark:ring-white/20 cursor-default"
                                style={{ backgroundColor: hex }}
                              />
                            </SimpleTooltip>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-5 flex flex-col justify-between rounded-xl border border-border/80 bg-card/90 p-3.5 min-w-0">
                      <div className="flex-between">
                        <span className="text-xs font-bold text-foreground">约稿与价目表</span>
                        <Badge
                          variant="success"
                          size="xs"
                        >
                          接稿中
                        </Badge>
                      </div>
                      <div className="my-2.5 space-y-1.5 text-[11px]">
                        <div className="flex-between rounded-md bg-inset/75 px-2.5 py-1.5 border border-border/60">
                          <span className="text-foreground">Q 版头像 / 表情包</span>
                          <span className="font-semibold text-brand tabular-nums">￥120+</span>
                        </div>
                        <div className="flex-between rounded-md bg-inset/75 px-2.5 py-1.5 border border-border/60">
                          <span className="text-foreground">Live2D 拆分立绘</span>
                          <span className="font-semibold text-brand tabular-nums">￥1800+</span>
                        </div>
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        排单档位与联系方式一键复制
                      </div>
                    </div>

                    <div className="sm:col-span-12 rounded-xl border border-border/80 bg-card/90 p-3.5">
                      <div className="mb-2 flex-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Volume2 className="size-3.5 text-pink-500" />
                          语音包 / 声按钮（点一下试试）
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          支持防重叠 / 混音模式
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {MOCK_VOICES.map((voice, idx) => {
                          const playing = playingVoiceIndex === idx
                          return (
                            <Button
                              key={voice}
                              variant={playing ? 'secondary' : 'outline'}
                              className={
                                playing
                                  ? 'border-pink-400 bg-pink-500/12 text-pink-600 dark:text-pink-300'
                                  : ''
                              }
                              onClick={() => playMockVoice(idx)}
                            >
                              <Play
                                className={`size-3 shrink-0 ${playing ? 'fill-current' : ''}`}
                              />
                              <span className="truncate">{playing ? '播放中...' : voice}</span>
                            </Button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ==================== 展区 2：OBS 场景编辑器（左舞台右文） ==================== */}
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7 lg:order-1 order-2 relative min-w-0">
              <div className="overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[var(--shadow-popover)] backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-foreground">切换场景：</span>
                    <Tabs
                      value={mockObsScene}
                      onValueChange={(val) => {
                        if (val === 'talk' || val === 'sing' || val === 'brb') {
                          setMockObsScene(val)
                        }
                      }}
                    >
                      <TabsList>
                        <TabsTrigger value="talk">杂谈间</TabsTrigger>
                        <TabsTrigger value="sing">歌回舞台</TabsTrigger>
                        <TabsTrigger value="brb">中场休息</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>
                  <span className="text-[11px] text-muted-foreground">点击右侧切换图层显隐</span>
                </div>

                <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-12 sm:p-5">
                  {/* 16:9 仿真画布 */}
                  <div className="sm:col-span-8 relative aspect-video overflow-hidden rounded-xl border border-border dark:border-white/15 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-3.5 text-white">
                    <div className="home-obs-grid pointer-events-none absolute inset-0 opacity-30" />

                    {isLayerVisible('clock') ? (
                      <div className="absolute top-3 right-3 rounded-lg border border-sky-400/35 bg-black/50 px-2.5 py-1 font-mono text-xs text-sky-300 backdrop-blur-sm">
                        21:30:48
                      </div>
                    ) : null}

                    {isLayerVisible('frame') ? (
                      <div className="absolute bottom-3 left-3">
                        <div
                          className={`flex items-center gap-2.5 rounded-2xl border border-brand/50 bg-brand/15 px-3 py-2 backdrop-blur-sm transition-transform duration-300 ${
                            mockObsScene === 'sing' ? 'translate-x-6 -translate-y-2 scale-105' : ''
                          }`}
                        >
                          <div className="flex-center size-10 rounded-xl bg-white/10 p-1.5 shrink-0">
                            <VtsuruLogo className="size-full" />
                          </div>
                          <div className="text-left min-w-0">
                            <div className="text-[11px] font-semibold">
                              {mockObsScene === 'talk'
                                ? '杂谈主画面 · 1920×1080'
                                : mockObsScene === 'sing'
                                  ? '歌回焦点 · 歌词同步'
                                  : '马上回来 · 歌单循环中'}
                            </div>
                            <div className="text-[10px] text-sky-200/80">
                              圆角遮罩 + 图层分组嵌套
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {isLayerVisible('danmu') ? (
                      <div className="absolute top-3 left-3 w-[50%] space-y-1.5 rounded-lg border border-white/12 bg-black/45 p-2 text-[10px] backdrop-blur-sm">
                        <div className="truncate text-sky-300">星屑：场景切换转场很自然</div>
                        <div className="truncate text-pink-300">砂糖：一个浏览器源省心不少</div>
                      </div>
                    ) : null}

                    {isLayerVisible('vote') && mockObsScene !== 'brb' ? (
                      <div className="absolute right-3 bottom-3 w-[44%] rounded-lg border border-pink-400/35 bg-black/55 p-2 text-[10px] backdrop-blur-sm">
                        <div className="flex-between text-pink-200">
                          <span>{mockObsScene === 'sing' ? '下一首点歌' : '弹幕投票 #1'}</span>
                          <span className="tabular-nums">
                            {mockObsScene === 'sing' ? '3 首排队' : '68%'}
                          </span>
                        </div>
                        <div className="mt-1 h-1 rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-brand to-pink-400 transition-all duration-300"
                            style={{ width: mockObsScene === 'sing' ? '76%' : '68%' }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* 图层列表 */}
                  <div className="sm:col-span-4 flex flex-col rounded-xl border border-border/80 bg-inset/60 p-3 min-w-0">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Layers className="size-3.5 text-brand" />
                      图层显隐控制
                    </div>
                    <div className="flex flex-1 flex-col gap-1.5">
                      {obsLayers.map((layer) => (
                        <Button
                          key={layer.id}
                          variant={layer.visible ? 'outline' : 'ghost'}
                          className={`w-full justify-between px-2.5 ${
                            layer.visible ? '' : 'text-muted-foreground line-through opacity-75'
                          }`}
                          onClick={() => toggleMockLayer(layer.id)}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <span className="truncate">{layer.name}</span>
                            {layer.global ? (
                              <span className="rounded bg-brand-soft px-1 py-0.5 text-[9px] leading-none font-medium text-brand no-underline">
                                常驻
                              </span>
                            ) : null}
                          </span>
                          {layer.visible ? (
                            <Eye className="size-3.5 text-brand shrink-0" />
                          ) : (
                            <EyeOff className="size-3.5 shrink-0" />
                          )}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 lg:order-2 order-1 flex flex-col items-start min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                  <Clapperboard className="size-4" />
                  OBS 场景编辑器
                </span>
                <Badge variant="brand">单浏览器源编排</Badge>
              </div>

              <h3 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                浏览器里编排多场景，OBS 只贴一个源
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                在浏览器中自由拖拽图层、分组嵌套并设置圆角与异形遮罩。可将弹幕机、歌单、点播、投票与
                8 类挂件直接嵌入画布，配合客户端或 OBS WebSocket 随场景自动切换。
              </p>

              <ul className="mt-5 space-y-2 text-xs sm:text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-brand shrink-0" />
                  <span>全局常驻层 + 多场景淡入、滑动与缩放转场</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-brand shrink-0" />
                  <span>共享或独立实例配置，支持快捷键精准对齐与锁定</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-brand shrink-0" />
                  <span>一键写入本地 OBS 浏览器源，减少反复复制链接</span>
                </li>
              </ul>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Button
                  variant="brand"
                  onClick={() => void navigate({ to: '/manage/obs-scene-editor' })}
                >
                  打开场景编辑器
                  <ArrowUpRight className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/manage/obs-store' })}
                >
                  浏览 OBS 组件库
                </Button>
              </div>
            </div>
          </div>

          {/* ==================== 展区 3：VTsuru 桌面客户端与实时播控台 ==================== */}
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5 flex flex-col items-start min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <Monitor className="size-4" />
                  桌面客户端与播控台
                </span>
                <Badge variant="warning">Tauri 本地轻量运行</Badge>
              </div>

              <h3 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                开播推流、自动回复、VTS 联动与本地字幕
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                补齐浏览器端无法直接执行的本地能力：开关播 OBS
                推流、模板与脚本自动化、弹幕签到、透明桌面浮窗、VTube Studio
                热键触发以及本地实时语音转写字幕。
              </p>

              <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                {CLIENT_CAPABILITIES.map((cap) => {
                  const Icon = cap.icon
                  return (
                    <div
                      key={cap.id}
                      className="flex items-start gap-2 rounded-lg border border-border/80 bg-card/90 p-2.5 backdrop-blur-sm"
                    >
                      <Icon className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-foreground">{cap.title}</div>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground line-clamp-2">
                          {cap.desc}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Button
                  variant="brand"
                  onClick={() => void navigate({ to: '/download' })}
                >
                  <Download className="size-3.5" />
                  下载桌面客户端
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/live-dashboard' })}
                >
                  打开实时播控台
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/docs' })}
                >
                  <FileText className="size-3.5" />
                  使用说明
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    window.open(EXTERNAL_LINKS.clientRepo, '_blank', 'noopener,noreferrer')
                  }
                >
                  <Code2 className="size-3.5" />
                  客户端源码
                </Button>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-w-0">
              <div className="overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[var(--shadow-popover)] backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                  <Tabs
                    value={clientTab}
                    onValueChange={(val) => {
                      if (val === 'live' || val === 'auto' || val === 'subtitle') {
                        setClientTab(val)
                      }
                    }}
                  >
                    <TabsList>
                      <TabsTrigger value="live">一键开播推流</TabsTrigger>
                      <TabsTrigger value="auto">自动操作与脚本</TabsTrigger>
                      <TabsTrigger value="subtitle">本地语音同传</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <span className="text-[11px] text-muted-foreground">本地客户端运行态</span>
                </div>

                <div className="min-h-[248px] p-4 sm:p-5">
                  {clientTab === 'live' ? (
                    <>
                      <div className="flex-between gap-2">
                        <div className="flex items-center gap-2">
                          <Radio className="size-4 text-emerald-500" />
                          <span className="text-sm font-bold text-foreground">
                            客户端直播管理 · 免直播姬推流
                          </span>
                        </div>
                        <Badge variant="success">OBS 已就绪</Badge>
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                        <div className="rounded-lg border border-border/80 bg-inset/65 p-3">
                          <div className="text-[11px] text-muted-foreground">直播间标题</div>
                          <div className="mt-1 font-medium text-foreground">
                            周末歌回点歌台 · 新场景测试
                          </div>
                        </div>
                        <div className="rounded-lg border border-border/80 bg-inset/65 p-3">
                          <div className="text-[11px] text-muted-foreground">分区与状态</div>
                          <div className="mt-1 font-medium text-foreground">
                            虚拟主播 · 虚拟日常
                          </div>
                        </div>
                        <div className="sm:col-span-2 flex-between gap-2 rounded-lg border border-border/80 bg-inset/65 p-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-muted-foreground">
                              RTMP 推流地址与串流密钥
                            </div>
                            <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                              rtmp://live-push.bilivideo.com/live-bvc/ · ••••••••••••
                            </div>
                          </div>
                          <Badge variant="brand">已同步至 OBS</Badge>
                        </div>
                      </div>
                    </>
                  ) : clientTab === 'auto' ? (
                    <>
                      <div className="flex-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="size-4 text-amber-500" />
                          <span className="text-sm font-bold text-foreground">
                            自动化规则与 JS 执行流
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          EventFetcher 实时监听
                        </span>
                      </div>
                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="rounded-lg border border-border/80 bg-inset/65 p-3">
                          <div className="flex-between">
                            <span className="font-semibold text-foreground">
                              弹幕签到 + 积分入账
                            </span>
                            <Badge
                              variant="success"
                              size="xs"
                            >
                              已启用
                            </Badge>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                            触发词「签到」 → 发放每日积分 → 回复「已连续签到 {'{'}days{'}'} 天」
                          </p>
                        </div>
                        <div className="rounded-lg border border-border/80 bg-inset/65 p-3">
                          <div className="flex-between">
                            <span className="font-semibold text-foreground">
                              上舰私信感谢 + VTS 开心表情
                            </span>
                            <Badge
                              variant="success"
                              size="xs"
                            >
                              已启用
                            </Badge>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                            onGuardBuy() → sendPM() &amp;&amp;
                            vts.triggerHotkey(&apos;celebrate&apos;)
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex-between gap-2">
                        <span className="text-sm font-bold text-foreground">
                          本地语音转写 → OBS 字幕条
                        </span>
                        <Badge variant="brand">低延迟直推</Badge>
                      </div>
                      <div className="mt-4 space-y-3">
                        <div className="rounded-xl border border-transparent dark:border-white/15 bg-slate-900 px-4 py-4 text-center text-sm font-medium text-white shadow-inner">
                          “欢迎大家来到今晚的直播间，等会儿我们先把弹幕投票开起来！”
                        </div>
                        <div className="flex-between text-[11px] text-muted-foreground">
                          <span>已自动归档至当前直播场次复盘文稿</span>
                          <span className="tabular-nums">延迟 ~320ms</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
