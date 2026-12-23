<script setup lang="ts">
import {
  CircleCheck as CheckmarkCircle24Regular,
  History as History24Regular,
  Monitor as Desktop24Regular,
  Settings as Settings24Regular,
  Video as Video24Regular,
} from 'lucide-vue-next'
import { format, isSameDay } from 'date-fns'
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { PatchSetting, useAccount } from '@/api/account'
import type { AppStartData } from '@/api/generated/model'
import { FunctionTypes, SongRequestStatus } from '@/api/generated/model'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
import LiveRequestLyricOBS from '@/apps/obs/pages/request/LiveRequestLyricOBS.vue'
import LiveRequestOBS from '@/apps/obs/pages/request/LiveRequestOBS.vue'
import LiveRequestProcessedOBS from '@/apps/obs/pages/request/LiveRequestProcessedOBS.vue'
import ObsLyricContentEditor from '@/apps/obs/components/studio/ObsLyricContentEditor.vue'
import ObsWidgetStudio, { type StudioFrameOption } from '@/apps/obs/components/studio/ObsWidgetStudio.vue'
import SongRequestHistory from '@/apps/open-live/components/request/SongRequestHistory.vue'
import SongRequestList from '@/apps/open-live/components/request/SongRequestList.vue'
import SongRequestSettings from '@/apps/open-live/components/request/SongRequestSettings.vue'
import LiveConsoleCockpit from '@/apps/open-live/components/shared/LiveConsoleCockpit.vue'
import LiveConsolePageShell, {
  type LiveConsoleHeaderLink,
  type LiveConsoleTabItem,
} from '@/apps/open-live/components/shared/LiveConsolePageShell.vue'
import LiveDashboardEntryCard from '@/apps/open-live/components/shared/LiveDashboardEntryCard.vue'
import LiveFeedbackStrip from '@/apps/open-live/components/shared/LiveFeedbackStrip.vue'
import LiveSideCard from '@/apps/open-live/components/shared/LiveSideCard.vue'
import KaraokeWorkbenchPanel from '@/domains/music/KaraokeWorkbenchPanel.vue'
import { useLiveRequest } from '@/domains/live-request/useLiveRequest'
import { CURRENT_HOST } from '@/shared/config'
import { useKaraokePlayer } from '@/domains/music/useKaraokePlayer'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import ManagePointPrereqAlert from '@/apps/manage/components/ManagePointPrereqAlert.vue'
import { formatUserError } from '@/shared/utils'
import { normalizeTimestampMs } from '@/shared/utils/queue'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'

defineProps<{
  roomInfo?: AppStartData
  code?: string | undefined
  isOpenLive?: boolean
}>()

const accountInfo = useAccount()
const client = await useDanmakuClient().initOpenlive()

const activeMainTab = ref<'requests' | 'history' | 'preview' | 'settings'>('requests')
const obsPreviewMode = ref<'live-request' | 'live-request-today' | 'live-request-lyric'>('live-request')

const obsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
  }),
)

const todayObsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request-today',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
  }),
)

const lyricObsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request-lyric',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
  }),
)

const lyricFrameOptions: StudioFrameOption[] = [
  { key: 'subtitle', label: '宽幅字幕 520×200', class: 'w-[520px] h-[200px]' },
  { key: 'tall', label: '多行卡片 480×320', class: 'w-[480px] h-[320px]' },
  { key: 'compact', label: '单行条 560×110', class: 'w-[560px] h-[110px]' },
]

const liveRequest = useLiveRequest()
const karaoke = useKaraokePlayer()
const obsNotification = useOBSNotification()
let stopFeedbackTracking: (() => void) | null = null

function startFeedbackTracking() {
  if (!stopFeedbackTracking) {
    stopFeedbackTracking = obsNotification.trackHistory(['live-request'], () => accountInfo.value?.id)
  }
}

function stopTrackingFeedback() {
  stopFeedbackTracking?.()
  stopFeedbackTracking = null
}

