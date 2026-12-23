<script setup lang="ts">
import {
  Copy,
  Disc3,
  ExternalLink,
  History,
  ListMusic,
  Monitor,
  Power,
  RefreshCw,
  Settings2,
} from 'lucide-vue-next'
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { useAccount } from '@/api/account'
import type { AppStartData } from '@/api/generated/model'
import MusicHistoryPanel from '@/apps/manage/pages/music-request/MusicHistoryPanel.vue'
import MusicLibraryPanel from '@/apps/manage/pages/music-request/MusicLibraryPanel.vue'
import MusicRulesPanel from '@/apps/manage/pages/music-request/MusicRulesPanel.vue'
import MusicWaitingPanel from '@/apps/manage/pages/music-request/MusicWaitingPanel.vue'
import ObsLyricContentEditor from '@/apps/obs/components/studio/ObsLyricContentEditor.vue'
import ObsWidgetStudio, { type StudioFrameOption } from '@/apps/obs/components/studio/ObsWidgetStudio.vue'
import MusicRequestLyricOBS from '@/apps/obs/pages/request/MusicRequestLyricOBS.vue'
import MusicRequestOBS from '@/apps/obs/pages/request/MusicRequestOBS.vue'
import LiveConsolePageShell, {
  type LiveConsoleHeaderLink,
  type LiveConsoleTabItem,
} from '@/apps/open-live/components/shared/LiveConsolePageShell.vue'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'
import { useMusicRequestProvider } from '@/domains/music/useMusicRequest'
import { CURRENT_HOST } from '@/shared/config'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { refreshDesktopMusicHostStatus } from '@/shared/rpc/desktopBridge'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { copyToClipboard, useMessage } from '@/shared/utils'
import { formatListForCopy } from '@/shared/utils/queue'

defineProps<{
  roomInfo?: AppStartData
  code?: string | undefined
  isOpenLive?: boolean
}>()

const message = useMessage()
const accountInfo = useAccount()
const danmakuClient = useDanmakuClient()
const musicRequestStore = useMusicRequestProvider()
const obsNotification = useOBSNotification()
let stopFeedbackTracking: (() => void) | null = null

function startFeedbackTracking() {
  if (!stopFeedbackTracking) {
    stopFeedbackTracking = obsNotification.trackHistory(['music-request'], () => accountInfo.value?.id)
  }
}

function stopTrackingFeedback() {
  stopFeedbackTracking?.()
  stopFeedbackTracking = null
}

const activeMainTab = ref<'queue' | 'songlist' | 'history' | 'preview' | 'settings'>('queue')
const obsPreviewMode = ref<'music-request' | 'music-request-lyric'>('music-request')
const isTogglingEnabled = ref(false)
const isRefreshingDesktopHost = ref(false)

const isClientHost = computed(() => musicRequestStore.hostContext === 'client')
const isActivelyListening = computed(
  () => musicRequestStore.settings.enabled && musicRequestStore.canListenDanmaku && musicRequestStore.isDanmakuListening,
)
const isEnabledButStandby = computed(() => musicRequestStore.settings.enabled && !isActivelyListening.value)

const acceptingButtonClass = computed(() => {
  if (isActivelyListening.value) {
    return 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500'
  }
  if (isEnabledButStandby.value) {
    return 'border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400'
  }
  return 'border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500/15 dark:text-rose-400'
})

const acceptingButtonLabel = computed(() => {
  if (isActivelyListening.value) return '接单监听中'
  if (isEnabledButStandby.value) {
    if (isClientHost.value && !musicRequestStore.clientHostEnabled) return '已开启接单（本机未启用）'
    if (musicRequestStore.delegatedToClient) return '已开启接单（客户端接管中）'
    return '已开启接单（待连接）'
  }
  return '已暂停接单'
})

function toggleClientHostEnabled() {
  const next = !musicRequestStore.clientHostEnabled
  musicRequestStore.setClientHostEnabled(next)
  message.success(next ? '已在本客户端启用点歌机' : '已停用本客户端点歌机并停止播放')
}

async function handleRefreshDesktopHost() {
  if (isRefreshingDesktopHost.value) return
  isRefreshingDesktopHost.value = true
  try {
    await refreshDesktopMusicHostStatus(true)
  } finally {
    isRefreshingDesktopHost.value = false
  }
}

const obsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/music-request',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
  }),
)

const lyricObsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/music-request-lyric',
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

const headerLinks = computed<LiveConsoleHeaderLink[]>(() => [
  {
    label: '点歌队列 OBS 源',
    value: obsUrl.value,
    description: '将此链接作为 OBS 浏览器源添加，建议分辨率 400x600；支持展示当前播放与待播列表',
  },
  {
    label: '同步歌词 OBS 源',
    value: lyricObsUrl.value,
    description: '展示点歌机当前播放曲目的实时双语/罗马音滚动歌词，自动同步播放进度',
  },
])

