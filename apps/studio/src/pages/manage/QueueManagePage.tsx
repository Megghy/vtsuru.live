import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  confirm,
  CopyButton,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ArrowUpToLine,
  CheckCheck,
  ExternalLink,
  ListOrdered,
  Plus,
  SkipForward,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'

import {
  createDefaultAccountSettings,
  saveAccountSetting,
  type AccountSettings,
} from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

type QueueSettings = AccountSettings['queue']

interface QueueEntry {
  id: number
  userName: string
  uid: string
  guard: boolean
  status: 'active' | 'waiting' | 'done'
  joinedAt: string
}

const INITIAL_ENTRIES: QueueEntry[] = [
  { id: 1, userName: '星尘旅人', uid: '1092831', guard: true, status: 'active', joinedAt: '20:01' },
  { id: 2, userName: '白雾', uid: '2093812', guard: false, status: 'active', joinedAt: '20:02' },
  { id: 3, userName: '林间雪', uid: '3918231', guard: true, status: 'waiting', joinedAt: '20:04' },
  { id: 4, userName: '青柚子', uid: '4123987', guard: false, status: 'waiting', joinedAt: '20:05' },
  { id: 5, userName: '晚风', uid: '5812931', guard: false, status: 'waiting', joinedAt: '20:07' },
]

function normalizeQueue(raw: QueueSettings | null | undefined): QueueSettings {
  const defaults = createDefaultAccountSettings().queue
  return {
    enabled: raw?.enabled ?? defaults.enabled,
    commandPrefix: (raw?.commandPrefix ?? defaults.commandPrefix).trim() || '排队',
    maxLength: Math.max(1, raw?.maxLength ?? defaults.maxLength),
    teamSize: Math.max(1, raw?.teamSize ?? defaults.teamSize),
    guardOnly: raw?.guardOnly ?? defaults.guardOnly,
    minMedalLevel: Math.max(0, raw?.minMedalLevel ?? defaults.minMedalLevel),
    allowSelfCancel: raw?.allowSelfCancel ?? defaults.allowSelfCancel,
  }
}

