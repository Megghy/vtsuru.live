import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Spin } from './feedback'
import { Badge } from './primitives/badge'
import { Button } from './primitives/button'

const TURNSTILE_KEY = '0x4AAAAAAAETUSAKbds019h0'
const CAP_SITE_KEY = '06317741e0'
const CAP_API_ENDPOINT = `https://captcha.suki.club/${CAP_SITE_KEY}/`
const CAP_WASM_URL = 'https://captcha.suki.club/assets/cap_wasm_bg.wasm'
const CAP_HASHWX_URL = 'https://captcha.suki.club/assets/hashwx.wasm'
const CAP_WIDGET_URL = 'https://captcha.suki.club/assets/widget.js'

interface CapInstance {
  solve: () => Promise<{ token?: string }>
}

declare global {
  interface Window {
    CAP_CUSTOM_WASM_URL?: string
    CAP_CUSTOM_HASHWX_URL?: string
    Cap?: new (opts: { apiEndpoint: string }) => CapInstance
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string
          theme?: 'light' | 'dark' | 'auto'
          action?: string
          callback: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
        },
      ) => string
      remove: (widgetId?: string) => void
    }
  }
}

let capScriptPromise: Promise<boolean> | null = null
let turnstileScriptPromise: Promise<boolean> | null = null

function loadExternalScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false)
      return
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve(true)
      } else {
        existing.addEventListener('load', () => resolve(true), { once: true })
        existing.addEventListener('error', () => resolve(false), { once: true })
      }
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.defer = true
    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = '1'
        resolve(true)
      },
      { once: true },
    )
    script.addEventListener('error', () => resolve(false), { once: true })
    document.head.appendChild(script)
  })
}

function ensureCapLoaded(): Promise<boolean> {
  if (typeof window !== 'undefined') {
    window.CAP_CUSTOM_WASM_URL = CAP_WASM_URL
    window.CAP_CUSTOM_HASHWX_URL = CAP_HASHWX_URL
    if (window.Cap) return Promise.resolve(true)
  }
  capScriptPromise ??= loadExternalScript(CAP_WIDGET_URL).then((ok) => ok && Boolean(window.Cap))
  return capScriptPromise
}

function ensureTurnstileLoaded(): Promise<boolean> {
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve(true)
  turnstileScriptPromise ??= loadExternalScript(
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  ).then((ok) => ok && Boolean(window.turnstile))
  return turnstileScriptPromise
}

export interface CaptchaWidgetProps {
  token: string
  onTokenChange: (token: string) => void
  isDemoFallback?: boolean
  isDark?: boolean
  action?: string
  resetSignal?: number
}

export function CaptchaWidget({
  token,
  onTokenChange,
  isDemoFallback = false,
  isDark = false,
  action,
  resetSignal = 0,
}: CaptchaWidgetProps) {
  const [provider, setProvider] = useState<'cap' | 'turnstile'>('cap')
  const [failed, setFailed] = useState(false)
  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const widgetIdRef = useRef<string | undefined>(undefined)
  const onTokenRef = useRef(onTokenChange)

  useEffect(() => {
    onTokenRef.current = onTokenChange
  }, [onTokenChange])

  useEffect(() => {
    if (isDemoFallback) {
      const id = window.setTimeout(() => {
        onTokenRef.current('demo-captcha-token')
      }, 0)
      return () => window.clearTimeout(id)
    }
    if (provider !== 'cap') return

    let cancelled = false

    const runCap = async () => {
      const ok = await ensureCapLoaded()
      if (cancelled) return
      if (!ok || !window.Cap) {
        setProvider('turnstile')
        return
      }
      try {
        const cap = new window.Cap({ apiEndpoint: CAP_API_ENDPOINT })
        const result = await cap.solve()
        if (cancelled) return
        if (result?.token) {
          onTokenRef.current(result.token)
        } else {
          setProvider('turnstile')
        }
      } catch {
        if (!cancelled) setProvider('turnstile')
      }
    }

    void runCap()

    return () => {
      cancelled = true
    }
  }, [isDemoFallback, provider, resetSignal])

  useEffect(() => {
    if (isDemoFallback || provider !== 'turnstile') return
    let cancelled = false

    void ensureTurnstileLoaded().then((ok) => {
      if (cancelled || !ok || !window.turnstile || !turnstileRef.current) {
        if (!cancelled && !ok) setFailed(true)
        return
      }
      setFailed(false)
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current)
      }
      widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_KEY,
        theme: isDark ? 'dark' : 'light',
        action,
        callback: (nextToken) => {
          onTokenRef.current(nextToken)
        },
        'expired-callback': () => {
          onTokenRef.current('')
        },
        'error-callback': () => {
          setFailed(true)
          onTokenRef.current('')
        },
      })
    })

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // ignore unmount cleanup error
        }
        widgetIdRef.current = undefined
      }
    }
  }, [isDemoFallback, provider, isDark, action, resetSignal])

  if (isDemoFallback) {
    return (
      <Badge
        variant="secondary"
        className="gap-1.5"
      >
        <ShieldCheck className="size-3.5 text-primary" />
        <span>安全验证已通过（演示模式）</span>
      </Badge>
    )
  }

  if (provider === 'turnstile') {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <div ref={turnstileRef} />
        {failed && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              setFailed(false)
              setProvider('cap')
            }}
          >
            <RefreshCw className="size-3" />
            <span>重试安全验证</span>
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      {token ? (
        <Badge
          variant="secondary"
          className="gap-1.5"
        >
          <CheckCircle2 className="size-3.5 text-primary" />
          <span>安全验证已通过</span>
        </Badge>
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <Spin />
          <span>正在进行安全验证...</span>
        </span>
      )}
    </div>
  )
}
