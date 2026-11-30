<script setup lang="ts">
import CheckmarkCircle24Regular from '@vicons/fluent/es/CheckmarkCircle24Regular'
import Desktop24Regular from '@vicons/fluent/es/Desktop24Regular'
import History24Regular from '@vicons/fluent/es/History24Regular'
import Settings24Regular from '@vicons/fluent/es/Settings24Regular'
import Video24Regular from '@vicons/fluent/es/Video24Regular'
import { useStorage } from '@vueuse/core'
import { format, isSameDay } from 'date-fns'
import { Languages } from 'lucide-vue-next'
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import type { AppStartData } from '@/api/generated/model'
import { FunctionTypes, SongRequestStatus } from '@/api/generated/model'
import { useObsRealtimeSync } from '@/apps/obs/composables/useObsRealtimeSync'
import LiveRequestLyricOBS from '@/apps/obs/pages/request/LiveRequestLyricOBS.vue'
import LiveRequestOBS from '@/apps/obs/pages/request/LiveRequestOBS.vue'
import LiveRequestProcessedOBS from '@/apps/obs/pages/request/LiveRequestProcessedOBS.vue'
import SongRequestHistory from '@/apps/open-live/components/request/SongRequestHistory.vue'
import SongRequestList from '@/apps/open-live/components/request/SongRequestList.vue'
import SongRequestSettings from '@/apps/open-live/components/request/SongRequestSettings.vue'
import LiveConsoleCockpit from '@/apps/open-live/components/shared/LiveConsoleCockpit.vue'
import LiveConsolePageShell, {
  type LiveConsoleHeaderLink,
  type LiveConsoleTabItem,
} from '@/apps/open-live/components/shared/LiveConsolePageShell.vue'
import LiveDashboardEntryCard from '@/apps/open-live/components/shared/LiveDashboardEntryCard.vue'
import LiveSideCard from '@/apps/open-live/components/shared/LiveSideCard.vue'
import ObsStagePreview from '@/apps/open-live/components/shared/ObsStagePreview.vue'
import KaraokeWorkbenchPanel from '@/shared/components/karaoke/KaraokeWorkbenchPanel.vue'
import { useLiveRequest } from '@/composables/useLiveRequest'
import { CURRENT_HOST } from '@/shared/config'
import { useKaraokePlayer } from '@/shared/music/useKaraokePlayer'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { normalizeTimestampMs } from '@/shared/utils/queue'
import { useDanmakuClient } from '@/store/useDanmakuClient'

defineProps<{
  roomInfo?: AppStartData
  code?: string | undefined
  isOpenLive?: boolean
}>()

const accountInfo = useAccount()
const client = await useDanmakuClient().initOpenlive()

const activeMainTab = ref<'requests' | 'history' | 'preview' | 'settings'>('requests')
const obsPreviewMode = ref<'live-request' | 'live-request-today' | 'live-request-lyric'>('live-request')
const obsLyricShowRomaji = useStorage('vtsuru:obs:lyric-show-romaji', false)
const obsLyricShowTranslation = useStorage('vtsuru:obs:lyric-show-translation', true)

const lyricObsExtraParams = computed<Record<string, string>>(() => {
  const params: Record<string, string> = {}
  if (obsLyricShowRomaji.value) params.showRomaji = '1'
  if (!obsLyricShowTranslation.value) params.showTranslation = '0'
  return params
})

const obsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
    params: { style: 'glass' },
  }),
)

const todayObsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request-today',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
    params: { style: 'glass' },
  }),
)

const lyricObsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/live-request-lyric',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
    params: {
      style: 'glass',
      ...lyricObsExtraParams.value,
    },
  }),
)

const headerLinks = computed<LiveConsoleHeaderLink[]>(() => [
  {
    label: '当前待唱 OBS 源',
    value: obsUrl.value,
    description: '在 OBS 中添加为浏览器源，展示正在演唱与等待队列',
  },
  {
    label: '同步歌词 OBS 源',
    value: lyricObsUrl.value,
    description: '展示正在演唱曲目的实时双语滚动歌词（支持全平台自动匹配与伴奏进度同步）',
  },
  {
    label: '今日已唱 OBS 源',
    value: todayObsUrl.value,
    description: '在 OBS 中展示今日已完成点播的曲目列表',
  },
])

const liveRequest = useLiveRequest()
const karaoke = useKaraokePlayer()