const tabs = computed<LiveConsoleTabItem[]>(() => [
  {
    value: 'queue',
    label: '待播点歌',
    icon: ListMusic,
    badge: musicRequestStore.waitingMusics.length,
  },
  {
    value: 'songlist',
    label: '闲置曲库',
    icon: Disc3,
    badge: musicRequestStore.originMusics.length || undefined,
  },
  { value: 'history', label: '点歌历史', icon: History },
  { value: 'preview', label: 'OBS 预览', icon: Monitor },
  { value: 'settings', label: '规则与屏蔽', icon: Settings2, keepMounted: true },
])

async function toggleAcceptingRequests() {
  if (isTogglingEnabled.value) return
  isTogglingEnabled.value = true
  const wasClientHostEnabled = musicRequestStore.clientHostEnabled
  try {
    const nextEnabled = !musicRequestStore.settings.enabled
    const ok = await musicRequestStore.saveSettings({ enabled: nextEnabled }, { silent: true })
    if (ok) {
      if (nextEnabled && isClientHost.value && !wasClientHostEnabled && !musicRequestStore.clientHostEnabled) {
        musicRequestStore.setClientHostEnabled(true)
        message.success('已启用本客户端点歌机并开启弹幕点歌接单')
      } else {
        message.success(nextEnabled ? '已开启观众弹幕点歌接单' : '已暂停观众弹幕点歌（不影响当前播放）')
      }
    }
  } finally {
    isTogglingEnabled.value = false
  }
}

function copyWaitingList() {
  const text = formatListForCopy(musicRequestStore.waitingMusics, (item) => `${item.music.name} - ${item.from?.name}`)
  if (!text) {
    message.warning('当前待播点歌清单为空')
    return
  }
  void copyToClipboard(text, '待播点歌清单已复制到剪贴板')
}

function copySongList() {
  const text = formatListForCopy(musicRequestStore.originMusics, (m) => `${m.name} - ${m.author.join('/')}`)
  if (!text) {
    message.warning('当前曲库为空')
    return
  }
  void copyToClipboard(text, '曲库清单已复制到剪贴板')
}

let isViewActive = false

function syncListenerOnEnter() {
  if (musicRequestStore.hostContext === 'manage') {
    void refreshDesktopMusicHostStatus(false).then(() => {
      if (isViewActive && musicRequestStore.hostContext === 'manage' && musicRequestStore.canListenDanmaku) {
        musicRequestStore.startDanmakuListener()
      }
    })
  } else if (musicRequestStore.canListenDanmaku) {
    musicRequestStore.startDanmakuListener()
  }
}

onMounted(() => {
  isViewActive = true
  startFeedbackTracking()
  void danmakuClient.initOpenlive()
  syncListenerOnEnter()
  void musicRequestStore.loadLibrary()
})

onActivated(() => {
  isViewActive = true
  startFeedbackTracking()
  syncListenerOnEnter()
  void musicRequestStore.loadLibrary()
})

onDeactivated(() => {
  isViewActive = false
  stopTrackingFeedback()
})

onUnmounted(() => {
  isViewActive = false
  stopTrackingFeedback()
})
</script>

