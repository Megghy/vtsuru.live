import { createMsgPackHubConnection } from '@vtsuru/api'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn, OverlaySurface } from '@vtsuru/ui/lite'
import { Activity, Wifi, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { asRecord, parseBoolParam, parseStrParam, readStr } from '../lib/obs-params'

interface FetchRpcRequest {
  requestId?: string
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string
}

interface FetchRpcResponse {
  requestId?: string
  ok: boolean
  status: number
  body: string
  error?: string
  durationMs: number
}

async function executeRpcFetch(req: FetchRpcRequest): Promise<FetchRpcResponse> {
  const started = performance.now()
  if (!isSafeHttpUrl(req.url)) {
    return {
      requestId: req.requestId,
      ok: false,
      status: 0,
      body: '',
      error: 'Blocked unsafe URL protocol',
      durationMs: 0,
    }
  }
  try {
    const res = await fetch(req.url, {
      method: req.method || 'GET',
      headers: req.headers,
      body: req.body,
    })
    const text = await res.text()
    return {
      requestId: req.requestId,
      ok: res.ok,
      status: res.status,
      body: text,
      durationMs: Math.round(performance.now() - started),
    }
  } catch (err) {
    return {
      requestId: req.requestId,
      ok: false,
      status: 0,
      body: '',
      error: err instanceof Error ? err.message : 'Fetch failed',
      durationMs: Math.round(performance.now() - started),
    }
  }
}

export interface WebFetcherPageProps {
  params: URLSearchParams
}

export default function WebFetcherPage({ params }: WebFetcherPageProps) {
  const token = parseStrParam(params, 'token')
  const showHud = parseBoolParam(params, 'hud', false) || parseBoolParam(params, 'debug', false)

  const [hubState, setHubState] = useState<'connecting' | 'connected' | 'reconnecting' | 'error'>(
    'connecting',
  )
  const [requestCount, setRequestCount] = useState(0)
  const [lastLog, setLastLog] = useState('等待 RPC 指令')
  const hubStateRef = useRef(hubState)
  const startedAtRef = useRef(0)

  useEffect(() => {
    hubStateRef.current = hubState
    if (hubState === 'connected' && startedAtRef.current === 0) {
      startedAtRef.current = Date.now()
    }
  }, [hubState])

  useEffect(() => {
    if (!token) return

    const conn = createMsgPackHubConnection({
      hubPath: '/hub/web-fetcher',
      token,
    })

    const handleHubFetch = async (payload: unknown): Promise<FetchRpcResponse> => {
      const rec = asRecord(payload)
      const req: FetchRpcRequest = {
        requestId: readStr(rec, ['requestId', 'id']) || undefined,
        url: readStr(rec, ['url']),
        method: readStr(rec, ['method'], 'GET'),
        headers: asRecord(rec?.headers) as Record<string, string> | undefined,
        body: typeof rec?.body === 'string' ? rec.body : undefined,
      }
      const result = await executeRpcFetch(req)
      setRequestCount((c) => c + 1)
      setLastLog(`${req.method} ${result.status} (${result.durationMs}ms)`)
      return result
    }

    conn.on('Fetch', (payload: unknown) => {
      const dispatch = async () => {
        const res = await handleHubFetch(payload)
        if (res.requestId) {
          try {
            await conn.invoke('FetchResult', res.requestId, res)
          } catch {
            // Ignore transient hub send failure
          }
        }
      }
      void dispatch()
    })
    conn.on('Ping', () => {
      void conn.invoke('Pong', Date.now()).catch(() => {})
    })
    conn.onreconnecting(() => setHubState('reconnecting'))
    conn.onreconnected(() => setHubState('connected'))
    conn.onclose(() => setHubState('error'))

    let disposed = false
    const startHub = async () => {
      try {
        await conn.start()
        if (!disposed) setHubState('connected')
      } catch {
        if (!disposed) setHubState('error')
      }
    }
    void startHub()

    const onMessage = (ev: MessageEvent) => {
      const rec = asRecord(ev.data)
      if (!rec) return
      const target = ev.source as Window | null

      // @mixer/postmessage-rpc protocol compatibility (serviceID: 'web-fetcher')
      if (rec.type === 'method' && rec.serviceID === 'web-fetcher') {
        const method = readStr(rec, ['method'])
        const id = rec.id
        const p = asRecord(rec.params) ?? {}
        const reply = (result?: unknown, error?: string) => {
          target?.postMessage(
            {
              type: 'reply',
              id,
              serviceID: 'web-fetcher',
              ...(error ? { error: { message: error } } : { result }),
            },
            '*',
          )
        }
        if (method === 'status') {
          reply({
            status: hubStateRef.current,
            type: 'signalr',
            roomId: -1,
            startedAt: startedAtRef.current,
          })
          return
        }
        if (method === 'call-hub') {
          const hubMethod = readStr(p, ['name'])
          const args = Array.isArray(p.args) ? p.args : []
          if (hubMethod) {
            void conn
              .invoke(hubMethod, ...args)
              .then((res) => reply(res))
              .catch((err) => reply(undefined, err instanceof Error ? err.message : String(err)))
          } else {
            reply(undefined, 'Missing hub method name')
          }
          return
        }
        if (method === 'start') {
          void startHub().then(() => reply(true))
          return
        }
        if (method === 'stop') {
          void conn.stop().then(() => reply(true))
          return
        }
      }

      if (rec.type !== 'vtsuru:web-fetcher:rpc') return
      const requestId = readStr(rec, ['requestId'])
      const url = readStr(rec, ['url'])
      if (!url) return

      const dispatchMessage = async () => {
        const result = await executeRpcFetch({
          requestId: requestId || undefined,
          url,
          method: readStr(rec, ['method'], 'GET'),
          headers: asRecord(rec.headers) as Record<string, string> | undefined,
          body: typeof rec.body === 'string' ? rec.body : undefined,
        })
        setRequestCount((c) => c + 1)
        setLastLog(`postMessage ${result.status} (${result.durationMs}ms)`)
        target?.postMessage(
          {
            type: 'vtsuru:web-fetcher:rpc-result',
            requestId,
            result,
          },
          '*',
        )
      }
      void dispatchMessage()
    }

    window.addEventListener('message', onMessage)

    if (window.parent && window.parent !== window) {
      window.setTimeout(() => {
        window.parent.postMessage(
          { type: 'method', serviceID: 'web-fetcher', method: 'ready', params: {} },
          '*',
        )
      }, 500)
    }

    return () => {
      disposed = true
      window.removeEventListener('message', onMessage)
      void conn.stop().catch(() => {})
    }
  }, [token])

  if (!token) {
    return (
      <ObsMissingParam
        moduleName="Web Fetcher 桥接源"
        requiredParams={['token']}
        exampleQuery="/obs/web-fetcher?token=YOUR_TOKEN&hud=1"
      />
    )
  }

  const isOnline = hubState === 'connected'

  if (!showHud) {
    return (
      <div className="p-2">
        <div
          aria-label={`WebFetcher: ${hubState}`}
          className={cn(
            'size-7 rounded-full border-2 border-black/25 shadow-md transition-colors duration-300',
            isOnline ? 'bg-emerald-400' : 'bg-rose-500',
          )}
        />
      </div>
    )
  }

  return (
    <div className="p-2.5">
      <OverlaySurface
        overlayStyle="classic"
        padding="none"
        className={cn(
          'inline-flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs tabular-nums',
          isOnline ? 'border-emerald-400/45' : 'border-amber-400/45',
        )}
      >
        {isOnline ? (
          <Wifi className="size-3.5 shrink-0 text-emerald-400" />
        ) : (
          <WifiOff className="size-3.5 shrink-0 text-amber-400" />
        )}
        <span className="font-semibold">WebFetcher · {hubState}</span>
        <Badge
          variant="secondary"
          className="gap-1 border-white/10 bg-white/8 text-slate-300"
        >
          <Activity className="size-3" />
          <span>{requestCount} 次请求</span>
        </Badge>
        <span className="text-slate-300">{lastLog}</span>
      </OverlaySurface>
    </div>
  )
}
