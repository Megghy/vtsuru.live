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
  CheckCircle2,
  ExternalLink,
  Music,
  Play,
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

type SongRequestSettings = AccountSettings['songRequest']

interface RequestQueueItem {
  id: number
  songName: string
  requester: string
  source: '弹幕' | 'SC' | '手动'
  scAmount?: number
  status: 'pending' | 'singing' | 'done'
  requestedAt: string
}

const INITIAL_QUEUE: RequestQueueItem[] = [
  {
    id: 101,
    songName: '群青',
    requester: '星尘旅人',
    source: 'SC',
    scAmount: 30,
    status: 'singing',
    requestedAt: '20:12',
  },
  {
    id: 102,
    songName: 'Lemon',
    requester: '白茶加冰',
    source: '弹幕',
    status: 'pending',
    requestedAt: '20:15',
  },
  {
    id: 103,
    songName: '稻香',
    requester: '夜风微凉',
    source: '弹幕',
    status: 'pending',
    requestedAt: '20:18',
  },
  {
    id: 104,
    songName: '富士山下',
    requester: '林间雪',
    source: '弹幕',
    status: 'done',
    requestedAt: '19:56',
  },
]

function normalizeSongRequest(raw: SongRequestSettings | null | undefined): SongRequestSettings {
  const defaults = createDefaultAccountSettings().songRequest
  return {
    enabled: raw?.enabled ?? defaults.enabled,
    commandPrefix: (raw?.commandPrefix ?? defaults.commandPrefix).trim() || '点歌',
    maxQueueLength: Math.max(1, raw?.maxQueueLength ?? defaults.maxQueueLength),
    maxPerUser: Math.max(1, raw?.maxPerUser ?? defaults.maxPerUser),
    allowFromSongListOnly: raw?.allowFromSongListOnly ?? defaults.allowFromSongListOnly,
    guardOnly: raw?.guardOnly ?? defaults.guardOnly,
    scPriority: raw?.scPriority ?? defaults.scPriority,
    minMedalLevel: Math.max(0, raw?.minMedalLevel ?? defaults.minMedalLevel),
    cooldownSeconds: Math.max(0, raw?.cooldownSeconds ?? defaults.cooldownSeconds),
  }
}