const ruleSummary = computed(() => accountInfo.value?.settings?.songRequest)
const karaokeEnabled = computed(() => Boolean(ruleSummary.value?.enableKaraokeWorkbench))
const isTogglingKaraoke = ref(false)

async function handleToggleKaraoke(checked: boolean) {
  if (!liveRequest.configCanEdit || isTogglingKaraoke.value) return
  if (karaokeEnabled.value === checked) return
  isTogglingKaraoke.value = true
  try {
    await PatchSetting('SongRequest', { enableKaraokeWorkbench: checked })
    toast.success(checked ? '已开启伴奏演唱台' : '已关闭伴奏演唱台')
  } catch (err) {
    toast.error(formatUserError('切换失败', err))
  } finally {
    isTogglingKaraoke.value = false
  }
}

const headerLinks = computed<LiveConsoleHeaderLink[]>(() => {
  const links: LiveConsoleHeaderLink[] = [
    {
      label: '当前待唱 OBS 源',
      openable: true,
      value: obsUrl.value,
      description: '在 OBS 中添加为浏览器源，展示正在演唱与等待队列',
    },
  ]
  if (karaokeEnabled.value) {
    links.push({
      label: '同步歌词 OBS 源',
      openable: true,
      value: lyricObsUrl.value,
      description: '展示正在演唱曲目的实时双语滚动歌词（支持全平台自动匹配与伴奏进度同步）',
    })
  }
  links.push({
    label: '今日已唱 OBS 源',
    openable: true,
    value: todayObsUrl.value,
    description: '在 OBS 中展示今日已完成点播的曲目列表',
  })
  return links
})

watch(karaokeEnabled, (enabled) => {
  if (enabled) return
  karaoke.resetSession()
  liveRequest.selectedSong = undefined
  if (obsPreviewMode.value === 'live-request-lyric') {
    obsPreviewMode.value = 'live-request'
  }
})

watch(
  () => liveRequest.selectedSong,
  (selected) => {
    if (!karaokeEnabled.value || !selected) return
    void karaoke.loadTargetSong({
      songKey: selected.key ?? null,
      songName: selected.name,
      artist: selected.author?.join(' / ') ?? null,
      cover: selected.cover ?? null,
      song: selected,
    })
  },
)

watch(
  [
    karaokeEnabled,
    () => liveRequest.unfilteredActiveSongs.find((s) => s.status === SongRequestStatus.Singing),
  ],
  ([enabled, singing]) => {
    if (!enabled || !singing || karaoke.isPlaying || karaoke.targetSong) return
    void karaoke.loadTargetSong({
      requestId: singing.id,
      songKey: singing.song?.key ?? null,
      songName: singing.songName,
      artist: singing.song?.author?.join(' / ') ?? null,
      cover: singing.song?.cover ?? null,
      song: singing.song ?? null,
    })
  },
  { immediate: true },
)

// 订阅 SignalR 点播实时通道，收到变更立即同步当前活跃队列
const { on: onLiveRequestRealtime } = useObsRealtimeSync({
  topic: () => (accountInfo.value?.id ? `obs:display:live-request:${accountInfo.value.id}` : ''),
  active: () => Boolean(accountInfo.value?.id),
  onSync: () => {
    void liveRequest.updateActive()
  },
})
onLiveRequestRealtime('Changed', () => {
  void liveRequest.updateActive()
})

const tabs = computed<LiveConsoleTabItem[]>(() => [
  {
    value: 'requests',
    label: '当前点播',
    icon: Video24Regular,
    badge: liveRequest.unfilteredActiveSongs.length,
  },
  { value: 'history', label: '历史与统计', icon: History24Regular },
  { value: 'preview', label: 'OBS 舞台预览', icon: Desktop24Regular },
  { value: 'settings', label: '规则设置', icon: Settings24Regular, keepMounted: true },
])

const todayFinishedSongs = computed(() =>
  liveRequest.songs
    .filter((s) => s.status === SongRequestStatus.Finish && isSameDay(normalizeTimestampMs(s.finishAt), Date.now()))
    .toSorted(
      (a, b) =>
        (normalizeTimestampMs(b.finishAt) || normalizeTimestampMs(b.createAt)) -
        (normalizeTimestampMs(a.finishAt) || normalizeTimestampMs(a.createAt)),
    ),
)

