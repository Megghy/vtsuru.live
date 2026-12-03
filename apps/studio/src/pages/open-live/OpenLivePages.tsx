import { useParams, useRouter } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  FormField,
  Input,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { ArrowRight, KeyRound, Sparkles, Wrench } from 'lucide-react'
import { Fragment, useState } from 'react'

import { SpeechConsole } from '../manage/community/speech/SpeechConsole'
import { ToolDetailView, ToolsCatalogView } from '../manage/tools/ToolsHub'
import { OPEN_LIVE_MODULES, OpenLiveShell } from './openLiveContext'
import { OpenLiveDanmujiConsole } from './OpenLiveDanmujiConsole'
import { OpenLiveLotteryConsole } from './OpenLiveLotteryConsole'
import { OpenLiveQueueConsole } from './OpenLiveQueueConsole'
import { OpenLiveRequestConsole } from './OpenLiveRequestConsole'
import { OpenLiveSession, useOpenLiveController } from './openLiveSession'

export function OpenLiveIndexPage() {
  return (
    <OpenLiveSession>
      <OpenLiveIndexContent />
    </OpenLiveSession>
  )
}

function OpenLiveIndexContent() {
  const { history } = useRouter()
  const controller = useOpenLiveController()
  const [codeInput, setCodeInput] = useState(controller.code)

  return (
    <OpenLiveShell
      controller={controller}
      activeKey="index"
      pageTitle="平台概览"
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="space-y-1.5 border-b border-border/70 pb-4">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-semibold text-foreground m-0">幻星开放平台工作台</h1>
            <StatusBadge
              tone={
                controller.bridge.status === 'connected'
                  ? 'success'
                  : controller.hasCode
                    ? 'warning'
                    : 'neutral'
              }
            >
              {controller.isDemoPreview
                ? '本地演示模式'
                : controller.bridge.status === 'connected'
                  ? `已连接直播间 ${controller.bridge.roomId ?? ''}`
                  : controller.hasCode
                    ? '已配置身份码'
                    : '等待身份码 (?Code=)'}
            </StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed m-0">
            面向 B 站幻星开放平台 H5 插件场景，自动读取启动参数{' '}
            <code className="font-mono">?Code=</code>{' '}
            建立直播间长连接；无需站内账号登录即可直接使用全部互动控制台，实用工具箱支持免码访问。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-3"
        >
          <FormField
            label="开放平台身份码 (Code)"
            description="通常由幻星启动参数自动传入，也可在此手动输入测试或开启演示模拟"
          >
            <div className="flex flex-wrap gap-2">
              <Input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="输入或粘贴幻星身份码..."
                className="flex-1 min-w-52 font-mono"
              />
              <Button
                variant="brand"
                onClick={() => controller.applyManualAuth(codeInput)}
              >
                <KeyRound className="size-3.5" />
                应用并连接
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  controller.enterDemoPreview()
                  toast.success('已开启本地演示模式')
                }}
              >
                <Sparkles className="size-3.5 text-brand" />
                本地演示模拟
              </Button>
            </div>
          </FormField>
        </SurfaceCard>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {OPEN_LIVE_MODULES.map((mod) => {
            const Icon = mod.icon
            const unlocked = Boolean(mod.exemptCode || controller.hasCode)
            const targetPath =
              mod.id === 'tools'
                ? `/open-live/tools${controller.searchSuffix}`
                : `/open-live/${mod.id}${controller.searchSuffix}`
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
                      <Badge variant={unlocked ? 'brand' : 'outline'}>
                        {unlocked ? '已就绪' : '需身份码'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed m-0">
                    {mod.desc}
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button
                    variant={unlocked ? 'brand' : 'outline'}
                    onClick={() => history.push(targetPath)}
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
    </OpenLiveShell>
  )
}

export function OpenLiveModulePage() {
  return (
    <OpenLiveSession>
      <OpenLiveModuleContent />
    </OpenLiveSession>
  )
}

function OpenLiveModuleContent() {
  const { history } = useRouter()
  const params = useParams({ strict: false }) as { module?: string }
  const rawModule = (params.module ?? '').trim().toLowerCase()
  const normalizedModule = rawModule === 'live-lottery' ? 'lottery' : rawModule

  const controller = useOpenLiveController()
  const matched = OPEN_LIVE_MODULES.find((m) => m.id === normalizedModule)

  if (!matched) {
    return (
      <OpenLiveShell
        controller={controller}
        activeKey="index"
        pageTitle="未知模块"
      >
        <div className="max-w-4xl mx-auto space-y-4">
          <SurfaceCard
            padding="lg"
            className="space-y-2"
          >
            <h1 className="text-base font-semibold text-foreground m-0">未找到对应开放平台模块</h1>
            <p className="text-xs text-muted-foreground m-0">
              请从下方可用模块卡片中选择需要打开的控制台。
            </p>
          </SurfaceCard>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {OPEN_LIVE_MODULES.map((mod) => {
              const Icon = mod.icon
              const targetPath =
                mod.id === 'tools'
                  ? `/open-live/tools${controller.searchSuffix}`
                  : `/open-live/${mod.id}${controller.searchSuffix}`
              return (
                <SurfaceCard
                  key={mod.id}
                  padding="md"
                  className="flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Icon className="size-4 text-[var(--brand)]" />
                      <span>{mod.title}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground m-0">{mod.desc}</p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => history.push(targetPath)}
                  >
                    打开
                    <ArrowRight className="size-3.5" />
                  </Button>
                </SurfaceCard>
              )
            })}
          </div>
        </div>
      </OpenLiveShell>
    )
  }

  return (
    <OpenLiveShell
      controller={controller}
      activeKey={matched.id}
      pageTitle={matched.title}
      requireCode={!matched.exemptCode}
    >
      <Fragment key={controller.scope ?? 'unverified'}>
        {controller.hasCode &&
        !controller.scope &&
        ['queue', 'live-request', 'lottery', 'danmuji'].includes(matched.id) ? (
          <Alert>
            <AlertDescription>主播身份尚未验证，当前操作只保留在本次会话中。</AlertDescription>
          </Alert>
        ) : null}
        {matched.id === 'lottery' ? <OpenLiveLotteryConsole controller={controller} /> : null}
        {matched.id === 'live-request' ? <OpenLiveRequestConsole controller={controller} /> : null}
        {matched.id === 'queue' ? <OpenLiveQueueConsole controller={controller} /> : null}
        {matched.id === 'danmuji' ? <OpenLiveDanmujiConsole controller={controller} /> : null}
        {matched.id === 'speech' ? (
          <SpeechConsole
            embeddedOpenLive
            externalBridge={controller.bridge}
          />
        ) : null}
      </Fragment>
      {matched.id === 'tools' ? (
        <ToolsCatalogView
          basePath="/open-live/tools"
          searchSuffix={controller.searchSuffix}
        />
      ) : null}
    </OpenLiveShell>
  )
}

export function OpenLiveToolsPage() {
  return (
    <OpenLiveSession>
      <OpenLiveToolsContent />
    </OpenLiveSession>
  )
}

function OpenLiveToolsContent() {
  const controller = useOpenLiveController()
  return (
    <OpenLiveShell
      controller={controller}
      activeKey="tools"
      pageTitle="实用工具箱"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Wrench className="size-3.5 text-[var(--brand)]" />
          <span>免身份码与登录即可直接在浏览器使用全部直播辅助工具</span>
        </div>
        <ToolsCatalogView
          basePath="/open-live/tools"
          searchSuffix={controller.searchSuffix}
        />
      </div>
    </OpenLiveShell>
  )
}

export function OpenLiveToolDetailPage() {
  return (
    <OpenLiveSession>
      <OpenLiveToolDetailContent />
    </OpenLiveSession>
  )
}

function OpenLiveToolDetailContent() {
  const params = useParams({ strict: false }) as { tool?: string }
  const toolId = (params.tool ?? '').trim()
  const controller = useOpenLiveController()

  return (
    <OpenLiveShell
      controller={controller}
      activeKey="tools"
      pageTitle="工具详情"
    >
      <ToolDetailView
        toolId={toolId}
        backPath="/open-live/tools"
        searchSuffix={controller.searchSuffix}
      />
    </OpenLiveShell>
  )
}
