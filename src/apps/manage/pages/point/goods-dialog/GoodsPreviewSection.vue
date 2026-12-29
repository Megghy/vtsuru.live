<script setup lang="ts">
import {
  ArrowDown,
  ArrowUp,
  Film,
  Headphones,
  Link2,
  Pause,
  Play,
  Scissors,
  Trash2,
  Tv,
  Upload,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref } from 'vue'

import { GoodsPreviewKind, type ResponseGoodsPreviewModel } from '@/api/generated/model'
import { getApiPointPreviewResolveBilibili } from '@/api/generated/point/point'
import BiliVideoPreviewDialog from '@/shared/components/BiliVideoPreviewDialog.vue'
import {
  detectMediaKindFromFile,
  formatClockTime,
  inspectMediaFile,
  MediaClipDialog,
  parseBiliPreviewInput,
  PREVIEW_ALL_ACCEPT,
  PREVIEW_MAX_BYTES,
  usePreviewAudioHub,
  type MediaClipResult,
} from '@/shared/media-preview'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { getUserErrorMessage, toast } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    maxCount?: number
    compact?: boolean
    ownerKey?: string
  }>(),
  {
    maxCount: 5,
    compact: false,
    ownerKey: 'goods',
  },
)

const previews = defineModel<ResponseGoodsPreviewModel[]>({ required: true })

const audioHub = usePreviewAudioHub()
const directInputRef = ref<HTMLInputElement>()
const clipInputRef = ref<HTMLInputElement>()

const uploading = ref(false)
const resolvingBili = ref(false)
const showBiliInput = ref(false)
const biliInputText = ref('')

const clipDialogOpen = ref(false)
const clipSourceFile = ref<File | null>(null)

const videoPreviewOpen = ref(false)
const videoPreviewTarget = ref<ResponseGoodsPreviewModel | null>(null)

const biliPreviewOpen = ref(false)
const biliPreviewTarget = ref<ResponseGoodsPreviewModel | null>(null)

const remainingSlots = computed(() => Math.max(0, props.maxCount - previews.value.length))
const canAddMore = computed(() => remainingSlots.value > 0)

function previewPlaybackId(index: number, item: ResponseGoodsPreviewModel): string {
  return `manage-preview:${props.ownerKey}:${index}:${item.file?.id ?? item.bvid ?? 'x'}`
}

function isAudioPlaying(index: number, item: ResponseGoodsPreviewModel): boolean {
  return audioHub.activeId.value === previewPlaybackId(index, item) && audioHub.isPlaying.value
}

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '').slice(0, 60)
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function uploadMediaPreview(file: File, knownDurationSec?: number) {
  const mediaKind = detectMediaKindFromFile(file)
  if (!mediaKind) {
    toast.error('仅支持常见音频或视频格式')
    return
  }

  let durationSec = knownDurationSec
  if (!durationSec) {
    try {
      const info = await inspectMediaFile(file)
      if (info.duration > 0) durationSec = Math.round(info.duration)
    } catch {
      // 允许无时长继续上传
    }
  }

  const uploaded = await uploadFiles(file, FileStore.Goods)
  const saved = uploaded[0]
  if (!saved) {
    throw new Error('上传结果为空')
  }

  previews.value = [
    ...previews.value,
    {
      kind: mediaKind === 'video' ? GoodsPreviewKind.Video : GoodsPreviewKind.Audio,
      title: stripExtension(file.name),
      file: saved,
      contentType: file.type || undefined,
      durationSec: durationSec ?? null,
    },
  ]
}

async function handleDirectFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  input.value = ''
  if (!files.length) return

  const first = files[0]
  if (files.length === 1 && first.size > PREVIEW_MAX_BYTES) {
    if (!detectMediaKindFromFile(first)) {
      toast.error('仅支持常见音频或视频格式')
      return
    }
    toast.info('文件超过 20MB，已为你打开裁剪窗口截取试听/试看片段')
    clipSourceFile.value = first
    clipDialogOpen.value = true
    return
  }

  const allowed = files.slice(0, remainingSlots.value)
  if (files.length > allowed.length) {
    toast.warning(`最多还能添加 ${remainingSlots.value} 个预览，已自动截取前 ${allowed.length} 个`)
  }

  uploading.value = true
  let successCount = 0
  try {
    for (const file of allowed) {
      if (file.size > PREVIEW_MAX_BYTES) {
        toast.error(`「${file.name}」超过 20MB 上限，请使用「选片裁剪」`)
        continue
      }
      await uploadMediaPreview(file)
      successCount++
    }
    if (successCount > 0) {
      toast.success(`已上传 ${successCount} 个预览媒体`)
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '预览媒体上传失败'))
  } finally {
    uploading.value = false
  }
}

function handleClipFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!detectMediaKindFromFile(file)) {
    toast.error('请选择音频或视频文件进行裁剪')
    return
  }
  clipSourceFile.value = file
  clipDialogOpen.value = true
}