onMounted(() => {
  client.onEvent('danmaku', liveRequest.onGetDanmaku)
  client.onEvent('sc', liveRequest.onGetSC)
  startFeedbackTracking()
  void liveRequest.init()
})

onActivated(() => {
  startFeedbackTracking()
  void liveRequest.init()
})

onDeactivated(() => {
  stopTrackingFeedback()
  liveRequest.dispose()
})

onUnmounted(() => {
  client.offEvent('danmaku', liveRequest.onGetDanmaku)
  client.offEvent('sc', liveRequest.onGetSC)
  stopTrackingFeedback()
  liveRequest.dispose()
})
</script>

<template>
  <div>
    <LiveConsolePageShell
      v-model="activeMainTab"
      title="弹幕点播"
      subtitle="观众发送点播弹幕、醒目留言（SC）或从公开歌单页点播，支持主播手动调序、积分退回、OBS 实时队列与今日已唱展示"
      :function-type="FunctionTypes.SongRequest"
      :links="headerLinks"
      :tabs="tabs"
    >
      <template #notice>
        <ManagePointPrereqAlert
          :active="Boolean(ruleSummary?.enablePointRequest || ruleSummary?.allowPointPriority)"
          feature-label="积分点播/插队"
        />
      </template>
      <template #requests>
        <LiveConsoleCockpit
          :ratio="karaokeEnabled ? '7-5' : '8-4'"
          sticky-aside
        >
          <template #main>
            <div v-reveal="'section'" class="flex-between flex-wrap gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <div class="flex items-center flex-wrap gap-1.5 min-w-0">
                <span class="text-muted-foreground shrink-0">点播规则</span>
                <Badge
                  variant="outline"
                  size="xs"
                >
                  {{ ruleSummary?.orderPrefix || '点歌' }} ·
                  {{ ruleSummary?.onlyAllowSongList ? '仅限歌单' : '不限曲目' }}
                </Badge>
                <Badge
                  :variant="ruleSummary?.allowFromWeb ? 'success' : 'secondary'"
                  size="xs"
                >
                  {{ ruleSummary?.allowFromWeb ? '网页点播已开' : '网页点播关闭' }}
                </Badge>
                <Badge
                  variant="secondary"
                  size="xs"
                  class="font-mono tabular-nums"
                >
                  {{ ruleSummary?.enablePointRequest ? `${ruleSummary.pointRequestCost ?? 0} 积分` : '免费' }}
                  /
                  {{ ruleSummary?.allowPointPriority ? `${ruleSummary.pointPriorityCost ?? 0} 积分插队` : '未开启插队' }}
                </Badge>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <label
                  v-if="liveRequest.configCanEdit"
                  class="inline-flex items-center gap-1.5 text-muted-foreground cursor-pointer select-none"
                >
                  <span>伴奏演唱台</span>
                  <Switch
                    :checked="karaokeEnabled"
                    :disabled="isTogglingKaraoke"
                    @update:checked="handleToggleKaraoke"
                  />
                </label>
                <Button
                  size="xs"
                  variant="ghost"
                  class="shrink-0"
                  @click="activeMainTab = 'settings'"
                >
                  调整规则
                </Button>
              </div>
            </div>

            <LiveFeedbackStrip source="live-request" />

            <SongRequestList />

            <div v-reveal="'section'">
              <LiveDashboardEntryCard
                panel-id="song_request"
                panel-name="点歌"
                shortcut="Alt + 5"
                description="在直播中控台可与弹幕、SC、礼物同屏查看待唱列表，直接切歌、快速加歌，桌面端还可同步输出当前曲目文本文件。"
              />
            </div>
          </template>

          <template #aside>
            <KaraokeWorkbenchPanel v-if="karaokeEnabled" />

            <LiveSideCard
              v-reveal="'fade'"
              title="今日已唱"
              :icon="CheckmarkCircle24Regular"
              icon-class="text-emerald-600"
              :badge="todayFinishedSongs.length"
              action-label="历史统计"
              @action="activeMainTab = 'history'"
            >
              <div
                v-if="todayFinishedSongs.length > 0"
                class="max-h-32 overflow-y-auto scrollbar-thin divide-y divide-border"
              >
                <div
                  v-for="item in todayFinishedSongs.slice(0, 6)"
                  :key="item.id"
                  class="flex-between gap-2 py-1.5 text-xs"
                >
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="font-medium text-foreground truncate">{{ item.songName }}</span>
                    <span class="text-muted-foreground truncate shrink-0"> · {{ item.user?.name || '主播添加' }} </span>
                  </div>
                  <span class="font-mono tabular-nums text-muted-foreground shrink-0">
                    {{ item.finishAt ? format(normalizeTimestampMs(item.finishAt), 'HH:mm') : '' }}
                  </span>
                </div>
              </div>
              <div
                v-else
                class="py-2.5 text-center text-xs text-muted-foreground"
              >
                今日暂未完成演唱曲目
              </div>
            </LiveSideCard>
          </template>
        </LiveConsoleCockpit>
      </template>

      <template #history>
        <SongRequestHistory />
      </template>

      <template #preview>
        <ObsWidgetStudio
          :key="obsPreviewMode"
          :module-id="obsPreviewMode"
          :obs-path="
            obsPreviewMode === 'live-request'
              ? 'obs/live-request'
              : obsPreviewMode === 'live-request-lyric'
                ? 'obs/live-request-lyric'
                : 'obs/live-request-today'
          "
          :user-id="accountInfo?.id"
          :title="
            obsPreviewMode === 'live-request'
              ? '当前点播 OBS 外观配置'
              : obsPreviewMode === 'live-request-lyric'
                ? '同步歌词 OBS 外观配置'
                : '今日已唱 OBS 外观配置'
          "
          :frame-options="obsPreviewMode === 'live-request-lyric' ? lyricFrameOptions : undefined"
          :default-frame="obsPreviewMode === 'live-request-lyric' ? 'subtitle' : undefined"
          :hide-list-layout-controls="obsPreviewMode === 'live-request-lyric'"
          :recommended-size="
            obsPreviewMode === 'live-request-lyric'
              ? '推荐 OBS 来源尺寸：宽 460px ~ 560px，高 180px ~ 240px'
              : undefined
          "
        >
          <template #toolbar>
            <ToggleGroup
              v-model="obsPreviewMode"
              type="single"
              size="xs"
            >
              <ToggleGroupItem value="live-request">待唱队列</ToggleGroupItem>
              <ToggleGroupItem
                v-if="karaokeEnabled"
                value="live-request-lyric"
              >
                同步歌词
              </ToggleGroupItem>
              <ToggleGroupItem value="live-request-today">今日已唱</ToggleGroupItem>
            </ToggleGroup>
          </template>

          <template
            v-if="obsPreviewMode === 'live-request-lyric'"
            #content="{ config }"
          >
            <ObsLyricContentEditor v-model="config.content" />
          </template>

          <template #default="{ config, demoMode, previewFeedback }">
            <LiveRequestOBS
              v-if="obsPreviewMode === 'live-request'"
              :id="accountInfo?.id"
              :preview-config="config"
              :preview-feedback="previewFeedback"
              :demo-mode="demoMode"
            />
            <LiveRequestLyricOBS
              v-else-if="obsPreviewMode === 'live-request-lyric'"
              :id="accountInfo?.id"
              :preview-config="config"
              :demo-mode="demoMode"
            />
            <LiveRequestProcessedOBS
              v-else
              :id="accountInfo?.id"
              :preview-config="config"
              :demo-mode="demoMode"
            />
          </template>
        </ObsWidgetStudio>
      </template>

      <template #settings>
        <SongRequestSettings />
      </template>
    </LiveConsolePageShell>
  </div>
</template>
