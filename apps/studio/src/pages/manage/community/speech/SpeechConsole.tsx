import {
  Badge,
  Button,
  PageHeader,
  Popconfirm,
  Spin,
  StatMetric,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { Loader2, Pause, Play, Radio, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react'

import {
  useStudioDanmakuBridge,
  type StudioDanmakuBridgeState,
} from '../../../../realtime/useStudioDanmakuBridge'
import {
  AdvancedSettingsPanel,
  FilterSettingsPanel,
  QueueAndHistoryPanel,
  TemplateSettingsPanel,
} from './SpeechRulePanels'
import { useSpeechEngine } from './useSpeechEngine'
import { VoiceSettingsPanel } from './VoiceSettingsPanel'

export interface SpeechConsoleProps {
  embeddedOpenLive?: boolean
  externalBridge?: StudioDanmakuBridgeState | null
}

export function SpeechConsole(props: SpeechConsoleProps) {
  const { embeddedOpenLive = false, externalBridge } = props

  const internalBridge = useStudioDanmakuBridge({
    autoConnect: externalBridge === undefined,
  })
  const bridge = externalBridge !== undefined ? externalBridge : internalBridge

  const engine = useSpeechEngine({
    bridge,
    embeddedOpenLive,
  })

  const bridgeStatusText =
    bridge?.status === 'connected'
      ? `已连接${bridge.roomId ? ` (房间 ${bridge.roomId})` : ''}`
      : bridge?.status === 'connecting'
        ? '连接直播间中...'
        : '未连接弹幕源'

  return (
    <div className="space-y-4">
      <PageHeader
        title="语音播报（读弹幕）"
        description={
          embeddedOpenLive
            ? '基于当前 OpenLive 直播流实时播报弹幕、礼物、SC 与舰长事件'
            : '自动连接直播间弹幕流，支持多引擎 TTS、条件模板、词库替换与队列插播管理'
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {engine.isSaving && (
              <Badge variant="outline">
                <Loader2 className="size-3 animate-spin mr-1" />
                同步配置中
              </Badge>
            )}
            <Badge variant={bridge?.status === 'connected' ? 'default' : 'secondary'}>
              <Radio className="size-3 mr-1" />
              {bridgeStatusText}
            </Badge>
            {bridge && bridge.status !== 'connected' && (
              <Button
                variant="outline"
                onClick={() => void bridge.connect()}
              >
                连接弹幕
              </Button>
            )}
            <Button
              variant={engine.canSpeech ? 'brand' : 'outline'}
              onClick={engine.toggleEnabled}
            >
              {engine.canSpeech ? (
                <>
                  <Volume2 className="size-3.5" />
                  播报已开启
                </>
              ) : (
                <>
                  <VolumeX className="size-3.5" />
                  播报已静音
                </>
              )}
            </Button>
            <Button
              variant={engine.isPaused ? 'default' : 'outline'}
              onClick={engine.togglePaused}
            >
              {engine.isPaused ? (
                <>
                  <Play className="size-3.5" />
                  恢复队列
                </>
              ) : (
                <>
                  <Pause className="size-3.5" />
                  暂停队列
                </>
              )}
            </Button>
            <Button
              variant="outline"
              disabled={!engine.isSpeaking}
              onClick={engine.skipCurrent}
            >
              <SkipForward className="size-3.5" />
              跳过当前
            </Button>
            <Popconfirm
              title="恢复默认配置"
              description="确定将全部音色、模板和过滤设置恢复为默认值吗？"
              destructive
              onConfirm={engine.resetSettings}
            >
              <Button variant="ghost">
                <RotateCcw className="size-3.5" />
                重置配置
              </Button>
            </Popconfirm>
          </div>
        }
      />

      {/* 顶部实时播报状态条与统计 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="当前状态"
          value={
            !engine.canSpeech
              ? '已静音'
              : engine.isPaused
                ? '已暂停'
                : engine.isSpeaking
                  ? engine.isApiLoading
                    ? '合成中'
                    : '播报中'
                  : '待命中'
          }
          hint={engine.speakingText || '等待下一条事件'}
        />
        <StatMetric
          label="待播队列"
          value={engine.queue.length}
          hint={`上限 ${engine.settings.maxQueueSize} 条`}
        />
        <StatMetric
          label="本次已播报"
          value={engine.totalSpokenCount}
          hint={`拦截 ${engine.rejectedHistory.length} 条`}
        />
        <StatMetric
          label="当前引擎"
          value={engine.settings.provider}
          hint={`语速 ${engine.settings.speechInfo.rate.toFixed(2)}x`}
        />
      </div>

      {engine.isSpeaking && engine.speakingText && (
        <SurfaceCard className="border-primary/40 bg-primary/5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="size-4 text-primary shrink-0 animate-pulse" />
              <span className="text-xs font-medium text-muted-foreground shrink-0">正在播报：</span>
              <span className="text-sm font-medium text-foreground truncate">
                {engine.speakingText}
              </span>
            </div>
            <Button
              variant="outline"
              onClick={engine.skipCurrent}
            >
              <SkipForward className="size-3.5" />
              跳过
            </Button>
          </div>
        </SurfaceCard>
      )}

      {engine.isSettingsLoading ? (
        <div className="py-12 flex items-center justify-center">
          <Spin label="正在加载读弹幕配置..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-8">
            <Tabs defaultValue="voice">
              <TabsList className="w-full grid grid-cols-4">
                <TabsTrigger value="voice">语音引擎</TabsTrigger>
                <TabsTrigger value="templates">事件模板</TabsTrigger>
                <TabsTrigger value="filters">过滤替换</TabsTrigger>
                <TabsTrigger value="advanced">高级策略</TabsTrigger>
              </TabsList>

              <TabsContent
                value="voice"
                className="mt-3"
              >
                <VoiceSettingsPanel
                  settings={engine.settings}
                  mimoCustomVoices={engine.mimoCustomVoices}
                  onRefreshMimoCustomVoices={engine.refreshMimoCustomVoices}
                  onUpdateSettings={engine.updateSettings}
                  onTestSpeak={engine.testSpeak}
                />
              </TabsContent>

              <TabsContent
                value="templates"
                className="mt-3"
              >
                <TemplateSettingsPanel
                  settings={engine.settings}
                  onUpdateSettings={engine.updateSettings}
                  onMockEvent={engine.mockEvent}
                />
              </TabsContent>

              <TabsContent
                value="filters"
                className="mt-3"
              >
                <FilterSettingsPanel
                  settings={engine.settings}
                  onUpdateSettings={engine.updateSettings}
                />
              </TabsContent>

              <TabsContent
                value="advanced"
                className="mt-3"
              >
                <AdvancedSettingsPanel
                  settings={engine.settings}
                  onUpdateSettings={engine.updateSettings}
                />
              </TabsContent>
            </Tabs>
          </div>

          <div className="xl:col-span-4">
            <QueueAndHistoryPanel
              queue={engine.queue}
              spokenHistory={engine.spokenHistory}
              rejectedHistory={engine.rejectedHistory}
              onPinQueueItem={engine.pinQueueItem}
              onMoveQueueItem={engine.moveQueueItem}
              onForceSpeakQueueItem={engine.forceSpeakQueueItem}
              onRemoveQueueItem={engine.removeQueueItem}
              onClearQueue={engine.clearQueue}
              onClearSpoken={engine.clearSpokenHistory}
              onClearRejected={engine.clearRejectedHistory}
            />
          </div>
        </div>
      )}
    </div>
  )
}
