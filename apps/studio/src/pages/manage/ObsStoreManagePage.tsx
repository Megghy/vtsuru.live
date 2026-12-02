import { useParams } from '@tanstack/react-router'
import {
  Badge,
  Button,
  ColorPicker,
  CopyButton,
  FormField,
  Input,
  NumberField,
  PageHeader,
  ScrollArea,
  SettingRow,
  StatusBadge,
  SurfaceCard,
  Switch,
  toast,
} from '@vtsuru/ui'
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  Coins,
  Disc3,
  ExternalLink,
  Film,
  Gamepad2,
  Gift,
  Heart,
  Keyboard,
  Mic,
  Music2,
  Package,
  Radio,
  Search,
  Send,
  Sparkles,
  Store,
  Subtitles,
  Target,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

interface ObsWidgetMeta {
  id: string
  name: string
  category: '基础叠加' | '直播互动' | '输入与形象' | '展示与榜单'
  desc: string
  icon: LucideIcon
  defaultConfig: {
    title: string
    accentColor: string
    target: number
    current: number
    unit: string
    showBorder: boolean
  }
}

const OBS_WIDGET_CATALOG: ObsWidgetMeta[] = [
  {
    id: 'counter',
    name: '计数器',
    category: '基础叠加',
    desc: '用于死亡次数、连胜或任务计数',
    icon: Sparkles,
    defaultConfig: {
      title: '今日计数',
      accentColor: '#38bdf8',
      target: 100,
      current: 12,
      unit: '次',
      showBorder: true,
    },
  },
  {
    id: 'goal',
    name: '目标进度条',
    category: '基础叠加',
    desc: '展示大航海、关注或筹款进度',
    icon: Target,
    defaultConfig: {
      title: '本月舰长目标',
      accentColor: '#34d399',
      target: 100,
      current: 64,
      unit: '舰',
      showBorder: true,
    },
  },
  {
    id: 'clock',
    name: '直播时钟',
    category: '基础叠加',
    desc: '高帧率实时时间与日期显示',
    icon: Clock,
    defaultConfig: {
      title: '本地时间',
      accentColor: '#38bdf8',
      target: 60,
      current: 0,
      unit: '',
      showBorder: true,
    },
  },
  {
    id: 'checklist',
    name: '任务清单',
    category: '基础叠加',
    desc: '展示当前直播待办与完成进度',
    icon: CheckSquare,
    defaultConfig: {
      title: '今日待办',
      accentColor: '#60a5fa',
      target: 5,
      current: 2,
      unit: '项',
      showBorder: true,
    },
  },
  {
    id: 'subtitle',
    name: '实时字幕条',
    category: '基础叠加',
    desc: '滚动展示主播公告或识别字幕',
    icon: Subtitles,
    defaultConfig: {
      title: '直播字幕',
      accentColor: '#f8fafc',
      target: 100,
      current: 0,
      unit: '',
      showBorder: false,
    },
  },
  {
    id: 'live-hud',
    name: '直播间状态 HUD',
    category: '展示与榜单',
    desc: '聚合人气、粉丝数与开播时长',
    icon: Radio,
    defaultConfig: {
      title: '直播 HUD',
      accentColor: '#38bdf8',
      target: 1000,
      current: 620,
      unit: '人',
      showBorder: true,
    },
  },
  {
    id: 'alert-box',
    name: '事件播报提醒盒',
    category: '直播互动',
    desc: '新关注、礼物、SC 与上舰弹窗提示',
    icon: Bell,
    defaultConfig: {
      title: '感谢投喂',
      accentColor: '#f59e0b',
      target: 10,
      current: 1,
      unit: '条',
      showBorder: true,
    },
  },
  {
    id: 'gift-board',
    name: '礼物排行板',
    category: '展示与榜单',
    desc: '本场礼物贡献榜单实时更新',
    icon: Gift,
    defaultConfig: {
      title: '本场投喂榜',
      accentColor: '#fb7185',
      target: 10,
      current: 5,
      unit: '名',
      showBorder: true,
    },
  },
  {
    id: 'schedule',
    name: '日程表挂件',
    category: '展示与榜单',
    desc: '在画面角落展示本周排班预告',
    icon: Calendar,
    defaultConfig: {
      title: '本周直播日程',
      accentColor: '#38bdf8',
      target: 7,
      current: 4,
      unit: '场',
      showBorder: true,
    },
  },
  {
    id: 'point-showcase',
    name: '积分商城橱窗',
    category: '展示与榜单',
    desc: '轮播推荐积分可兑换商品',
    icon: Coins,
    defaultConfig: {
      title: '积分商城推荐',
      accentColor: '#fbbf24',
      target: 5,
      current: 3,
      unit: '件',
      showBorder: true,
    },
  },
  {
    id: 'video-collect',
    name: '视频征集播单',
    category: '直播互动',
    desc: '显示当前正在鉴赏的投稿视频信息',
    icon: Film,
    defaultConfig: {
      title: '视频征集鉴赏',
      accentColor: '#a78bfa',
      target: 20,
      current: 8,
      unit: '稿',
      showBorder: true,
    },
  },
  {
    id: 'now-playing',
    name: '正在播放音乐卡',
    category: '基础叠加',
    desc: '展示当前伴奏或点歌机曲目与进度',
    icon: Disc3,
    defaultConfig: {
      title: '正在播放',
      accentColor: '#38bdf8',
      target: 240,
      current: 96,
      unit: '秒',
      showBorder: true,
    },
  },
  {
    id: 'song-picker',
    name: '随机抽歌器',
    category: '直播互动',
    desc: '从歌单随机滚动抽取下一首演唱曲目',
    icon: Music2,
    defaultConfig: {
      title: '随机歌单抽选',
      accentColor: '#f472b6',
      target: 50,
      current: 1,
      unit: '首',
      showBorder: true,
    },
  },
  {
    id: 'wheel',
    name: '互动幸运转盘',
    category: '直播互动',
    desc: '多扇区概率转盘，适合惩罚与福利环节',
    icon: Sparkles,
    defaultConfig: {
      title: '幸运转盘',
      accentColor: '#fb923c',
      target: 8,
      current: 1,
      unit: '项',
      showBorder: true,
    },
  },
  {
    id: 'mystery-box',
    name: '盲盒开箱提示',
    category: '直播互动',
    desc: '实时展示直播间盲盒拆箱战绩统计',
    icon: Package,
    defaultConfig: {
      title: '盲盒统计',
      accentColor: '#c084fc',
      target: 50,
      current: 14,
      unit: '个',
      showBorder: true,
    },
  },
  {
    id: 'emote-hype',
    name: '表情热度雨',
    category: '直播互动',
    desc: '弹幕高频表情飘屏与热度计数',
    icon: Heart,
    defaultConfig: {
      title: '表情热度',
      accentColor: '#fb7185',
      target: 100,
      current: 45,
      unit: '次',
      showBorder: false,
    },
  },
  {
    id: 'gamepad',
    name: '游戏手柄回显',
    category: '输入与形象',
    desc: '60fps 低延迟按键与摇杆状态可视化',
    icon: Gamepad2,
    defaultConfig: {
      title: '手柄回显',
      accentColor: '#23ade5',
      target: 100,
      current: 100,
      unit: '%',
      showBorder: false,
    },
  },
  {
    id: 'keycast',
    name: '键盘按键回显',
    category: '输入与形象',
    desc: '实时展示键盘按键与鼠标点击状态',
    icon: Keyboard,
    defaultConfig: {
      title: '按键回显',
      accentColor: '#38bdf8',
      target: 100,
      current: 0,
      unit: '',
      showBorder: true,
    },
  },
  {
    id: 'typing-cat',
    name: '敲键盘小猫',
    category: '输入与形象',
    desc: '随键盘与鼠标节奏摆动双爪的桌宠挂件',
    icon: Keyboard,
    defaultConfig: {
      title: '敲键小猫',
      accentColor: '#fbbf24',
      target: 100,
      current: 0,
      unit: '',
      showBorder: false,
    },
  },
  {
    id: 'pngtuber',
    name: '单人 PNGTuber 立绘',
    category: '输入与形象',
    desc: '根据麦克风音量自动切换闭嘴/开口立绘',
    icon: Mic,
    defaultConfig: {
      title: 'PNGTuber',
      accentColor: '#34d399',
      target: 100,
      current: 20,
      unit: 'dB',
      showBorder: false,
    },
  },
  {
    id: 'pngtuber-collab',
    name: '多人联动立绘',
    category: '输入与形象',
    desc: '同屏展示多位嘉宾的发言高亮状态',
    icon: Users,
    defaultConfig: {
      title: '多人联动',
      accentColor: '#60a5fa',
      target: 4,
      current: 2,
      unit: '人',
      showBorder: false,
    },
  },
  {
    id: 'voice-avatars',
    name: '语音频道头像灯',
    category: '输入与形象',
    desc: '联动语音频道成员头像与说话高亮环',
    icon: Mic,
    defaultConfig: {
      title: '语音频道',
      accentColor: '#34d399',
      target: 6,
      current: 3,
      unit: '人',
      showBorder: false,
    },
  },
]

