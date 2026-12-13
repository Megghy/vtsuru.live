<script setup lang="ts">
import {
  ExternalLink,
  Film,
  Headphones,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { GoodsPreviewKind, type ResponseGoodsPreviewModel } from '@/api/generated/model'
import BiliVideoPreviewDialog from '@/shared/components/BiliVideoPreviewDialog.vue'
import { formatClockTime, usePreviewAudioHub } from '@/shared/media-preview'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { buildBiliPlayerUrl, buildBiliVideoUrl } from '@/shared/utils/videoCollect'

const props = defineProps<{
  previews: ResponseGoodsPreviewModel[]
  scopeKey: string
}>()

const audioHub = usePreviewAudioHub()
const activeIndex = ref(0)
const biliInlineActive = ref(false)
const biliDialogOpen = ref(false)
const videoEl = ref<HTMLVideoElement>()

const activeItem = computed(() => props.previews[activeIndex.value] ?? props.previews[0] ?? null)
const playbackId = computed(() => {
  const item = activeItem.value
  if (!item) return ''
  return `shop-preview:${props.scopeKey}:${activeIndex.value}:${item.file?.id ?? item.bvid ?? 'x'}`
})

const isCurrentAudio = computed(() => activeItem.value?.kind === GoodsPreviewKind.Audio)
const isThisAudioActive = computed(() => isCurrentAudio.value && audioHub.activeId.value === playbackId.value)
const isThisAudioPlaying = computed(() => isThisAudioActive.value && audioHub.isPlaying.value)
const isThisAudioLoading = computed(() => isThisAudioActive.value && audioHub.isLoading.value)

const audioDuration = computed(() => {
  if (isThisAudioActive.value && audioHub.duration.value > 0) return audioHub.duration.value
  return activeItem.value?.durationSec ?? 0
})

const audioCurrent = computed(() => (isThisAudioActive.value ? audioHub.currentTime.value : 0))
const audioProgressPct = computed(() =>
  audioDuration.value > 0 ? Math.min(100, (audioCurrent.value / audioDuration.value) * 100) : 0,
)

const biliEmbedUrl = computed(() => {
  const item = activeItem.value
  if (!item || item.kind !== GoodsPreviewKind.Bilibili || !item.bvid) return ''
  return buildBiliPlayerUrl(item.bvid, item.page ?? 1, item.startTime ?? undefined)
})

const videoStopperId = computed(() => `shop-video:${props.scopeKey}`)

const unregisterStopper = audioHub.registerStopper(videoStopperId.value, () => {
  if (videoEl.value && !videoEl.value.paused) {
    videoEl.value.pause()
  }
  biliInlineActive.value = false
})

function itemLabel(item: ResponseGoodsPreviewModel, idx: number): string {
  if (item.title?.trim()) return item.title.trim()
  if (item.kind === GoodsPreviewKind.Audio) return `音频试听 ${idx + 1}`
  if (item.kind === GoodsPreviewKind.Video) return `视频试看 ${idx + 1}`
  return item.bvid || `B 站试看 ${idx + 1}`
}

function selectPreview(idx: number) {
  if (idx === activeIndex.value) return
  if (isThisAudioActive.value) audioHub.pause()
  if (videoEl.value && !videoEl.value.paused) videoEl.value.pause()
  biliInlineActive.value = false
  activeIndex.value = idx
}

function toggleAudio() {
  const item = activeItem.value
  if (!item || item.kind !== GoodsPreviewKind.Audio || !item.file?.path) return
  void audioHub.toggle(playbackId.value, item.file.path)
}

function seekBarClick(event: MouseEvent) {
  const target = event.currentTarget as HTMLElement | null
  if (!target || !audioDuration.value) return
  const rect = target.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)))
  const nextTime = ratio * audioDuration.value
  if (!isThisAudioActive.value) {
    const item = activeItem.value
    if (item?.file?.path) {
      void audioHub.play(playbackId.value, item.file.path).then(() => {
        audioHub.seek(playbackId.value, nextTime)
      })
    }
    return
  }
  audioHub.seek(playbackId.value, nextTime)
}

