<script setup lang="ts">
import { Menu, PanelLeftClose, PanelLeftOpen, Plus, Sparkles, UploadCloud, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { useAssistantStore } from '../store/useAssistantStore'
import AssistantChatWindow from './AssistantChatWindow.vue'
import AssistantConversationList from './AssistantConversationList.vue'
import AssistantPersonaPopover from './AssistantPersonaPopover.vue'

const store = useAssistantStore()
const mobileDrawerOpen = ref(false)
const chatWindowRef = ref<InstanceType<typeof AssistantChatWindow> | null>(null)
const draggingFiles = ref(false)
let dragDepth = 0

function onDialogOpenAutoFocus(e: Event) {
  e.preventDefault()
  // 移动端避免自动弹起软键盘挤压视口，仅桌面精细指针设备自动聚焦输入框
  if (typeof window !== 'undefined' && window.innerWidth >= 768 && window.matchMedia('(pointer: fine)').matches) {
    chatWindowRef.value?.focusInput()
  }
}

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth++
  draggingFiles.value = true
}

function onDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function onDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) draggingFiles.value = false
}

function onDrop(e: DragEvent) {
  dragDepth = 0
  draggingFiles.value = false
  if (!e.dataTransfer?.files?.length) return
  e.preventDefault()
  void chatWindowRef.value?.handleDroppedFiles(Array.from(e.dataTransfer.files))
}

const ctx = computed(() => store.context)

const currentConversationTitle = computed(() => {
  if (store.currentConversationId == null) return ''
  return store.conversations.find((c) => c.id === store.currentConversationId)?.title ?? ''
})

const quotaInfo = computed(() => {
  const q = store.quota
  if (!q || q.dailyMessageLimit <= 0) return null
  const usedRatio = Math.min(100, Math.max(0, Math.round((q.usedToday / q.dailyMessageLimit) * 100)))
  return {
    remaining: q.remainingToday,
    limit: q.dailyMessageLimit,
    usedRatio,
    label: `今日剩余 ${q.remainingToday}/${q.dailyMessageLimit}`,
  }
})

function onClose() {
  store.close()
}
</script>

