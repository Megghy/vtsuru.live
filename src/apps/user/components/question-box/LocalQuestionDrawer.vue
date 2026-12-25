<script setup lang="ts">
import { formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { History, Image as ImageIcon, Lock, Mic, Trash2 } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import type { LocalQuestion } from './questionBoxHistory'

defineProps<{
  questions: LocalQuestion[]
}>()
const emit = defineEmits<{
  clear: []
  remove: [id: string]
}>()
const show = defineModel<boolean>('show', { required: true })

function formatRelativeTime(time: number) {
  try {
    return formatDistanceToNow(new Date(time), { addSuffix: true, locale: zhCN })
  } catch {
    return String(time)
  }
}
</script>

<template>
  <Sheet
    :open="show"
    @update:open="show = $event"
  >
    <SheetContent
      side="right"
      class="w-full sm:max-w-md p-0 flex flex-col"
    >
      <SheetHeader class="px-5 py-4 border-b border-border/80">
        <div class="drawer-heading flex items-center gap-3">
          <span class="drawer-icon size-9 rounded-full bg-primary/10 text-primary flex-center shrink-0">
            <History class="size-5" />
          </span>
          <div>
            <SheetTitle class="text-base">本地提问记录</SheetTitle>
            <span class="text-xs text-muted-foreground">仅保存在当前浏览器</span>
          </div>
        </div>
      </SheetHeader>

      <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-5">
        <div
          v-if="questions.length"
          class="history-list space-y-3"
        >
          <article
            v-for="item in questions"
            :key="item.id"
            class="relative p-3.5 rounded-xl border border-border/80 bg-muted/20 space-y-2 group transition-colors duration-150"
          >
            <div class="history-meta flex-between text-xs text-muted-foreground">
              <span>提给 {{ item.targetUserName }}</span>
              <span class="text-[11px] tabular-nums">{{ formatRelativeTime(item.sendAt) }}</span>
            </div>
            <p class="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words pr-6 m-0">
              {{ item.message || (item.hasVoice ? '[语音留言]' : '') }}
            </p>
            <div class="history-tags flex items-center gap-2 text-xs flex-wrap">
              <Badge
                v-if="item.tag"
                variant="secondary"
                size="xs"
              >
                #{{ item.tag }}
              </Badge>
              <span
                v-if="item.hasVoice"
                class="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
              >
                <Mic class="size-3" />
                包含语音
              </span>
              <span
                v-if="item.hasImage"
                class="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
              >
                <ImageIcon class="size-3" />
                包含图片
              </span>
              <span
                v-if="item.anonymousName"
                class="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
              >
                <Lock class="size-3" />
                {{ item.anonymousName }}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              class="delete-action absolute top-2 right-2 rounded-full text-muted-foreground opacity-60 hover:opacity-100 hover:text-destructive hover:bg-destructive/10"
              aria-label="删除这条本地记录"
              @click="emit('remove', item.id)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </article>
        </div>

        <Empty
          v-else
          class="history-empty py-16"
          description="还没有本地提问记录"
        />
      </div>

      <SheetFooter
        v-if="questions.length"
        class="px-5 py-3 border-t border-border/80 flex items-center justify-end"
      >
        <Popconfirm
          title="清空全部本地记录？"
          description="清空后无法恢复，确定要清空全部本地提问记录吗？"
          @confirm="emit('clear')"
        >
          <Button
            variant="destructive"
            class="gap-1.5"
          >
            <Trash2 class="size-3.5" />
            清空本地记录
          </Button>
        </Popconfirm>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
