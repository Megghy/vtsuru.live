import {
  Avatar,
  AvatarFallback,
  AvatarImage,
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
import dayjs from 'dayjs'
import {
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import {
  fetchAnchorGuardList,
  fetchBiliFollowers,
  modifyBiliRelation,
  type BiliFollowerItem,
} from '../api/biliLiveApi'
import { SectionCard } from '../components/SectionCard'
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

  const [followers, setFollowers] = useState<BiliFollowerItem[]>([])
  const [followerTotal, setFollowerTotal] = useState(0)
  const [guards, setGuards] = useState<
    Array<{ uid: number; username: string; face: string; guardLevel: number; medalLevel: number }>
  >([])
  const [loading, setLoading] = useState(false)
  const [manualUid, setManualUid] = useState('')
  const [manualName, setManualName] = useState('')

  const accountCookie = mainAccount?.cookie ?? ''
  const accountMid = mainAccount?.mid ?? 0
  const roomId = roomInfo?.roomId ?? 0

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      if (isDemoMode) {
        setFollowers([
          {
            mid: 20001,
            uname: '草莓牛奶糖',
            face: '',
            sign: '天天开心',
            attribute: 2,
            mtime: Date.now() / 1000,
          },
          {
            mid: 20002,
            uname: '夜航星',
            face: '',
            sign: '',
            attribute: 0,
            mtime: Date.now() / 1000 - 3600,
          },
        ])
        setFollowerTotal(2)
        setGuards([
          { uid: 30001, username: '云端守望者', face: '', guardLevel: 3, medalLevel: 24 },
          { uid: 30002, username: '星汐糖', face: '', guardLevel: 2, medalLevel: 28 },
        ])
        return
      }
      if (!accountCookie) return
      const res = await fetchBiliFollowers(accountCookie, accountMid, 1, 50)
      setFollowers(res.list)
      setFollowerTotal(res.total)

      if (roomId) {
        const gRes = await fetchAnchorGuardList(accountCookie, roomId, accountMid, 1)
        setGuards(gRes.list)
      }
    } catch (err) {
      toast.error(`拉取粉丝/舰长数据失败: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setLoading(false)
    }
  }, [accountCookie, accountMid, isDemoMode, roomId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const toggleFollow = async (mid: number, currentlyMutual: boolean) => {
    if (isDemoMode) {
      toast.success(currentlyMutual ? '演示模式：已取关' : '演示模式：已回关')
      return
    }
    if (!mainAccount?.cookie) return
    await modifyBiliRelation(mainAccount.cookie, mid, currentlyMutual ? 2 : 1)
    toast.success(currentlyMutual ? '已取消关注' : '已回关该用户')
    void loadData()
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="粉丝与大航海名册"
        description="同步 B 站最新关注列表、实时大航海名册及节流批量私信触达（最小间隔 ≥ 3000ms）"
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadData()}
          >
            <RefreshCw className="size-3.5 mr-1.5" />
            刷新列表
          </Button>
        }
      />

      <Tabs defaultValue="guards">
        <TabsList>
          <TabsTrigger value="guards">大航海名册 ({guards.length})</TabsTrigger>
          <TabsTrigger value="followers">粉丝列表 ({followerTotal})</TabsTrigger>
          <TabsTrigger value="batch-pm">批量私信发送器 ({recipients.length})</TabsTrigger>
        </TabsList>

        <TabsContent
          value="guards"
          className="mt-4"
        >
          <SectionCard
            title="本直播间现役大航海"
            actions={
              <Button
                size="xs"
                variant="secondary"
                disabled={guards.length === 0}
                onClick={() => {
                  addBatchPmRecipients(
                    guards.map((g) => ({
                      uid: g.uid,
                      uname: g.username,
                      extra: g.guardLevel === 1 ? '总督' : g.guardLevel === 2 ? '提督' : '舰长',
                    })),
                  )
                  toast.success(`已将 ${guards.length} 位大航海加入私信队列`)
                }}
              >
                <Users className="size-3.5 mr-1" />
                全部加入私信队列
              </Button>
            }
          >
            {guards.length === 0 ? (
              <Empty description="暂无大航海数据或未登录 B 站主账号" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {guards.map((g) => (
                  <div
                    key={g.uid}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="size-7">
                        <AvatarImage src={g.face} />
                        <AvatarFallback>{g.username.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{g.username}</div>
                        <div className="text-[11px] text-muted-foreground">
                          UID {g.uid} · 牌子 Lv.{g.medalLevel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge tone={g.guardLevel <= 2 ? 'warning' : 'info'}>
                        {g.guardLevel === 1 ? '总督' : g.guardLevel === 2 ? '提督' : '舰长'}
                      </StatusBadge>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          addBatchPmRecipients([{ uid: g.uid, uname: g.username }])
                          toast.success(`已添加 ${g.username}`)
                        }}
                      >
                        +私信
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="followers"
          className="mt-4"
        >
          <SectionCard title="最近关注观众">
            {followers.length === 0 ? (
              <Empty description="暂无关注列表" />
            ) : (
              <div className="flex flex-col gap-2">
                {followers.map((f) => {
                  const mutual = f.attribute === 6
                  return (
                    <div
                      key={f.mid}
                      className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-7">
                          <AvatarImage src={f.face} />
                          <AvatarFallback>{f.uname.slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {f.uname}{' '}
                            <span className="text-muted-foreground font-normal">({f.mid})</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {f.sign || '暂无签名'} ·{' '}
                            {dayjs(f.mtime * 1000).format('YYYY-MM-DD HH:mm')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="xs"
                          variant={mutual ? 'secondary' : 'outline'}
                          onClick={() => void toggleFollow(f.mid, mutual)}
                        >
                          {mutual ? '已互粉' : '回关'}
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            addBatchPmRecipients([{ uid: f.mid, uname: f.uname }])
                            toast.success(`已添加 ${f.uname} 到私信列表`)
                          }}
                        >
                          加入私信
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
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
    </div>
  )
}
