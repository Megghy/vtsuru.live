import {
  buildSandboxDocument,
  CUSTOM_TSX_LIMITS,
  normalizeCustomTsxProps,
  type CustomTsxProps,
  type SandboxThemePayload,
} from '@vtsuru/scene-core/user-page'
import { Alert, AlertDescription, AlertTitle, Button, Spin, toast } from '@vtsuru/ui'
import { AlertTriangle, Code2, RefreshCw } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { inspectCustomCssAsync } from './cssAstGuard'
import { resolveBuilderFileUrl } from './fileResources'
import { compileSandboxTsx } from './tsxCompiler'

interface BridgeRequestMessage {
  __vtsuruBridge: true
  channelId: string
  direction: 'to-host' | 'height' | 'error'
  requestId?: number
  method?: string
  params?: unknown
  height?: number
  error?: string
}

export interface TsxSandboxPreviewProps {
  config: CustomTsxProps | Record<string, unknown>
  themeVars?: Record<string, string>
  isDark?: boolean
  mode?: 'block' | 'custom'
  className?: string
  onDiagnostics?: (issues: string[]) => void
}

function buildAssetMap(assets: CustomTsxProps['assets']): Record<string, string> {
  const result: Record<string, string> = {}
  for (const item of assets.slice(0, CUSTOM_TSX_LIMITS.maxAssets)) {
    const key = item.key?.trim()
    if (!key || !CUSTOM_TSX_LIMITS.assetKeyRegex.test(key)) continue
    const raw = item.file?.path || item.url || ''
    if (!raw) continue
    result[key] = resolveBuilderFileUrl(raw)
  }
  return result
}