function resolveInitialWidgetId(routeParam?: string): string {
  const queryComponent =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('component')?.trim().toLowerCase()
      : ''
  const raw = (routeParam || queryComponent || '').replace(/-manage$/i, '').toLowerCase()
  const matched = OBS_WIDGET_CATALOG.find((w) => w.id === raw)
  return matched ? matched.id : (OBS_WIDGET_CATALOG[0]?.id ?? 'counter')
}

export default function ObsStoreManagePage() {
  const { account, isDemoMode } = useAccount()
  const params = useParams({ strict: false }) as { widgetManage?: string }

  const [selectedId, setSelectedId] = useState<string>(() =>
    resolveInitialWidgetId(params.widgetManage),
  )
  const [keyword, setKeyword] = useState('')
  const [channel, setChannel] = useState('default')
  const [syncing, setSyncing] = useState(false)

  const selectedWidget = useMemo(
    () => OBS_WIDGET_CATALOG.find((w) => w.id === selectedId) ?? OBS_WIDGET_CATALOG[0]!,
    [selectedId],
  )

  const [configByWidget, setConfigByWidget] = useState<
    Record<string, ObsWidgetMeta['defaultConfig']>
  >({})

  const config = configByWidget[selectedWidget.id] ?? selectedWidget.defaultConfig

  const setConfig = (
    updater: (prev: ObsWidgetMeta['defaultConfig']) => ObsWidgetMeta['defaultConfig'],
  ) => {
    setConfigByWidget((prevMap) => {
      const current = prevMap[selectedWidget.id] ?? selectedWidget.defaultConfig
      return {
        ...prevMap,
        [selectedWidget.id]: updater(current),
      }
    })
  }

  const filteredWidgets = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return OBS_WIDGET_CATALOG
    return OBS_WIDGET_CATALOG.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.id.includes(q) ||
        w.category.includes(q) ||
        w.desc.toLowerCase().includes(q),
    )
  }, [keyword])

  const normalizedChannel = channel.trim() || 'default'
  const userId = String(account?.id || 10001)
  const obsUrl = buildObsUrl(`/obs-store/${selectedWidget.id}`, {
    uid: userId,
    channel: normalizedChannel,
  })

  const handlePushSync = async () => {
    setSyncing(true)
    const payload = {
      config: {
        title: config.title,
        accentColor: config.accentColor,
        target: config.target,
        unit: config.unit,
        showBorder: config.showBorder,
      },
      runtime: {
        count: config.current,
        current: config.current,
        value: config.current,
      },
    }

    try {
      const storageKey = `vtsuru:obs-store:${userId}:${selectedWidget.id}:${normalizedChannel}`
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(storageKey, JSON.stringify(payload))
        localStorage.setItem(
          `vtsuru:obs:${selectedWidget.id}:${normalizedChannel}`,
          JSON.stringify(payload),
        )
      }
      if (typeof BroadcastChannel !== 'undefined') {
        for (const chName of [
          `vtsuru:obs:${selectedWidget.id}:${normalizedChannel}`,
          `vtsuru:obs:${userId}:${selectedWidget.id}:${normalizedChannel}`,
        ]) {
          const bc = new BroadcastChannel(chName)
          bc.postMessage(payload)
          bc.close()
        }
      }
      if (!isDemoMode) {
        await studioPost(
          `/api/obs-store/sync/${encodeURIComponent(userId)}/${encodeURIComponent(selectedWidget.id)}/${encodeURIComponent(normalizedChannel)}`,
          payload,
        ).catch(() => {})
      }
      toast.success(`已实时推送「${selectedWidget.name}」配置到通道 ${normalizedChannel}`)
    } finally {
      setSyncing(false)
    }
  }

  const SelectedIcon = selectedWidget.icon

  return (
    <div className="space-y-5">
      <PageHeader
        title="OBS 组件库"
        description="提供 22 款透明浏览器源挂件，支持按渠道 ID 独立隔离并实时同步状态到 OBS。"
        badge={<StatusBadge tone="info">{OBS_WIDGET_CATALOG.length} 款挂件</StatusBadge>}
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制挂件 OBS 地址"
              toastMessage="OBS 挂件地址已复制"
            />
            <Button
              variant="brand"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              新窗口预览
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5">
        <SurfaceCard
          padding="sm"
          className="space-y-3"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索挂件名称或标识..."
              className="pl-8"
            />
          </div>

          <ScrollArea className="h-[520px]">
            <div className="space-y-1 pr-2">
              {filteredWidgets.map((widget) => {
                const Icon = widget.icon
                const active = widget.id === selectedWidget.id
                return (
                  <Button
                    key={widget.id}
                    variant={active ? 'secondary' : 'ghost'}
                    className="w-full justify-start gap-2 font-normal"
                    onClick={() => setSelectedId(widget.id)}
                  >
                    <Icon className="size-3.5 shrink-0 text-[var(--brand)]" />
                    <span className="truncate flex-1 text-left">{widget.name}</span>
                    <Badge
                      variant="outline"
                      className="text-[10px]"
                    >
                      {widget.category}
                    </Badge>
                  </Button>
                )
              })}
            </div>
          </ScrollArea>
        </SurfaceCard>

        <div className="space-y-4">
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex-between flex-wrap gap-2 border-b border-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-md bg-[var(--brand)]/12 text-[var(--brand)] flex-center">
                  <SelectedIcon className="size-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">{selectedWidget.name}</h2>
                    <Badge
                      variant="outline"
                      className="font-mono"
                    >
                      {selectedWidget.id}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{selectedWidget.desc}</p>
                </div>
              </div>
              <Button
                variant="brand"
                disabled={syncing}
                onClick={() => void handlePushSync()}
              >
                <Send className="size-3.5" />
                {syncing ? '同步中...' : '实时推送到 OBS'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="渠道 ID (channel)"
                description="同类挂件可填写不同渠道名以同时挂载多个独立实例"
              >
                <Input
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="default"
                  className="font-mono"
                />
              </FormField>
              <FormField label="挂件标题">
                <Input
                  value={config.title}
                  onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
                />
              </FormField>
              <FormField label="当前数值 / 计数">
                <NumberField
                  value={config.current}
                  min={0}
                  max={1000000}
                  onValueChange={(v) => {
                    if (v !== null) setConfig((c) => ({ ...c, current: v }))
                  }}
                />
              </FormField>
              <FormField label="目标上限">
                <NumberField
                  value={config.target}
                  min={1}
                  max={1000000}
                  onValueChange={(v) => {
                    if (v !== null) setConfig((c) => ({ ...c, target: v }))
                  }}
                />
              </FormField>
              <FormField label="数值单位">
                <Input
                  value={config.unit}
                  onChange={(e) => setConfig((c) => ({ ...c, unit: e.target.value }))}
                  placeholder="次 / 舰 / 元"
                />
              </FormField>
              <FormField label="强调色">
                <ColorPicker
                  value={config.accentColor}
                  onChange={(val) => setConfig((c) => ({ ...c, accentColor: val }))}
                />
              </FormField>
            </div>

            <SettingRow
              title="显示卡片描边与背板"
              description="关闭后呈现更简洁的纯文字透明悬浮效果"
              variant="compact"
            >
              <Switch
                checked={config.showBorder}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, showBorder: v }))}
              />
            </SettingRow>

            <FormField label="生成的 OBS 浏览器源地址">
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={obsUrl}
                  className="font-mono"
                />
                <CopyButton
                  text={obsUrl}
                  toastMessage="挂件地址已复制"
                />
              </div>
            </FormField>
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="flex-between flex-wrap gap-3"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Store className="size-4 text-[var(--brand)] shrink-0" />
              <span>
                点击「实时推送到 OBS」会同时通过本地 BroadcastChannel 与云端同步接口更新挂件显示。
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                onClick={() => setConfig((c) => ({ ...c, current: Math.max(0, c.current - 1) }))}
              >
                -1
              </Button>
              <Button
                variant="secondary"
                onClick={() => setConfig((c) => ({ ...c, current: c.current + 1 }))}
              >
                +1 快速计数
              </Button>
            </div>
          </SurfaceCard>
        </div>
      </div>
    </div>
  )
}
