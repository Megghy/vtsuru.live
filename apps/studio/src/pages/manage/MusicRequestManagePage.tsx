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
  Progress,
  SettingRow,
  SimpleTooltip,
  Slider,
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
import { Disc3, ExternalLink, Pause, Play, Plus, SkipForward, Trash2, Volume2 } from 'lucide-react'
import { useState } from 'react'

import {
  createDefaultAccountSettings,
  saveAccountSetting,
  type AccountSettings,
} from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

type MusicRequestSettings = AccountSettings['musicRequest']

interface MusicTrack {
  id: number
  title: string
  artist: string
  platform: '网易云' | '酷狗' | '本地'
  durationSec: number
  requester: string
}

const INITIAL_TRACKS: MusicTrack[] = [
  {
    id: 1,
    title: 'アイドル (Idol)',
    artist: 'YOASOBI',
    platform: '网易云',
    durationSec: 213,
    requester: '深夜听众',
  },
  {
    id: 2,
    title: '打上花火',
    artist: 'DAOKO / 米津玄师',
    platform: '网易云',
    durationSec: 290,
    requester: '白雾',
  },
  {
    id: 3,
    title: '晴天',
    artist: '周杰伦',
    platform: '网易云',
    durationSec: 269,
    requester: '茶茶',
  },
]

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function normalizeMusicRequest(raw: MusicRequestSettings | null | undefined): MusicRequestSettings {
  const defaults = createDefaultAccountSettings().musicRequest
  return {
    enabled: raw?.enabled ?? defaults.enabled,
    maxQueue: Math.max(1, raw?.maxQueue ?? defaults.maxQueue),
    maxDurationSeconds: Math.max(60, raw?.maxDurationSeconds ?? defaults.maxDurationSeconds),
    defaultVolume: Math.min(100, Math.max(0, raw?.defaultVolume ?? defaults.defaultVolume)),
    allowNetease: raw?.allowNetease ?? defaults.allowNetease,
    allowKugou: raw?.allowKugou ?? defaults.allowKugou,
  }
}