export function TsxSandboxPreview({
  config,
  themeVars,
  isDark = true,
  className,
  onDiagnostics,
}: TsxSandboxPreviewProps) {
  const { account } = useAccount()
  const normalized = useMemo(() => normalizeCustomTsxProps(config), [config])
  const channelId = useId()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const [compileState, setCompileState] = useState<{
    status: 'loading' | 'ready' | 'error'
    srcDoc: string
    errors: string[]
  }>({ status: 'loading', srcDoc: '', errors: [] })
  const [runtimeError, setRuntimeError] = useState<string | null>(null)
  const [autoHeight, setAutoHeight] = useState<number>(normalized.height)
  const [reloadSeed, setReloadSeed] = useState(0)

  const hasTsx = normalized.tsxSource.trim().length > 0

  const themePayload: SandboxThemePayload = useMemo(
    () => ({
      isDark,
      primaryColor: themeVars?.['--primary'] ?? '#23ade5',
      accentColor: themeVars?.['--primary'] ?? '#23ade5',
      bgColor: themeVars?.['--background'] ?? (isDark ? '#18181b' : '#ffffff'),
      fgColor: themeVars?.['--foreground'] ?? (isDark ? '#fafafa' : '#09090b'),
      cardBg: themeVars?.['--card'] ?? (isDark ? '#1c1c20' : '#ffffff'),
      borderColor: themeVars?.['--border'] ?? 'rgba(148,163,184,0.24)',
      mutedColor: themeVars?.['--muted-foreground'] ?? (isDark ? '#a1a1aa' : '#71717a'),
      radius: themeVars?.['--radius'] ?? '8px',
      fontFamily: themeVars?.['--vtsuru-page-font-family'] ?? 'system-ui, sans-serif',
    }),
    [isDark, themeVars],
  )

  useEffect(() => {
    if (!hasTsx) {
      queueMicrotask(() => {
        onDiagnostics?.(['组件源码为空'])
      })
      return
    }
    let cancelled = false

    const compile = async () => {
      const [tsxRes, cssRes] = await Promise.all([
        compileSandboxTsx(normalized.tsxSource),
        inspectCustomCssAsync(normalized.cssSource ?? ''),
      ])
      if (cancelled) return

      const errors = [
        ...tsxRes.errors,
        ...cssRes.issues.map((item) => `CSS 第 ${item.line} 行：${item.message}`),
      ]
      onDiagnostics?.(errors)
      if (errors.length > 0) {
        setCompileState({ status: 'error', srcDoc: '', errors })
        return
      }

      const assets = buildAssetMap(normalized.assets)
      const srcDoc = buildSandboxDocument({
        channelId,
        compiledFactoryJs: tsxRes.code,
        safeCss: cssRes.css,
        theme: themePayload,
        assets,
      })
      setRuntimeError(null)
      setCompileState({ status: 'ready', srcDoc, errors: [] })
    }

    void compile()
    return () => {
      cancelled = true
    }
  }, [
    channelId,
    hasTsx,
    normalized.assets,
    normalized.cssSource,
    normalized.tsxSource,
    onDiagnostics,
    themePayload,
  ])

  useEffect(() => {
    const win = iframeRef.current?.contentWindow
    if (!win || compileState.status !== 'ready') return
    win.postMessage(
      {
        __vtsuruBridge: true,
        channelId,
        direction: 'event',
        event: 'theme-change',
        payload: themePayload,
      },
      '*',
    )
  }, [channelId, compileState.status, themePayload])

  useEffect(() => {
    if (compileState.status !== 'ready') return
    let active = true

    const send = (payload: Record<string, unknown>) => {
      if (!active) return
      iframeRef.current?.contentWindow?.postMessage(
        { __vtsuruBridge: true, channelId, ...payload },
        '*',
      )
    }

    const handleMethod = async (method: string, params: unknown): Promise<unknown> => {
      switch (method) {
        case 'getContext':
          return {
            userId: account?.id ?? 10001,
            name: account?.streamerInfo?.name || account?.name || 'VTsuru 主播',
            title: account?.streamerInfo?.title || '直播间标题预览',
            avatarUrl: account?.avatarUrl || '',
            isLive: account?.streamerInfo?.isStreaming === true,
            theme: themePayload,
          }
        case 'getSongs':
          return [
            { id: 1, name: '夜に駆ける', author: ['YOASOBI'], language: ['日语'], tags: ['流行'] },
            { id: 2, name: '群青', author: ['YOASOBI'], language: ['日语'], tags: ['燃曲'] },
            { id: 3, name: 'Lemon', author: ['米津玄师'], language: ['日语'], tags: ['抒情'] },
            { id: 4, name: '稻香', author: ['周杰伦'], language: ['国语'], tags: ['经典'] },
          ]
        case 'getSongRequestState':
          return { enabled: true, queueCount: 3, current: '夜に駆ける' }
        case 'getSchedule':
          return [
            { day: '周三 20:00', title: '独立游戏实况', time: '20:00' },
            { day: '周五 20:00', title: '周五歌回专场', time: '20:00' },
            { day: '周日 21:00', title: '棉花糖杂谈回', time: '21:00' },
          ]
        case 'getCheckInRanking':
          return [
            { name: '星光观众', days: 42 },
            { name: '阿茶', days: 28 },
            { name: '小铃铛', days: 19 },
          ]
        case 'getQuestions':
          return [
            { id: 1, content: '最近最喜欢哪首歌？', answer: '群青和晴天！' },
            { id: 2, content: '下次歌回什么时候？', answer: '本周五晚上八点不见不散。' },
          ]
        case 'getPointGoods':
          return [
            { id: 1, name: '限定语音包', price: 300 },
            { id: 2, name: '签绘明信片', price: 1200 },
          ]
        case 'getVideoCollects':
          return [{ id: 'demo-collect', title: '二创切片征集', count: 12 }]
        case 'requestSong':
          toast.info(`沙箱预览：模拟点歌「${String(params ?? '')}」`)
          return undefined
        case 'openQuestionBox':
          toast.info('沙箱预览：模拟打开提问箱')
          return undefined
        case 'navigate':
          toast.info(`沙箱预览：模拟跳转至「${String(params ?? '')}」`)
          return undefined
        case 'copyText':
          if (typeof params === 'string' && navigator.clipboard) {
            await navigator.clipboard.writeText(params).catch(() => {})
          }
          toast.success('已复制文本')
          return undefined
        case 'toast': {
          const obj = (params && typeof params === 'object' ? params : {}) as {
            message?: string
            type?: string
          }
          const msg = String(obj.message ?? '')
          if (msg) toast.info(msg)
          return undefined
        }
        default:
          throw new Error(`未知桥接方法: ${method}`)
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'null' || event.source !== iframeRef.current?.contentWindow) return
      const msg = event.data as BridgeRequestMessage | null
      if (!msg || msg.__vtsuruBridge !== true || msg.channelId !== channelId) return

      if (msg.direction === 'height') {
        if (typeof msg.height === 'number' && Number.isFinite(msg.height) && msg.height > 0) {
          const clamped = Math.min(normalized.maxHeight, Math.max(120, Math.ceil(msg.height)))
          setAutoHeight(clamped)
        }
        return
      }

      if (msg.direction === 'error') {
        if (typeof msg.error === 'string' && msg.error.trim()) {
          setRuntimeError(msg.error.slice(0, 400))
        }
        return
      }

      if (msg.direction !== 'to-host' || !msg.requestId || typeof msg.method !== 'string') return
      const requestId = msg.requestId
      void handleMethod(msg.method, msg.params)
        .then((data) => send({ direction: 'to-sandbox', requestId, ok: true, data }))
        .catch((err: unknown) =>
          send({
            direction: 'to-sandbox',
            requestId,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        )
    }

    window.addEventListener('message', onMessage)
    return () => {
      active = false
      window.removeEventListener('message', onMessage)
    }
  }, [account, channelId, compileState.status, normalized.maxHeight, themePayload])

  if (!hasTsx) {
    return (
      <Alert className={className}>
        <Code2 className="size-4" />
        <AlertTitle>尚未配置自定义 TSX 内容</AlertTitle>
        <AlertDescription>请编写默认导出的 React TSX 组件后查看沙箱预览。</AlertDescription>
      </Alert>
    )
  }

  if (compileState.status === 'error') {
    return (
      <Alert
        variant="destructive"
        className={className}
      >
        <AlertTriangle className="size-4" />
        <AlertTitle>沙箱编译 / CSS 校验未通过</AlertTitle>
        <AlertDescription className="space-y-1">
          {compileState.errors.map((err) => (
            <div
              key={err}
              className="text-xs font-mono"
            >
              {err}
            </div>
          ))}
        </AlertDescription>
      </Alert>
    )
  }

  const resolvedHeight =
    normalized.heightMode === 'viewport'
      ? '420px'
      : normalized.heightMode === 'fixed'
        ? `${normalized.height}px`
        : `${autoHeight}px`

  const containerClass = [
    'relative w-full min-w-0 overflow-hidden',
    normalized.framed && !normalized.immersive
      ? 'rounded-[var(--radius)] border border-border'
      : '',
    normalized.backgrounded && !normalized.immersive ? 'bg-card' : 'bg-transparent',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={containerClass}>
      {compileState.status === 'loading' ? (
        <div className="flex-center py-10">
          <Spin label="正在编译 TSX 沙箱..." />
        </div>
      ) : (
        <iframe
          key={reloadSeed}
          ref={iframeRef}
          srcDoc={compileState.srcDoc}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          className="block w-full border-0 bg-transparent"
          style={{ height: resolvedHeight, minHeight: '140px' }}
          aria-label="自定义 TSX 安全沙箱预览"
        />
      )}
      {runtimeError ? (
        <div className="flex-between gap-2 border-t border-border bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span className="truncate">运行异常：{runtimeError}</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setRuntimeError(null)
              setReloadSeed((n) => n + 1)
            }}
          >
            <RefreshCw className="size-3.5" />
            <span>重载</span>
          </Button>
        </div>
      ) : null}
    </div>
  )
}
