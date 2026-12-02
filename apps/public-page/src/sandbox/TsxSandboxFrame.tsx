import {
  CUSTOM_TSX_LIMITS,
  type CustomTsxProps,
  normalizeCustomTsxProps,
} from '@vtsuru/scene-core/user-page'
import { Alert, AlertDescription, AlertTitle, Button, confirm, Spin, toast } from '@vtsuru/ui'
import { AlertTriangle, Code2, RefreshCw } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import {
  fetchPublicCheckInKeyword,
  fetchPublicCheckInRanking,
  fetchPublicPointGoods,
  fetchPublicQuestions,
  fetchPublicQuestionTags,
  fetchPublicSchedule,
  fetchPublicSongList,
  fetchPublicVideoCollects,
  fetchSongRequestState,
  resolveFileUrl,
} from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'
import { compileSandboxTsx } from './compile-tsx'
import { inspectCustomCssAsync } from './css-guard'
import { buildSandboxDocument, type SandboxThemePayload } from './sandbox-document'

const TOKEN_CAPACITY = 20
const TOKEN_REFILL_PER_SEC = 10
const TOAST_COOLDOWN_MS = 1500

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

export interface TsxSandboxFrameProps {
  config: CustomTsxProps | Record<string, unknown>
  mode?: 'block' | 'custom'
  className?: string
}

function buildAssetMap(assets: CustomTsxProps['assets']): Record<string, string> {
  const result: Record<string, string> = {}
  for (const item of assets.slice(0, CUSTOM_TSX_LIMITS.maxAssets)) {
    const key = item.key?.trim()
    if (!key || !CUSTOM_TSX_LIMITS.assetKeyRegex.test(key)) continue
    const raw = item.file?.path || item.url || ''
    if (!raw) continue
    result[key] = resolveFileUrl(raw)
  }
  return result
}

