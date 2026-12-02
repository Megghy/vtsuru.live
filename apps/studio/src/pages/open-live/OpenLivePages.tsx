import { useNavigate, useParams } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  FormField,
  Input,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  ArrowRight,
  Gift,
  KeyRound,
  ListOrdered,
  MessageSquareMore,
  PlayCircle,
  Volume2,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'

import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

interface OpenLiveModuleItem {
  id: string
  title: string
  desc: string
  manageTo: string
  icon: LucideIcon
  exemptCode?: boolean
}

const OPEN_LIVE_MODULES: OpenLiveModuleItem[] = [
  {
    id: 'live-request',
    title: '弹幕点播',
    desc: '接收幻星开放平台直播间点歌弹幕与队列管理',
    manageTo: '/manage/live-request',
    icon: PlayCircle,
  },
  {
    id: 'queue',
    title: '弹幕排队',
    desc: '实时管理水友赛与互动连麦车队',
    manageTo: '/manage/queue',
    icon: ListOrdered,
  },
  {
    id: 'live-lottery',
    title: '弹幕抽奖',
    desc: '基于直播间实时弹幕进行条件开奖',
    manageTo: '/manage/live-lottery',
    icon: Gift,
  },
  {
    id: 'danmuji',
    title: '弹幕机',
    desc: '配置 5 套透明叠加风格的 OBS 弹幕流',
    manageTo: '/manage/danmuji',
    icon: MessageSquareMore,
  },
  {
    id: 'speech',
    title: '语音读弹幕',
    desc: '使用浏览器 Web Speech 自动朗读弹幕与礼物',
    manageTo: '/manage/speech',
    icon: Volume2,
  },
  {
    id: 'tools',
    title: '实用工具箱',
    desc: '免身份码直接使用 11 项主播辅助工具',
    manageTo: '/manage/tools',
    icon: Wrench,
    exemptCode: true,
  },
]

function readInitialOpenLiveCode(): string {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  return (params.get('Code') || params.get('code') || '').trim()
}

export function OpenLiveIndexPage() {
  const navigate = useNavigate()
  const [code, setCode] = useState<string>(readInitialOpenLiveCode)
  const hasCode = code.trim().length > 0

  const handleOpenModule = (mod: OpenLiveModuleItem) => {
    if (!mod.exemptCode && !hasCode) {
      toast.warning('请先填写幻星开放平台身份码（?Code= 参数）')
      return
    }
    void navigate({
      to: '/open-live/$module',
      params: { module: mod.id },
      search: hasCode ? ({ Code: code.trim() } as never) : undefined,
    })
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-5xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="space-y-1.5 border-b border-border/70 pb-4">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground">幻星开放平台快捷入口</h1>
            <StatusBadge tone={hasCode ? 'success' : 'warning'}>
              {hasCode ? '已携带身份码' : '等待输入 Code'}
            </StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            面向 B 站幻星开放平台内嵌浏览器场景，自动读取 URL 中的 ?Code=
            身份码直达对应实时互动模块；实用工具箱支持免码访问。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-3"
        >
          <FormField
            label="开放平台身份码 (Code)"
            description="通常由启动参数 ?Code= 自动注入，也可在此手动粘贴测试"
          >
            <div className="flex flex-wrap gap-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="粘贴身份码或点击填入演示码"
                className="flex-1 min-w-52 font-mono"
              />
              <Button
                variant="outline"
                onClick={() => {
                  setCode('DEMO-OPEN-LIVE-CODE')
                  toast.success('已填入本地演示身份码')
                }}
              >
                <KeyRound className="size-3.5" />
                填入演示码
              </Button>
            </div>
          </FormField>
        </SurfaceCard>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {OPEN_LIVE_MODULES.map((mod) => {
            const Icon = mod.icon
            const unlocked = Boolean(mod.exemptCode || hasCode)
            return (
              <SurfaceCard
                key={mod.id}
                padding="md"
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Icon className="size-4 text-[var(--brand)] shrink-0" />
                      <span>{mod.title}</span>
                    </div>
                    {mod.exemptCode ? (
                      <Badge variant="secondary">免码可用</Badge>
                    ) : (
                      <Badge variant={unlocked ? 'outline' : 'secondary'}>
                        {unlocked ? '已解锁' : '需身份码'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{mod.desc}</p>
                </div>
                <div className="flex justify-end">
                  <Button
                    variant={unlocked ? 'brand' : 'outline'}
                    onClick={() => handleOpenModule(mod)}
                  >
                    打开模块
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function OpenLiveModulePage() {
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { module?: string }
  const moduleId = (params.module ?? '').trim().toLowerCase()
  const matched = OPEN_LIVE_MODULES.find((m) => m.id === moduleId)
  const code = readInitialOpenLiveCode()
  const isAllowed = Boolean(matched && (matched.exemptCode || code))

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-3xl mx-auto w-full px-4 py-10 space-y-5">
        {!matched ? (
          <Alert>
            <AlertTitle className="text-xs">未找到对应的开放平台模块</AlertTitle>
            <AlertDescription className="text-xs">
              请返回开放平台入口选择有效的功能模块。
            </AlertDescription>
          </Alert>
        ) : !isAllowed ? (
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-amber-500" />
              <span>缺少开放平台身份码 (?Code=)</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              访问「{matched.title}」需要 URL 携带有效的 ?Code=
              身份码参数。若仅需使用本地小工具，可直接访问免码豁免的实用工具箱。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/open-live' })}
              >
                返回入口填写身份码
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  void navigate({ to: '/open-live/$module', params: { module: 'tools' } })
                }
              >
                前往实用工具箱（免码）
              </Button>
            </div>
          </SurfaceCard>
        ) : (
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <matched.icon className="size-5 text-[var(--brand)]" />
                <h1 className="text-base font-semibold text-foreground">
                  开放平台 · {matched.title}
                </h1>
              </div>
              <StatusBadge tone="success">
                {matched.exemptCode ? '免码模式' : `Code: ${code.slice(0, 8)}…`}
              </StatusBadge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{matched.desc}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="brand"
                onClick={() => void navigate({ to: matched.manageTo as never })}
              >
                进入完整控制台视图
                <ArrowRight className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                onClick={() => void navigate({ to: '/open-live' })}
              >
                切换其他开放平台模块
              </Button>
            </div>
          </SurfaceCard>
        )}
      </div>
    </div>
  )
}
