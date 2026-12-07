<script setup lang="ts">
import { HelpCircle, Maximize2, Menu, PanelRight, Plus, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { useAssistantStore } from '../store/useAssistantStore'
import AssistantChatWindow from './AssistantChatWindow.vue'
import AssistantConversationList from './AssistantConversationList.vue'
import AssistantPersonaPopover from './AssistantPersonaPopover.vue'

const store = useAssistantStore()

const ctx = computed(() => store.context)
const isDock = computed(() => store.displayMode === 'dock')
const drawerVisible = ref(false)

const quotaLabel = computed(() => {
  const q = store.quota
  if (!q || q.dailyMessageLimit <= 0) return ''
  return `今日剩余 ${q.remainingToday}/${q.dailyMessageLimit}`
})

const features = [
  { title: '日程与歌单批量管理', desc: '自然语言或上传截图/CSV 批量排周表、增改歌单、补全原唱语种标签' },
  { title: '数据复盘与语音转写', desc: '查询营收、粉丝趋势、互动榜，并结合单场语音转写生成录播时间轴章节' },
  { title: '粉丝档案与待办维护', desc: '查询粉丝完整画像、生成舰礼感谢信，批量采纳 AI 情报、维护备注与约定待办' },
  { title: '提问箱与视频征集审核', desc: '按你的人设口吻拟定提问回复，查看征集投稿明细并批量通过、拒绝或标已看' },
  { title: '积分商城与订单履约', desc: '口述上架实物/虚拟/服务商品，粘贴快递表批量填单号与流转订单状态' },
  { title: '主页草稿 / OBS 组件 / 自动操作', desc: '更新主页草稿 CSS/区块/Vue SFC 代码、调整大转盘/盲盒/目标进度条、生成自动操作规则' },
  { title: '批量设置与安全回滚', desc: '合并修改多项后台规则，关键批量操作确认后支持一键撤销回滚' },
]

function onClose() {
  store.close()
}
</script>

<template>
  <!-- 居中弹窗模式 -->
  <Dialog
    v-if="!isDock"
    :open="store.visible && !isDock"
    @update:open="!$event && onClose()"
  >
    <DialogContent class="sm:max-w-4xl h-[85vh] max-h-[850px] p-0 flex flex-col overflow-hidden gap-0">
      <DialogHeader
        class="px-4 py-3 border-b border-border/80 flex flex-row items-center justify-between space-y-0 shrink-0"
      >
        <div class="flex items-center gap-1.5 min-w-0">
          <Button
            variant="ghost"
            size="icon-xs"
            class="hidden max-[720px]:inline-flex -ml-1 text-muted-foreground"
            aria-label="展开历史会话"
            @click="drawerVisible = true"
          >
            <Menu class="size-4" />
          </Button>

          <DialogTitle class="text-sm text-foreground shrink-0">VTsuru 助手</DialogTitle>

          <Popover>
            <PopoverTrigger as-child>
              <span class="inline-flex">
                <SimpleTooltip content="查看助手能力清单">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground"
                    aria-label="查看助手能力清单"
                  >
                    <HelpCircle class="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </span>
            </PopoverTrigger>
            <PopoverContent class="w-80 space-y-2">
              <strong class="text-xs font-semibold block text-foreground">我能帮你做这些</strong>
              <div class="space-y-2 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                <div
                  v-for="f in features"
                  :key="f.title"
                  class="space-y-0.5"
                >
                  <strong class="text-foreground block text-[11px]">{{ f.title }}</strong>
                  <p class="text-muted-foreground text-[11px] leading-relaxed">{{ f.desc }}</p>
                </div>
              </div>
            </PopoverContent>
          </Popover>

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
            class="gap-1 border-brand/40 text-brand max-w-[160px]"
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

        <div class="flex items-center gap-1 mr-6 shrink-0">
          <span
            v-if="quotaLabel"
            class="text-[11px] text-muted-foreground tabular-nums mr-1 hidden sm:inline"
          >
            {{ quotaLabel }}
          </span>

          <AssistantPersonaPopover />

          <SimpleTooltip content="切换为右侧停靠侧栏（不遮挡背后页面）">
            <Button
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground"
              aria-label="切换右侧停靠模式"
              @click="store.toggleDisplayMode"
            >
              <PanelRight class="size-3.5" />
            </Button>
          </SimpleTooltip>

          <Button
            variant="ghost"
            size="xs"
            class="gap-1"
            @click="store.reset"
          >
            <Plus class="size-3.5" />
            新对话
          </Button>
        </div>
      </DialogHeader>

      <div class="assistant-modal__layout flex flex-1 min-h-0 overflow-hidden p-4 gap-3">
        <aside class="max-[720px]:hidden w-52 shrink-0 border-r border-border pr-3 overflow-hidden flex flex-col">
          <AssistantConversationList />
        </aside>

        <div class="assistant-modal__main flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
          <AssistantChatWindow />
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <!-- 右侧停靠侧栏模式 (非遮罩, 可边看画布/图表/表格边操作) -->
  <Teleport to="body">
    <aside
      v-if="isDock && store.visible"
      class="fixed right-0 top-0 bottom-0 z-50 w-[460px] max-w-[96vw] bg-background border-l border-border shadow-2xl flex flex-col overflow-hidden"
      aria-label="VTsuru 助手侧边栏"
    >
        <div class="px-3 py-2.5 border-b border-border/80 flex-between gap-2 shrink-0 bg-card/60">
          <div class="flex items-center gap-1.5 min-w-0">
            <SimpleTooltip content="历史会话列表">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground shrink-0"
                aria-label="展开历史会话"
                @click="drawerVisible = true"
              >
                <Menu class="size-3.5" />
              </Button>
            </SimpleTooltip>

            <span class="text-xs font-semibold text-foreground shrink-0">VTsuru 助手</span>

            <Badge
              variant="secondary"
              size="xs"
              class="text-muted-foreground truncate max-w-[100px]"
            >
              {{ ctx.title || '管理后台' }}
            </Badge>

            <Badge
              v-if="ctx.entityLabel"
              variant="outline"
              size="xs"
              class="gap-1 border-brand/40 text-brand max-w-[120px]"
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

          <div class="flex items-center gap-0.5 shrink-0">
            <AssistantPersonaPopover />

            <SimpleTooltip content="切换为居中大窗">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground"
                aria-label="切换居中弹窗模式"
                @click="store.toggleDisplayMode"
              >
                <Maximize2 class="size-3.5" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="新建对话">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground"
                aria-label="新建对话"
                @click="store.reset"
              >
                <Plus class="size-3.5" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="关闭助手">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground"
                aria-label="关闭助手"
                @click="onClose"
              >
                <X class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        <div class="flex-1 min-h-0 flex flex-col p-3 overflow-hidden">
          <AssistantChatWindow />
        </div>
      </aside>
  </Teleport>

  <!-- 窄屏或侧栏模式: 会话列表抽屉 -->
  <Sheet
    :open="drawerVisible"
    @update:open="drawerVisible = $event"
  >
    <SheetContent
      side="left"
      class="w-64 p-4 flex flex-col"
    >
      <SheetHeader class="pb-3 border-b border-border/60">
        <SheetTitle class="text-sm">历史会话</SheetTitle>
      </SheetHeader>
      <div class="flex-1 min-h-0 pt-3">
        <AssistantConversationList @click="drawerVisible = false" />
      </div>
    </SheetContent>
  </Sheet>
</template>
