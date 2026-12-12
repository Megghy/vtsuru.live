<script setup lang="ts">
import { Pencil, Plus, Search, Trash2, X } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'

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
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Spin } from '@/shared/ui/spin'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import type { AssistantConversation } from '../api/assistant'
import { useAssistantStore } from '../store/useAssistantStore'

const emit = defineEmits<{
  (e: 'select'): void
}>()

const store = useAssistantStore()

const editingId = ref<number | null>(null)
const editingTitle = ref('')
const keyword = ref('')
const deleteTarget = ref<{ id: number; title: string } | null>(null)
let renameCommitted = false

function toMs(ts: number): number {
  if (!ts) return 0
  return ts < 1e12 ? ts * 1000 : ts
}

interface ConversationGroup {
  label: string
  items: AssistantConversation[]
}

const filteredConversations = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return store.conversations
  return store.conversations.filter((c) => c.title.toLowerCase().includes(kw))
})

const groupedConversations = computed<ConversationGroup[]>(() => {
  const list = filteredConversations.value
  if (!list.length) return []

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOf7Days = startOfToday - 6 * 24 * 60 * 60 * 1000

  const today: AssistantConversation[] = []
  const recent: AssistantConversation[] = []
  const earlier: AssistantConversation[] = []

  for (const conv of list) {
    const ms = toMs(conv.updateTime || conv.createTime)
    if (ms >= startOfToday) today.push(conv)
    else if (ms >= startOf7Days) recent.push(conv)
    else earlier.push(conv)
  }

  const groups: ConversationGroup[] = []
  if (today.length) groups.push({ label: '今天', items: today })
  if (recent.length) groups.push({ label: '近 7 天', items: recent })
  if (earlier.length) groups.push({ label: '更早', items: earlier })
  return groups
})

function handleNewConversation() {
  store.newConversation()
  emit('select')
}

function handleSwitch(id: number) {
  if (editingId.value === id) return
  void store.switchConversation(id)
  emit('select')
}

async function startRename(id: number, title: string) {
  renameCommitted = false
  editingId.value = id
  editingTitle.value = title
  await nextTick()
  const input = document.querySelector<HTMLInputElement>('[data-conv-rename-input="true"]')
  input?.focus()
  input?.select()
}

function cancelRename() {
  renameCommitted = true
  editingId.value = null
  editingTitle.value = ''
}

async function commitRename() {
  if (renameCommitted) return
  renameCommitted = true
  const id = editingId.value
  const title = editingTitle.value.trim()
  editingId.value = null
  if (id === null || !title) return
  const original = store.conversations.find((c) => c.id === id)?.title
  if (original === title) return
  await store.renameConversationById(id, title)
}

function confirmDelete(id: number, title: string) {
  deleteTarget.value = { id, title }
}

async function handleDelete() {
  if (!deleteTarget.value) return
  await store.deleteConversationById(deleteTarget.value.id)
  deleteTarget.value = null
}

/** 触底时加载下一页 (搜索状态下不自动加载, 避免与本地过滤混淆) */
function onScroll(e: Event) {
  if (keyword.value.trim()) return
  const el = e.target as HTMLElement
  if (el.scrollHeight - el.scrollTop - el.clientHeight <= 40) {
    void store.loadMoreConversations()
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0 gap-2.5">
    <Button
      variant="outline"
      size="xs"
      class="w-full justify-center gap-1.5 bg-background/80 hover:bg-background border-border/80 font-medium"
      :disabled="store.sending"
      @click="handleNewConversation"
    >
      <Plus class="size-3.5" />
      新建对话
    </Button>

    <div class="relative">
      <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <Input
        v-model="keyword"
        size="xs"
        placeholder="搜索历史会话"
        class="pl-8 pr-7 bg-background/70 border-border/70"
      />
      <button
        v-if="keyword"
        type="button"
        class="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center text-muted-foreground hover:text-foreground"
        aria-label="清空搜索"
        @click="keyword = ''"
      >
        <X class="size-3" />
      </button>
    </div>

    <div
      class="overflow-y-auto scrollbar-thin flex-1 min-h-0 -mx-1 px-1 space-y-3"
      @scroll="onScroll"
    >
      <div
        v-if="store.conversationsLoading && !store.conversations.length"
        class="flex justify-center py-8"
      >
        <Spin />
      </div>

      <Empty
        v-else-if="!groupedConversations.length"
        :description="keyword.trim() ? '无匹配会话' : '暂无历史对话'"
        class="py-8 text-xs"
      />

      <div
        v-for="group in groupedConversations"
        :key="group.label"
        class="space-y-0.5"
      >
        <div class="px-2 py-1 text-[11px] font-medium text-muted-foreground/80">
          {{ group.label }}
        </div>

        <div
          v-for="conv in group.items"
          :key="conv.id"
          class="group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors select-none"
          :class="
            conv.id === store.currentConversationId
              ? 'bg-background text-foreground font-medium shadow-xs ring-1 ring-border/70'
              : 'text-foreground/80 hover:bg-background/60 hover:text-foreground'
          "
          @click="handleSwitch(conv.id)"
        >
          <Input
            v-if="editingId === conv.id"
            v-model="editingTitle"
            data-conv-rename-input="true"
            size="xs"
            class="flex-1 min-w-0"
            @blur="commitRename"
            @keydown.enter.prevent="commitRename"
            @keydown.esc.stop.prevent="cancelRename"
            @click.stop
          />
          <template v-else>
            <span class="truncate flex-1 min-w-0 leading-5">{{ conv.title }}</span>
            <span
              class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
              @click.stop
            >
              <SimpleTooltip content="重命名">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-foreground"
                  aria-label="重命名会话"
                  @click="startRename(conv.id, conv.title)"
                >
                  <Pencil class="size-3" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="删除">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  aria-label="删除会话"
                  @click="confirmDelete(conv.id, conv.title)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </SimpleTooltip>
            </span>
          </template>
        </div>
      </div>

      <div
        v-if="store.conversationsLoadingMore"
        class="flex justify-center py-2"
      >
        <Spin />
      </div>
    </div>

    <AlertDialog
      :open="Boolean(deleteTarget)"
      @update:open="!$event && (deleteTarget = null)"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle class="text-sm">删除会话</AlertDialogTitle>
          <AlertDialogDescription class="text-xs">
            确定删除「{{ deleteTarget?.title }}」？该会话的聊天记录将被清除。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="handleDelete"
          >
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
