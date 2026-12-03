import { unwrapOk } from '@vtsuru/api'
import {
  postApiEventGuardReconcile,
  postApiEventGuardReconcileSync,
} from '@vtsuru/api/generated/event'
import { GuardReconcileSheet } from '@vtsuru/live-dashboard'
import { dayjs } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Pause, Play, RefreshCw, RotateCcw, Send, Square, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'

import { fetchDesktopGuardStream } from '../api/biliGuardStream'
import { modifyBiliRelation } from '../api/biliLiveApi'
import { DesktopFanMedalsPanel } from '../components/DesktopFanMedalsPanel'
import { DesktopFollowersPanel } from '../components/DesktopFollowersPanel'
import { DesktopGuardPanel, useDesktopGuards } from '../components/DesktopGuardPanel'
import { SectionCard } from '../components/SectionCard'
import { useDesktopFollowers } from '../components/useDesktopFollowers'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useDesktopInfo } from '../stores/infoStore'

export function FansViewerPage() {
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const mainAccountId = useBiliAccountStore((s) => s.routing.mainAccountId)
  const mainAccount = useBiliAccountStore(
    (s) => s.accounts.find((a) => a.id === mainAccountId) ?? s.accounts[0] ?? null,
  )
  const roomInfo = useDesktopInfo((s) => s.roomInfo)
  const accountRoomId = useDesktopAuth((state) => state.account?.biliRoomId ?? 0)
  const ownerId = useDesktopAuth((state) => state.account?.id)

  const recipients = useBiliAccountStore((s) => s.batchPmRecipients)
  const batchTemplate = useBiliAccountStore((s) => s.batchPmTemplate)
  const batchIntervalMs = useBiliAccountStore((s) => s.batchPmIntervalMs)
  const batchRunning = useBiliAccountStore((s) => s.batchPmRunning)
  const batchPaused = useBiliAccountStore((s) => s.batchPmPaused)
  const addBatchPmRecipients = useBiliAccountStore((s) => s.addBatchPmRecipients)
  const removeBatchPmRecipient = useBiliAccountStore((s) => s.removeBatchPmRecipient)
  const clearBatchPmRecipients = useBiliAccountStore((s) => s.clearBatchPmRecipients)
  const setBatchPmConfig = useBiliAccountStore((s) => s.setBatchPmConfig)
  const startBatchPm = useBiliAccountStore((s) => s.startBatchPm)
  const pauseBatchPm = useBiliAccountStore((s) => s.pauseBatchPm)
  const stopBatchPm = useBiliAccountStore((s) => s.stopBatchPm)
  const retryFailedBatchPm = useBiliAccountStore((s) => s.retryFailedBatchPm)

  const [reconcileOpen, setReconcileOpen] = useState(false)
  const [manualUid, setManualUid] = useState('')
  const [manualName, setManualName] = useState('')

  const accountCookie = mainAccount?.cookie ?? ''
  const accountMid = mainAccount?.mid ?? 0
  const boundMid = useDesktopAuth((state) => state.account?.biliUserId)
  const broadcasterMid = boundMid || accountMid
  const canReconcile = isDemoMode || Boolean(accountCookie && boundMid && boundMid === accountMid)
  const followers = useDesktopFollowers({
    cookie: accountCookie,
    mid: broadcasterMid,
    demo: isDemoMode,
    accountId: mainAccount?.id,
  })
  const followerTotal = followers.data?.pages.at(-1)?.total ?? 0
  const guards = useDesktopGuards({
    cookie: accountCookie,
    roomId: roomInfo?.roomId || accountRoomId,
    mid: broadcasterMid,
    accountId: mainAccount?.id,
    demo: isDemoMode,
  })
  const guardTotal = guards.data?.pages.at(-1)?.total ?? 0

  const toggleFollow = async (mid: number, followed: boolean) => {
    if (isDemoMode) {
      toast.success(followed ? '演示模式：已取关' : '演示模式：已回关')
      return
    }
    if (!mainAccount?.cookie) return
    await modifyBiliRelation(mainAccount.cookie, mid, followed ? 2 : 1)
    toast.success(followed ? '已取消关注' : '已回关该用户')
    await followers.refetch()
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="粉丝与大航海名册"
        description="同步 B 站最新关注列表、实时大航海名册及节流批量私信触达（最小间隔 ≥ 3000ms）"
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                if (!canReconcile) {
                  toast.warning('请先将与站内绑定一致的 B 站主播账号设为主账号')
                  return
                }
                setReconcileOpen(true)
              }}
            >
              舰长流水对账
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={guards.isFetching || followers.isFetching}
              onClick={() => {
                if (guards.isEnabled) void guards.refetch()
                if (isDemoMode || accountCookie) void followers.refetch()
              }}
            >
              <RefreshCw className="size-3.5 mr-1.5" />
              刷新列表
            </Button>
          </>
        }
      />

      <Tabs defaultValue="guards">
        <TabsList>
          <TabsTrigger value="guards">大航海名册 ({guardTotal})</TabsTrigger>
          <TabsTrigger value="medals">粉丝团</TabsTrigger>
          <TabsTrigger value="followers">粉丝列表 ({followerTotal})</TabsTrigger>
          <TabsTrigger value="batch-pm">批量私信发送器 ({recipients.length})</TabsTrigger>
        </TabsList>

        <TabsContent
          value="guards"
          className="mt-4"
        >
          <DesktopGuardPanel query={guards} />
        </TabsContent>

        <TabsContent
          value="medals"
          className="mt-4"
        >
          <DesktopFanMedalsPanel
            key={`${ownerId}:${broadcasterMid}:${mainAccount?.id}:${isDemoMode}`}
            cookie={accountCookie}
            mid={broadcasterMid}
            accountId={mainAccount?.id}
            ownerId={ownerId}
            demo={isDemoMode}
          />
        </TabsContent>

        <TabsContent
          value="followers"
          className="mt-4"
        >
          <DesktopFollowersPanel
            key={`${broadcasterMid}:${mainAccount?.id ?? ''}:${isDemoMode}`}
            demo={isDemoMode}
            query={followers}
            onToggleFollow={toggleFollow}
          />
        </TabsContent>

        <TabsContent
          value="batch-pm"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="发送内容与安全限流">
              <div className="flex flex-col gap-3">
                <FormField
                  label="私信内容模板"
                  description="支持 {uname} 与 {extra} 占位符"
                >
                  <Textarea
                    rows={4}
                    value={batchTemplate}
                    onChange={(e) => setBatchPmConfig(e.target.value, batchIntervalMs)}
                  />
                </FormField>
                <FormField label="单条发送间隔（毫秒，系统锁定 ≥ 3000ms）">
                  <NumberField
                    min={3000}
                    max={60000}
                    step={500}
                    value={batchIntervalMs}
                    onValueChange={(v) => setBatchPmConfig(batchTemplate, v ?? 3000)}
                  />
                </FormField>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    disabled={batchRunning}
                    onClick={() => void startBatchPm()}
                  >
                    <Play className="size-3.5 mr-1" />
                    {batchPaused ? '继续发送' : '开始队列发送'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!batchRunning}
                    onClick={pauseBatchPm}
                  >
                    <Pause className="size-3.5 mr-1" />
                    暂停
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={stopBatchPm}
                  >
                    <Square className="size-3.5 mr-1" />
                    停止
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={retryFailedBatchPm}
                  >
                    <RotateCcw className="size-3.5 mr-1" />
                    重试失败项
                  </Button>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="待触达目标队列"
              actions={
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={clearBatchPmRecipients}
                >
                  <Trash2 className="size-3.5 mr-1" />
                  清空
                </Button>
              }
            >
              <div className="flex gap-2 mb-3">
                <Input
                  value={manualUid}
                  placeholder="用户 UID"
                  onChange={(e) => setManualUid(e.target.value)}
                />
                <Input
                  value={manualName}
                  placeholder="昵称（可选）"
                  onChange={(e) => setManualName(e.target.value)}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    const uid = Number(manualUid.trim())
                    if (!uid) return
                    addBatchPmRecipients([{ uid, uname: manualName.trim() || `UID ${uid}` }])
                    setManualUid('')
                    setManualName('')
                  }}
                >
                  <UserPlus className="size-3.5 mr-1" />
                  添加
                </Button>
              </div>

              {recipients.length === 0 ? (
                <Empty description="队列为空，可从大航海/粉丝列表或上方手动添加" />
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[280px] overflow-y-auto">
                  {recipients.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Send className="size-3 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{r.uname}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px]"
                        >
                          {r.uid}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={
                            r.status === 'sent'
                              ? 'success'
                              : r.status === 'failed'
                                ? 'danger'
                                : 'neutral'
                          }
                        >
                          {r.status === 'sent'
                            ? '已送达'
                            : r.status === 'failed'
                              ? r.error || '失败'
                              : '待发送'}
                        </StatusBadge>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => removeBatchPmRecipient(r.id)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
      {canReconcile && reconcileOpen && (
        <DesktopGuardReconcile
          key={`${ownerId}:${boundMid}:${mainAccount?.id}:${isDemoMode}`}
          cookie={accountCookie}
          isDemoMode={isDemoMode}
          onClose={() => setReconcileOpen(false)}
          onSynced={() => {
            if (guards.isEnabled) void guards.refetch()
          }}
        />
      )}
    </div>
  )
}

function DesktopGuardReconcile({
  cookie,
  isDemoMode,
  onClose,
  onSynced,
}: {
  cookie: string
  isDemoMode: boolean
  onClose: () => void
  onSynced: () => void
}) {
  const [range] = useState(() => {
    const today = dayjs()
    return { start: today.startOf('month').format('YYYY-MM-DD'), end: today.format('YYYY-MM-DD') }
  })
  return (
    <GuardReconcileSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      initialStartDate={range.start}
      initialEndDate={range.end}
      isDemoMode={isDemoMode}
      loadStream={(options) => fetchDesktopGuardStream({ ...options, cookie })}
      reconcile={async (request, signal) =>
        unwrapOk(await postApiEventGuardReconcile(request, { signal }))
      }
      sync={async (request) => unwrapOk(await postApiEventGuardReconcileSync(request))}
      onSynced={onSynced}
    />
  )
}