async function handleClipConfirm(result: MediaClipResult) {
  if (!canAddMore.value) {
    toast.error(`最多只能添加 ${props.maxCount} 个预览`)
    return
  }
  uploading.value = true
  try {
    await uploadMediaPreview(result.file, result.durationSec)
    toast.success('片段裁剪并上传成功')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '上传裁剪片段失败'))
  } finally {
    uploading.value = false
  }
}

async function handleAddBilibili() {
  const raw = biliInputText.value.trim()
  if (!raw || !canAddMore.value) return

  resolvingBili.value = true
  try {
    const res = await getApiPointPreviewResolveBilibili({ input: raw })
    if (res.code === 200 && res.data?.bvid) {
      const data = res.data
      previews.value = [
        ...previews.value,
        {
          kind: GoodsPreviewKind.Bilibili,
          title: data.title || data.bvid,
          bvid: data.bvid,
          page: data.page || 1,
          startTime: data.startTime ?? null,
          durationSec: data.durationSec ?? null,
        },
      ]
      biliInputText.value = ''
      showBiliInput.value = false
      toast.success(`已添加 B站试看 ${data.bvid}`)
      return
    }

    const fallback = parseBiliPreviewInput(raw)
    if (fallback) {
      previews.value = [
        ...previews.value,
        {
          kind: GoodsPreviewKind.Bilibili,
          title: fallback.bvid,
          bvid: fallback.bvid,
          page: fallback.page,
          startTime: fallback.startTime,
          durationSec: null,
        },
      ]
      biliInputText.value = ''
      showBiliInput.value = false
      toast.success(`已添加 B站试看 ${fallback.bvid}`)
      return
    }

    toast.error(getUserErrorMessage(res.message, '未能解析B站视频链接或 BV 号'))
  } catch {
    const fallback = parseBiliPreviewInput(raw)
    if (fallback) {
      previews.value = [
        ...previews.value,
        {
          kind: GoodsPreviewKind.Bilibili,
          title: fallback.bvid,
          bvid: fallback.bvid,
          page: fallback.page,
          startTime: fallback.startTime,
          durationSec: null,
        },
      ]
      biliInputText.value = ''
      showBiliInput.value = false
      toast.success(`已添加 B站试看 ${fallback.bvid}`)
    } else {
      toast.error('解析 B站视频链接失败，请检查链接或直接输入 BV 号')
    }
  } finally {
    resolvingBili.value = false
  }
}

function handlePlayPreview(index: number, item: ResponseGoodsPreviewModel) {
  if (item.kind === GoodsPreviewKind.Audio) {
    if (!item.file?.path) return
    void audioHub.toggle(previewPlaybackId(index, item), item.file.path)
    return
  }
  audioHub.pause()
  if (item.kind === GoodsPreviewKind.Video) {
    videoPreviewTarget.value = item
    videoPreviewOpen.value = true
    return
  }
  if (item.kind === GoodsPreviewKind.Bilibili && item.bvid) {
    biliPreviewTarget.value = item
    biliPreviewOpen.value = true
  }
}

function movePreview(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= previews.value.length) return
  const next = [...previews.value]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  previews.value = next
}

function removePreview(index: number) {
  const item = previews.value[index]
  if (item) {
    audioHub.stop(previewPlaybackId(index, item))
  }
  previews.value = previews.value.filter((_, idx) => idx !== index)
}

function updateTitle(index: number, title: string) {
  previews.value = previews.value.map((item, idx) => (idx === index ? { ...item, title } : item))
}

onBeforeUnmount(() => {
  if (audioHub.activeId.value?.startsWith(`manage-preview:${props.ownerKey}:`)) {
    audioHub.stop()
  }
})
</script>