<template>
  <Dialog
    :open="store.visible"
    @update:open="!$event && onClose()"
  >
    <DialogContent
      hide-close
      class="sm:max-w-[1060px] w-[min(1060px,94vw)] h-[min(86vh,860px)] max-h-[92dvh] p-0 gap-0 overflow-hidden flex flex-row rounded-2xl border-border/80 bg-background shadow-2xl"
      @open-auto-focus="onDialogOpenAutoFocus"
      @dragenter="onDragEnter"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <DialogTitle class="sr-only">VTsuru 助手</DialogTitle>
      <DialogDescription class="sr-only">主播后台智能助手对话工作台</DialogDescription>

      <!-- 全弹窗文件拖拽上传覆盖层 -->
      <div
        v-if="draggingFiles"
        class="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-brand bg-background/92 backdrop-blur-xs flex-center pointer-events-none"
      >
        <div class="flex flex-col items-center gap-2 text-center">
          <span class="size-11 rounded-xl bg-brand/12 text-brand inline-flex-center">
            <UploadCloud class="size-5" />
          </span>
          <div class="text-sm font-semibold text-foreground">松开添加图片或文本表格</div>
          <div class="text-xs text-muted-foreground">支持常见图片格式及 CSV / TXT / JSON / MD 文件</div>
        </div>
      </div>

      <!-- 左侧历史会话栏 (桌面端可折叠) -->
      <aside
        v-if="!store.sidebarCollapsed"
        class="max-md:hidden w-60 shrink-0 bg-muted/35 border-r border-border/70 flex flex-col min-h-0 overflow-hidden"
      >
        <div class="h-12 px-3.5 border-b border-border/60 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span class="size-6 rounded-lg bg-brand/12 text-brand inline-flex-center shrink-0">
              <Sparkles class="size-3.5" />
            </span>
            <span class="text-sm font-semibold text-foreground tracking-tight truncate">VTsuru 助手</span>
          </div>

          <SimpleTooltip content="收起会话列表">
            <Button
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground hover:text-foreground shrink-0"
              aria-label="收起会话列表"
              @click="store.toggleSidebar"
            >
              <PanelLeftClose class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>

        <div class="flex-1 min-h-0 p-3 flex flex-col overflow-hidden">
          <AssistantConversationList />
        </div>

        <div
          v-if="quotaInfo"
          class="px-3.5 py-2.5 border-t border-border/60 shrink-0 space-y-1.5"
        >
          <div class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>今日对话额度</span>
            <span class="font-medium text-foreground/85">{{ quotaInfo.remaining }} / {{ quotaInfo.limit }}</span>
          </div>
          <div class="h-1 rounded-full bg-border/70 overflow-hidden">
            <div
              class="h-full rounded-full bg-brand/75"
              :style="{ width: `${100 - quotaInfo.usedRatio}%` }"
            />
          </div>
        </div>
      </aside>

      <!-- 右侧主工作区 -->
      <div class="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden bg-background">
        <header class="h-12 px-3.5 border-b border-border/70 flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <!-- 移动端展开抽屉 -->
            <Button
              variant="ghost"
              size="icon-xs"
              class="hidden max-md:inline-flex text-muted-foreground shrink-0"
              aria-label="打开历史会话"
              @click="mobileDrawerOpen = true"
            >
              <Menu class="size-4" />
            </Button>

            <!-- 桌面端侧栏收起时的展开与新建入口 -->
            <template v-if="store.sidebarCollapsed">
              <SimpleTooltip content="展开会话列表">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  class="max-md:hidden text-muted-foreground hover:text-foreground shrink-0"
                  aria-label="展开会话列表"
                  @click="store.toggleSidebar"
                >
                  <PanelLeftOpen class="size-3.5" />
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="新建对话">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  class="max-md:hidden text-muted-foreground hover:text-foreground shrink-0"
                  aria-label="新建对话"
                  :disabled="store.sending"
                  @click="store.newConversation"
                >
                  <Plus class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </template>

            <span
              v-if="currentConversationTitle"
              class="text-xs font-semibold text-foreground truncate max-w-[240px]"
            >
              {{ currentConversationTitle }}
            </span>
            <span
              v-else-if="store.sidebarCollapsed"
              class="text-xs font-semibold text-foreground shrink-0 max-md:hidden"
            >
              VTsuru 助手
            </span>
            <span
              v-else
              class="hidden max-md:inline text-xs font-semibold text-foreground shrink-0"
            >
              VTsuru 助手
            </span>

            <Badge
              variant="secondary"
              size="xs"
              class="text-muted-foreground shrink-0"
            >
              {{ ctx.title || '管理后台' }}
            </Badge>

            <Badge
              v-if="ctx.entityLabel"
              variant="outline"
              size="xs"
              class="gap-1 border-brand/40 text-brand max-w-[180px]"
            >
              <span class="truncate">{{ ctx.entityLabel }}</span>
              <button
                type="button"
                class="inline-flex items-center opacity-70 hover:opacity-100"
                aria-label="清除当前聚焦对象"
                @click="store.clearEntityContext"
              >
                <X class="size-3" />
              </button>
            </Badge>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <span
              v-if="quotaInfo && store.sidebarCollapsed"
              class="text-[11px] text-muted-foreground tabular-nums mr-1 max-md:hidden"
            >
              {{ quotaInfo.label }}
            </span>

            <AssistantPersonaPopover />

            <SimpleTooltip content="关闭 (Esc)">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-foreground"
                aria-label="关闭助手"
                @click="onClose"
              >
                <X class="size-4" />
              </Button>
            </SimpleTooltip>
          </div>
        </header>

        <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
          <AssistantChatWindow ref="chatWindowRef" />
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <!-- 移动端会话抽屉 -->
  <Sheet
    :open="mobileDrawerOpen"
    @update:open="mobileDrawerOpen = $event"
  >
    <SheetContent
      side="left"
      class="w-64 p-4 flex flex-col"
    >
      <SheetHeader class="pb-3 border-b border-border/60">
        <SheetTitle class="text-sm">历史会话</SheetTitle>
      </SheetHeader>
      <div class="flex-1 min-h-0 pt-3">
        <AssistantConversationList @select="mobileDrawerOpen = false" />
      </div>
    </SheetContent>
  </Sheet>
</template>
