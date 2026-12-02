import { useSettingDraft } from '@vtsuru/api'
import type { QueueSortType, SettingQueue } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  CopyButton,
  PageHeader,
  SimpleTooltip,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, History, ListOrdered, Monitor, Radio, Settings2 } from 'lucide-react'
import { useState } from 'react'

import { saveAccountSetting, updateEnableFunctions } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { useStudioDanmakuBridge } from '../../realtime/useStudioDanmakuBridge'
import { buildObsUrl, getStudioOrigin } from './_helpers'
import { QueueHistoryTab } from './queue/QueueHistoryTab'
import { QueueListTab } from './queue/QueueListTab'
import { QueuePreviewTab } from './queue/QueuePreviewTab'
import { QueueSettingsTab } from './queue/QueueSettingsTab'
import { normalizeQueueSettings } from './queue/types'
import { useQueueController } from './queue/useQueueController'

export default function QueueManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id ?? 0

  const [activeTab, setActiveTab] = useState('queue')
  const [localIsReverse, setLocalIsReverse] = useState(false)
  const [warnAutoClose, setWarnAutoClose] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('vtsuru:studio:queue:warn-auto-close') === '1'
  })

  const enabled = (account?.settings.enableFunctions ?? []).includes('Queue')
  const danmakuBridge = useStudioDanmakuBridge({ autoConnect: false })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<SettingQueue>({
      source: account?.settings.queue,
      normalize: normalizeQueueSettings,
      onSave: async (normalized) => {
        await saveAccountSetting('Queue', normalized, isDemoMode)
        patchLocalSettings('queue', normalized)
        toast.success('排队规则已保存')
        return true
      },
    })

  const effectiveReverse = accountId > 0 ? Boolean(draft.isReverse) : localIsReverse

  const queueCtrl = useQueueController({
    accountId,
    isDemoMode,
    isStreaming: account?.streamerInfo?.isStreaming,
    enabled,
    settings: draft,
    effectiveReverse,
    activeTab,
    warnAutoClose,
    danmakuBridge,
  })

  const obsUrl = buildObsUrl('/obs/queue', {
    id: accountId || 10001,
    style: 'glass',
  })

  const publicQueueUrl = account
    ? `${getStudioOrigin()}/@${account.name || account.id}/queue`
    : `${getStudioOrigin()}/@demo/queue`

  const handleToggleEnabled = async (next: boolean) => {
    const current = account?.settings.enableFunctions ?? []
    const nextList = next
      ? Array.from(new Set([...current, 'Queue']))
      : current.filter((fn) => fn !== 'Queue')

    try {
      if (next && !draft.keyword?.trim()) {
        const patched = { ...draft, keyword: '排队' }
        await saveAccountSetting('Queue', patched, isDemoMode)
        patchLocalSettings('queue', patched)
      }
      await updateEnableFunctions(nextList, isDemoMode)
      patchLocalSettings('enableFunctions', nextList)
      toast.success(next ? '已启用弹幕排队功能' : '已暂停弹幕排队功能')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换功能开关失败')
    }
  }

  const persistSettingPatch = async (patch: Partial<SettingQueue>, toastMsg?: string) => {
    const next = normalizeQueueSettings({ ...draft, ...patch })
    try {
      await saveAccountSetting('Queue', next, isDemoMode)
      patchLocalSettings('queue', next)
      if (toastMsg) toast.success(toastMsg)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存设置失败')
    }
  }

  const bridgeTone = danmakuBridge.isServerFetcherOnline
    ? 'success'
    : danmakuBridge.status === 'connected'
      ? 'success'
      : danmakuBridge.status === 'connecting'
        ? 'warning'
        : 'neutral'

  const bridgeLabel = danmakuBridge.isServerFetcherOnline
    ? 'EventFetcher 在线'
    : danmakuBridge.status === 'connected'
      ? '网页弹幕已连接'
      : danmakuBridge.status === 'connecting'
        ? '正在连接弹幕源'
        : '弹幕源未连接'

  return (
    <div className="space-y-4">
      <PageHeader
        title="弹幕排队系统"
        description="观众通过弹幕指令、赠送礼物或公开排队页加入等待队列，支持多策略排序、组队消队、积分退回与 OBS 实时呈现。"
        badge={
          <div className="flex items-center gap-2">
            <StatusBadge tone={enabled ? 'success' : 'neutral'}>
              {enabled ? '排队进行中' : '已停止入队'}
            </StatusBadge>
            <StatusBadge
              tone={bridgeTone}
              pulse={bridgeTone === 'success'}
            >
              {bridgeLabel}
            </StatusBadge>
          </div>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <SimpleTooltip content={enabled ? '点击关闭弹幕排队功能' : '点击启用弹幕排队功能'}>
              <div className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs">
                <span className="text-muted-foreground">功能开关</span>
                <Switch
                  size="sm"
                  checked={enabled}
                  onCheckedChange={(v) => void handleToggleEnabled(v)}
                />
              </div>
            </SimpleTooltip>

            {!danmakuBridge.isServerFetcherOnline ? (
              <Button
                variant={danmakuBridge.status === 'connected' ? 'secondary' : 'outline'}
                onClick={() =>
                  danmakuBridge.status === 'connected'
                    ? danmakuBridge.disconnect()
                    : void danmakuBridge.connect()
                }
              >
                <Radio className="size-3.5" />
                {danmakuBridge.status === 'connected' ? '断开弹幕源' : '连接弹幕源'}
              </Button>
            ) : null}

            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 排队地址已复制"
            />
            <CopyButton
              text={publicQueueUrl}
              label="复制公开排队页"
              toastMessage="观众网页自助排队地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(String(v))}
      >
        <TabsList>
          <TabsTrigger
            value="queue"
            className="gap-1.5"
          >
            <ListOrdered className="size-3.5" />
            当前排队
            <Badge
              variant="secondary"
              size="xs"
            >
              {queueCtrl.unfilteredQueue.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="history"
            className="gap-1.5"
          >
            <History className="size-3.5" />
            历史与统计
          </TabsTrigger>
          <TabsTrigger
            value="preview"
            className="gap-1.5"
          >
            <Monitor className="size-3.5" />
            OBS 舞台预览
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            className="gap-1.5"
          >
            <Settings2 className="size-3.5" />
            规则设置
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="pt-2"
        >
          <QueueListTab
            unfilteredQueue={queueCtrl.unfilteredQueue}
            historyItems={queueCtrl.historyItems}
            settings={draft}
            teamSize={queueCtrl.teamSize}
            isLoading={queueCtrl.isLoading}
            operatingIds={queueCtrl.operatingIds}
            canBlock={isDemoMode || accountId > 0}
            isReverse={effectiveReverse}
            onTeamSizeChange={async (size) => {
              const clamped = Math.max(1, Math.min(20, Math.round(size)))
              if (clamped !== queueCtrl.teamSize) {
                await persistSettingPatch(
                  { teamSize: clamped },
                  clamped > 1 ? `已切换为每车 ${clamped} 人组队模式` : '已切换为单人排队模式',
                )
              }
            }}
            onSortTypeChange={async (sortType: QueueSortType) => {
              if (sortType !== draft.sortType) {
                await persistSettingPatch({ sortType }, '排序规则已更新')
              }
            }}
            onReverseChange={async (reverse) => {
              if (accountId > 0) await persistSettingPatch({ isReverse: reverse })
              else setLocalIsReverse(reverse)
            }}
            onResetOrder={queueCtrl.handleResetOrder}
            onAddManual={queueCtrl.handleAddManual}
            onInjectMock={queueCtrl.handleInjectMock}
            onNextBatch={queueCtrl.handleNextBatch}
            onFinishAndNextBatch={queueCtrl.handleFinishAndNextBatch}
            onReplaceMember={queueCtrl.handleReplaceMember}
            onUpdateStatus={queueCtrl.handleUpdateStatus}
            onBatchUpdateStatus={queueCtrl.handleBatchUpdateStatus}
            onDeactivateAll={queueCtrl.handleDeactivateAll}
            onPinItem={queueCtrl.handlePinItem}
            onMoveItem={queueCtrl.handleMoveItem}
            onUpdateItem={queueCtrl.handleUpdateItem}
            onBlockUser={queueCtrl.handleBlockUser}
            onOpenHistory={() => setActiveTab('history')}
            onOpenSettings={() => setActiveTab('settings')}
          />
        </TabsContent>

        <TabsContent
          value="history"
          className="pt-2"
        >
          <QueueHistoryTab
            historyItems={queueCtrl.historyItems}
            stats={queueCtrl.stats}
            isLoading={queueCtrl.isBatchLoading}
            onRestoreToWaiting={(item) => queueCtrl.handleUpdateStatus(item, 0)}
            onDeleteItems={queueCtrl.handleDeleteItems}
          />
        </TabsContent>

        <TabsContent
          value="preview"
          className="pt-2"
        >
          <QueuePreviewTab
            accountId={accountId}
            queueItems={queueCtrl.unfilteredQueue}
            settings={draft}
            teamSize={queueCtrl.teamSize}
            isBatchLoading={queueCtrl.isBatchLoading}
            onInjectMock={queueCtrl.handleInjectMock}
            onFinishAndNextBatch={queueCtrl.handleFinishAndNextBatch}
          />
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-2"
        >
          <QueueSettingsTab
            draft={draft}
            isDirty={isDirty}
            isSaving={isSaving}
            canEdit={isDemoMode || accountId > 0}
            warnAutoClose={warnAutoClose}
            onWarnAutoCloseChange={(checked) => {
              setWarnAutoClose(checked)
              if (typeof window !== 'undefined') {
                localStorage.setItem('vtsuru:studio:queue:warn-auto-close', checked ? '1' : '0')
              }
            }}
            onUpdateDraft={updateDraft}
            onSave={saveDraft}
            onReset={() => {
              resetDraft()
              toast.info('已还原未保存的更改')
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
