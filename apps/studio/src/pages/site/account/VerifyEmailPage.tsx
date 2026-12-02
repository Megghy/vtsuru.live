import { useNavigate } from '@tanstack/react-router'
import { getDefaultApiClient, getDefaultAuthSession, type APIRoot } from '@vtsuru/api'
import { Badge, Button, Spin, SurfaceCard } from '@vtsuru/ui'
import { ArrowRight, CheckCircle2, Mail, ShieldAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { PublicSiteHeader } from '../../../layout/PublicSiteHeader'

type VerifyPhase = 'checking' | 'success' | 'need-login' | 'error'

const PHASES = new Set<VerifyPhase>(['checking', 'success', 'need-login', 'error'])

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const { account, refreshAccount } = useAccount()

  const { target, preview } = useMemo(() => {
    if (typeof window === 'undefined') {
      return { target: '', preview: null as VerifyPhase | null }
    }
    const params = new URLSearchParams(window.location.search)
    const targetVal = (params.get('target') ?? params.get('token') ?? '').trim()
    const rawPreview = params.get('preview')
    const previewVal =
      rawPreview !== null
        ? PHASES.has(rawPreview as VerifyPhase)
          ? (rawPreview as VerifyPhase)
          : ('success' as VerifyPhase)
        : null
    return { target: targetVal, preview: previewVal }
  }, [])

  const [asyncPhase, setAsyncPhase] = useState<VerifyPhase>('checking')
  const [asyncDetail, setAsyncDetail] = useState('')
  const [verifiedName, setVerifiedName] = useState('')

  const phase: VerifyPhase = preview ?? (!target ? 'error' : asyncPhase)
  const detail =
    preview === 'error'
      ? '链接无效或已过期，请回到后台重新发送验证邮件。'
      : !target
        ? '链接缺少验证参数，请使用邮件中的完整链接。'
        : asyncDetail
  const displayName = preview ? '预览用户' : verifiedName || account?.name || ''

  useEffect(() => {
    if (preview || !target) return

    let active = true
    let redirectTimer: number | undefined

    const verify = async () => {
      try {
        const res = await getDefaultApiClient().request<APIRoot<unknown>>('/api/account/verify', {
          method: 'GET',
          params: { target },
        })
        if (!active) return
        if (res.code === 200) {
          if (getDefaultAuthSession().token) {
            await refreshAccount()
            if (!active) return
            setVerifiedName(account?.name ?? '')
            setAsyncPhase('success')
            redirectTimer = window.setTimeout(() => {
              void navigate({ to: '/manage' })
            }, 1200)
          } else {
            setAsyncPhase('need-login')
          }
          return
        }
        setAsyncPhase('error')
        setAsyncDetail(res.message || '链接无效或已过期，请回到后台重新发送验证邮件。')
      } catch (err) {
        if (!active) return
        setAsyncPhase('error')
        setAsyncDetail(err instanceof Error ? err.message : '验证失败，请稍后重试')
      }
    }

    void verify()
    return () => {
      active = false
      if (redirectTimer !== undefined) {
        window.clearTimeout(redirectTimer)
      }
    }
  }, [preview, target, account?.name, refreshAccount, navigate])

  const copy =
    phase === 'checking'
      ? {
          kicker: '邮箱验证',
          title: '正在确认验证链接',
          summary: '请稍候，正在完成邮箱验证。',
        }
      : phase === 'success'
        ? {
            kicker: '验证完成',
            title: '邮箱已验证',
            summary: displayName
              ? `${displayName}，可以进入主播工作台了。`
              : '邮箱已确认，即将进入主播工作台。',
          }
        : phase === 'need-login'
          ? {
              kicker: '验证完成',
              title: '邮箱已验证',
              summary: '请登录后进入主播工作台。',
            }
          : {
              kicker: '无法验证',
              title: '验证未完成',
              summary: detail || '链接无效或已过期，请回到后台重新发送验证邮件。',
            }

  return (
    <div className="min-h-screen flex flex-col bg-muted/35 text-foreground">
      <PublicSiteHeader />

      <div className="flex-1 flex-center px-4 py-10">
        <SurfaceCard
          padding="lg"
          className="w-full max-w-[420px] flex-col items-center text-center space-y-4 p-7"
        >
          <div
            className={`mx-auto flex-center size-13 rounded-xl ${
              phase === 'checking'
                ? 'bg-brand-soft text-brand'
                : phase === 'error'
                  ? 'bg-destructive/12 text-destructive'
                  : 'bg-emerald-500/12 text-emerald-500'
            }`}
          >
            {phase === 'checking' ? (
              <Spin />
            ) : phase === 'error' ? (
              <ShieldAlert className="size-6" />
            ) : (
              <CheckCircle2 className="size-6" />
            )}
          </div>

          <div className="space-y-1.5">
            <Badge variant="outline">{copy.kicker}</Badge>
            <h1 className="text-xl font-semibold text-foreground">{copy.title}</h1>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {copy.summary}
            </p>
          </div>

          <div className="w-full space-y-2 pt-1">
            {phase === 'success' ? (
              <Button
                variant="brand"
                className="w-full"
                onClick={() => void navigate({ to: '/manage' })}
              >
                <span>进入主播工作台</span>
                <ArrowRight className="size-3.5" />
              </Button>
            ) : phase === 'need-login' ? (
              <Button
                variant="brand"
                className="w-full"
                onClick={() => void navigate({ to: '/manage' })}
              >
                <span>前往登录</span>
                <ArrowRight className="size-3.5" />
              </Button>
            ) : phase === 'error' ? (
              <>
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => void navigate({ to: '/' })}
                >
                  返回首页
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => void navigate({ to: '/manage' })}
                >
                  打开主播工作台
                </Button>
              </>
            ) : null}
          </div>

          {phase === 'checking' ? (
            <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
              <Mail className="size-3.5" />
              <span>来自验证邮件的一次性链接</span>
            </div>
          ) : null}
        </SurfaceCard>
      </div>
    </div>
  )
}
