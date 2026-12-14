<script setup lang="ts">
import {
  ArrowUpToLine,
  Ban,
  CheckCircle2,
  ExternalLink,
  MoreHorizontal,
  Music2,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-vue-next'
import { computed } from 'vue'

import type { ResponseSongModel } from '@/api/generated/model'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getSongExternalLink } from '@/shared/utils/songMedia'

const props = defineProps<{
  song: ResponseSongModel
  canDragReorder: boolean
}>()

const emit = defineEmits<{
  edit: []
  togglePin: []
  toggleDisabled: []
  moveTop: []
  delete: []
}>()

const externalLink = computed(() => getSongExternalLink(props.song))
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <span class="inline-flex">
        <SimpleTooltip content="更多操作">
          <Button
            size="icon-xs"
            variant="ghost"
            class="text-muted-foreground"
            aria-label="更多操作"
          >
            <MoreHorizontal class="size-3.5" />
          </Button>
        </SimpleTooltip>
      </span>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      class="w-40"
    >
      <DropdownMenuItem @click="emit('edit')">
        <Pencil class="size-3.5" />
        <span>编辑曲目</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="externalLink"
        as-child
      >
        <a
          :href="externalLink.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink class="size-3.5" />
          <span>{{ externalLink.label }}</span>
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="song.instrumentalUrl"
        as-child
      >
        <a
          :href="song.instrumentalUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Music2 class="size-3.5" />
          <span>打开伴奏 / 乐谱</span>
        </a>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem @click="emit('togglePin')">
        <component
          :is="song.isPinned ? PinOff : Pin"
          class="size-3.5"
        />
        <span>{{ song.isPinned ? '取消置顶' : '置顶招牌' }}</span>
      </DropdownMenuItem>
      <DropdownMenuItem @click="emit('toggleDisabled')">
        <component
          :is="song.isDisabled ? CheckCircle2 : Ban"
          class="size-3.5"
        />
        <span>{{ song.isDisabled ? '恢复可点歌' : '设为暂不接歌' }}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="canDragReorder"
        @click="emit('moveTop')"
      >
        <ArrowUpToLine class="size-3.5" />
        <span>移至歌单最前</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        class="text-destructive focus:text-destructive"
        @click="emit('delete')"
      >
        <Trash2 class="size-3.5" />
        <span>删除歌曲</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