watch(
  () => liveRequest.selectedSong,
  (selected) => {
    if (!selected) return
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
  () => liveRequest.unfilteredActiveSongs.find((s) => s.status === SongRequestStatus.Singing),
  (singing) => {
    if (!singing || karaoke.isPlaying || karaoke.targetSong) return
    void karaoke.loadTargetSong({
      requestId: singing.id,
      songKey: singing.song?.key ?? null,
      songName: singing.songName,
      artist: singing.song?.author?.join(' / ') ?? null,
      cover: singing.song?.cover ?? null,
      song: singing.song ?? null,
    })
  },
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

const ruleSummary = computed(() => accountInfo.value?.settings?.songRequest)

onMounted(() => {
  client.onEvent('danmaku', liveRequest.onGetDanmaku)
  client.onEvent('sc', liveRequest.onGetSC)
  void liveRequest.init()
})

onActivated(() => {
  void liveRequest.init()
})

onDeactivated(() => {
  liveRequest.dispose()
})

onUnmounted(() => {
  client.offEvent('danmaku', liveRequest.onGetDanmaku)
  client.offEvent('sc', liveRequest.onGetSC)
  liveRequest.dispose()
})
</script>

<template>
  <LiveConsolePageShell
    v-model="activeMainTab"
    title="弹幕点播"
    subtitle="观众发送点播弹幕、醒目留言或从公开歌单页点播，支持主播手动调序、积分退回、OBS 实时队列与今日已唱展示"
    :function-type="FunctionTypes.SongRequest"
    :links="headerLinks"
    :tabs="tabs"
  >
    <template #requests>
      <LiveConsoleCockpit
        ratio="7-5"
        sticky-aside
      >
        <template #main>
          <div class="flex-between flex-wrap gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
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
            <Button
              size="xs"
              variant="ghost"
              class="shrink-0"
              @click="activeMainTab = 'settings'"
            >
              调整规则
            </Button>
          </div>

          <SongRequestList />

          <LiveDashboardEntryCard
            panel-id="song_request"
            panel-name="点歌"
            shortcut="Alt + 5"
            description="在直播中控台可与弹幕、SC、礼物同屏查看待唱列表，直接切歌、快速加歌，桌面端还可同步写入 now_playing.txt。"
          />
        </template>

        <template #aside>
          <KaraokeWorkbenchPanel />

          <LiveSideCard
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
      <ObsStagePreview
        :obs-path="
          obsPreviewMode === 'live-request'
            ? 'obs/live-request'
            : obsPreviewMode === 'live-request-lyric'
              ? 'obs/live-request-lyric'
              : 'obs/live-request-today'
        "
        :user-id="accountInfo?.id"
        :extra-params="obsPreviewMode === 'live-request-lyric' ? lyricObsExtraParams : undefined"
        :title="
          obsPreviewMode === 'live-request'
            ? '当前点播 OBS 预览'
            : obsPreviewMode === 'live-request-lyric'
              ? '同步歌词 OBS 预览'
              : '今日已唱 OBS 预览'
        "
        :recommended-size="
          obsPreviewMode === 'live-request-lyric'
            ? '推荐 OBS 来源尺寸：宽 460px ~ 560px，高 180px ~ 240px。'
            : '推荐 OBS 来源尺寸：宽 380px ~ 440px，高 540px ~ 680px。'
        "
      >
        <template #toolbar>
          <ToggleGroup
            v-model="obsPreviewMode"
            type="single"
            size="xs"
          >
            <ToggleGroupItem value="live-request">待唱队列</ToggleGroupItem>
            <ToggleGroupItem value="live-request-lyric">同步歌词</ToggleGroupItem>
            <ToggleGroupItem value="live-request-today">今日已唱</ToggleGroupItem>
          </ToggleGroup>
        </template>

        <template #extra>
          <Card v-if="obsPreviewMode === 'live-request-lyric'">
            <CardHeader class="p-3.5">
              <div class="flex items-center gap-2">
                <Languages class="size-4 text-muted-foreground" />
                <CardTitle class="text-xs font-semibold">歌词显示选项</CardTitle>
              </div>
            </CardHeader>
            <CardContent class="space-y-3">
              <SettingRow
                v-model="obsLyricShowRomaji"
                type="switch"
                variant="none"
                title="显示日语罗马音"
                description="日语歌词在原文上方显示罗马音注音"
              />
              <SettingRow
                v-model="obsLyricShowTranslation"
                type="switch"
                variant="none"
                title="显示双语翻译"
                description="在歌词原文下方显示中文翻译"
              />
            </CardContent>
          </Card>
        </template>

        <template #default="{ styleType, speedMultiplier }">
          <LiveRequestOBS
            v-if="obsPreviewMode === 'live-request'"
            :id="accountInfo?.id"
            :key="`lr-${accountInfo?.id}-${styleType}-${speedMultiplier}`"
            :theme-style="styleType"
            :speed-multiplier="speedMultiplier"
          />
          <LiveRequestLyricOBS
            v-else-if="obsPreviewMode === 'live-request-lyric'"
            :id="accountInfo?.id"
            :key="`lr-lyric-${accountInfo?.id}-${styleType}`"
            :theme-style="styleType"
            :show-romaji="obsLyricShowRomaji"
            :show-translation="obsLyricShowTranslation"
          />
          <LiveRequestProcessedOBS
            v-else
            :id="accountInfo?.id"
            :key="`lr-today-${accountInfo?.id}-${styleType}-${speedMultiplier}`"
            :theme-style="styleType"
            :speed-multiplier="speedMultiplier"
          />
        </template>
      </ObsStagePreview>
    </template>

    <template #settings>
      <SongRequestSettings />
    </template>
  </LiveConsolePageShell>
</template>
