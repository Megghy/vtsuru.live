<script setup lang="ts">
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  Copy,
  ListPlus,
  Pin,
  Play,
  RotateCcw,
  Search,
} from 'lucide-vue-next'
import type { VNodeChild } from 'vue'
import { computed, onUnmounted, ref } from 'vue'

import type { SongRequestInfo } from '@/api/client-types'
import { postApiLiveRequestAdd } from '@/api/generated/live-request/live-request'
import type { ResponseSongModel } from '@/api/generated/model'
import { SongPlatform, SongRequestStatus } from '@/api/generated/model'
import SongBatchModal, { type BatchUpdateMode } from '@/domains/song-list/SongBatchModal.vue'
import SongEditModal from '@/domains/song-list/SongEditModal.vue'
import SongPlayer from '@/domains/song-list/SongPlayer.vue'
import {
  type SongListOptionFilter,
  type SongListSortBy,
  type SongListStatusFilter,
  useSongList,
} from '@/domains/song-list/useSongList'
import { addSongsToSongList } from '@/domains/song-list/useSongListAddSongs'
import { usePersistedStorage } from '@/shared/storage/persist'
import { formatUserError, getUserErrorMessage } from '@/shared/utils/userError'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button, buttonVariants } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { copyToClipboard, showUndoToast, toast } from '@/shared/utils'
import { getPlayableAudioUrl, getSongExternalLink } from '@/shared/utils/songMedia'

import { shouldOpenRowOnClick } from './song-list-table/rowClickGuard'
import SongListDesktopTable from './song-list-table/SongListDesktopTable.vue'
import SongRowMoreMenu from './song-list-table/SongRowMoreMenu.vue'

const props = defineProps<{
  songs: ResponseSongModel[]
  canEdit?: boolean
  isSelf: boolean
  extraButton?: (song: ResponseSongModel) => VNodeChild[]
  liveRequestActive?: SongRequestInfo[]
}>()

const emit = defineEmits<{
  'update:songs': [songs: ResponseSongModel[]]
}>()

const state = useSongList(props, (next) => emit('update:songs', next))
const {
  songsInternal,
  playingSong,
  isLrcLoading,
  searchKeyword,
  selectedLanguageFilter,
  selectedTagFilter,
  selectedAuthorFilter,
  selectedOptionFilter,
  selectedStatusFilter,
  sortBy,
  sortOrder,
  selectedKeys,
  currentPage,
  pageSize,
  stats,
  hasActiveFilter,
  canDragReorder,
  filteredSongs,
  languageOptions,
  tagOptions,
  authorOptions,
  updateSong,
  updateSongs,
  deleteSong,
  deleteBatch,
  batchUpdate,
  batchUpdatePin,
  batchUpdateDisabled,
  selectAllFiltered,
  clearSelection,
  resetFilters,
  moveSongToPosition,
  applyPageReorder,
  nextPage,
  prevPage,
} = state

const addingQueueKey = ref<string | null>(null)
async function quickAddToLiveQueue(song: ResponseSongModel) {
  if (addingQueueKey.value === song.key) return
  addingQueueKey.value = song.key
  try {
    const res = await postApiLiveRequestAdd({ name: song.name })
    if (res.code === 200) {
      toast.success(`已将《${song.name}》加入今晚待唱队列`)
    } else {
      toast.error(getUserErrorMessage(res.message, '加入待唱队列失败'))
    }
  } catch (err) {
    toast.error(formatUserError('加入待唱队列失败', err))
  } finally {
    addingQueueKey.value = null
  }
}

const singingKeySet = computed(() => {
  const set = new Set<string>()
  props.liveRequestActive?.forEach((item) => {
    if (item.status === SongRequestStatus.Singing && item.song?.key) set.add(item.song.key)
  })
  return set
})
const queuedKeySet = computed(() => {
  const set = new Set<string>()
  props.liveRequestActive?.forEach((item) => {
    if (item.status !== SongRequestStatus.Singing && item.song?.key) set.add(item.song.key)
  })
  return set
})

const showListenButton = usePersistedStorage('SongList.ShowListenButton', true)
const showLinkButton = usePersistedStorage('SongList.ShowLinkButton', true)

const editModalRef = ref<InstanceType<typeof SongEditModal>>()
const batchModalRef = ref<InstanceType<typeof SongBatchModal>>()
const pendingDeleteSong = ref<ResponseSongModel | null>(null)
const isDeletingSong = ref(false)
const copiedSongKey = ref<string | null>(null)
let copiedResetTimer: ReturnType<typeof setTimeout> | null = null