function toggleMute() {
  audioHub.setVolume(audioHub.volume.value > 0 ? 0 : 0.85)
}

function onVideoPlay() {
  audioHub.claimPlayback(videoStopperId.value)
}

function startBiliInline() {
  audioHub.claimPlayback(videoStopperId.value)
  biliInlineActive.value = true
}

function openBiliDialog() {
  audioHub.claimPlayback(videoStopperId.value)
  biliInlineActive.value = false
  biliDialogOpen.value = true
}

function openBiliExternal() {
  const item = activeItem.value
  if (!item?.bvid) return
  window.open(buildBiliVideoUrl(item.bvid, item.page ?? 1, item.startTime ?? undefined), '_blank', 'noopener,noreferrer')
}

watch(
  () => props.previews,
  () => {
    if (activeIndex.value >= props.previews.length) {
      activeIndex.value = 0
    }
    biliInlineActive.value = false
  },
)

onBeforeUnmount(() => {
  unregisterStopper()
  if (audioHub.activeId.value?.startsWith(`shop-preview:${props.scopeKey}:`)) {
    audioHub.stop()
  }
})
</script>

<template>
  <div
    v-if="activeItem"
    class="rounded-lg border border-border/75 bg-muted/20 p-3 space-y-2.5"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <Headphones
          v-if="activeItem.kind === GoodsPreviewKind.Audio"
          class="size-3.5 text-primary"
        />
        <Film
          v-else-if="activeItem.kind === GoodsPreviewKind.Video"
          class="size-3.5 text-primary"
        />
        <Tv
          v-else
          class="size-3.5 text-sky-500"
        />
        <span>{{ activeItem.kind === GoodsPreviewKind.Audio ? '试听预览' : '试看预览' }}</span>
      </div>
      <span
        v-if="previews.length > 1"
        class="text-[11px] text-muted-foreground tabular-nums"
      >
        {{ activeIndex + 1 }} / {{ previews.length }}
      </span>
    </div>

    <!-- 多条预览切换条 -->
    <div
      v-if="previews.length > 1"
      class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
    >
      <button
        v-for="(item, idx) in previews"
        :key="`${item.kind}-${item.file?.id ?? item.bvid}-${idx}`"
        type="button"
        class="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] shrink-0 transition-colors cursor-pointer"
        :class="
          idx === activeIndex
            ? 'border-primary/60 bg-primary/10 text-primary font-medium'
            : 'border-border/70 bg-background/70 text-muted-foreground hover:text-foreground hover:bg-muted/50'
        "
        @click="selectPreview(idx)"
      >
        <Headphones
          v-if="item.kind === GoodsPreviewKind.Audio"
          class="size-3 shrink-0"
        />
        <Film
          v-else-if="item.kind === GoodsPreviewKind.Video"
          class="size-3 shrink-0"
        />
        <Tv
          v-else
          class="size-3 shrink-0"
        />
        <span class="max-w-36 truncate">{{ itemLabel(item, idx) }}</span>
        <span
          v-if="item.durationSec"
          class="font-mono text-[10px] opacity-75 tabular-nums"
        >
          {{ formatClockTime(item.durationSec) }}
        </span>
      </button>
    </div>

    <!-- 站内音频试听条 -->
    <div
      v-if="activeItem.kind === GoodsPreviewKind.Audio"
      class="flex items-center gap-2.5 rounded-md bg-background/85 border border-border/60 px-2.5 py-2"
    >
      <Button
        type="button"
        :variant="isThisAudioPlaying ? 'default' : 'secondary'"
        size="icon-sm"
        :aria-label="isThisAudioPlaying ? '暂停试听' : '播放试听'"
        class="shrink-0 rounded-full"
        @click="toggleAudio"
      >
        <Loader2
          v-if="isThisAudioLoading"
          class="size-3.5 animate-spin"
        />
        <Pause
          v-else-if="isThisAudioPlaying"
          class="size-3.5"
        />
        <Play
          v-else
          class="size-3.5 translate-x-px"
        />
      </Button>

      <div class="flex-1 min-w-0 space-y-1">
        <div class="flex-between gap-2 text-xs">
          <span class="truncate font-medium text-foreground">{{ itemLabel(activeItem, activeIndex) }}</span>
          <span class="font-mono text-[11px] text-muted-foreground tabular-nums shrink-0">
            {{ formatClockTime(audioCurrent) }} / {{ audioDuration > 0 ? formatClockTime(audioDuration) : '--:--' }}
          </span>
        </div>

        <div
          class="relative h-2 rounded-full bg-muted cursor-pointer overflow-hidden"
          @click="seekBarClick"
        >
          <div
            class="absolute inset-y-0 left-0 rounded-full bg-primary"
            :style="{ width: `${audioProgressPct}%` }"
          />
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        :aria-label="audioHub.volume.value > 0 ? '静音' : '取消静音'"
        class="shrink-0 text-muted-foreground"
        @click="toggleMute"
      >
        <VolumeX
          v-if="audioHub.volume.value <= 0"
          class="size-3.5"
        />
        <Volume2
          v-else
          class="size-3.5"
        />
      </Button>
    </div>

    <!-- 站内视频内联试看 -->
    <div
      v-else-if="activeItem.kind === GoodsPreviewKind.Video && activeItem.file?.path"
      class="space-y-1.5"
    >
      <video
        ref="videoEl"
        :key="activeItem.file.path"
        :src="activeItem.file.path"
        controls
        playsinline
        preload="metadata"
        controlsList="nodownload"
        class="w-full max-h-60 rounded-md bg-black border border-border/60"
        @play="onVideoPlay"
      />
      <div
        v-if="activeItem.title?.trim()"
        class="text-[11px] text-muted-foreground truncate"
      >
        {{ activeItem.title.trim() }}
      </div>
    </div>

    <!-- B 站视频试看 -->
    <div
      v-else-if="activeItem.kind === GoodsPreviewKind.Bilibili && activeItem.bvid"
      class="space-y-2"
    >
      <div
        v-if="biliInlineActive && biliEmbedUrl"
        class="space-y-1.5"
      >
        <div class="relative w-full aspect-video rounded-md overflow-hidden bg-black border border-border/60">
          <iframe
            :src="biliEmbedUrl"
            class="size-full border-0"
            allow="autoplay; fullscreen"
            allowfullscreen
            referrerpolicy="no-referrer"
          />
        </div>
        <div class="flex-between gap-2 text-[11px] text-muted-foreground">
          <span class="truncate">{{ itemLabel(activeItem, activeIndex) }}</span>
          <div class="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              @click="openBiliDialog"
            >
              <Maximize2 class="size-3 mr-1" />
              放大
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              @click="openBiliExternal"
            >
              <ExternalLink class="size-3 mr-1" />
              B 站打开
            </Button>
          </div>
        </div>
      </div>

      <div
        v-else
        class="flex items-center justify-between gap-2 rounded-md bg-background/85 border border-border/60 px-3 py-2"
      >
        <div class="min-w-0 space-y-0.5">
          <div class="text-xs font-medium text-foreground truncate">
            {{ itemLabel(activeItem, activeIndex) }}
          </div>
          <div class="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
            <span>{{ activeItem.bvid }}</span>
            <Badge
              v-if="activeItem.page && activeItem.page > 1"
              variant="secondary"
              size="xs"
            >
              P{{ activeItem.page }}
            </Badge>
            <span v-if="activeItem.startTime">空降 {{ formatClockTime(activeItem.startTime) }}</span>
            <span v-if="activeItem.durationSec">{{ formatClockTime(activeItem.durationSec) }}</span>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="secondary"
            @click="startBiliInline"
          >
            <Play class="size-3.5 mr-1" />
            试看
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="在 B 站打开视频"
            @click="openBiliExternal"
          >
            <ExternalLink class="size-3.5" />
          </Button>
        </div>
      </div>
    </div>

    <BiliVideoPreviewDialog
      v-model:open="biliDialogOpen"
      :bvid="activeItem.bvid ?? ''"
      :title="activeItem.title ?? undefined"
      :page="activeItem.page ?? 1"
      :start-time="activeItem.startTime ?? null"
    />
  </div>
</template>
