import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { OrgInvitePreviewModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Separator,
  Spin,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import { Building2, CheckCircle2, LogIn, Sparkles } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { loginWithPassword } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'
import {
  orgAcceptMemberInvite,
  orgAcceptStreamerInvite,
  orgGetInvitePreview,
  orgRejectMemberInvite,
  orgRejectStreamerInvite,
} from './api'
import { createDemoInvitePreview, formatOrgDateTime, roleLabel } from './types'

export function OrgJoinPage() {
  const navigate = useNavigate()
  const { account, isDemoMode, enterDemoMode, refreshAccount } = useAccount()
  const isLoggedIn = Boolean(account) || isDemoMode

  const searchParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { joinType: null as 'member' | 'streamer' | null, token: '' }
    }
    const sp = new URLSearchParams(window.location.search)
    const rawType = (sp.get('type') ?? '').trim().toLowerCase()
    const rawToken = (sp.get('token') ?? sp.get('code') ?? '').trim()
    const joinType: 'member' | 'streamer' | null =
      rawType === 'member' || rawType === 'streamer' ? rawType : rawToken ? 'member' : null
    return { joinType, token: rawToken }
  }, [])

  const isValid = Boolean(searchParams.joinType && searchParams.token)

  const [loginName, setLoginName] = useState('')
  const [loginPwd, setLoginPwd] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)

  const [isBusy, setIsBusy] = useState(false)
  const [doneState, setDoneState] = useState<{
    message: string
    orgName: string
    orgId?: number
  } | null>(null)

  const previewQuery = useQuery<OrgInvitePreviewModel>({
    queryKey: ['org', 'invite-preview', searchParams.joinType, searchParams.token, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return createDemoInvitePreview(searchParams.joinType ?? 'member')
      }
      return orgGetInvitePreview({
        type: searchParams.joinType ?? undefined,
        token: searchParams.token,
      })
    },
    enabled: isValid,
    retry: false,
    staleTime: 30_000,
  })

  const handleInlineLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (!loginName.trim() || !loginPwd) {
      toast.warning('请输入账号与密码')
      return
    }
    setLoginBusy(true)
    try {
      await loginWithPassword(loginName.trim(), loginPwd)
      await refreshAccount()
      toast.success('登录成功，可继续处理邀请')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '登录失败')
    } finally {
      setLoginBusy(false)
    }
  }

  const handleRespond = async (action: 'accept' | 'reject') => {
    if (!isValid || !searchParams.joinType) return
    setIsBusy(true)
    try {
      if (isDemoMode) {
        const orgName = previewQuery.data?.orgName ?? '星轨虚拟社团'
        const orgId = previewQuery.data?.orgId ?? 101
        if (action === 'accept') {
          toast.success(
            searchParams.joinType === 'member'
              ? `已加入组织: ${orgName}`
              : `已授权组织: ${orgName}`,
          )
          void navigate({ to: '/org/$orgId', params: { orgId: String(orgId) } })
        } else {
          setDoneState({
            message: searchParams.joinType === 'member' ? '已拒绝加入邀请' : '已拒绝授权邀请',
            orgName,
          })
          toast.success('已拒绝邀请')
        }
        return
      }

      const data =
        searchParams.joinType === 'member'
          ? action === 'accept'
            ? await orgAcceptMemberInvite({ token: searchParams.token })
            : await orgRejectMemberInvite({ token: searchParams.token })
          : action === 'accept'
            ? await orgAcceptStreamerInvite({ token: searchParams.token })
            : await orgRejectStreamerInvite({ token: searchParams.token })
      if (action === 'accept') {
        toast.success(
          searchParams.joinType === 'member'
            ? `已加入组织: ${data.orgName}`
            : `已授权组织: ${data.orgName}`,
        )
        void navigate({ to: '/org/$orgId', params: { orgId: String(data.orgId) } })
      } else {
        setDoneState({
          message: searchParams.joinType === 'member' ? '已拒绝加入邀请' : '已拒绝授权邀请',
          orgName: data.orgName,
          orgId: data.orgId,
        })
        toast.success(`已拒绝: ${data.orgName}`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    } finally {
      setIsBusy(false)
    }
  }

  const preview = previewQuery.data

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-lg mx-auto w-full px-4 py-10">
        <Card>
          <CardHeader className="p-4 border-b border-border/60">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="size-4 text-[var(--brand)]" />
              <span>
                {searchParams.joinType === 'streamer' ? '主播数据授权邀请' : '加入组织邀请'}
              </span>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-4 space-y-4 text-xs">
            {!isValid ? (
              <>
                <Alert variant="destructive">
                  <AlertTitle>无效链接</AlertTitle>
                  <AlertDescription>缺少必要参数：type / token</AlertDescription>
                </Alert>
                <div className="text-xs text-muted-foreground p-2.5 rounded bg-muted/40 font-mono">
                  链接格式：/join?type=member|streamer&amp;token=...
                </div>
              </>
            ) : (
              <>
                <Alert className="bg-primary/5 border-primary/20 text-foreground">
                  <AlertDescription>
                    {searchParams.joinType === 'member'
                      ? '你正在通过邀请链接加入组织成为成员。'
                      : `你正在通过邀请链接授权组织${
                          preview?.allowPointManage === false
                            ? '读取你的直播与分析数据（不含积分/订单代管）。'
                            : '读取你的直播数据并代管积分规则与订单。你可随时在「组织管理」页调整或撤销授权。'
                        }`}
                  </AlertDescription>
                </Alert>

                <Separator />

                {previewQuery.isLoading ? (
                  <div className="py-8 flex-center">
                    <Spin />
                  </div>
                ) : previewQuery.error ? (
                  <Alert variant="destructive">
                    <AlertTitle>邀请不可用</AlertTitle>
                    <AlertDescription>
                      {previewQuery.error instanceof Error
                        ? previewQuery.error.message
                        : '加载邀请信息失败'}
                    </AlertDescription>
                  </Alert>
                ) : preview ? (
                  <dl className="grid grid-cols-[80px_1fr] gap-y-2 text-xs">
                    <dt className="text-muted-foreground">组织</dt>
                    <dd className="font-medium text-foreground">
                      {preview.orgName}{' '}
                      <span className="text-muted-foreground font-mono">(ID: {preview.orgId})</span>
                    </dd>

                    {preview.orgDescription ? (
                      <>
                        <dt className="text-muted-foreground">简介</dt>
                        <dd className="text-muted-foreground">{preview.orgDescription}</dd>
                      </>
                    ) : null}

                    <dt className="text-muted-foreground">到期时间</dt>
                    <dd className="text-foreground font-mono tabular-nums">
                      {formatOrgDateTime(preview.expiresAt)}
                    </dd>

                    <dt className="text-muted-foreground">邀请人</dt>
                    <dd className="text-foreground">
                      {preview.createdByUserName || `UID ${preview.createdByUserId}`}
                    </dd>

                    {preview.type === 'member' ? (
                      <>
                        <dt className="text-muted-foreground">加入角色</dt>
                        <dd>
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            {roleLabel(preview.role)}
                          </Badge>
                        </dd>
                      </>
                    ) : (
                      <>
                        <dt className="text-muted-foreground">授权范围</dt>
                        <dd>
                          <StatusBadge
                            tone={preview.allowPointManage === false ? 'neutral' : 'warning'}
                          >
                            {preview.allowPointManage === false
                              ? '仅读取直播数据'
                              : '直播数据 + 积分/订单代管'}
                          </StatusBadge>
                        </dd>
                      </>
                    )}

                    {preview.targetUserId ? (
                      <>
                        <dt className="text-muted-foreground">限制</dt>
                        <dd className="text-amber-600 dark:text-amber-400 font-medium">
                          仅限指定用户接受
                        </dd>
                      </>
                    ) : null}

                    {preview.targetStreamerUserId ? (
                      <>
                        <dt className="text-muted-foreground">限制</dt>
                        <dd className="text-amber-600 dark:text-amber-400 font-medium">
                          仅限指定主播账号接受
                        </dd>
                      </>
                    ) : null}
                  </dl>
                ) : null}

                <Separator />

                {!isLoggedIn ? (
                  <div className="space-y-3">
                    <Alert>
                      <AlertDescription>需要先登录后才能接受或拒绝此邀请。</AlertDescription>
                    </Alert>
                    <form
                      className="space-y-2.5"
                      onSubmit={(e) => void handleInlineLogin(e)}
                    >
                      <FormField
                        label="用户名 / 邮箱"
                        required
                      >
                        <Input
                          value={loginName}
                          onChange={(e) => setLoginName(e.target.value)}
                          placeholder="输入用户名或绑定邮箱"
                          autoComplete="username"
                        />
                      </FormField>
                      <FormField
                        label="密码"
                        required
                      >
                        <Input
                          type="password"
                          value={loginPwd}
                          onChange={(e) => setLoginPwd(e.target.value)}
                          placeholder="输入登录密码"
                          autoComplete="current-password"
                        />
                      </FormField>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="submit"
                          variant="brand"
                          className="flex-1"
                          disabled={loginBusy}
                        >
                          <LogIn className="size-3.5" />
                          {loginBusy ? '登录中...' : '登录并继续'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            enterDemoMode()
                            toast.info('已进入本地演示模式')
                          }}
                        >
                          <Sparkles className="size-3.5 text-brand" />
                          演示模式体验
                        </Button>
                      </div>
                    </form>
                  </div>
                ) : doneState ? (
                  <div className="py-5 flex flex-col items-center text-center gap-3">
                    <div className="size-10 rounded-full bg-emerald-500/10 text-emerald-500 flex-center">
                      <CheckCircle2 className="size-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold m-0">{doneState.message}</h3>
                      {doneState.orgName ? (
                        <p className="text-xs text-muted-foreground m-0">
                          组织：{doneState.orgName}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        variant="outline"
                        onClick={() => void navigate({ to: '/org' })}
                      >
                        查看组织管理
                      </Button>
                      <Button
                        variant="brand"
                        onClick={() => void navigate({ to: '/manage' })}
                      >
                        返回控制台
                      </Button>
                    </div>
                  </div>
                ) : preview && !previewQuery.error ? (
                  <div className="flex gap-2.5 pt-1">
                    <Button
                      variant="brand"
                      className="flex-1"
                      disabled={isBusy}
                      onClick={() => void handleRespond('accept')}
                    >
                      {isBusy
                        ? '处理中...'
                        : searchParams.joinType === 'member'
                          ? '确认加入'
                          : '确认授权'}
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                      disabled={isBusy}
                      onClick={() => void handleRespond('reject')}
                    >
                      {isBusy
                        ? '处理中...'
                        : searchParams.joinType === 'member'
                          ? '拒绝邀请'
                          : '拒绝授权'}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