onUnmounted(() => {
  if (copiedResetTimer) clearTimeout(copiedResetTimer)
})

async function copySongName(song: ResponseSongModel) {
  const ok = await copyToClipboard(song.name, `已复制《${song.name}》`)
  if (!ok) return
  copiedSongKey.value = song.key
  if (copiedResetTimer) clearTimeout(copiedResetTimer)
  copiedResetTimer = setTimeout(() => {
    if (copiedSongKey.value === song.key) copiedSongKey.value = null
    copiedResetTimer = null
  }, 1500)
}

defineExpose({ nextPage, prevPage, currentPage })

const hasAudio = computed(() => songsInternal.value.some((s) => Boolean(getPlayableAudioUrl(s))))
const hasLinks = computed(() => songsInternal.value.some((s) => Boolean(getSongExternalLink(s))))

const pagedSongs = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredSongs.value.slice(start, start + pageSize.value)
})

const draggablePagedSongs = computed({
  get: () => pagedSongs.value,
  set: (reordered: ResponseSongModel[]) => {
    void applyPageReorder(reordered.map((s) => s.key))
  },
})

const allCurrentPageSelected = computed(() => {
  if (!pagedSongs.value.length) return false
  return pagedSongs.value.every((s) => selectedKeys.value.includes(s.key))
})

function toggleSelectAll(checked: boolean) {
  if (checked) {
    const keysToAdd = pagedSongs.value.map((s) => s.key).filter((k) => !selectedKeys.value.includes(k))
    selectedKeys.value = [...selectedKeys.value, ...keysToAdd]
  } else {
    const pageKeys = new Set(pagedSongs.value.map((s) => s.key))
    selectedKeys.value = selectedKeys.value.filter((k) => !pageKeys.has(k))
  }
}

function toggleSelectRow(key: string, checked: boolean) {
  if (checked) {
    if (!selectedKeys.value.includes(key)) selectedKeys.value = [...selectedKeys.value, key]
  } else {
    selectedKeys.value = selectedKeys.value.filter((k) => k !== key)
  }
}

function toggleStatusPill(target: SongListStatusFilter) {
  selectedOptionFilter.value = 'all'
  selectedStatusFilter.value = selectedStatusFilter.value === target ? 'all' : target
}

function toggleOptionPill() {
  selectedStatusFilter.value = 'all'
  selectedOptionFilter.value = selectedOptionFilter.value === 'any' ? 'all' : 'any'
}

function platformLabel(from: SongPlatform): string | undefined {
  switch (from) {
    case SongPlatform.Netease:
      return '网易云'
    case SongPlatform.FiveSing:
      return '5sing'
    case SongPlatform.Kugou:
      return '酷狗'
    default:
      return undefined
  }
}

function formatLastRequested(ts?: number | null): string {
  if (!ts) return '暂无点播记录'
  return `最近点播: ${new Date(ts).toLocaleString('zh-CN')}`
}

async function handleEditSave(song: ResponseSongModel) {
  const ok = await updateSong(song)
  if (ok) editModalRef.value?.close()
  else if (editModalRef.value) editModalRef.value.loading = false
}

async function handleDeleteSong(song: ResponseSongModel): Promise<boolean> {
  const backup = JSON.parse(JSON.stringify(song)) as ResponseSongModel
  const ok = await deleteSong(song)
  if (!ok) return false

  showUndoToast(`已删除《${backup.name}》`, async () => {
    const res = await addSongsToSongList([backup], backup.from)
    if (res.code !== 200 || !res.data?.length) {
      throw new Error(res.message || '恢复失败')
    }
    const restored = res.data as unknown as ResponseSongModel[]
    const next = [...songsInternal.value, ...restored]
    songsInternal.value = next
    emit('update:songs', next)
    toast.success(`已恢复《${backup.name}》`)
  })
  return true
}

async function confirmDeleteSong() {
  const target = pendingDeleteSong.value
  if (!target || isDeletingSong.value) return
  isDeletingSong.value = true
  try {
    const ok = await handleDeleteSong(target)
    if (ok) pendingDeleteSong.value = null
  } finally {
    isDeletingSong.value = false
  }
}

function handleMobileCardClick(event: MouseEvent, song: ResponseSongModel) {
  if (!props.isSelf) return
  if (!shouldOpenRowOnClick(event)) return
  editModalRef.value?.open(song)
}

