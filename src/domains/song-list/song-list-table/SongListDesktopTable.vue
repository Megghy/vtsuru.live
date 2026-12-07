<script setup lang="ts">
import {
  ArrowUpToLine,
  Ban,
  CheckCircle2,
  ExternalLink,
  GripVertical,
  ListPlus,
  Music2,
  Pencil,
  Pin,
  PinOff,
  Play,
  Trash2,
} from 'lucide-vue-next'
import type { VNodeChild } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'

import type { ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import SongOptionBadges from '@/domains/song-list/templates/components/SongOptionBadges.vue'
import { useSongList } from '@/domains/song-list/useSongList'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Table, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { getPlayableAudioUrl, getSongExternalLink } from '@/shared/utils/songMedia'

const {
  isSelf,
  canEdit,
  hasAudio,
  hasLinks,
  showListenButton,
  showLinkButton,
  extraButton,
  allCurrentPageSelected,
  canDragReorder,
  selectedKeys,
  pagedSongs,
  singingKeySet,
  queuedKeySet,
  addingQueueKey,
  selectedLanguageFilter,
  selectedTagFilter,
  selectedAuthorFilter,
  isLrcLoading,
  toggleSelectAll,
  toggleSelectRow,
  moveSongToPosition,
  batchUpdatePin,
  batchUpdateDisabled,
  quickAddToLiveQueue,
  filterByLanguage,
  filterByTag,
  filterByAuthor,
  openEdit,
  handleDeleteSong,
  platformLabel,
  formatLastRequested,
} = defineProps<{
  isSelf: boolean
  canEdit: boolean | undefined
  hasAudio: boolean
  hasLinks: boolean
  showListenButton: boolean
  showLinkButton: boolean
  extraButton: ((song: ResponseSongModel) => VNodeChild[]) | undefined
  allCurrentPageSelected: boolean
  canDragReorder: boolean
  selectedKeys: string[]
  pagedSongs: ResponseSongModel[]
  singingKeySet: Set<string>
  queuedKeySet: Set<string>
  addingQueueKey: string | null
  selectedLanguageFilter: string[]
  selectedTagFilter: string[]
  selectedAuthorFilter: string | null
  isLrcLoading?: string
  toggleSelectAll: (checked: boolean) => void
  toggleSelectRow: (key: string, checked: boolean) => void
  moveSongToPosition: ReturnType<typeof useSongList>['moveSongToPosition']
  batchUpdatePin: ReturnType<typeof useSongList>['batchUpdatePin']
  batchUpdateDisabled: ReturnType<typeof useSongList>['batchUpdateDisabled']
  quickAddToLiveQueue: (song: ResponseSongModel) => Promise<void>
  filterByLanguage: (value: string[]) => void
  filterByTag: (value: string[]) => void
  filterByAuthor: (value: string | null) => void
  openEdit: (song: ResponseSongModel) => void
  handleDeleteSong: (song: ResponseSongModel) => Promise<void>
  platformLabel: (from: SongPlatform) => string | undefined
  formatLastRequested: (ts?: number | null) => string
}>()
const playingSong = defineModel<ResponseSongModel>('playingSong')
const draggablePagedSongs = defineModel<ResponseSongModel[]>('draggableSongs', { required: true })
</script>

<template>
  <div class="hidden md:block border border-border/80 rounded-lg overflow-x-auto bg-card">
    <Table class="min-w-[820px]">
      <TableHeader>
        <TableRow class="hover:bg-transparent border-b border-border/80 bg-muted/40">
          <TableHead
            v-if="isSelf"
            class="w-14 px-2"
          >
            <div class="flex items-center gap-1.5">
              <Checkbox
                :checked="allCurrentPageSelected"
                @update:checked="toggleSelectAll"
              />
            </div>
          </TableHead>
          <TableHead class="min-w-[230px]">曲名</TableHead>
          <TableHead class="w-40">作者</TableHead>
          <TableHead class="w-24">语言</TableHead>
          <TableHead class="w-36">点歌要求</TableHead>
          <TableHead class="w-36">标签</TableHead>
          <TableHead class="w-20 text-right">热度</TableHead>
          <TableHead class="w-40 text-right pr-3">操作</TableHead>
        </TableRow>
      </TableHeader>

      <VueDraggable
        v-model="draggablePagedSongs"
        tag="tbody"
        handle=".song-drag-handle"
        draggable=".song-drag-row"
        :animation="150"
        :force-fallback="true"
        :fallback-on-body="true"
        :fallback-tolerance="4"
        ghost-class="opacity-40"
        fallback-class="opacity-95"
        :disabled="!canDragReorder"
        class="[&_tr:last-child]:border-0"
      >
        <TableRow
          v-for="row in draggablePagedSongs"
          :key="row.key"
          class="song-drag-row border-b border-border/60 hover:bg-muted/40 transition-colors even:bg-muted/[0.14]"
          :class="{ 'opacity-65': row.isDisabled }"
        >
          <TableCell
            v-if="isSelf"
            class="px-2"
          >
            <div class="flex items-center gap-1.5">
              <span
                class="song-drag-handle inline-flex-center w-5 h-7 -ml-1 rounded select-none touch-none transition-colors"
                :class="
                  canDragReorder
                    ? 'cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground hover:bg-muted'
                    : 'cursor-not-allowed text-muted-foreground/30'
                "
                :title="canDragReorder ? '按住拖拽调整云端排序' : '仅在无筛选且默认排序下支持拖拽调序'"
              >
                <GripVertical class="size-3.5 pointer-events-none" />
              </span>
              <Checkbox
                :checked="selectedKeys.includes(row.key)"
                @update:checked="toggleSelectRow(row.key, $event)"
              />
            </div>
          </TableCell>

          <!-- 曲名 -->
          <TableCell>
            <div class="flex items-center gap-2.5 min-w-0">
              <img
                v-if="row.cover"
                :src="row.cover"
                :alt="row.name"
                loading="lazy"
                referrerpolicy="no-referrer"
                class="size-8 rounded object-cover border border-border/60 shrink-0"
              />

              <div class="flex flex-col min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <Pin
                    v-if="row.isPinned"
                    class="size-3 text-primary shrink-0"
                    aria-label="置顶"
                  />
                  <span class="font-medium text-xs text-foreground truncate max-w-[220px]">
                    {{ row.name }}
                  </span>
                  <Badge
                    v-if="row.isDisabled"
                    variant="secondary"
                    size="xs"
                  >
                    暂不接歌
                  </Badge>
                  <Badge
                    v-if="singingKeySet.has(row.key)"
                    variant="warning"
                    size="xs"
                  >
                    演唱中
                  </Badge>
                  <Badge
                    v-else-if="queuedKeySet.has(row.key)"
                    variant="success"
                    size="xs"
                  >
                    排队中
                  </Badge>
                  <Badge
                    v-if="platformLabel(row.from)"
                    variant="outline"
                    size="xs"
                  >
                    {{ platformLabel(row.from) }}
                  </Badge>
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

                <div
                  v-if="row.translateName || row.description"
                  class="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0"
                >
                  <span
                    v-if="row.translateName"
                    class="truncate max-w-[140px]"
                    :title="row.translateName"
                  >
                    {{ row.translateName }}
                  </span>
                  <span
                    v-if="row.translateName && row.description"
                    class="opacity-50"
                  >
                    ·
                  </span>
                  <Tooltip v-if="row.description">
                    <TooltipTrigger as-child>
                      <span class="truncate max-w-[180px] cursor-help">
                        {{ row.description }}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent class="max-w-xs">{{ row.description }}</TooltipContent>
                  </Tooltip>
                </div>
              </div>
            </div>
          </TableCell>

          <!-- 作者 -->
          <TableCell>
            <div
              v-if="row.author?.length"
              class="flex items-center gap-1 flex-wrap"
            >
              <Button
                v-for="a in row.author"
                :key="a"
                variant="ghost"
                size="xs"
                class="px-1.5 py-0.5 rounded text-[11px] font-normal"
                :class="selectedAuthorFilter === a ? 'bg-primary/10 text-primary' : 'bg-muted/60'"
                @click="filterByAuthor(selectedAuthorFilter === a ? null : a)"
              >
                {{ a }}
              </Button>
            </div>
            <span
              v-else
              class="text-[11px] text-muted-foreground/35 select-none"
            >
              -
            </span>
          </TableCell>

          <!-- 语言 -->
          <TableCell>
            <div
              v-if="row.language?.length"
              class="flex items-center gap-1 flex-wrap"
            >
              <button
                v-for="l in row.language"
                :key="l"
                type="button"
                class="text-[11px] cursor-pointer transition-colors"
                :class="
                  selectedLanguageFilter.includes(l)
                    ? 'text-primary font-medium'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="filterByLanguage(selectedLanguageFilter[0] === l ? [] : [l])"
              >
                {{ l }}
              </button>
            </div>
            <span
              v-else
              class="text-[11px] text-muted-foreground/35 select-none"
            >
              -
            </span>
          </TableCell>

          <!-- 要求 -->
          <TableCell>
            <SongOptionBadges
              :options="row.options"
              variant="guard"
              size="tiny"
            />
            <span
              v-if="
                !row.options?.needJianzhang &&
                !row.options?.needTidu &&
                !row.options?.needZongdu &&
                !(row.options?.scMinPrice ?? 0) &&
                !(row.options?.fanMedalMinLevel ?? 0)
              "
              class="text-[11px] text-muted-foreground/35 select-none"
            >
              -
            </span>
          </TableCell>

          <!-- 标签 -->
          <TableCell>
            <div
              v-if="row.tags?.length"
              class="flex items-center gap-1 flex-wrap"
            >
              <button
                v-for="t in row.tags"
                :key="t"
                type="button"
                class="cursor-pointer"
                @click="filterByTag(selectedTagFilter[0] === t ? [] : [t])"
              >
                <Badge
                  :variant="selectedTagFilter.includes(t) ? 'default' : 'secondary'"
                  size="xs"
                >
                  {{ t }}
                </Badge>
              </button>
            </div>
            <span
              v-else
              class="text-[11px] text-muted-foreground/35 select-none"
            >
              -
            </span>
          </TableCell>

          <!-- 热度 -->
          <TableCell class="text-right tabular-nums text-[11px]">
            <Tooltip v-if="(row.requestCount ?? 0) > 0">
              <TooltipTrigger as-child>
                <span class="font-medium text-foreground cursor-default">{{ row.requestCount }} 次</span>
              </TooltipTrigger>
              <TooltipContent>
                <div>
                  累计被点 {{ row.requestCount }} 次{{
                    (row.finishCount ?? 0) > 0 ? ` · 唱完 ${row.finishCount} 次` : ''
                  }}
                </div>
                <div>{{ formatLastRequested(row.lastRequestedAt) }}</div>
              </TooltipContent>
            </Tooltip>
            <span
              v-else
              class="text-muted-foreground/35 select-none"
            >
              -
            </span>
          </TableCell>

          <!-- 操作 -->
          <TableCell class="text-right pr-3">
            <div class="flex items-center justify-end gap-0.5">
              <Tooltip v-if="showListenButton && getPlayableAudioUrl(row)">
                <TooltipTrigger as-child>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    class="text-primary hover:bg-primary/10"
                    :disabled="isLrcLoading === row.key"
                    aria-label="试听"
                    @click="playingSong = row"
                  >
                    <Play class="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>试听</TooltipContent>
              </Tooltip>

              <Tooltip v-if="showLinkButton && getSongExternalLink(row)">
                <TooltipTrigger as-child>
                  <a
                    :href="getSongExternalLink(row)!.url"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground"
                      :aria-label="getSongExternalLink(row)!.label"
                    >
                      <ExternalLink class="size-3.5" />
                    </Button>
                  </a>
                </TooltipTrigger>
                <TooltipContent>{{ getSongExternalLink(row)!.label }}</TooltipContent>
              </Tooltip>

              <Tooltip v-if="row.instrumentalUrl">
                <TooltipTrigger as-child>
                  <a
                    :href="row.instrumentalUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground"
                      aria-label="打开伴奏或乐谱"
                    >
                      <Music2 class="size-3.5" />
                    </Button>
                  </a>
                </TooltipTrigger>
                <TooltipContent>打开伴奏 / 乐谱</TooltipContent>
              </Tooltip>

              <template v-if="isSelf">
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground hover:text-primary"
                      :loading="addingQueueKey === row.key"
                      aria-label="加入今晚待唱队列"
                      @click="quickAddToLiveQueue(row)"
                    >
                      <ListPlus class="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>加入今晚待唱队列</TooltipContent>
                </Tooltip>

                <Tooltip v-if="canDragReorder">
                  <TooltipTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground"
                      aria-label="移至排序第 1 位"
                      @click="moveSongToPosition(row.key, 0)"
                    >
                      <ArrowUpToLine class="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>移至歌单最前（支持跨页调序）</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      :class="row.isPinned ? 'text-primary' : 'text-muted-foreground'"
                      :aria-label="row.isPinned ? '取消置顶' : '置顶'"
                      @click="batchUpdatePin(!row.isPinned, [row.key])"
                    >
                      <component
                        :is="row.isPinned ? PinOff : Pin"
                        class="size-3.5"
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{{ row.isPinned ? '取消置顶' : '置顶招牌' }}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      :class="row.isDisabled ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'"
                      :aria-label="row.isDisabled ? '恢复可点' : '暂不接歌'"
                      @click="batchUpdateDisabled(!row.isDisabled, [row.key])"
                    >
                      <component
                        :is="row.isDisabled ? CheckCircle2 : Ban"
                        class="size-3.5"
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{{ row.isDisabled ? '恢复可点歌' : '设为暂不接歌' }}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground"
                      aria-label="修改"
                      @click="openEdit(row)"
                    >
                      <Pencil class="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>修改</TooltipContent>
                </Tooltip>

                <Popconfirm
                  :title="`确认删除《${row.name}》？`"
                  positive-text="删除"
                  negative-text="取消"
                  @positive-click="handleDeleteSong(row)"
                >
                  <template #trigger>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-destructive hover:bg-destructive/10"
                      aria-label="删除"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </template>
                  确认删除《{{ row.name }}》？
                </Popconfirm>
              </template>
            </div>
          </TableCell>
        </TableRow>
      </VueDraggable>

      <tbody v-if="!pagedSongs.length">
        <TableEmpty
          :colspan="isSelf ? 8 : 7"
          description="暂无符合条件的歌曲"
        />
      </tbody>
    </Table>
  </div>
</template>