export default function LiveRequestManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [activeTab, setActiveTab] = useState('queue')
  const [queue, setQueue] = useState<RequestQueueItem[]>(INITIAL_QUEUE)
  const [manualSong, setManualSong] = useState('')
  const [manualRequester, setManualRequester] = useState('')

  const obsUrl = buildObsUrl('/obs/live-request', {
    token: account?.token || 'demo',
    style: 'classic',
  })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account?.settings.songRequest,
    normalize: normalizeSongRequest,
    onSave: async (normalized) => {
      await saveAccountSetting('SongRequest', normalized, isDemoMode)
      patchLocalSettings('songRequest', normalized)
      toast.success('弹幕点播规则已保存')
      return true
    },
  })

  const singingItem = queue.find((item) => item.status === 'singing') ?? null
  const pendingItems = queue.filter((item) => item.status === 'pending')
  const doneItems = queue.filter((item) => item.status === 'done')

  const handleStartSinging = (id: number) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id === id) return { ...item, status: 'singing' }
        if (item.status === 'singing') return { ...item, status: 'done' }
        return item
      }),
    )
    toast.success('已切换当前演唱曲目')
  }

  const handleNextSong = () => {
    const nextPending = pendingItems[0]
    if (!nextPending) {
      if (singingItem) {
        setQueue((prev) =>
          prev.map((item) => (item.id === singingItem.id ? { ...item, status: 'done' } : item)),
        )
        toast.info('当前曲目已完成，队列暂无待唱歌曲')
      }
      return
    }
    handleStartSinging(nextPending.id)
  }

  const handlePinToTop = (id: number) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.id === id)
      if (!target) return prev
      const rest = prev.filter((i) => i.id !== id)
      const singing = rest.filter((i) => i.status === 'singing')
      const others = rest.filter((i) => i.status !== 'singing')
      return [...singing, target, ...others]
    })
    toast.success('已置顶至待唱首位')
  }

  const handleCancelItem = async (item: RequestQueueItem) => {
    const ok = await confirm({
      title: `移除点播「${item.songName}」？`,
      description: `点播人：${item.requester}`,
      confirmText: '确认移除',
      destructive: true,
    })
    if (!ok) return
    setQueue((prev) => prev.filter((q) => q.id !== item.id))
    toast.success('已从点播队列移除')
  }

  const handleManualAdd = () => {
    const songName = manualSong.trim()
    if (!songName) {
      toast.warning('请填写曲目名称')
      return
    }
    const now = new Date()
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setQueue((prev) => [
      ...prev,
      {
        id: Date.now(),
        songName,
        requester: manualRequester.trim() || '主播手动添加',
        source: '手动',
        status: 'pending',
        requestedAt: timeStr,
      },
    ])
    setManualSong('')
    setManualRequester('')
    toast.success(`已添加「${songName}」至待唱队列`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="弹幕点播管理"
        description="处理直播间弹幕点歌队列、实时推送 OBS 点播叠加层并调整点歌规则。"
        badge={
          <StatusBadge tone={draft.enabled ? 'success' : 'neutral'}>
            {draft.enabled ? '点播已开启' : '点播已暂停'}
          </StatusBadge>
        }
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 点播地址已复制"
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
          label="正在演唱"
          value={singingItem ? singingItem.songName : '暂无'}
          hint={singingItem ? `点播人：${singingItem.requester}` : '等待开唱'}
        />
        <StatMetric
          label="待唱队列"
          value={pendingItems.length}
          hint={`上限 ${draft.maxQueueLength} 首`}
        />
        <StatMetric
          label="本场已唱"
          value={doneItems.length}
        />
        <StatMetric
          label="点歌指令"
          value={draft.commandPrefix}
          hint={`冷却 ${draft.cooldownSeconds} 秒`}
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="queue">待唱队列 ({pendingItems.length})</TabsTrigger>
          <TabsTrigger value="done">已唱记录 ({doneItems.length})</TabsTrigger>
          <TabsTrigger value="settings">点播规则配置</TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="md"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] text-muted-foreground">当前演唱</div>
              <div className="text-sm font-semibold text-foreground truncate">
                {singingItem
                  ? `${singingItem.songName} — ${singingItem.requester}`
                  : '当前未选择演唱曲目'}
              </div>
            </div>
            <Button
              variant="brand"
              onClick={handleNextSong}
            >
              <SkipForward className="size-3.5" />
              切下一首
            </Button>
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={manualSong}
                onChange={(e) => setManualSong(e.target.value)}
                placeholder="手动加歌：输入歌名"
                className="flex-1 min-w-44"
              />
              <Input
                value={manualRequester}
                onChange={(e) => setManualRequester(e.target.value)}
                placeholder="点播人（选填）"
                className="w-40"
              />
              <Button
                variant="outline"
                onClick={handleManualAdd}
              >
                <Plus className="size-3.5" />
                加入队列
              </Button>
            </div>

            {pendingItems.length === 0 ? (
              <Empty
                icon={<Music className="size-7" />}
                title="待唱队列为空"
                description="观众发送弹幕点歌指令或手动加歌后将在此展示。"
              />
            ) : (
              <div className="space-y-2">
                {pendingItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex-between flex-wrap gap-2 rounded-md border border-border px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-6 rounded bg-muted text-xs font-mono flex-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground truncate">
                            {item.songName}
                          </span>
                          <Badge variant={item.source === 'SC' ? 'default' : 'outline'}>
                            {item.source === 'SC' ? `SC ¥${item.scAmount ?? 30}` : item.source}
                          </Badge>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          点播人：{item.requester} · {item.requestedAt}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <SimpleTooltip content="置顶至首位">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="置顶"
                          onClick={() => handlePinToTop(item.id)}
                        >
                          <ArrowUpToLine className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <Button
                        variant="secondary"
                        onClick={() => handleStartSinging(item.id)}
                      >
                        <Play className="size-3.5" />
                        开唱
                      </Button>
                      <SimpleTooltip content="取消点播">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="取消点播"
                          onClick={() => void handleCancelItem(item)}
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
          value="done"
          className="pt-2"
        >
          <SurfaceCard padding="md">
            {doneItems.length === 0 ? (
              <Empty title="暂无已唱记录" />
            ) : (
              <div className="space-y-2">
                {doneItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex-between gap-2 rounded-md border border-border/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                      <span className="font-medium truncate">{item.songName}</span>
                      <span className="text-muted-foreground">({item.requester})</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {item.requestedAt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="settings"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <SettingRow
              title="启用弹幕点播"
              description="关闭后将忽略直播间点歌弹幕"
              variant="line"
            >
              <Switch
                checked={draft.enabled}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.enabled = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="仅限歌单内曲目"
              description="仅接受已录入公开歌单中的歌曲名"
              variant="line"
            >
              <Switch
                checked={draft.allowFromSongListOnly}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowFromSongListOnly = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="仅限舰长点播"
              description="开启后仅大航海成员可使用弹幕点歌"
              variant="line"
            >
              <Switch
                checked={draft.guardOnly}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.guardOnly = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="SC 点歌优先插队"
              description="通过醒目留言点歌时自动排在普通队列之前"
              variant="line"
            >
              <Switch
                checked={draft.scPriority}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.scPriority = checked
                  })
                }
              />
            </SettingRow>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <FormField label="点歌指令前缀">
                <Input
                  value={draft.commandPrefix}
                  onChange={(e) =>
                    updateDraft((d) => {
                      d.commandPrefix = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="队列最大长度">
                <NumberField
                  min={1}
                  max={200}
                  value={draft.maxQueueLength}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.maxQueueLength = v
                      })
                  }}
                />
              </FormField>
              <FormField label="单人同时待唱上限">
                <NumberField
                  min={1}
                  max={20}
                  value={draft.maxPerUser}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.maxPerUser = v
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
              <FormField label="点歌冷却（秒）">
                <NumberField
                  min={0}
                  max={3600}
                  step={10}
                  value={draft.cooldownSeconds}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.cooldownSeconds = v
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
