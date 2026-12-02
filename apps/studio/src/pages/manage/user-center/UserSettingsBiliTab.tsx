import { useNavigate } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Popconfirm,
  QrCodeCanvas,
  SimpleTooltip,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ExternalLink,
  KeyRound,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage } from './userCenterApi'

function parseBiliCredentialInput(rawValue: string): string {
  const input = rawValue.trim()
  if (!input) throw new Error('认证凭据不能为空')
  const match = input.match(/(?:^|[#&])auth=([^&#\s]*)/)
  if (match) {
    if (!match[1]) throw new Error('认证链接中没有凭据')
    try {
      return decodeURIComponent(match[1])
    } catch {
      throw new Error('认证链接格式无效')
    }
  }
  if (input.includes('://')) throw new Error('认证链接中没有找到凭据')
  return input
}

function buildShareAuthUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'
  return `${origin}/manage/user#auth=${encodeURIComponent(token)}`
}

export function UserSettingsBiliTab() {
  const navigate = useNavigate()
  const {
    account,
    biliAuth,
    biliAuthRaw,
    biliSelectedToken,
    biliTokenList,
    biliLegacyMigrationToken,
    isDemoMode,
    switchBiliToken,
    removeBiliToken,
    rotateBiliToken,
    migrateBiliToken,
  } = useAccount()

  const hasStationSession = Boolean(account?.id)
  const [addTokenOpen, setAddTokenOpen] = useState(false)
  const [credentialInput, setCredentialInput] = useState('')
  const [tokenWorking, setTokenWorking] = useState(false)
  const [rotatedTokenUrl, setRotatedTokenUrl] = useState('')
  const [showQrModal, setShowQrModal] = useState(false)

  const shareUrl = useMemo(() => {
    if (isDemoMode) return buildShareAuthUrl('demo-bili-quick-auth-token')
    return biliSelectedToken ? buildShareAuthUrl(biliSelectedToken) : ''
  }, [isDemoMode, biliSelectedToken])

  const maskedShareUrl = useMemo(() => buildShareAuthUrl('************'), [])

  const handleAddBiliToken = async () => {
    let token: string
    try {
      token = parseBiliCredentialInput(credentialInput)
    } catch (err) {
      toast.warning(extractErrorMessage(err))
      return
    }
    if (isDemoMode) {
      toast.info('演示模式下暂不支持导入外部快捷凭证')
      setAddTokenOpen(false)
      setCredentialInput('')
      return
    }
    setTokenWorking(true)
    try {
      await switchBiliToken(token)
      setCredentialInput('')
      setAddTokenOpen(false)
      toast.success('已切换并保存认证账号')
    } catch (err) {
      toast.error(`添加失败：${extractErrorMessage(err)}`)
    } finally {
      setTokenWorking(false)
    }
  }

  const handleSwitchToken = async (token: string) => {
    if (token === biliSelectedToken) return
    setTokenWorking(true)
    try {
      await switchBiliToken(token)
      toast.success('已切换当前快捷认证账号')
    } catch (err) {
      toast.error(`切换失败：${extractErrorMessage(err)}`)
    } finally {
      setTokenWorking(false)
    }
  }

  const handleRotateToken = async () => {
    if (isDemoMode) {
      setRotatedTokenUrl(buildShareAuthUrl(`demo-rotated-${Date.now()}`))
      toast.success('已模拟刷新快捷登录链接')
      return
    }
    setTokenWorking(true)
    try {
      await rotateBiliToken()
      const next = localStorage.getItem('Bili.Auth.Selected')?.trim()
      if (next) setRotatedTokenUrl(buildShareAuthUrl(next))
      toast.success('快捷登录链接已轮换更新')
    } catch (err) {
      toast.error(`轮换失败：${extractErrorMessage(err)}`)
    } finally {
      setTokenWorking(false)
    }
  }

  const handleMigrateLegacy = async () => {
    setTokenWorking(true)
    try {
      const ok = await migrateBiliToken()
      if (ok) toast.success('旧版快捷认证凭证已升级迁移')
    } catch (err) {
      toast.error(`迁移失败：${extractErrorMessage(err)}`)
    } finally {
      setTokenWorking(false)
    }
  }

  return (
    <>
      <div className="space-y-4">
        {biliLegacyMigrationToken ? (
          <Alert className="flex-between gap-3 border-amber-500/40 bg-amber-500/10">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="size-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <AlertTitle className="text-xs font-semibold">
                  检测到旧版快捷认证凭证需要迁移
                </AlertTitle>
                <AlertDescription className="text-xs">
                  升级到新版加密会话后可继续正常查看跨频道积分、订单并轮换凭据。
                </AlertDescription>
              </div>
            </div>
            <Button
              size="xs"
              variant="brand"
              disabled={tokenWorking}
              onClick={() => void handleMigrateLegacy()}
            >
              立即迁移
            </Button>
          </Alert>
        ) : null}

        <SurfaceCard
          padding="md"
          className="space-y-4"
        >
          <div className="flex-between flex-wrap gap-2 pb-3 border-b border-border/60">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-brand-soft text-brand flex-center shrink-0">
                <UserCheck className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">B 站认证身份与多账号</h2>
                <span className="text-xs text-muted-foreground">
                  {hasStationSession
                    ? '当前使用站内主账号关联的 B 站身份'
                    : `当前已缓存 ${biliTokenList.length} 个独立快捷认证账号`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!hasStationSession ? (
                <Button
                  variant="outline"
                  onClick={() => setAddTokenOpen(true)}
                >
                  <Plus className="size-3.5" />
                  导入快捷凭证
                </Button>
              ) : null}
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/bili-auth' })}
              >
                <ExternalLink className="size-3.5" />
                前往 B 站快捷认证
              </Button>
            </div>
          </div>

          {biliAuthRaw && biliAuthRaw.id > 0 ? (
            <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 flex-between flex-wrap gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="size-10 border border-border shrink-0">
                  <AvatarImage src={biliAuthRaw.avatar ?? biliAuth?.avatarUrl ?? undefined} />
                  <AvatarFallback>
                    {(biliAuthRaw.name || biliAuth?.name || 'B').slice(0, 1)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-semibold text-foreground">
                      {biliAuthRaw.name || biliAuth?.name || 'Bilibili 用户'}
                    </strong>
                    <StatusBadge tone="success">已认证</StatusBadge>
                  </div>
                  <div className="text-muted-foreground font-mono">
                    UID {biliAuthRaw.userId}
                    {hasStationSession ? ' · 已绑定至站内主账号' : ' · 独立快捷认证会话'}
                  </div>
                </div>
              </div>

              {biliAuthRaw.guardInfo?.level ? (
                <Badge variant="secondary">大航海等级 {biliAuthRaw.guardInfo.level}</Badge>
              ) : null}
            </div>
          ) : (
            <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/5 flex-between flex-wrap gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-amber-600 dark:text-amber-400">
                  尚未绑定 Bilibili 观众身份
                </div>
                <div className="text-muted-foreground">
                  完成弹幕认证后即可同步跨频道积分、订单、视频投稿与粉丝名片记录。
                </div>
              </div>
              <Button
                size="xs"
                variant="outline"
                onClick={() => void navigate({ to: '/bili-auth' })}
              >
                立即绑定 Bilibili
              </Button>
            </div>
          )}

          {!hasStationSession ? (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-foreground">本地缓存的快捷认证账号</div>
              {biliTokenList.length === 0 ? (
                <Empty
                  icon={<UserCheck className="size-6" />}
                  title="暂无本地快捷账号记录"
                  description="通过 B 站弹幕快捷认证或导入 #auth= 链接后，可在此一键切换多账号。"
                />
              ) : (
                <div className="divide-y divide-border/60 rounded-lg border border-border">
                  {biliTokenList.map((item) => {
                    const isCurrent = item.token === biliSelectedToken
                    return (
                      <div
                        key={item.token}
                        className="p-3 flex items-center gap-3 text-xs"
                      >
                        <Avatar className="size-8 shrink-0">
                          <AvatarImage
                            src={isCurrent ? biliAuth?.avatarUrl || undefined : undefined}
                          />
                          <AvatarFallback>{(item.name || 'B').slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-foreground truncate">
                            {item.name || 'Bilibili 用户'}
                          </div>
                          <div className="text-muted-foreground font-mono">UID {item.uId}</div>
                        </div>
                        {isCurrent ? (
                          <Badge variant="default">当前</Badge>
                        ) : (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={tokenWorking}
                            onClick={() => void handleSwitchToken(item.token)}
                          >
                            切换
                          </Button>
                        )}
                        <Popconfirm
                          title={isCurrent ? '退出并移除当前快捷账号？' : '移除这个快捷账号？'}
                          confirmText="确认"
                          destructive
                          onConfirm={() => {
                            removeBiliToken(item.token)
                            toast.success('账号已移除')
                          }}
                        >
                          <SimpleTooltip content="移除账号">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label="移除账号"
                              className="text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </SimpleTooltip>
                        </Popconfirm>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="p-3.5 rounded-lg border border-border/80 bg-muted/20 space-y-2.5 text-xs">
                <div className="flex-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="size-3.5 text-muted-foreground" />
                    <strong className="text-foreground">快捷登录链接 (#auth=)</strong>
                    <Badge variant="secondary">已遮盖</Badge>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!shareUrl}
                      onClick={() => setShowQrModal(true)}
                    >
                      <QrCode className="size-3.5" />
                      二维码
                    </Button>
                    {shareUrl ? (
                      <CopyButton
                        text={shareUrl}
                        label="复制链接"
                        toastMessage="快捷登录链接已复制"
                      />
                    ) : null}
                    <Popconfirm
                      title="刷新快捷登录链接？"
                      description="刷新后旧登录链接会立即失效，需使用新链接或重新扫描二维码登录。"
                      confirmText="确认刷新"
                      destructive
                      onConfirm={handleRotateToken}
                    >
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={tokenWorking || (!isDemoMode && !biliSelectedToken)}
                      >
                        <RefreshCw className="size-3.5" />
                        轮换会话
                      </Button>
                    </Popconfirm>
                  </div>
                </div>

                <code className="block w-full px-2.5 py-1.5 bg-background rounded border border-border font-mono text-muted-foreground truncate">
                  {maskedShareUrl}
                </code>
              </div>
            </div>
          ) : (
            <Alert>
              <AlertDescription className="text-xs">
                你当前已登录站内主账号，所有用户中心数据直接关联至站内账号。如需使用独立的 B
                站快捷认证会话多开切换，请先退出站内账号。
              </AlertDescription>
            </Alert>
          )}
        </SurfaceCard>
      </div>

      <Dialog
        open={addTokenOpen}
        onOpenChange={setAddTokenOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>导入快捷认证账号</DialogTitle>
            <DialogDescription>
              粘贴完整快捷登录链接、#auth=... 片段或认证 Token。
            </DialogDescription>
          </DialogHeader>
          <div className="py-1">
            <FormField label="认证凭据">
              <Input
                type="password"
                value={credentialInput}
                onChange={(e) => setCredentialInput(e.target.value)}
                placeholder="粘贴登录链接、#auth=... 或认证 Token"
                className="font-mono"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddBiliToken()
                }}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddTokenOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={tokenWorking}
              onClick={() => void handleAddBiliToken()}
            >
              {tokenWorking ? '验证中...' : '确认添加'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showQrModal}
        onOpenChange={setShowQrModal}
      >
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>快捷登录二维码</DialogTitle>
            <DialogDescription>
              使用其他设备扫码即可打开当前快捷认证会话，请勿分享给他人。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 py-2">
            {shareUrl ? (
              <QrCodeCanvas
                value={shareUrl}
                size={180}
                alt="快捷登录二维码"
              />
            ) : null}
            {shareUrl ? (
              <CopyButton
                text={shareUrl}
                label="复制完整登录链接"
                toastMessage="快捷登录链接已复制"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rotatedTokenUrl)}
        onOpenChange={(open) => !open && setRotatedTokenUrl('')}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新的快捷登录链接</DialogTitle>
            <DialogDescription>请妥善保存新链接，原快捷登录链接已立即失效。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              value={rotatedTokenUrl}
              readOnly
              className="font-mono"
            />
            {rotatedTokenUrl ? (
              <div className="flex justify-center">
                <QrCodeCanvas
                  value={rotatedTokenUrl}
                  size={150}
                  alt="新快捷登录二维码"
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <CopyButton
              text={rotatedTokenUrl}
              label="复制新链接"
              toastMessage="已复制新快捷登录链接"
            />
            <Button
              variant="brand"
              onClick={() => setRotatedTokenUrl('')}
            >
              完成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