<template>
  <div class="space-y-2.5">
    <input
      ref="directInputRef"
      type="file"
      :accept="PREVIEW_ALL_ACCEPT"
      multiple
      class="hidden"
      @change="handleDirectFileChange"
    />
    <input
      ref="clipInputRef"
      type="file"
      :accept="PREVIEW_ALL_ACCEPT"
      class="hidden"
      @change="handleClipFileChange"
    />

    <!-- 操作条 -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          :disabled="!canAddMore || uploading"
          :loading="uploading"
          @click="clipInputRef?.click()"
        >
          <Scissors class="size-3.5 mr-1" />
          选片裁剪
        </Button>
        <Button
          type="button"
          variant="outline"
          :disabled="!canAddMore || uploading"
          @click="directInputRef?.click()"
        >
          <Upload class="size-3.5 mr-1" />
          直接上传 (≤20MB)
        </Button>
        <Button
          type="button"
          :variant="showBiliInput ? 'secondary' : 'outline'"
          :disabled="!canAddMore"
          @click="showBiliInput = !showBiliInput"
        >
          <Link2 class="size-3.5 mr-1" />
          B站视频
        </Button>
      </div>
      <span class="text-[11px] text-muted-foreground tabular-nums">
        {{ previews.length }} / {{ maxCount }}
      </span>
    </div>

    <!-- B站链接添加框 -->
    <div
      v-if="showBiliInput && canAddMore"
      class="flex items-center gap-2 p-2.5 rounded-lg border border-border/80 bg-muted/25"
    >
      <Input
        v-model="biliInputText"
        placeholder="粘贴 B站视频链接、b23.tv 短链或 BV 号（支持 ?p=分P&t=空降秒数）"
        class="flex-1"
        @keydown.enter.prevent="handleAddBilibili"
      />
      <Button
        type="button"
        :disabled="!biliInputText.trim() || resolvingBili"
        :loading="resolvingBili"
        @click="handleAddBilibili"
      >
        添加
      </Button>
    </div>

    <!-- 预览列表 -->
    <div
      v-if="previews.length"
      class="space-y-1.5"
    >
      <div
        v-for="(item, idx) in previews"
        :key="`${item.kind}-${item.file?.id ?? item.bvid}-${idx}`"
        class="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20"
        :class="compact ? 'p-1.5' : 'p-2'"
      >
        <Button
          type="button"
          variant="secondary"
          size="icon-xs"
          :aria-label="item.kind === GoodsPreviewKind.Audio ? '试听音频' : '预览视频'"
          class="shrink-0"
          @click="handlePlayPreview(idx, item)"
        >
          <Pause
            v-if="isAudioPlaying(idx, item)"
            class="size-3.5 text-primary"
          />
          <Play
            v-else
            class="size-3.5"
          />
        </Button>

        <Badge
          variant="outline"
          size="xs"
          class="shrink-0 gap-1"
        >
          <Headphones
            v-if="item.kind === GoodsPreviewKind.Audio"
            class="size-2.5 text-primary"
          />
          <Film
            v-else-if="item.kind === GoodsPreviewKind.Video"
            class="size-2.5 text-primary"
          />
          <Tv
            v-else
            class="size-2.5 text-sky-500"
          />
          <span>
            {{
              item.kind === GoodsPreviewKind.Audio
                ? '音频'
                : item.kind === GoodsPreviewKind.Video
                  ? '视频'
                  : 'B站'
            }}
          </span>
        </Badge>

        <Input
          :model-value="item.title ?? ''"
          placeholder="展示标题（可选，如：耳语试听）"
          :maxlength="100"
          class="flex-1 min-w-0"
          @update:model-value="updateTitle(idx, String($event))"
        />

        <div class="hidden sm:flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono tabular-nums shrink-0">
          <span v-if="item.durationSec">{{ formatClockTime(item.durationSec) }}</span>
          <span v-if="item.file?.size">{{ formatFileSize(item.file.size) }}</span>
          <span v-if="item.kind === GoodsPreviewKind.Bilibili && item.bvid">
            {{ item.bvid }}<template v-if="item.page && item.page > 1"> P{{ item.page }}</template
            ><template v-if="item.startTime"> @{{ formatClockTime(item.startTime) }}</template>
          </span>
        </div>

        <div class="flex items-center gap-0.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="上移预览"
            :disabled="idx === 0"
            @click="movePreview(idx, -1)"
          >
            <ArrowUp class="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="下移预览"
            :disabled="idx === previews.length - 1"
            @click="movePreview(idx, 1)"
          >
            <ArrowDown class="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="移除预览"
            class="text-destructive"
            @click="removePreview(idx)"
          >
            <Trash2 class="size-3.5" />
          </Button>
        </div>
      </div>
    </div>

    <p
      v-else-if="!compact"
      class="text-[11px] text-muted-foreground m-0"
    >
      可上传公开试听音频、试看视频，或直接关联 B站视频；若正片较大，点击「选片裁剪」可在本地框选高潮片段并自动淡入淡出压缩上传。
    </p>

    <!-- 现代波形/胶片裁剪弹窗 -->
    <MediaClipDialog
      v-model:open="clipDialogOpen"
      :file="clipSourceFile"
      @confirm="handleClipConfirm"
    />

    <!-- 站内视频预览弹窗 -->
    <Dialog v-model:open="videoPreviewOpen">
      <DialogContent class="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle class="text-sm truncate">
            {{ videoPreviewTarget?.title || '视频试看' }}
          </DialogTitle>
        </DialogHeader>
        <video
          v-if="videoPreviewOpen && videoPreviewTarget?.file?.path"
          :src="videoPreviewTarget.file.path"
          controls
          autoplay
          playsinline
          controlsList="nodownload"
          class="w-full max-h-[65vh] rounded-lg bg-black"
        />
      </DialogContent>
    </Dialog>

    <!-- B站视频预览弹窗 -->
    <BiliVideoPreviewDialog
      v-model:open="biliPreviewOpen"
      :bvid="biliPreviewTarget?.bvid ?? ''"
      :title="biliPreviewTarget?.title ?? undefined"
      :page="biliPreviewTarget?.page ?? 1"
      :start-time="biliPreviewTarget?.startTime ?? null"
    />
  </div>
</template>
