<script setup lang="ts">
import {
  AlertTriangle,
  Check,
  Loader2,
  Music,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  deleteFanExclusiveSong,
  type FanDetailResponse,
  resolveFanCandidateFact,
  upsertFanExclusiveSong,
} from '@/api/fanProfile'
import { useFanProfileAiJobs } from '@/shared/composables/useFanProfileAiJobs'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { getUserErrorMessage } from '@/shared/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    detail: FanDetailResponse
    wide?: boolean
  }>(),
  {
    wide: false,
  },
)

const emit = defineEmits<{
  refreshed: [detail: FanDetailResponse]
  changed: []
}>()

const SCENE_TAGS = ['常点', '代表曲', '学唱中', '进场']

const aiJobs = useFanProfileAiJobs()
const newSongName = ref('')
const newSongArtist = ref('')
const newSongScene = ref('常点')
const addingSong = ref(false)
const startingSummarize = ref(false)

const summarizeJob = computed(() => aiJobs.getJobByTarget('summarize', props.detail.canonicalOUId))
const summarizing = computed(
  () => startingSummarize.value || summarizeJob.value?.status === 'running',
)

watch(
  () => props.detail.canonicalOUId,
  (ouid) => {
    if (ouid) {
      void aiJobs.syncJobs('summarize', ouid)
    }
  },
  { immediate: true },
)

aiJobs.onJobFinished((job) => {
  if (
    job.kind === 'summarize' &&
    job.status === 'succeeded' &&
    job.summarizeResult &&
    job.targetKey.toLowerCase() === props.detail.canonicalOUId.toLowerCase()
  ) {
    emit('refreshed', job.summarizeResult)
  }
})

const frequentRequestedSongs = computed(() => {
  const counts = new Map<string, number>()
  for (const s of props.detail.recentSongRequests) {
    const name = s.songName?.trim()
    if (!name) continue
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const boundNames = new Set(props.detail.exclusiveSongs.map((s) => s.songName.toLowerCase()))
  return [...counts.entries()]
    .filter(([name]) => !boundNames.has(name.toLowerCase()))
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([songName, count]) => ({ songName, count }))
})

async function handleAddSong(songNameOverride?: string) {
  const name = (songNameOverride ?? newSongName.value).trim()
  if (!name || addingSong.value) return
  addingSong.value = true
  try {
    const res = await upsertFanExclusiveSong({
      oUId: props.detail.canonicalOUId,
      uId: props.detail.uId ?? undefined,
      latestKnownName: props.detail.latestKnownName || undefined,
      songName: name,
      artist: songNameOverride ? undefined : newSongArtist.value.trim() || undefined,
      sceneTag: newSongScene.value,
    })
    if (res.code === 200 && res.data) {
      const idx = props.detail.exclusiveSongs.findIndex((s) => s.id === res.data.id)
      if (idx >= 0) props.detail.exclusiveSongs[idx] = res.data
      else props.detail.exclusiveSongs.unshift(res.data)
      if (!songNameOverride) {
        newSongName.value = ''
        newSongArtist.value = ''
      }
      emit('changed')
      broadcastFanProfileSync('updated', props.detail.canonicalOUId)
      toast.success('已关联曲目')
    } else {
      toast.error(getUserErrorMessage(res.message, '关联失败'))
    }
  } finally {
    addingSong.value = false
  }
}

async function handleDeleteSong(songId: string) {
  const res = await deleteFanExclusiveSong({ oUId: props.detail.canonicalOUId, songId })
  if (res.code === 200 && res.data) {
    props.detail.exclusiveSongs = props.detail.exclusiveSongs.filter((s) => s.id !== songId)
    emit('changed')
    broadcastFanProfileSync('updated', props.detail.canonicalOUId)
    toast.success('已移除关联曲目')
  }
}

async function handleSummarize() {
  if (summarizing.value) return
  startingSummarize.value = true
  try {
    const res = await aiJobs.startSummarize({
      oUId: props.detail.canonicalOUId,
      uId: props.detail.uId ?? undefined,
      latestKnownName: props.detail.latestKnownName || undefined,
    })
    if (res.error) {
      toast.error(getUserErrorMessage(res.error, '生成 AI 画像失败'))
      return
    }
    if (res.job?.status === 'succeeded' && res.job.summarizeResult) {
      emit('refreshed', res.job.summarizeResult)
      broadcastFanProfileSync('updated', res.job.summarizeResult.canonicalOUId)
      toast.success('AI 粉丝画像已刷新')
    }
  } finally {
    startingSummarize.value = false
  }
}