export function TsxSandboxFrame({ config, mode = 'custom', className }: TsxSandboxFrameProps) {
  const page = usePublicPage()
  const normalized = normalizeCustomTsxProps(config)
  const channelId = useId()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const lastToastAtRef = useRef(0)

  const [compileState, setCompileState] = useState<{
    status: 'loading' | 'ready' | 'error'
    srcDoc: string
    errors: string[]
  }>({ status: 'loading', srcDoc: '', errors: [] })
  const [runtimeError, setRuntimeError] = useState<string | null>(null)
  const [autoHeight, setAutoHeight] = useState<number>(normalized.height)
  const [reloadSeed, setReloadSeed] = useState(0)

  const hasTsx = normalized.tsxSource.trim().length > 0
  const hasLegacySource =
    !hasTsx && Boolean(normalized.source && normalized.source.trim().length > 0)

  const themePayload: SandboxThemePayload = {
    isDark: page.isDark,
    primaryColor: page.themeCssVars['--primary'] ?? '#23ade5',
    accentColor: page.themeCssVars['--primary'] ?? '#23ade5',
    bgColor: page.themeCssVars['--background'] ?? (page.isDark ? '#18181b' : '#ffffff'),
    fgColor: page.themeCssVars['--foreground'] ?? (page.isDark ? '#fafafa' : '#09090b'),
    cardBg: page.themeCssVars['--card'] ?? (page.isDark ? '#1c1c20' : '#ffffff'),
    borderColor: page.themeCssVars['--border'] ?? 'rgba(148,163,184,0.24)',
    mutedColor: page.themeCssVars['--muted-foreground'] ?? (page.isDark ? '#a1a1aa' : '#71717a'),
    radius: page.themeCssVars['--radius'] ?? '8px',
    fontFamily: page.themeCssVars['--vtsuru-page-font-family'] ?? 'system-ui, sans-serif',
  }

  const assetsKey = JSON.stringify(normalized.assets)

  useEffect(() => {
    if (!hasTsx) return
    let cancelled = false

    async function compile() {
      const [tsxRes, cssRes] = await Promise.all([
        compileSandboxTsx(normalized.tsxSource),
        inspectCustomCssAsync(normalized.cssSource ?? ''),
      ])
      if (cancelled) return

      const errors = [
        ...tsxRes.errors,
        ...cssRes.issues.map((item) => `CSS 第 ${item.line} 行：${item.message}`),
      ]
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasTsx, normalized.tsxSource, normalized.cssSource, assetsKey, channelId, reloadSeed])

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.isDark, page.themeCssVars, channelId, compileState.status])

  useEffect(() => {
    if (compileState.status !== 'ready') return

    let tokens = TOKEN_CAPACITY
    let updatedAt = performance.now()
    let active = true

    const send = (payload: Record<string, unknown>) => {
      if (!active) return
      iframeRef.current?.contentWindow?.postMessage(
        { __vtsuruBridge: true, channelId, ...payload },
        '*',
      )
    }

    const handleMethod = async (method: string, params: unknown): Promise<unknown> => {
      const uid = page.userInfo.id
      const isDemo = page.isDemoFallback
      const obj =
        params && typeof params === 'object' && !Array.isArray(params)
          ? (params as Record<string, unknown>)
          : {}

      switch (method) {
        case 'getContext':
          return {
            streamer: {
              id: page.userInfo.id,
              name: page.userInfo.streamerInfo?.name || page.userInfo.name,
              biliId: page.userInfo.biliId ?? 0,
              roomId: page.userInfo.biliRoomId ?? page.userInfo.streamerInfo?.roomId ?? 0,
              faceUrl: page.userInfo.streamerInfo?.faceUrl || page.userInfo.faceUrl || '',
              title: page.userInfo.streamerInfo?.title || '',
              bio: page.biliInfo?.sign || page.userInfo.description || '',
              isStreaming: page.userInfo.streamerInfo?.isStreaming === true,
              enabledFeatures: page.navItems.map((n) => n.key),
            },
            bili: page.biliInfo,
            theme: themePayload,
            page: {
              slug: page.activeSlug,
              mode,
              immersive: normalized.immersive,
            },
          }

        case 'getSongs': {
          const songs = await fetchPublicSongList(uid, isDemo)
          const languages = [...new Set(songs.flatMap((s) => s.language ?? []))]
          const tags = [...new Set(songs.flatMap((s) => s.tags ?? []))]
          const kw = typeof obj.keyword === 'string' ? obj.keyword.trim().toLowerCase() : ''
          const filtered = songs.filter((s) => {
            if (kw) {
              const hay = [s.name, s.translateName ?? '', ...s.author].join(' ').toLowerCase()
              if (!hay.includes(kw)) return false
            }
            if (obj.language && !s.language?.includes(String(obj.language))) return false
            if (obj.tag && !s.tags.includes(String(obj.tag))) return false
            if (obj.scOnly && !s.options?.scMinPrice) return false
            if (
              obj.guardOnly &&
              !(s.options?.needJianzhang || s.options?.needTidu || s.options?.needZongdu)
            ) {
              return false
            }
            return true
          })
          const offset = Math.max(0, Number.isInteger(obj.offset) ? Number(obj.offset) : 0)
          const limit = Math.min(
            100,
            Math.max(1, Number.isInteger(obj.limit) ? Number(obj.limit) : 50),
          )
          return {
            total: filtered.length,
            items: filtered.slice(offset, offset + limit),
            languages,
            tags,
          }
        }

        case 'getSongRequestState':
          return fetchSongRequestState(uid, isDemo)

        case 'getSchedule': {
          const weeks = await fetchPublicSchedule(uid, isDemo)
          const year = typeof obj.year === 'number' ? obj.year : undefined
          const week = typeof obj.week === 'number' ? obj.week : undefined
          return {
            weeks: weeks.filter(
              (w) =>
                (year === undefined || w.year === year) && (week === undefined || w.week === week),
            ),
            reserves: page.userInfo.liveReserve ? [page.userInfo.liveReserve] : [],
            liveRoomUrl: page.userInfo.biliRoomId
              ? `https://live.bilibili.com/${page.userInfo.biliRoomId}`
              : '',
          }
        }

        case 'getCheckInRanking': {
          const count = Math.min(100, Math.max(1, Number(obj.count ?? 20)))
          const [keyword, totalRanking, monthlyRanking] = await Promise.all([
            fetchPublicCheckInKeyword(uid, isDemo),
            fetchPublicCheckInRanking(uid, isDemo, { count }),
            obj.monthly
              ? fetchPublicCheckInRanking(uid, isDemo, { count, monthly: true })
              : Promise.resolve([]),
          ])
          return { keyword, totalRanking, monthlyRanking }
        }

        case 'getQuestions': {
          const [tags, questions] = await Promise.all([
            fetchPublicQuestionTags(uid, isDemo),
            fetchPublicQuestions(uid, isDemo),
          ])
          const tagFilter = typeof obj.tag === 'string' ? obj.tag : ''
          return {
            tags,
            questions: tagFilter ? questions.filter((q) => q.tag === tagFilter) : questions,
          }
        }

        case 'getPointGoods':
          return fetchPublicPointGoods(uid, isDemo)

        case 'getVideoCollects':
          return fetchPublicVideoCollects(uid, isDemo)

        case 'requestSong': {
          const songName = typeof params === 'string' ? params.trim() : ''
          if (!songName) throw new Error('歌曲名称不能为空')
          const state = await fetchSongRequestState(uid, isDemo)
          const prefix = state.setting?.orderPrefix || '点歌'
          const command = `${prefix} ${songName}`
          const accepted = await confirm({
            title: '确认点歌',
            description: `将复制直播间点歌指令「${command}」到剪贴板，是否继续？`,
            confirmText: '复制指令',
            cancelText: '取消',
          })
          if (!accepted) {
            return { action: 'cancelled', message: '已取消操作' }
          }
          await navigator.clipboard.writeText(command)
          toast.success(`已复制点歌指令：${command}`)
          return { action: 'copied', message: `已复制：${command}` }
        }

        case 'openQuestionBox': {
          page.navigateTo('question-box')
          return undefined
        }

        case 'navigate': {
          const target = typeof params === 'string' ? params.trim().replace(/^\/+/, '') : ''
          if (target === 'home' || target === '') {
            page.navigateTo('')
          } else {
            page.navigateTo(target)
          }
          return undefined
        }

        case 'copyText': {
          const text = typeof params === 'string' ? params.slice(0, 500) : ''
          if (!text) return false
          try {
            await navigator.clipboard.writeText(text)
            return true
          } catch {
            return false
          }
        }

        case 'toast': {
          const now = Date.now()
          if (now - lastToastAtRef.current < TOAST_COOLDOWN_MS) return undefined
          lastToastAtRef.current = now
          const message = typeof obj.message === 'string' ? obj.message.slice(0, 140) : ''
          if (!message) return undefined
          const type = obj.type
          if (type === 'success') toast.success(message)
          else if (type === 'warning') toast.warning(message)
          else if (type === 'error') toast.error(message)
          else toast.info(message)
          return undefined
        }

        default:
          throw new Error(`不支持的沙箱桥接方法：${method}`)
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'null' || event.source !== iframeRef.current?.contentWindow) return
      const msg = event.data as BridgeRequestMessage | null
      if (!msg || msg.__vtsuruBridge !== true || msg.channelId !== channelId) return

      if (msg.direction === 'height') {
        if (typeof msg.height === 'number' && Number.isFinite(msg.height) && msg.height > 0) {
          const clamped = Math.min(normalized.maxHeight, Math.max(80, Math.ceil(msg.height)))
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

      if (
        msg.direction !== 'to-host' ||
        !Number.isSafeInteger(msg.requestId) ||
        (msg.requestId ?? 0) <= 0 ||
        typeof msg.method !== 'string'
      ) {
        return
      }

      const requestId = msg.requestId!
      const now = performance.now()
      tokens = Math.min(
        TOKEN_CAPACITY,
        tokens + (Math.max(0, now - updatedAt) / 1000) * TOKEN_REFILL_PER_SEC,
      )
      updatedAt = now
      if (tokens < 1) {
        send({ direction: 'to-sandbox', requestId, ok: false, error: '请求过于频繁，请稍后再试' })
        return
      }
      tokens -= 1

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    channelId,
    compileState.status,
    normalized.immersive,
    normalized.maxHeight,
    page.userInfo.id,
    page.isDemoFallback,
  ])

  if (hasLegacySource) {
    return (
      <Alert className={className}>
        <Code2 className="size-4" />
        <AlertTitle>该自定义页面需要迁移至 TSX 沙箱格式</AlertTitle>
        <AlertDescription>
          当前页面仍为旧版自定义脚本配置。请前往工作台页面装修器将其迁移为单文件 React TSX
          组件后重新发布。
        </AlertDescription>
      </Alert>
    )
  }

  if (!hasTsx) {
    return (
      <Alert className={className}>
        <Code2 className="size-4" />
        <AlertTitle>尚未配置自定义 TSX 内容</AlertTitle>
        <AlertDescription>请在页面装修器中编写默认导出的 React TSX 组件并保存。</AlertDescription>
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
        <AlertTitle>自定义组件编译未通过</AlertTitle>
        <AlertDescription className="space-y-1">
          {compileState.errors.map((err, i) => (
            <div
              key={i}
              className="text-xs"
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
      ? '100vh'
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
    <div
      className={containerClass}
      data-site-surface={
        normalized.framed && normalized.backgrounded && !normalized.immersive ? 'card' : undefined
      }
    >
      {compileState.status === 'loading' ? (
        <div className="flex-center py-12">
          <Spin label="正在准备安全沙箱..." />
        </div>
      ) : (
        <iframe
          ref={iframeRef}
          srcDoc={compileState.srcDoc}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          className="block w-full border-0 bg-transparent"
          style={{ height: resolvedHeight, minHeight: normalized.immersive ? '100vh' : '120px' }}
          aria-label="自定义 TSX 安全沙箱"
        />
      )}
      {runtimeError && (
        <div className="flex-between gap-2 border-t border-border bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span className="truncate">运行异常：{runtimeError}</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setReloadSeed((n) => n + 1)}
          >
            <RefreshCw className="size-3.5" />
            <span>重载</span>
          </Button>
        </div>
      )}
    </div>
  )
}
