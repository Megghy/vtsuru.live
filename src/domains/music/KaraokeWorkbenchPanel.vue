<script setup lang="ts">
import { useStorage } from '@vueuse/core'
import {
  AudioLines,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  ListMusic,
  Loader2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Speaker,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import { getApiSongListGet } from '@/api/generated/song-list/song-list'
import type { BilibiliPageItem, ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import {
  ensureLocalMediaBridgeReady,
  getAuthorizedLocalMusicDirs,
  isScanningLocalAudio,
  pickAndAddLocalMusicDir,
  refreshLocalAudioIndex,
  removeLocalMusicDir,
} from '@/domains/music/localMediaBridge'
import { isDesktopBridgeAvailable, refreshDesktopBridgeAvailability } from '@/shared/rpc/desktopBridge'
import {
  formatKeyShiftSemitones,
  getSongPlatformLabel,
} from '@/domains/music/resolvePlayableAudio'
import {
  type InstrumentalCandidateItem,
  supportsAudioContextSinkId,
  useKaraokePlayer,
} from '@/domains/music/useKaraokePlayer'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Slider } from '@/shared/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { formatAudioTime } from '@/domains/music/musicRequestHelpers'

const props = withDefaults(
  defineProps<{
    compact?: boolean
  }>(),
  {
    compact: false,
  },
)

const account = useAccount()
const karaoke = useKaraokePlayer()
const isDesktop = isDesktopBridgeAvailable
const localDirs = getAuthorizedLocalMusicDirs()

const searchInput = ref('')
const practiceSearchInput = ref('')
const isSeeking = ref(false)
const seekPreviewSec = ref(0)
const expandedBvid = ref<string | null>(null)
const activeWorkbenchPane = ref<'candidates' | 'lyrics'>('candidates')
const showRomaji = useStorage('vtsuru:karaoke:show-romaji', false)
const showLibraryPicker = ref(false)
const librarySongs = ref<ResponseSongModel[]>([])
const librarySearch = ref('')
const isLoadingLibrary = ref(false)

const audioDevices = ref<Array<{ value: string; label: string }>>([{ value: 'default', label: '系统默认设备' }])
const isLoadingDevices = ref(false)

watch(
  () => karaoke.searchKeyword,
  (kw) => {
    if (kw && kw !== searchInput.value) {
      searchInput.value = kw
    }
  },
  { immediate: true },
)

const displayTimeSec = computed(() => (isSeeking.value ? seekPreviewSec.value : karaoke.currentTimeSec))

const progressValue = computed({
  get: () => [displayTimeSec.value],
  set: (val: number[]) => {
    if (!val?.length) return
    isSeeking.value = true
    seekPreviewSec.value = val[0]
  },
})

function commitSeek(val: number[]) {
  isSeeking.value = false
  if (val?.length) {
    karaoke.seekToSeconds(val[0])
  }
}

const volumePercent = computed(() => Math.round((karaoke.volume ?? 0.85) * 100))
const sliderVolume = computed({
  get: () => [volumePercent.value],
  set: (val: number[]) => {
    if (!val?.length) return
    karaoke.setVolume(val[0] / 100)
  },
})

const selectedDeviceId = computed({
  get: () => karaoke.deviceId || 'default',
  set: (val: string) => {
    void karaoke.applySinkId(val || 'default')
  },
})

const filteredLibrarySongs = computed(() => {
  const kw = librarySearch.value.trim().toLowerCase()
  if (!kw) return librarySongs.value.slice(0, 40)
  return librarySongs.value
    .filter(
      (s) =>
        s.name.toLowerCase().includes(kw) ||
        (s.translateName?.toLowerCase().includes(kw) ?? false) ||
        s.author.some((a) => a.toLowerCase().includes(kw)),
    )
    .slice(0, 40)
})

const hasRomajiLyrics = computed(() => karaoke.lyricLines.some((line) => Boolean(line.romaji)))

const displayLyricWindow = computed(() => {
  const lines = karaoke.lyricLines
  if (lines.length === 0) return []
  const currentIdx = Math.max(0, karaoke.activeLyricIndex)
  return lines.map((line, index) => ({
    ...line,
    index,
    isCurrent: index === currentIdx,
    isPast: index < currentIdx,
  }))
})

const lyricListRef = ref<HTMLElement | null>(null)

function centerActiveLyricLine(idx: number) {
  if (idx < 0 || !lyricListRef.value) return
  const targetEl = lyricListRef.value.querySelector<HTMLElement>(`[data-lyric-idx="${idx}"]`)
  if (targetEl) {
    targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

watch([() => karaoke.activeLyricIndex, activeWorkbenchPane], ([idx, pane]) => {
  if (pane !== 'lyrics' || idx < 0) return
  void nextTick(() => {
    centerActiveLyricLine(idx)
  })
})

watch(
  () => `${karaoke.targetSong?.requestId ?? ''}:${karaoke.targetSong?.songKey ?? ''}:${karaoke.targetSong?.songName ?? ''}`,
  () => {
    activeWorkbenchPane.value = karaoke.isPlaying ? 'lyrics' : 'candidates'
  },
)

const workbenchPaneModel = computed({
  get: () => activeWorkbenchPane.value,
  set: (val: string) => {
    if (val === 'candidates' || val === 'lyrics') {
      activeWorkbenchPane.value = val
    }
  },
})

function formatDurationMs(ms?: number | null): string {
  if (!ms || ms <= 0) return '--:--'
  return formatAudioTime(ms / 1000)
}

async function loadAudioDevices() {
  if (!supportsAudioContextSinkId || !navigator.mediaDevices?.enumerateDevices) return
  isLoadingDevices.value = true
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId)
    audioDevices.value = [
      { value: 'default', label: '系统默认设备' },
      ...outputs.map((d, idx) => ({
        value: d.deviceId,
        label: d.label || `输出设备 ${idx + 1}`,
      })),
    ]
  } catch {
    // 无权限时保持默认设备
  } finally {
    isLoadingDevices.value = false
  }
}

async function loadMySongList() {
  if (librarySongs.value.length > 0 || isLoadingLibrary.value) return
  const uid = account.value?.id
  if (!uid) return
  isLoadingLibrary.value = true
  try {
    const res = await getApiSongListGet({ id: String(uid) })
    if (res.code === 200 && res.data) {
      librarySongs.value = res.data
    }
  } finally {
    isLoadingLibrary.value = false
  }
}

function handleToggleLibraryPicker(open: boolean) {
  showLibraryPicker.value = open
  if (open) {
    void loadMySongList()
  }
}

function selectLibrarySongForPractice(song: ResponseSongModel) {
  showLibraryPicker.value = false
  void karaoke.loadTargetSong({
    songKey: song.key,
    songName: song.name,
    artist: song.author?.join(' / ') || null,
    cover: song.cover,
    song,
  })
}

function startFreePractice() {
  const name = practiceSearchInput.value.trim()
  if (!name) return
  practiceSearchInput.value = ''
  void karaoke.loadTargetSong({
    songName: name,
  })
}

function handleSearchInstrumental() {
  const kw = searchInput.value.trim()
  if (!kw) return
  activeWorkbenchPane.value = 'candidates'
  const targetName = karaoke.targetSong?.songName?.trim().toLowerCase()
  const matchedArtist = targetName && targetName === kw.toLowerCase() ? karaoke.targetSong?.artist : undefined
  void karaoke.searchInstrumentalCandidates(kw, matchedArtist)
}

function handlePlayCandidate(item: InstrumentalCandidateItem) {
  activeWorkbenchPane.value = 'lyrics'
  void karaoke.playCandidate(item)
}

function isSameCandidate(a: InstrumentalCandidateItem | null, b: InstrumentalCandidateItem): boolean {
  if (!a) return false
  return a.platform === b.platform && (a.sourceId ?? String(a.id)) === (b.sourceId ?? String(b.id)) && a.name === b.name
}

async function toggleBilibiliPages(candidate: InstrumentalCandidateItem) {
  const bvid = (candidate.sourceId || '').split(':')[0]
  if (!bvid) return
  if (expandedBvid.value === bvid) {
    expandedBvid.value = null
    return
  }
  expandedBvid.value = bvid
  await karaoke.loadBilibiliPages(bvid)
}

function playBilibiliPage(candidate: InstrumentalCandidateItem, page: BilibiliPageItem) {
  const bvid = (candidate.sourceId || '').split(':')[0]
  if (!bvid) return
  activeWorkbenchPane.value = 'lyrics'
  void karaoke.playCandidate({
    ...candidate,
    sourceId: `${bvid}:${page.cid}`,
    name: `${candidate.name} - P${page.page} ${page.part}`,
    durationMs: page.durationMs,
  })
}

onMounted(() => {
  if (supportsAudioContextSinkId) {
    void loadAudioDevices()
  }
  void refreshDesktopBridgeAvailability(false).then((ok) => {
    if (ok) {
      void ensureLocalMediaBridgeReady()
    }
  })
})
</script>

<template>
  <Card class="overflow-hidden">
    <CardHeader :class="props.compact ? 'p-2.5 pb-2' : 'p-3.5 pb-2'">
      <div class="flex-between gap-1.5">
        <div class="flex items-center gap-1.5 min-w-0">
          <AudioLines class="size-4 text-brand shrink-0" />
          <CardTitle class="text-xs font-semibold whitespace-nowrap truncate">伴奏演唱台</CardTitle>
          <Badge
            v-if="karaoke.targetSong && !props.compact"
            variant="secondary"
            size="xs"
            class="truncate max-w-44"
          >
            {{ karaoke.targetSong.songName }}
          </Badge>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <!-- 本地伴奏目录设置（桌面端） -->
          <Popover v-if="isDesktop">
            <PopoverTrigger as-child>
              <span class="inline-flex">
                <SimpleTooltip :content="`管理本机伴奏目录 (已索引 ${karaoke.localAudioCount} 首)`">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="管理本机伴奏目录"
                  >
                    <FolderOpen class="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </span>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              class="w-72 p-3 space-y-2.5"
            >
              <div class="flex-between">
                <span class="text-xs font-semibold">本机音乐 / 伴奏目录</span>
                <Badge
                  variant="secondary"
                  size="xs"
                  class="tabular-nums"
                >
                  {{ karaoke.localAudioCount }} 首
                </Badge>
              </div>
              <div
                v-if="localDirs.length > 0"
                class="space-y-1 max-h-36 overflow-y-auto scrollbar-thin"
              >
                <div
                  v-for="dir in localDirs"
                  :key="dir"
                  class="flex-between gap-1.5 rounded bg-inset px-2 py-1 text-[11px]"
                >
                  <span class="truncate text-foreground">{{ dir }}</span>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="移除目录"
                    @click="removeLocalMusicDir(dir)"
                  >
                    <Trash2 class="size-3 text-destructive" />
                  </Button>
                </div>
              </div>
              <p
                v-else
                class="text-[11px] text-muted-foreground"
              >
                添加本地目录后，搜索伴奏时将优先匹配本机音频文件直放。
              </p>
              <div class="flex items-center gap-1.5">
                <Button
                  size="xs"
                  class="flex-1 gap-1"
                  @click="pickAndAddLocalMusicDir()"
                >
                  <Plus class="size-3.5" />
                  添加目录
                </Button>
                <Button
                  size="icon-xs"
                  variant="outline"
                  :loading="isScanningLocalAudio"
                  aria-label="重新扫描"
                  @click="refreshLocalAudioIndex()"
                >
                  <RefreshCw class="size-3.5" />
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <!-- 从歌单挑歌练唱 -->
          <Popover
            :open="showLibraryPicker"
            @update:open="handleToggleLibraryPicker"
          >
            <PopoverTrigger as-child>
              <span class="inline-flex">
                <SimpleTooltip content="从常驻歌单选曲练唱">
                  <Button
                    size="xs"
                    variant="outline"
                    class="gap-1"
                  >
                    <ListMusic class="size-3.5" />
                    <span v-if="!props.compact">选曲练歌</span>
                  </Button>
                </SimpleTooltip>
              </span>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              class="w-72 p-2.5 space-y-2"
            >
              <Input
                v-model="librarySearch"
                placeholder="筛选歌单曲目..."
              />
              <div class="max-h-56 overflow-y-auto scrollbar-thin space-y-1">
                <div
                  v-if="isLoadingLibrary"
                  class="py-6 flex-center text-xs text-muted-foreground gap-1.5"
                >
                  <Loader2 class="size-3.5 animate-spin" />
                  正在加载歌单...
                </div>
                <template v-else-if="filteredLibrarySongs.length > 0">
                  <button
                    v-for="song in filteredLibrarySongs"
                    :key="song.key"
                    type="button"
                    class="w-full text-left rounded px-2 py-1.5 hover:bg-muted transition-colors flex-between gap-2 text-xs"
                    @click="selectLibrarySongForPractice(song)"
                  >
                    <div class="min-w-0">
                      <div class="font-medium truncate text-foreground">{{ song.name }}</div>
                      <div class="text-[11px] text-muted-foreground truncate">
                        {{ song.author?.join(' / ') || '未知歌手' }}
                      </div>
                    </div>
                    <Badge
                      v-if="song.keyShift"
                      variant="outline"
                      size="xs"
                      class="shrink-0"
                    >
                      {{ song.keyShift }}
                    </Badge>
                  </button>
                </template>
                <div
                  v-else
                  class="py-5 text-center text-xs text-muted-foreground"
                >
                  暂无匹配曲目
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <!-- 保存设置到歌单 -->
          <SimpleTooltip content="保存当前伴奏源、升降调与歌词偏移到常驻歌单">
            <Button
              size="xs"
              variant="secondary"
              class="gap-1"
              :disabled="!karaoke.targetSong"
              :loading="karaoke.isSavingToSongList"
              @click="karaoke.saveCurrentSettingsToSongList()"
            >
              <BookmarkCheck class="size-3.5" />
              <span>{{ props.compact ? '存歌单' : '保存到歌单' }}</span>
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    </CardHeader>

    <CardContent :class="props.compact ? 'p-2.5 pt-0 space-y-2.5' : 'p-3.5 pt-0 space-y-3'">
      <!-- 未选曲时的快速练歌输入 -->
      <div
        v-if="!karaoke.targetSong"
        class="rounded-md border border-dashed border-border bg-inset p-3 space-y-2"
      >
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          <Music2 class="size-4 shrink-0 text-primary" />
          <span>点击待唱曲目载入，或直接输入歌名开始练歌：</span>
        </div>
        <div class="flex items-center gap-1.5">
          <Input
            v-model="practiceSearchInput"
            placeholder="输入歌曲名搜索伴奏与歌词..."
            @keydown.enter="startFreePractice"
          />
          <Button
            variant="default"
            class="shrink-0 gap-1"
            :disabled="!practiceSearchInput.trim()"
            @click="startFreePractice"
          >
            <Search class="size-3.5" />
            起唱
          </Button>
        </div>
      </div>

      <!-- 播放控台与升降调区 -->
      <div
        v-else
        class="rounded-md border border-border bg-inset p-2.5 space-y-2.5"
      >
        <!-- 当前曲目与选中伴奏状态 -->
        <div class="flex-between gap-2 min-w-0">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-foreground truncate">
              {{ karaoke.targetSong.songName }}
              <span
                v-if="karaoke.targetSong.artist"
                class="font-normal text-muted-foreground"
              >
                · {{ karaoke.targetSong.artist }}
              </span>
            </div>
            <button
              type="button"
              class="block max-w-full text-left text-[11px] text-muted-foreground hover:text-foreground transition-colors truncate"
              @click="activeWorkbenchPane = activeWorkbenchPane === 'candidates' ? 'lyrics' : 'candidates'"
            >
              <template v-if="karaoke.selectedCandidate">
                {{ getSongPlatformLabel(karaoke.selectedCandidate.platform) }} · {{ karaoke.selectedCandidate.name }}
              </template>
              <template v-else>
                请从下方列表选择伴奏起播
              </template>
            </button>
          </div>
          <Badge
            variant="outline"
            size="xs"
            class="tabular-nums shrink-0"
          >
            {{ formatKeyShiftSemitones(karaoke.keyShiftSemitones) }}
          </Badge>
        </div>

        <Alert
          v-if="karaoke.errorMessage"
          variant="destructive"
          class="py-1.5 px-2.5 text-xs"
        >
          <AlertDescription>{{ karaoke.errorMessage }}</AlertDescription>
        </Alert>

        <!-- 进度条与时间 -->
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-mono tabular-nums text-muted-foreground w-9 text-right shrink-0">
            {{ formatAudioTime(displayTimeSec) }}
          </span>
          <Slider
            v-model="progressValue"
            :min="0"
            :max="Math.max(1, karaoke.durationSec)"
            :step="0.25"
            :disabled="karaoke.durationSec <= 0"
            class="flex-1"
            @value-commit="commitSeek"
          />
          <span class="text-[11px] font-mono tabular-nums text-muted-foreground w-9 shrink-0">
            {{ formatAudioTime(karaoke.durationSec) }}
          </span>
        </div>

        <!-- 主播控 + 升降调 + 音量 -->
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <div class="flex items-center gap-1 flex-wrap min-w-0">
            <SimpleTooltip :content="karaoke.isPlaying ? '暂停伴奏' : '播放伴奏'">
              <Button
                size="icon-xs"
                variant="default"
                :loading="karaoke.isResolvingStream"
                :aria-label="karaoke.isPlaying ? '暂停伴奏' : '播放伴奏'"
                @click="karaoke.togglePlay()"
              >
                <Pause
                  v-if="karaoke.isPlaying"
                  class="size-3.5"
                />
                <Play
                  v-else
                  class="size-3.5"
                />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="从头重唱">
              <Button
                size="icon-xs"
                variant="outline"
                aria-label="从头重唱"
                @click="karaoke.restartFromBeginning()"
              >
                <RotateCcw class="size-3.5" />
              </Button>
            </SimpleTooltip>

            <!-- 半音升降调控件 -->
            <div class="inline-flex items-center rounded-md border border-border bg-background shrink-0">
              <SimpleTooltip content="降 1 个半音">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  :disabled="!karaoke.pitchWorkletAvailable || karaoke.keyShiftSemitones <= -6"
                  aria-label="降半音"
                  @click="karaoke.setKeyShift(karaoke.keyShiftSemitones - 1)"
                >
                  <Minus class="size-3" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="点击恢复原调">
                <Button
                  size="xs"
                  variant="ghost"
                  class="px-1.5 tabular-nums font-medium"
                  :disabled="!karaoke.pitchWorkletAvailable"
                  @click="karaoke.setKeyShift(0)"
                >
                  {{ formatKeyShiftSemitones(karaoke.keyShiftSemitones) }}
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="升 1 个半音">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  :disabled="!karaoke.pitchWorkletAvailable || karaoke.keyShiftSemitones >= 6"
                  aria-label="升半音"
                  @click="karaoke.setKeyShift(karaoke.keyShiftSemitones + 1)"
                >
                  <Plus class="size-3" />
                </Button>
              </SimpleTooltip>
            </div>
          </div>

          <!-- 音量控制与声卡弹层 -->
          <div class="flex items-center gap-1 shrink-0">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="静音切换"
              @click="karaoke.setVolume(karaoke.volume > 0 ? 0 : 0.85)"
            >
              <VolumeX
                v-if="karaoke.volume <= 0"
                class="size-3.5 text-muted-foreground"
              />
              <Volume2
                v-else
                class="size-3.5 text-muted-foreground"
              />
            </Button>
            <div class="w-16 shrink-0">
              <Slider
                v-model="sliderVolume"
                :min="0"
                :max="100"
                :step="1"
              />
            </div>

            <!-- 独立声卡输出（收进 Popover，仅支持 AudioContext.setSinkId 环境显示） -->
            <Popover v-if="supportsAudioContextSinkId">
              <PopoverTrigger as-child>
                <span class="inline-flex">
                  <SimpleTooltip content="伴奏独立输出声卡">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="伴奏独立输出声卡"
                    >
                      <Speaker
                        class="size-3.5"
                        :class="selectedDeviceId !== 'default' ? 'text-brand' : 'text-muted-foreground'"
                      />
                    </Button>
                  </SimpleTooltip>
                </span>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                class="w-64 p-3 space-y-2"
              >
                <div class="flex-between">
                  <span class="text-xs font-semibold text-foreground">伴奏输出声卡</span>
                  <SimpleTooltip content="刷新声卡列表">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      :loading="isLoadingDevices"
                      aria-label="刷新声卡列表"
                      @click="loadAudioDevices"
                    >
                      <RefreshCw class="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                </div>
                <Select v-model="selectedDeviceId">
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="伴奏输出声卡 (默认)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="dev in audioDevices"
                      :key="dev.value"
                      :value="dev.value"
                    >
                      {{ dev.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p class="text-[11px] text-muted-foreground">可将伴奏路由至独立声卡或虚拟通道。</p>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>

      <!-- 伴奏选源 / 实时提词切换栏 -->
      <div
        v-if="karaoke.targetSong"
        class="flex-between gap-2 flex-wrap"
      >
        <ToggleGroup
          v-model="workbenchPaneModel"
          type="single"
          size="xs"
          class="grid grid-cols-2 flex-1 min-w-44"
        >
          <ToggleGroupItem
            value="candidates"
            class="gap-1"
          >
            <span>伴奏选源</span>
            <Badge
              v-if="karaoke.candidates.length > 0"
              variant="secondary"
              size="xs"
              class="tabular-nums"
            >
              {{ karaoke.candidates.length }}
            </Badge>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="lyrics"
            class="gap-1 truncate"
          >
            <span>实时提词</span>
            <span
              v-if="karaoke.lyricSource"
              class="text-[10px] opacity-75 truncate"
            >
              ({{ karaoke.lyricSource }})
            </span>
          </ToggleGroupItem>
        </ToggleGroup>

        <div
          v-if="activeWorkbenchPane === 'lyrics'"
          class="flex items-center gap-0.5 shrink-0 ml-auto"
        >
          <SimpleTooltip
            :content="
              hasRomajiLyrics
                ? showRomaji
                  ? '隐藏日语罗马音注音'
                  : '显示日语罗马音注音'
                : showRomaji
                  ? '已开启罗马音偏好（当前曲目无日语罗马音）'
                  : '开启日语罗马音注音（日语歌词自动显示）'
            "
          >
            <Button
              size="xs"
              :variant="showRomaji ? 'secondary' : 'ghost'"
              class="px-1.5 mr-1"
              :class="showRomaji && hasRomajiLyrics ? 'text-brand' : ''"
              @click="showRomaji = !showRomaji"
            >
              罗马音
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="歌词提前 0.5 秒">
            <Button
              size="xs"
              variant="ghost"
              class="px-1.5 tabular-nums"
              @click="karaoke.adjustLyricOffset(500)"
            >
              -0.5s
            </Button>
          </SimpleTooltip>
          <span class="text-[11px] font-mono tabular-nums text-muted-foreground px-1">
            {{ karaoke.lyricOffsetMs >= 0 ? '+' : '' }}{{ (karaoke.lyricOffsetMs / 1000).toFixed(1) }}s
          </span>
          <SimpleTooltip content="歌词延后 0.5 秒">
            <Button
              size="xs"
              variant="ghost"
              class="px-1.5 tabular-nums"
              @click="karaoke.adjustLyricOffset(-500)"
            >
              +0.5s
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <!-- 伴奏搜索与候选列表 -->
      <div
        v-if="
          activeWorkbenchPane === 'candidates' &&
          (karaoke.targetSong || karaoke.candidates.length > 0 || karaoke.isSearching)
        "
        class="space-y-1.5"
      >
        <div class="flex items-center gap-1.5">
          <Input
            v-model="searchInput"
            placeholder="搜索伴奏（歌名 / 歌手 / BVID）"
            class="min-w-0 flex-1"
            @keydown.enter="handleSearchInstrumental"
          />
          <Button
            variant="outline"
            class="shrink-0 gap-1"
            :loading="karaoke.isSearching"
            @click="handleSearchInstrumental"
          >
            <Search class="size-3.5" />
            <span>{{ props.compact ? '搜索' : '搜伴奏' }}</span>
          </Button>
        </div>

        <div
          v-if="karaoke.isSearching"
          class="py-4 flex-center gap-2 text-xs text-muted-foreground"
        >
          <Loader2 class="size-3.5 animate-spin" />
          正在并发检索酷狗、5sing、B站与本地伴奏...
        </div>

        <div
          v-else-if="karaoke.candidates.length > 0"
          :class="props.compact ? 'max-h-40' : 'max-h-52'"
          class="overflow-y-auto scrollbar-thin rounded-md border border-border divide-y divide-border"
        >
          <div
            v-for="item in karaoke.candidates"
            :key="`${item.platform}:${item.sourceId ?? item.id}:${item.name}`"
            class="p-2 transition-colors"
            :class="isSameCandidate(karaoke.selectedCandidate, item) ? 'bg-brand-soft/40' : 'hover:bg-muted/60'"
          >
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                class="flex-1 min-w-0 text-left flex items-center gap-2"
                @click="handlePlayCandidate(item)"
              >
                <Badge
                  :variant="item.isBound ? 'brand' : 'secondary'"
                  size="xs"
                  class="shrink-0"
                >
                  {{ getSongPlatformLabel(item.platform) }}
                </Badge>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-medium text-foreground truncate">{{ item.name }}</div>
                  <div class="text-[11px] text-muted-foreground truncate">
                    {{ item.author?.join(' / ') || '未知' }}
                    <span v-if="item.versionTag"> · {{ item.versionTag }}</span>
                  </div>
                </div>
              </button>

              <div class="flex items-center gap-1 shrink-0">
                <span class="text-[11px] font-mono tabular-nums text-muted-foreground">
                  {{ formatDurationMs(item.durationMs) }}
                </span>

                <Button
                  v-if="item.platform === SongPlatform.Bilibili && item.sourceId"
                  size="xs"
                  variant="ghost"
                  class="gap-0.5 px-1.5"
                  :loading="karaoke.loadingPagesBvid === item.sourceId.split(':')[0]"
                  @click="toggleBilibiliPages(item)"
                >
                  <span>分P</span>
                  <ChevronUp
                    v-if="expandedBvid === item.sourceId.split(':')[0]"
                    class="size-3"
                  />
                  <ChevronDown
                    v-else
                    class="size-3"
                  />
                </Button>

                <SimpleTooltip content="起播该伴奏">
                  <Button
                    size="icon-xs"
                    :variant="isSameCandidate(karaoke.selectedCandidate, item) ? 'default' : 'ghost'"
                    aria-label="起播该伴奏"
                    @click="handlePlayCandidate(item)"
                  >
                    <Check
                      v-if="isSameCandidate(karaoke.selectedCandidate, item) && karaoke.isPlaying"
                      class="size-3.5"
                    />
                    <Play
                      v-else
                      class="size-3.5"
                    />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>

            <!-- B站多 P 展开区 -->
            <div
              v-if="item.platform === SongPlatform.Bilibili && item.sourceId && expandedBvid === item.sourceId.split(':')[0]"
              class="mt-1.5 pl-2 border-l-2 border-border space-y-1"
            >
              <button
                v-for="page in karaoke.bilibiliPagesMap[item.sourceId.split(':')[0]] ?? []"
                :key="page.cid"
                type="button"
                class="w-full text-left rounded px-2 py-1 text-[11px] hover:bg-muted flex-between gap-2"
                @click="playBilibiliPage(item, page)"
              >
                <span class="truncate text-foreground">P{{ page.page }} {{ page.part }}</span>
                <span class="font-mono tabular-nums text-muted-foreground shrink-0">
                  {{ formatDurationMs(page.durationMs) }}
                </span>
              </button>
            </div>
          </div>
        </div>

        <Empty
          v-else-if="karaoke.targetSong"
          description="未找到伴奏候选，可换关键词重试"
          class="py-3"
        />
      </div>

      <!-- 实时提词器 -->
      <div
        v-if="karaoke.targetSong && activeWorkbenchPane === 'lyrics'"
        class="rounded-md border border-border bg-inset overflow-hidden"
      >
        <div
          ref="lyricListRef"
          :class="props.compact ? 'h-36' : 'h-48'"
          class="overflow-y-auto scrollbar-thin p-2.5 space-y-1.5 text-center"
        >
          <div
            v-if="karaoke.isLoadingLyrics"
            class="h-full flex-center text-xs text-muted-foreground gap-1.5"
          >
            <Loader2 class="size-3.5 animate-spin" />
            正在匹配歌词...
          </div>
          <template v-else-if="displayLyricWindow.length > 0">
            <button
              v-for="line in displayLyricWindow"
              :key="`${line.index}-${line.timeMs}`"
              :data-lyric-idx="line.index"
              type="button"
              class="w-full rounded px-2 py-1 transition-colors text-center block"
              :class="
                line.isCurrent
                  ? 'bg-brand-soft text-foreground font-semibold text-xs'
                  : line.isPast
                    ? 'text-muted-foreground/60 text-[11px] hover:bg-muted/50'
                    : 'text-muted-foreground text-[11px] hover:bg-muted/50'
              "
              @click="karaoke.seekToSeconds(Math.max(0, (line.timeMs - karaoke.lyricOffsetMs) / 1000))"
            >
              <div
                v-if="showRomaji && line.romaji"
                class="text-[10px] font-normal tracking-wide leading-tight mb-0.5 break-words"
                :class="line.isCurrent ? 'text-brand' : 'opacity-75'"
              >
                {{ line.romaji }}
              </div>
              <div>{{ line.text }}</div>
              <div
                v-if="line.translation"
                class="text-[10px] opacity-80 mt-0.5"
              >
                {{ line.translation }}
              </div>
            </button>
          </template>
          <div
            v-else
            class="h-full flex-center text-xs text-muted-foreground"
          >
            暂未匹配到同步歌词
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
