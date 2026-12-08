<script setup lang="ts">
import { format, formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import {
  EllipsisVertical as MoreVertical24Filled,
  Eye,
  Heart,
  MessageCircle as Chat24Regular,
  Pin,
  RefreshCw as SyncCircleSharp,
  Reply as ArrowReply24Filled,
  Trash2 as Delete24Filled,
} from 'lucide-vue-next'

import { useAccount } from '@/api/account'
import type { ResponseForumTopicSimpleModel } from '@/api/generated/model'
import type { ResponseForumBaseModel } from '@/api/generated/model/responseForumBaseModel'
import { useForumStore } from '@/domains/forum/useForumStore'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { dialog, toast } from '@/shared/utils'

const props = defineProps<{
  item: ResponseForumTopicSimpleModel
  forum: ResponseForumBaseModel
}>()

const emit = defineEmits<{
  deleted: [id: number]
}>()

const useForum = useForumStore()
const accountInfo = useAccount()

function handleDropdownAction(key: string) {
  switch (key) {
    case 'delete':
      dialog.warning({
        title: '删除话题',
        content: '确定要删除这条话题吗？',
        positiveText: '确认删除',
        negativeText: '取消',
        onPositiveClick: async () => {
          const success = await useForum.DelTopic(props.item.id)
          if (success) {
            emit('deleted', props.item.id)
          }
        },
      })
      break
    case 'restore':
      dialog.warning({
        title: '恢复话题',
        content: '确定要恢复这条话题吗？',
        positiveText: '确认恢复',
        negativeText: '取消',
        onPositiveClick: async () => {
          const success = await useForum.RestoreTopic(props.item.id)
          if (success) {
            props.item.isDeleted = false
            toast.success('话题已恢复')
          }
        },
      })
      break
    case 'top':
      dialog.info({
        title: props.item.isPinned ? '取消置顶' : '置顶话题',
        content: `确定要${props.item.isPinned ? '取消' : ''}置顶这条话题吗？`,
        positiveText: '确定',
        negativeText: '取消',
        onPositiveClick: async () => {
          const success = await useForum.SetTopicTop(props.item.id, !props.item.isPinned)
          if (success) {
            props.item.isPinned = !props.item.isPinned
            toast.success(props.item.isPinned ? '已置顶' : '已取消置顶')
          }
        },
      })
      break
  }
}

function formatRelativeTime(time: number) {
  try {
    return formatDistanceToNow(new Date(time), { addSuffix: true, locale: zhCN })
  } catch {
    return String(time)
  }
}

function formatFullTime(time: number) {
  try {
    return format(new Date(time), 'yyyy-MM-dd HH:mm:ss')
  } catch {
    return String(time)
  }
}
</script>

<template>
  <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs w-full min-w-0 py-0.5">
    <div class="flex items-center gap-2 min-w-0 flex-1">
      <Badge
        v-if="item.isDeleted"
        variant="destructive"
        size="xs"
        class="shrink-0"
      >
        已删除
      </Badge>
      <SimpleTooltip
        v-if="item.isPinned"
        content="置顶话题"
      >
        <span class="inline-flex items-center justify-center text-primary shrink-0">
          <Pin class="size-3.5" />
        </span>
      </SimpleTooltip>
      <span
        class="text-sm font-medium truncate min-w-0"
        :class="[
          item.user?.id === accountInfo?.id ? 'text-primary' : 'text-foreground',
          item.isDeleted ? 'opacity-50 line-through' : '',
        ]"
      >
        {{ item.title }}
      </span>
    </div>

    <div class="flex flex-wrap items-center gap-2.5 text-muted-foreground shrink-0 text-[11px]">
      <span class="inline-flex items-center gap-1 tabular-nums">
        <Eye class="size-3" />
        {{ item.viewCount }}
      </span>
      <span class="inline-flex items-center gap-1 tabular-nums">
        <Heart class="size-3" />
        {{ item.likeCount }}
      </span>
      <span class="inline-flex items-center gap-1 tabular-nums">
        <Chat24Regular class="size-3" />
        {{ item.commentCount }}
      </span>

      <span
        v-if="item.latestRepliedBy"
        class="inline-flex items-center gap-1 max-w-28 truncate"
      >
        <ArrowReply24Filled class="size-3 shrink-0" />
        <span class="truncate">{{ item.latestRepliedBy.name }}</span>
      </span>
      <span
        v-else
        class="max-w-28 truncate"
      >
        {{ item.user?.name }}
      </span>

      <SimpleTooltip :content="formatFullTime(item.createAt)">
        <span class="cursor-help hover:text-foreground tabular-nums">
          {{ formatRelativeTime(item.createAt) }}
        </span>
      </SimpleTooltip>

      <div
        v-if="forum.isAdmin"
        @click.stop.prevent
      >
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="管理话题"
              class="text-muted-foreground"
            >
              <MoreVertical24Filled class="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem @select="handleDropdownAction('top')">
              <Pin class="size-3.5 mr-1.5 text-primary" />
              <span>{{ item.isPinned ? '取消置顶' : '置顶' }}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              class="text-destructive"
              @select="handleDropdownAction(item.isDeleted ? 'restore' : 'delete')"
            >
              <component
                :is="item.isDeleted ? SyncCircleSharp : Delete24Filled"
                class="size-3.5 mr-1.5"
              />
              <span>{{ item.isDeleted ? '恢复' : '删除' }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  </div>
</template>