export default function MusicRequestManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [tab, setTab] = useState('player')
  const [tracks, setTracks] = useState<MusicTrack[]>(INITIAL_TRACKS)
  const [isPlaying, setIsPlaying] = useState(true)
  const [queryInput, setQueryInput] = useState('')

  const obsUrl = buildObsUrl('/obs/music-request', {
    token: account?.token || 'demo',
    style: 'classic',
  })

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account?.settings.musicRequest,
    normalize: normalizeMusicRequest,
    onSave: async (normalized) => {
      await saveAccountSetting('MusicRequest', normalized, isDemoMode)
      patchLocalSettings('musicRequest', normalized)
      toast.success('点歌机配置已保存')
      return true
    },
  })

  const currentTrack = tracks[0] ?? null
  const upcomingTracks = tracks.slice(1)

  const handleManualAdd = () => {
    const keyword = queryInput.trim()
    if (!keyword) {
      toast.warning('请输入曲目名称或歌曲 ID')
      return
    }
    setTracks((prev) => [
      ...prev,
      {
        id: Date.now(),
        title: keyword,
        artist: '手动检索',
        platform: draft.allowNetease ? '网易云' : '本地',
        durationSec: 240,
        requester: '主播手动点歌',
      },
    ])
    setQueryInput('')
    toast.success(`已将「${keyword}」加入播放列表`)
  }

  const handleSkip = () => {
    if (tracks.length === 0) return
    setTracks((prev) => prev.slice(1))
    toast.info('已切换至下一首')
  }

  const handleClearAll = async () => {
    const ok = await confirm({
      title: '清空当前播放列表？',
      description: '将移除当前正在播放及全部待播曲目。',
      confirmText: '确认清空',
      destructive: true,
    })
    if (!ok) return
    setTracks([])
    toast.success('播放列表已清空')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="点歌机系统"
        description="管理自动连播音源队列、手动点歌、音量预设与 OBS 播放条浏览器源。"
        badge={
          <StatusBadge tone={draft.enabled ? 'success' : 'neutral'}>
            {draft.enabled ? '点歌机已开启' : '点歌机已关闭'}
          </StatusBadge>
        }
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 点歌机地址已复制"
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
          label="正在播放"
          value={currentTrack ? currentTrack.title : '空闲'}
          hint={currentTrack ? currentTrack.artist : '暂无曲目'}
          icon={<Disc3 className="size-3.5" />}
        />
        <StatMetric
          label="待播数量"
          value={upcomingTracks.length}
          hint={`队列上限 ${draft.maxQueue}`}
        />
        <StatMetric
          label="默认音量"
          value={`${draft.defaultVolume}%`}
          icon={<Volume2 className="size-3.5" />}
        />
        <StatMetric
          label="单曲时长上限"
          value={formatDuration(draft.maxDurationSeconds)}
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="player">播放控制与队列 ({tracks.length})</TabsTrigger>
          <TabsTrigger value="rules">点歌机规则配置</TabsTrigger>
        </TabsList>

        <TabsContent
          value="player"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex-between flex-wrap gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] text-muted-foreground">当前播放</div>
                <div className="text-sm font-semibold text-foreground truncate">
                  {currentTrack ? `${currentTrack.title} - ${currentTrack.artist}` : '播放队列空闲'}
                </div>
                {currentTrack ? (
                  <div className="text-[11px] text-muted-foreground">
                    点歌人：{currentTrack.requester} · 来源：{currentTrack.platform} · 时长{' '}
                    {formatDuration(currentTrack.durationSec)}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="brand"
                  disabled={!currentTrack}
                  onClick={() => setIsPlaying((p) => !p)}
                >
                  {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  {isPlaying ? '暂停' : '继续'}
                </Button>
                <Button
                  variant="outline"
                  disabled={tracks.length === 0}
                  onClick={handleSkip}
                >
                  <SkipForward className="size-3.5" />
                  切歌
                </Button>
                <Button
                  variant="outline"
                  disabled={tracks.length === 0}
                  onClick={() => void handleClearAll()}
                >
                  <Trash2 className="size-3.5" />
                  清空列表
                </Button>
              </div>
            </div>
            <Progress value={currentTrack ? (isPlaying ? 42 : 42) : 0} />
          </SurfaceCard>

          <SurfaceCard
            padding="md"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="输入歌名、歌手或平台歌曲 ID 手动点歌..."
                className="flex-1 min-w-52"
              />
              <Button
                variant="outline"
                onClick={handleManualAdd}
              >
                <Plus className="size-3.5" />
                加入待播
              </Button>
            </div>

            {upcomingTracks.length === 0 ? (
              <Empty
                icon={<Disc3 className="size-7" />}
                title="暂无待播曲目"
                description="添加新歌曲后将按顺序自动播放。"
              />
            ) : (
              <div className="space-y-2">
                {upcomingTracks.map((track, idx) => (
                  <div
                    key={track.id}
                    className="flex-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-muted-foreground font-mono w-5">{idx + 1}.</span>
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">{track.title}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {track.artist} · 点歌人：{track.requester}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline">{track.platform}</Badge>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatDuration(track.durationSec)}
                      </span>
                      <SimpleTooltip content="移除曲目">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="移除曲目"
                          onClick={() => setTracks((prev) => prev.filter((t) => t.id !== track.id))}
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
              title="启用点歌机"
              description="开启后自动接收直播间点歌机指令"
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
              title="允许网易云音乐源"
              description="优先使用网易云曲库检索曲目"
              variant="line"
            >
              <Switch
                checked={draft.allowNetease}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowNetease = checked
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="允许酷狗音乐源"
              description="当主音源无版权时回退酷狗检索"
              variant="line"
            >
              <Switch
                checked={draft.allowKugou}
                onCheckedChange={(checked) =>
                  updateDraft((d) => {
                    d.allowKugou = checked
                  })
                }
              />
            </SettingRow>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <FormField label="最大待播队列长度">
                <NumberField
                  min={1}
                  max={200}
                  value={draft.maxQueue}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.maxQueue = v
                      })
                  }}
                />
              </FormField>
              <FormField label="单曲最大时长（秒）">
                <NumberField
                  min={60}
                  max={1800}
                  step={30}
                  value={draft.maxDurationSeconds}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.maxDurationSeconds = v
                      })
                  }}
                />
              </FormField>
            </div>

            <FormField
              label="默认播放音量"
              extra={`${draft.defaultVolume}%`}
            >
              <Slider
                min={0}
                max={100}
                value={draft.defaultVolume}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? (val[0] ?? 65) : val
                  updateDraft((d) => {
                    d.defaultVolume = next
                  })
                }}
              />
            </FormField>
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