async function handleBatchField(
  endpoint: string,
  field: 'author' | 'tags' | 'language',
  value: string[],
  mode: BatchUpdateMode,
  label: string,
) {
  if (mode === 'append') {
    const ids = new Set(selectedKeys.value)
    const updates = songsInternal.value
      .filter((s) => ids.has(s.key))
      .map((song) => ({ ...song, [field]: [...new Set([...((song[field] as string[]) || []), ...value])] }))
    await updateSongs(updates, label)
    return
  }
  if (mode === 'remove') {
    const ids = new Set(selectedKeys.value)
    const removeSet = new Set(value)
    const updates = songsInternal.value
      .filter((s) => ids.has(s.key))
      .map((song) => ({
        ...song,
        [field]: ((song[field] as string[]) || []).filter((item) => !removeSet.has(item)),
      }))
    await updateSongs(updates, label)
    return
  }
  await batchUpdate(endpoint, field, value, label)
}

async function handleBatchAuthor(value: string[], mode: BatchUpdateMode) {
  await handleBatchField('update-batch-author', 'author', value, mode, '作者')
}
async function handleBatchTag(value: string[], mode: BatchUpdateMode) {
  await handleBatchField('update-batch-tag', 'tags', value, mode, '标签')
}
async function handleBatchLanguage(value: string[], mode: BatchUpdateMode) {
  await handleBatchField('update-batch-language', 'language', value, mode, '语言')
}
async function handleBatchOption(value: ResponseSongModel['options'] | undefined) {
  await batchUpdate('update-batch-option', 'options', value ?? null, '点歌要求')
}
async function handleBatchDelete() {
  const ok = await deleteBatch()
  if (ok) batchModalRef.value?.close()
}
</script>