export default function QueueManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [tab, setTab] = useState('queue')
  const [entries, setEntries] = useState<QueueEntry[]>(INITIAL_ENTRIES)
  const [manualUser, setManualUser] = useState('')

  const obsUrl = buildObsUrl('/obs/queue', {
    token: account?.token || 'demo',
    style: 'classic',
  })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account?.settings.queue,
    normalize: normalizeQueue,
    onSave: async (normalized) => {
      await saveAccountSetting('Queue', normalized, isDemoMode)
      patchLocalSettings('queue', normalized)
      toast.success('弹幕排队规则已保存')
      return true
    },
  })

  const activeList = entries.filter((e) => e.status === 'active')
  const waitingList = entries.filter((e) => e.status === 'waiting')
  const doneList = entries.filter((e) => e.status === 'done')

  const handleNextBatch = (finishCurrent: boolean) => {
    const batchSize = draft.teamSize
    const nextIds = new Set(waitingList.slice(0, batchSize).map((item) => item.id))
    if (nextIds.size === 0 && !finishCurrent) {
      toast.info('当前等待队列已空')
      return
    }
    setEntries((prev) =>
      prev.map((item) => {
        if (finishCurrent && item.status === 'active') return { ...item, status: 'done' }
        if (nextIds.has(item.id)) return { ...item, status: 'active' }
        return item
      }),
    )
    toast.success(finishCurrent ? '已完成当前批次并拉入下一批' : '已补充拉入下一批成员')
  }

  const handlePinWaiting = (id: number) => {
    setEntries((prev) => {
      const target = prev.find((e) => e.id === id)
      if (!target) return prev
      const active = prev.filter((e) => e.status === 'active')
      const others = prev.filter((e) => e.status !== 'active' && e.id !== id)
      return [...active, target, ...others]
    })
    toast.success('已置顶该观众至等待首位')
  }

  const handleRemove = async (entry: QueueEntry) => {
    const ok = await confirm({
      title: `将「${entry.userName}」移出队列？`,
      confirmText: '确认移除',
      destructive: true,
    })
    if (!ok) return
    setEntries((prev) => prev.filter((e) => e.id !== entry.id))
    toast.success('已移出排队列表')
  }

  const handleManualJoin = () => {
    const name = manualUser.trim()
    if (!name) {
      toast.warning('请输入观众昵称')
      return
    }
    const now = new Date()
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setEntries((prev) => [
      ...prev,
      {
        id: Date.now(),
        userName: name,
        uid: 'manual',
        guard: false,
        status: 'waiting',
        joinedAt: ts,
      },
    ])
    setManualUser('')
    toast.success(`已将「${name}」加入等待队列`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="弹幕排队管理"
        description="管理水友赛与互动连麦车队，支持按批次推进、插队置顶与 OBS 队列叠加。"
        badge={
          <StatusBadge tone={draft.enabled ? 'success' : 'neutral'}>
            {draft.enabled ? '排队进行中' : '已停止入队'}
          </StatusBadge>
        }
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 排队地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="当前车队人数"
          value={activeList.length}
          hint={`每批设定 ${draft.teamSize} 人`}
        />
        <StatMetric
          label="等待入场"
          value={waitingList.length}
          hint={`上限 ${draft.maxLength} 人`}
          icon={<ListOrdered className="size-3.5" />}
        />
        <StatMetric
          label="已完成人数"
          value={doneList.length}
        />
        <StatMetric
          label="排队指令"
          value={draft.commandPrefix}
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="queue">实时队列</TabsTrigger>
          <TabsTrigger value="rules">排队规则配置</TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="md"
            className="space-y-3"
          >
            <div className="flex-between flex-wrap gap-2">
              <h2 className="text-xs font-semibold text-foreground">当前车队（进行中）</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => handleNextBatch(false)}
                >
                  <SkipForward className="size-3.5" />
                  补充下一批
                </Button>
                <Button
                  variant="brand"
                  onClick={() => handleNextBatch(true)}
                >
                  <CheckCheck className="size-3.5" />
                  完成并下一批
                </Button>
              </div>
            </div>

            {activeList.length === 0 ? (
              <Empty
                title="当前无进行中成员"
                description="点击「完成并下一批」从等待队列拉入观众。"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {activeList.map((member) => (
                  <div
                    key={member.id}
                    className="flex-between gap-2 rounded-md border border-[var(--brand)]/40 bg-[var(--brand)]/8 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{member.userName}</div>
                      <div className="text-[11px] text-muted-foreground">{member.joinedAt}</div>
                    </div>
                    <SimpleTooltip content="移出当前车队">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="移除成员"
                        onClick={() => void handleRemove(member)}
                      >
                        <Trash2 className="size-3 text-destructive" />
                      </Button>
                    </SimpleTooltip>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={manualUser}
                onChange={(e) => setManualUser(e.target.value)}
                placeholder="手动入队：输入观众昵称..."
                className="flex-1 min-w-44"
              />
              <Button
                variant="outline"
                onClick={handleManualJoin}
              >
                <Plus className="size-3.5" />
                手动入队
              </Button>
            </div>

            {waitingList.length === 0 ? (
              <Empty title="等待队列为空" />
            ) : (
              <div className="space-y-2">
                {waitingList.map((member, index) => (
                  <div
                    key={member.id}
                    className="flex-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="size-6 rounded bg-muted font-mono flex-center shrink-0">
                        {index + 1}
                      </span>
                      <span className="font-medium truncate">{member.userName}</span>
                      {member.guard ? <Badge variant="secondary">舰长</Badge> : null}
                      <span className="text-[11px] text-muted-foreground">{member.joinedAt}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <SimpleTooltip content="置顶至等待首位">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="置顶"
                          onClick={() => handlePinWaiting(member.id)}
                        >
                          <ArrowUpToLine className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="移除">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="移除"
                          onClick={() => void handleRemove(member)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="rules"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <SettingRow
              title="启用弹幕排队"
              description="关闭后将忽略新的排队弹幕指令"
              variant="line"
            >
              <Switch
                checked={draft.enabled}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.enabled = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="仅限舰长排队"
              description="仅大航海成员可加入排队"
              variant="line"
            >
              <Switch
                checked={draft.guardOnly}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.guardOnly = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许观众自助取消排队"
              description="发送「取消排队」自动退出"
              variant="line"
            >
              <Switch
                checked={draft.allowSelfCancel}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.allowSelfCancel = v
                  })
                }
              />
            </SettingRow>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              <FormField label="排队指令前缀">
                <Input
                  value={draft.commandPrefix}
                  onChange={(e) =>
                    updateDraft((d) => {
                      d.commandPrefix = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="每批拉入人数">
                <NumberField
                  min={1}
                  max={20}
                  value={draft.teamSize}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.teamSize = v
                      })
                  }}
                />
              </FormField>
              <FormField label="队列最大容量">
                <NumberField
                  min={1}
                  max={500}
                  value={draft.maxLength}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.maxLength = v
                      })
                  }}
                />
              </FormField>
              <FormField label="最低粉丝牌等级">
                <NumberField
                  min={0}
                  max={40}
                  value={draft.minMedalLevel}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.minMedalLevel = v
                      })
                  }}
                />
              </FormField>
            </div>
          </SurfaceCard>

          <DraftSaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            onSave={saveDraft}
            onReset={resetDraft}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