async function handleResolveFact(factId: string, accept: boolean) {
  const res = await resolveFanCandidateFact({
    oUId: props.detail.canonicalOUId,
    factId,
    accept,
  })
  if (res.code === 200 && res.data) {
    emit('refreshed', res.data)
    broadcastFanProfileSync('updated', res.data.canonicalOUId)
    toast.success(accept ? '已采纳并写入档案' : '已忽略该条情报')
  } else {
    toast.error(getUserErrorMessage(res.message, '操作失败'))
  }
}

function formatDate(iso?: string | null) {
  if (!iso) return '-'
  return iso.replace('T', ' ').slice(0, 16)
}
</script>

<template>
  <div
    class="p-4"
    :class="wide ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5 items-start' : 'space-y-4'"
  >
    <div class="space-y-4 min-w-0">
    <!-- 专属关联曲目 -->
    <div class="rounded-lg border border-border bg-card p-3.5 space-y-3">
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <Music class="size-3.5 text-primary" />
        专属关联曲目（{{ detail.exclusiveSongs.length }}）
      </div>

      <div class="space-y-1.5">
        <Input
          v-model="newSongName"
          placeholder="歌曲名称（如：下一个天亮）"
          @keyup.enter.prevent="handleAddSong()"
        />
        <div class="flex items-center gap-1.5">
          <Input
            v-model="newSongArtist"
            class="flex-1 min-w-0"
            placeholder="歌手（选填）"
            @keyup.enter.prevent="handleAddSong()"
          />
          <Select v-model="newSongScene">
            <SelectTrigger class="w-24 shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="t in SCENE_TAGS"
                :key="t"
                :value="t"
              >
                {{ t }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            class="shrink-0"
            :disabled="addingSong || !newSongName.trim()"
            @click="handleAddSong()"
          >
            <Plus class="size-3.5 mr-1" />
            关联
          </Button>
        </div>
      </div>

      <!-- 从真实点歌记录一键关联 -->
      <div
        v-if="frequentRequestedSongs.length > 0"
        class="space-y-1"
      >
        <div class="text-[11px] text-muted-foreground">近期点过的歌（点击一键加入关联曲目）：</div>
        <div class="flex flex-wrap gap-1.5">
          <Button
            v-for="item in frequentRequestedSongs"
            :key="item.songName"
            size="xs"
            variant="outline"
            @click="handleAddSong(item.songName)"
          >
            <Plus class="size-3 mr-1 text-muted-foreground" />
            {{ item.songName }}
            <span
              v-if="item.count > 1"
              class="ml-1 text-[10px] text-muted-foreground tabular-nums"
            >
              ×{{ item.count }}
            </span>
          </Button>
        </div>
      </div>

      <div
        v-if="detail.exclusiveSongs.length > 0"
        class="space-y-1.5"
      >
        <div
          v-for="song in detail.exclusiveSongs"
          :key="song.id"
          class="rounded-md border border-border bg-background px-2.5 py-1.5 flex-between gap-2 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <Badge
              variant="secondary"
              class="text-[10px]"
            >
              {{ song.sceneTag }}
            </Badge>
            <span class="font-medium truncate">{{ song.songName }}</span>
            <span
              v-if="song.artist"
              class="text-[11px] text-muted-foreground truncate"
            >
              {{ song.artist }}
            </span>
          </div>
          <SimpleTooltip content="移除关联">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="移除关联曲目"
              class="text-muted-foreground hover:text-destructive shrink-0"
              @click="handleDeleteSong(song.id)"
            >
              <Trash2 class="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    </div>

    <!-- AI 粉丝画像 -->
    <div class="rounded-lg border border-border bg-card p-3.5 space-y-3">
      <div class="flex-between gap-2">
        <div class="text-xs font-semibold flex items-center gap-1.5">
          <Sparkles class="size-4 text-brand" />
          AI 粉丝画像归纳
        </div>
        <div class="flex items-center gap-2">
          <span
            v-if="detail.aiUpdatedAt"
            class="text-[11px] text-muted-foreground tabular-nums"
          >
            更新于 {{ formatDate(detail.aiUpdatedAt) }}
          </span>
          <Button
            size="xs"
            variant="secondary"
            :disabled="summarizing"
            @click="handleSummarize"
          >
            <Loader2
              v-if="summarizing"
              class="size-3 mr-1 animate-spin"
            />
            <Sparkles
              v-else
              class="size-3 mr-1 text-brand"
            />
            <span class="tabular-nums">
              {{ summarizing ? `生成中 ${aiJobs.formatElapsed(summarizeJob)}` : detail.aiSummary ? '刷新画像' : '生成画像' }}
            </span>
          </Button>
        </div>
      </div>

      <div
        v-if="summarizing"
        class="rounded-md border border-border bg-muted/40 p-2.5 space-y-1"
      >
        <div class="flex-between gap-2 text-xs">
          <div class="flex items-center gap-1.5 font-medium text-foreground min-w-0">
            <Loader2 class="size-3.5 animate-spin text-brand shrink-0" />
            <span class="truncate">{{ summarizeJob?.phaseMessage || '正在整理互动记录…' }}</span>
          </div>
          <span class="text-[11px] text-muted-foreground tabular-nums shrink-0">
            已用时 {{ aiJobs.formatElapsed(summarizeJob) }}
          </span>
        </div>
        <p class="text-[11px] text-muted-foreground leading-relaxed">
          AI 画像归纳通常需要 20 秒 – 2 分钟，切换粉丝或关闭抽屉后仍会在后台继续完成并自动保存。
        </p>
      </div>

      <div
        v-else-if="summarizeJob?.status === 'failed'"
        class="rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive"
      >
        {{ summarizeJob.error || 'AI 画像生成失败，请稍后重试' }}
      </div>

      <template v-if="detail.aiSummary">
        <p class="text-xs text-foreground leading-relaxed wrap-anywhere">{{ detail.aiSummary }}</p>
        <div
          v-if="detail.aiStyle"
          class="text-[11px] text-muted-foreground"
        >
          互动风格：<span class="text-foreground font-medium">{{ detail.aiStyle }}</span>
        </div>
        <div
          v-if="detail.aiPersonaTags.length > 0"
          class="flex flex-wrap gap-1.5"
        >
          <Badge
            v-for="t in detail.aiPersonaTags"
            :key="t"
            variant="secondary"
            class="text-[11px]"
          >
            {{ t }}
          </Badge>
        </div>
        <div
          v-if="detail.aiSharedMemes.length > 0"
          class="space-y-1 pt-1 border-t border-border"
        >
          <div class="text-[11px] font-medium text-muted-foreground">共同梗 / 常聊话题</div>
          <ul class="space-y-1 text-xs text-foreground list-disc pl-4">
            <li
              v-for="meme in detail.aiSharedMemes"
              :key="meme"
            >
              {{ meme }}
            </li>
          </ul>
        </div>
      </template>
      <Empty
        v-else
        description="尚未生成 AI 画像，可基于本直播间弹幕与自填名片自动归纳印象与共同话题"
      />
    </div>
    </div>

    <!-- 待确认候选情报 -->
    <div class="space-y-2.5 min-w-0">
      <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
        <AlertTriangle class="size-3.5 text-amber-500" />
        待确认 AI 候选情报（{{ detail.pendingFacts.length }}）
      </div>
      <p class="text-[11px] text-muted-foreground">
        AI 从弹幕/SC 中提取出的可核实线索（生日、读音、喜好、约定待办、雷区），点击「采纳」后正式入档。
      </p>

      <div
        v-if="detail.pendingFacts.length > 0"
        class="space-y-2"
      >
        <div
          v-for="fact in detail.pendingFacts"
          :key="fact.id"
          class="rounded-md border border-border bg-card p-3 space-y-1.5"
        >
          <div class="flex-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <Badge
                variant="outline"
                class="text-[11px] shrink-0"
              >
                {{ fact.label || fact.kind }}
              </Badge>
              <span class="text-xs font-medium text-foreground truncate">{{ fact.value }}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <Button
                size="xs"
                variant="secondary"
                @click="handleResolveFact(fact.id, true)"
              >
                <Check class="size-3 mr-1" />
                采纳
              </Button>
              <Button
                size="xs"
                variant="ghost"
                class="text-muted-foreground"
                @click="handleResolveFact(fact.id, false)"
              >
                忽略
              </Button>
            </div>
          </div>
          <p
            v-if="fact.evidence"
            class="text-[11px] text-muted-foreground bg-muted/50 rounded px-2 py-1 wrap-anywhere"
          >
            原话：「{{ fact.evidence }}」
          </p>
        </div>
      </div>
      <Empty
        v-else
        description="暂无待审核的新情报"
      />
    </div>
  </div>
</template>