<template>
  <TooltipProvider>
    <div class="space-y-2.5">
      <!-- 曲库概览快捷筛选条 -->
      <div class="flex flex-wrap items-center gap-1.5 text-xs">
        <Button
          size="xs"
          :variant="selectedStatusFilter === 'all' && selectedOptionFilter === 'all' ? 'default' : 'outline'"
          class="tabular-nums"
          @click="((selectedStatusFilter = 'all'), (selectedOptionFilter = 'all'))"
        >
          全部 {{ stats.total }}
        </Button>
        <Button
          size="xs"
          :variant="selectedStatusFilter === 'pinned' ? 'default' : 'outline'"
          class="tabular-nums"
          @click="toggleStatusPill('pinned')"
        >
          置顶 {{ stats.pinned }}
        </Button>
        <Button
          size="xs"
          :variant="selectedStatusFilter === 'disabled' ? 'default' : 'outline'"
          class="tabular-nums"
          @click="toggleStatusPill('disabled')"
        >
          暂不接歌 {{ stats.disabled }}
        </Button>
        <Button
          size="xs"
          :variant="selectedOptionFilter === 'any' ? 'default' : 'outline'"
          class="tabular-nums"
          @click="toggleOptionPill"
        >
          有门槛 {{ stats.withOptions }}
        </Button>
        <Button
          size="xs"
          :variant="selectedStatusFilter === 'incomplete' ? 'default' : 'outline'"
          class="tabular-nums"
          @click="toggleStatusPill('incomplete')"
        >
          待完善 {{ stats.incomplete }}
        </Button>
      </div>

      <!-- 搜索与筛选工具栏 -->
      <Card>
        <CardContent class="p-3 flex flex-wrap items-center gap-2 text-xs">
          <div class="relative min-w-[180px] flex-1">
            <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              v-model="searchKeyword"
              placeholder="搜索曲名 / 译名 / 歌手 / 标签 / 备注"
              class="pl-8 w-full"
            />
          </div>

          <Select
            :model-value="selectedAuthorFilter || 'all'"
            @update:model-value="selectedAuthorFilter = $event === 'all' ? null : String($event)"
          >
            <SelectTrigger class="min-w-[120px] w-[140px]">
              <SelectValue placeholder="筛选歌手" />
            </SelectTrigger>
            <SelectContent class="max-h-56">
              <SelectItem value="all">全部歌手</SelectItem>
              <SelectItem
                v-for="a in authorOptions"
                :key="a.value"
                :value="a.value"
              >
                {{ a.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="selectedLanguageFilter[0] || 'all'"
            @update:model-value="selectedLanguageFilter = $event === 'all' ? [] : [String($event)]"
          >
            <SelectTrigger class="min-w-[104px] w-[116px]">
              <SelectValue placeholder="筛选语言" />
            </SelectTrigger>
            <SelectContent class="max-h-56">
              <SelectItem value="all">全部语言</SelectItem>
              <SelectItem
                v-for="l in languageOptions"
                :key="l.value"
                :value="l.value"
              >
                {{ l.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            v-if="tagOptions.length > 0"
            :model-value="selectedTagFilter[0] || 'all'"
            @update:model-value="selectedTagFilter = $event === 'all' ? [] : [String($event)]"
          >
            <SelectTrigger class="min-w-[104px] w-[124px]">
              <SelectValue placeholder="筛选标签" />
            </SelectTrigger>
            <SelectContent class="max-h-56">
              <SelectItem value="all">全部标签</SelectItem>
              <SelectItem
                v-for="t in tagOptions"
                :key="t.value"
                :value="t.value"
              >
                {{ t.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="selectedOptionFilter"
            @update:model-value="selectedOptionFilter = $event as SongListOptionFilter"
          >
            <SelectTrigger class="min-w-[104px] w-[120px]">
              <SelectValue placeholder="门槛条件" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部门槛</SelectItem>
              <SelectItem value="free">无限制</SelectItem>
              <SelectItem value="any">有门槛</SelectItem>
              <SelectItem value="guard">大航海</SelectItem>
              <SelectItem value="sc">SC 要求</SelectItem>
              <SelectItem value="medal">粉丝牌</SelectItem>
            </SelectContent>
          </Select>

          <div class="flex items-center gap-1">
            <Select
              :model-value="sortBy"
              @update:model-value="sortBy = $event as SongListSortBy"
            >
              <SelectTrigger class="min-w-[104px] w-[116px]">
                <SelectValue placeholder="排序" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认排序</SelectItem>
                <SelectItem value="name">按歌名</SelectItem>
                <SelectItem value="author">按歌手</SelectItem>
                <SelectItem value="popular">按被点次数</SelectItem>
                <SelectItem value="newest">按添加时间</SelectItem>
                <SelectItem value="updated">按更新时间</SelectItem>
              </SelectContent>
            </Select>
            <Button
              v-if="sortBy !== 'default'"
              variant="ghost"
              size="icon-sm"
              :title="sortOrder === 'asc' ? '升序' : '降序'"
              @click="sortOrder = sortOrder === 'asc' ? 'desc' : 'asc'"
            >
              <component
                :is="sortOrder === 'asc' ? ArrowUpNarrowWide : ArrowDownWideNarrow"
                class="size-3.5"
              />
            </Button>
          </div>

          <Button
            v-if="hasActiveFilter || sortBy !== 'default'"
            variant="ghost"
            size="xs"
            class="gap-1"
            @click="resetFilters"
          >
            <RotateCcw class="size-3" />
            重置
          </Button>

          <div class="flex items-center gap-3 ml-auto">
            <div
              v-if="hasAudio"
              class="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <Switch
                id="songlist-show-listen"
                v-model:checked="showListenButton"
              />
              <label
                for="songlist-show-listen"
                class="cursor-pointer select-none"
              >
                试听
              </label>
            </div>
            <div
              v-if="hasLinks && !isSelf"
              class="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <Switch
                id="songlist-show-link"
                v-model:checked="showLinkButton"
              />
              <label
                for="songlist-show-link"
                class="cursor-pointer select-none"
              >
                外链
              </label>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- 内联批量操作条 -->
      <div
        v-if="isSelf && selectedKeys.length > 0"
        class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium text-foreground tabular-nums">已选 {{ selectedKeys.length }} 首</span>
          <Button
            v-if="selectedKeys.length < filteredSongs.length"
            variant="outline"
            size="xs"
            @click="selectAllFiltered"
          >
            全选筛选结果 ({{ filteredSongs.length }})
          </Button>
          <Button
            variant="ghost"
            size="xs"
            @click="clearSelection"
          >
            取消选择
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            @click="batchUpdatePin(true)"
          >
            置顶
          </Button>
          <Button
            variant="outline"
            size="xs"
            @click="batchUpdatePin(false)"
          >
            取消置顶
          </Button>
          <Button
            variant="outline"
            size="xs"
            @click="batchUpdateDisabled(true)"
          >
            暂不接歌
          </Button>
          <Button
            variant="outline"
            size="xs"
            @click="batchUpdateDisabled(false)"
          >
            恢复可点
          </Button>
          <Button
            variant="secondary"
            size="xs"
            @click="batchModalRef?.open()"
          >
            批量编辑
          </Button>
          <Popconfirm
            :title="`确认删除选中的 ${selectedKeys.length} 首歌曲？`"
            positive-text="删除"
            negative-text="取消"
            @positive-click="handleBatchDelete"
          >
            <template #trigger>
              <Button
                variant="destructive"
                size="xs"
              >
                批量删除
              </Button>
            </template>
            删除后不可撤销，确认删除？
          </Popconfirm>
        </div>
      </div>

      <div class="flex-between text-xs text-muted-foreground">
        <span class="tabular-nums">显示 {{ filteredSongs.length }} / {{ songsInternal.length }} 首</span>
        <span v-if="isSelf && !canDragReorder">筛选或排序模式下已暂停拖拽排序</span>
      </div>

      <!-- 播放器区域 -->
      <SongPlayer
        v-if="playingSong"
        v-model:is-lrc-loading="isLrcLoading"
        :song="playingSong"
        @close="playingSong = undefined"
      />

      <!-- 移动端卡片视图（窄屏无横向滚动） -->
      <div class="md:hidden space-y-2">
        <div
          v-if="!pagedSongs.length"
          class="rounded-lg border border-border/80 bg-card py-10 text-center text-xs text-muted-foreground"
        >
          暂无符合条件的歌曲
        </div>
        <div
          v-for="row in pagedSongs"
          :key="`mobile-${row.key}`"
          class="group rounded-lg border border-border/80 bg-card p-3 space-y-2"
          :class="{
            'opacity-65': row.isDisabled,
            'cursor-pointer hover:bg-muted/30 transition-colors': isSelf,
          }"
          @click="handleMobileCardClick($event, row)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <div
                v-if="isSelf"
                class="inline-flex shrink-0"
                data-row-click-ignore
                @click.stop
              >
                <Checkbox
                  :checked="selectedKeys.includes(row.key)"
                  @update:checked="toggleSelectRow(row.key, $event)"
                />
              </div>
              <img
                v-if="row.cover"
                :src="row.cover"
                :alt="row.name"
                loading="lazy"
                referrerpolicy="no-referrer"
                class="size-9 rounded object-cover border border-border/60 shrink-0"
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1 flex-wrap">
                  <div class="inline-flex items-center gap-1 min-w-0 max-w-full">
                    <Pin
                      v-if="row.isPinned"
                      class="size-3 text-primary shrink-0"
                    />
                    <button
                      v-if="isSelf"
                      type="button"
                      class="text-left font-medium text-xs text-foreground truncate group-hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm cursor-pointer transition-colors"
                      @click.stop="editModalRef?.open(row)"
                    >
                      {{ row.name }}
                    </button>
                    <span
                      v-else
                      class="font-medium text-xs text-foreground truncate"
                    >
                      {{ row.name }}
                    </span>
                    <Button
                      size="none"
                      variant="ghost"
                      class="p-0.5 shrink-0 text-muted-foreground/70 hover:text-foreground"
                      data-row-click-ignore
                      aria-label="复制歌名"
                      @click.stop="copySongName(row)"
                    >
                      <Check
                        v-if="copiedSongKey === row.key"
                        class="size-3 text-emerald-600 dark:text-emerald-400"
                      />
                      <Copy
                        v-else
                        class="size-3"
                      />
                    </Button>
                  </div>
                  <Badge
                    v-if="row.proficiency"
                    variant="secondary"
                    size="xs"
                  >
                    {{ row.proficiency }}
                  </Badge>
                  <Badge
                    v-if="row.keyShift"
                    variant="outline"
                    size="xs"
                  >
                    {{ row.keyShift }}
                  </Badge>
                </div>
                <div class="text-[11px] text-muted-foreground truncate">
                  {{ row.author?.join(' / ') || '未知原唱' }}
                  {{ row.language?.length ? ` · ${row.language.join('/')}` : '' }}
                </div>
              </div>
            </div>
            <span
              v-if="(row.requestCount ?? 0) > 0"
              class="text-[11px] text-muted-foreground tabular-nums shrink-0"
            >
              {{ row.requestCount }} 次
            </span>
          </div>

          <div
            v-if="row.tags?.length || row.isDisabled"
            class="flex flex-wrap items-center gap-1"
          >
            <Badge
              v-if="row.isDisabled"
              variant="secondary"
              size="xs"
            >
              暂不接歌
            </Badge>
            <Badge
              v-for="t in row.tags"
              :key="t"
              variant="secondary"
              size="xs"
            >
              {{ t }}
            </Badge>
          </div>

          <div
            v-if="isSelf"
            class="flex items-center justify-end gap-1 pt-1 border-t border-border/50"
            data-row-click-ignore
            @click.stop
          >
            <Button
              v-if="showListenButton && getPlayableAudioUrl(row)"
              size="icon-xs"
              variant="ghost"
              class="text-primary"
              aria-label="试听"
              @click="playingSong = row"
            >
              <Play class="size-3.5" />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              :loading="addingQueueKey === row.key"
              aria-label="加入今晚待唱队列"
              @click="quickAddToLiveQueue(row)"
            >
              <ListPlus class="size-3.5" />
            </Button>
            <SongRowMoreMenu
              :song="row"
              :can-drag-reorder="canDragReorder"
              @edit="editModalRef?.open(row)"
              @toggle-pin="batchUpdatePin(!row.isPinned, [row.key])"
              @toggle-disabled="batchUpdateDisabled(!row.isDisabled, [row.key])"
              @move-top="moveSongToPosition(row.key, 0)"
              @delete="pendingDeleteSong = row"
            />
          </div>
        </div>
      </div>

      <SongListDesktopTable
        v-model:draggable-songs="draggablePagedSongs"
        :is-self="isSelf"
        :can-edit="canEdit"
        :has-audio="hasAudio"
        :has-links="hasLinks"
        :show-listen-button="showListenButton"
        :show-link-button="showLinkButton"
        :extra-button="extraButton"
        :all-current-page-selected="allCurrentPageSelected"
        :can-drag-reorder="canDragReorder"
        :selected-keys="selectedKeys"
        :paged-songs="pagedSongs"
        :singing-key-set="singingKeySet"
        :queued-key-set="queuedKeySet"
        :adding-queue-key="addingQueueKey"
        v-model:playing-song="playingSong"
        :selected-language-filter="selectedLanguageFilter"
        :selected-tag-filter="selectedTagFilter"
        :selected-author-filter="selectedAuthorFilter"
        :is-lrc-loading="isLrcLoading"
        :toggle-select-all="toggleSelectAll"
        :toggle-select-row="toggleSelectRow"
        :move-song-to-position="moveSongToPosition"
        :batch-update-pin="batchUpdatePin"
        :batch-update-disabled="batchUpdateDisabled"
        :quick-add-to-live-queue="quickAddToLiveQueue"
        :filter-by-language="(value) => (selectedLanguageFilter = value)"
        :filter-by-tag="(value) => (selectedTagFilter = value)"
        :filter-by-author="(value) => (selectedAuthorFilter = value)"
        :open-edit="(song) => editModalRef?.open(song)"
        :request-delete-song="(song) => (pendingDeleteSong = song)"
        :copied-song-key="copiedSongKey"
        :copy-song-name="copySongName"
        :platform-label="platformLabel"
        :format-last-requested="formatLastRequested"
      />

      <div
        v-if="filteredSongs.length > 0"
        class="pt-1"
      >
        <Pagination
          v-model:page="currentPage"
          v-model:page-size="pageSize"
          :total="filteredSongs.length"
          :page-sizes="[15, 25, 50, 100]"
          show-size-picker
        />
      </div>

      <SongEditModal
        ref="editModalRef"
        :language-options="languageOptions"
        :tag-options="tagOptions"
        :author-options="authorOptions"
        @save="handleEditSave"
      />
      <SongBatchModal
        ref="batchModalRef"
        :selected-count="selectedKeys.length"
        :language-options="languageOptions"
        :tag-options="tagOptions"
        :author-options="authorOptions"
        @delete="handleBatchDelete"
        @update-author="handleBatchAuthor"
        @update-tag="handleBatchTag"
        @update-language="handleBatchLanguage"
        @update-option="handleBatchOption"
        @update-pin="batchUpdatePin($event)"
        @update-disabled="batchUpdateDisabled($event)"
      />

      <AlertDialog
        :open="Boolean(pendingDeleteSong)"
        @update:open="(val) => { if (!val && !isDeletingSong) pendingDeleteSong = null }"
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除歌曲？</AlertDialogTitle>
            <AlertDialogDescription>
              确认删除《{{ pendingDeleteSong?.name }}》？删除后可通过底部提示撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel :disabled="isDeletingSong">取消</AlertDialogCancel>
            <AlertDialogAction
              :class="buttonVariants({ variant: 'destructive' })"
              :disabled="isDeletingSong"
              @click.prevent="confirmDeleteSong"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  </TooltipProvider>
</template>