<template>
  <LiveConsolePageShell
    v-model="activeMainTab"
    title="点歌机系统"
    subtitle="自动播放背景音乐并接收弹幕点歌插播，支持多候选搜歌、实时滚动歌词、粉丝牌与大航海规则、以及 OBS 实时排队展示"
    :links="headerLinks"
    :tabs="tabs"
  >
    <template #header-action>
      <div class="flex items-center gap-2 flex-wrap">
        <Button
          v-if="isClientHost"
          variant="outline"
          class="gap-1.5"
          :class="
            musicRequestStore.clientHostEnabled
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400'
              : 'text-muted-foreground'
          "
          @click="toggleClientHostEnabled"
        >
          <span
            class="size-2 rounded-full shrink-0"
            :class="musicRequestStore.clientHostEnabled ? 'bg-emerald-500' : 'bg-muted-foreground/50'"
          />
          <span>{{ musicRequestStore.clientHostEnabled ? '客户端已启用' : '客户端未启用' }}</span>
        </Button>

        <Button
          variant="outline"
          class="gap-1.5"
          :class="acceptingButtonClass"
          :loading="isTogglingEnabled"
          @click="toggleAcceptingRequests"
        >
          <span
            v-if="isActivelyListening"
            key="listening-dot"
            class="relative flex size-2 shrink-0"
          >
            <span class="absolute inset-0 inline-flex rounded-full bg-white/80 animate-ping"></span>
            <span class="relative inline-flex size-2 rounded-full bg-white"></span>
          </span>
          <span
            v-else
            key="idle-dot"
            class="size-2 rounded-full shrink-0"
            :class="isEnabledButStandby ? 'bg-amber-500' : 'bg-rose-500'"
          ></span>
          <Power class="size-3.5" />
          <span>{{ acceptingButtonLabel }}</span>
        </Button>

        <Button
          variant="outline"
          @click="copyWaitingList"
        >
          <Copy class="size-3.5 mr-1" />
          复制待播单
        </Button>

        <Button
          variant="outline"
          @click="copySongList"
        >
          <Disc3 class="size-3.5 mr-1" />
          复制曲库
        </Button>
      </div>
    </template>

    <template #notice>
      <Alert
        v-if="isClientHost && !musicRequestStore.clientHostEnabled"
        variant="warning"
        size="sm"
      >
        <Monitor class="size-4" />
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex-1 min-w-0">
            <AlertTitle class="text-xs font-semibold">本客户端点歌机未启用</AlertTitle>
            <AlertDescription class="text-xs">
              为避免开播后后台意外出声，桌面客户端默认不监听弹幕点歌或自动播放。启用后将由本客户端接管点歌播放，网页后台会自动避让。
            </AlertDescription>
          </div>
          <Button
            size="xs"
            variant="default"
            class="shrink-0 self-start sm:self-center"
            @click="toggleClientHostEnabled"
          >
            在本客户端启用
          </Button>
        </div>
      </Alert>

      <Alert
        v-else-if="musicRequestStore.delegatedToClient"
        variant="info"
        size="sm"
      >
        <Monitor class="size-4" />
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex-1 min-w-0">
            <AlertTitle class="text-xs font-semibold">桌面客户端已接管点歌机</AlertTitle>
            <AlertDescription class="text-xs">
              当前已检测到本机桌面客户端启用了点歌机{{
                musicRequestStore.desktopClientMusicStatus?.isPlaying &&
                musicRequestStore.desktopClientMusicStatus.currentTitle
                  ? `（正在播放：${musicRequestStore.desktopClientMusicStatus.currentTitle}）`
                  : ''
              }}，网页端已自动暂停监听与播放以避免重复播放，规则与曲库仍可正常编辑。
            </AlertDescription>
          </div>
          <Button
            size="xs"
            variant="outline"
            class="shrink-0 gap-1 self-start sm:self-center"
            :disabled="isRefreshingDesktopHost"
            @click="handleRefreshDesktopHost"
          >
            <RefreshCw
              class="size-3"
              :class="{ 'animate-spin': isRefreshingDesktopHost }"
            />
            <span>刷新状态</span>
          </Button>
        </div>
      </Alert>
    </template>

    <template #queue>
      <MusicWaitingPanel />
    </template>

    <template #songlist>
      <MusicLibraryPanel />
    </template>

    <template #history>
      <MusicHistoryPanel />
    </template>

    <template #preview>
      <ObsWidgetStudio
        :key="obsPreviewMode"
        :module-id="obsPreviewMode"
        :obs-path="obsPreviewMode === 'music-request-lyric' ? 'obs/music-request-lyric' : 'obs/music-request'"
        :user-id="accountInfo?.id"
        :title="obsPreviewMode === 'music-request-lyric' ? '同步歌词 OBS 外观配置' : '点歌机 OBS 外观配置'"
        :frame-options="obsPreviewMode === 'music-request-lyric' ? lyricFrameOptions : undefined"
        :default-frame="obsPreviewMode === 'music-request-lyric' ? 'subtitle' : undefined"
        :hide-list-layout-controls="obsPreviewMode === 'music-request-lyric'"
        :recommended-size="
          obsPreviewMode === 'music-request-lyric'
            ? '推荐 OBS 来源尺寸：宽 460px ~ 560px，高 180px ~ 240px'
            : '推荐 OBS 来源尺寸：宽 380px ~ 420px，高 520px ~ 640px'
        "
      >
        <template #toolbar>
          <div class="flex items-center gap-2 flex-wrap">
            <ToggleGroup
              v-model="obsPreviewMode"
              type="single"
              size="xs"
            >
              <ToggleGroupItem value="music-request">点歌队列</ToggleGroupItem>
              <ToggleGroupItem value="music-request-lyric">同步歌词</ToggleGroupItem>
            </ToggleGroup>

            <Button
              as-child
              size="xs"
              variant="outline"
              class="gap-1"
            >
              <RouterLink :to="{ name: 'obs-store-now-playing-manage' }">
                <ExternalLink class="size-3" />
                正在播放与歌词条挂件
              </RouterLink>
            </Button>
          </div>
        </template>

        <template
          v-if="obsPreviewMode === 'music-request-lyric'"
          #content="{ config }"
        >
          <ObsLyricContentEditor v-model="config.content" />
        </template>

        <template #default="{ config, demoMode, previewFeedback }">
          <MusicRequestLyricOBS
            v-if="obsPreviewMode === 'music-request-lyric'"
            :id="accountInfo?.id"
            :preview-config="config"
            :demo-mode="demoMode"
          />
          <MusicRequestOBS
            v-else
            :id="accountInfo?.id"
            :preview-config="config"
            :preview-feedback="previewFeedback"
            :demo-mode="demoMode"
          />
        </template>
      </ObsWidgetStudio>
    </template>

    <template #settings>
      <MusicRulesPanel />
    </template>
  </LiveConsolePageShell>
</template>
