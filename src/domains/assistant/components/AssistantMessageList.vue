<script setup lang="ts">
import { BrainCircuit, Check, ChevronDown, Copy, FileSpreadsheet, Pencil, RotateCw, X } from 'lucide-vue-next'
import { reactive } from 'vue'

import { Button } from '@/shared/ui/button'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard } from '@/shared/utils'

import type { AssistantToolEvent, ProposalEditItem } from '../api/assistant'
import type { AssistantMessage } from '../store/useAssistantStore'
import AssistantActionCard from './AssistantActionCard.vue'
import AssistantToolCallList from './AssistantToolCallList.vue'
import StreamingMarkdown from './StreamingMarkdown.vue'

defineProps<{ messages: AssistantMessage[]; busy?: boolean }>()
const emit = defineEmits<{
  (e: 'retry', messageId: string): void
  (e: 'rerun', messageId: string): void
  (e: 'edit-user', messageId: string, text: string): void
  (e: 'confirm', messageId: string, actionId: string): void
  (e: 'confirm-all', messageId: string): void
  (e: 'reject', messageId: string, actionId: string): void
  (e: 'rollback', messageId: string, actionId: string): void
  (e: 'save', messageId: string, actionId: string, items: ProposalEditItem[]): void
  (e: 'schedule', messageId: string, actionId: string, scheduledTime: number): void
  (e: 'cancel-schedule', messageId: string, actionId: string): void
}>()

// 用户手动展开/收起的覆盖状态; 未操作时跟随 reasoningDone (思考中展开, 完成收起)
const expanded = reactive<Record<string, boolean>>({})
const editing = reactive<Record<string, string>>({})
const copiedId = reactive<Record<string, boolean>>({})

function isThinkingOpen(msg: AssistantMessage): boolean {
  return expanded[msg.id] ?? !msg.reasoningDone
}

function toggleThinking(msg: AssistantMessage) {
  expanded[msg.id] = !isThinkingOpen(msg)
}

function hasReasoning(msg: AssistantMessage): boolean {
  return msg.process.some((s) => s.kind === 'reasoning')
}

function thinkLabel(msg: AssistantMessage): string {
  if (!msg.reasoningDone) return '思考中…'
  const n = msg.process.reduce((acc, s) => acc + (s.kind === 'tool' ? 1 : 0), 0)
  return n ? `已思考 · 调用 ${n} 个工具` : '已思考'
}

type ProcessBlock =
  | { type: 'reasoning'; id: number; text: string }
  | { type: 'tools'; id: number; tools: AssistantToolEvent[] }

function processBlocks(msg: AssistantMessage): ProcessBlock[] {
  const blocks: ProcessBlock[] = []
  for (const step of msg.process) {
    if (step.kind === 'tool') {
      const last = blocks[blocks.length - 1]
      if (last?.type === 'tools') last.tools.push(step.tool)
      else blocks.push({ type: 'tools', id: blocks.length, tools: [step.tool] })
    } else {
      blocks.push({ type: 'reasoning', id: blocks.length, text: step.text })
    }
  }
  return blocks
}

function copyMessage(msg: AssistantMessage) {
  if (!msg.text) return
  copyToClipboard(msg.text)
  copiedId[msg.id] = true
  window.setTimeout(() => {
    delete copiedId[msg.id]
  }, 1500)
}

function isPendingStatus(status: string): boolean {
  return status === 'draft' || status === 'requires_confirmation'
}

function batchActions(msg: AssistantMessage) {
  return msg.actions.filter((action) => isPendingStatus(action.proposal.status) || action.proposal.status === 'running')
}

function batchRunning(msg: AssistantMessage): boolean {
  return msg.actions.some((action) => action.proposal.status === 'running')
}

function batchHighRisk(msg: AssistantMessage): boolean {
  return msg.actions.some((action) => isPendingStatus(action.proposal.status) && action.proposal.risk === 'high')
}

function canEditUser(msg: AssistantMessage): boolean {
  return msg.role === 'user' && msg.id.startsWith('s_')
}

function isEditing(msg: AssistantMessage): boolean {
  return editing[msg.id] !== undefined
}

function startEditing(msg: AssistantMessage) {
  editing[msg.id] = msg.text
}

function cancelEditing(msg: AssistantMessage) {
  delete editing[msg.id]
}

function submitEditing(msg: AssistantMessage) {
  const next = editing[msg.id]?.trim() ?? ''
  if (next === msg.text.trim()) {
    cancelEditing(msg)
    return
  }
  emit('edit-user', msg.id, next)
  cancelEditing(msg)
}

function canSubmitEdit(msg: AssistantMessage): boolean {
  return !!editing[msg.id]?.trim() || !!msg.images?.length || !!msg.hasImage
}

function formatTokens(value?: number): string {
  const n = value ?? 0
  if (n >= 10000) return `${Math.round(n / 1000)}k`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return `${n}`
}

function formatUsageTooltip(msg: AssistantMessage): string {
  const u = msg.usage
  if (!u) return ''
  const parts = [`输入 ${formatTokens(u.inputTokens)}`, `输出 ${formatTokens(u.outputTokens)}`]
  if (u.reasoningTokens) parts.push(`推理 ${formatTokens(u.reasoningTokens)}`)
  parts.push(`总计 ${formatTokens(u.totalTokens)}`)
  return parts.join(' · ')
}
</script>

<template>
  <div class="flex flex-col gap-5 py-5">
    <div
      v-for="msg in messages"
      :key="msg.id"
      class="group/msg flex flex-col"
      :class="msg.role === 'user' ? 'items-end' : 'items-start'"
    >
      <!-- 用户消息：紧凑右侧气泡 -->
      <template v-if="msg.role === 'user'">
        <div
          v-if="isEditing(msg)"
          class="w-full max-w-[min(560px,90%)] rounded-2xl border border-border bg-card p-3 flex flex-col gap-2 shadow-xs"
        >
          <Textarea
            v-model="editing[msg.id]"
            rows="3"
            class="resize-none text-[13.5px] leading-relaxed"
            :disabled="busy"
            @keydown.esc.stop.prevent="cancelEditing(msg)"
          />
          <div class="flex items-center justify-end gap-1.5">
            <Button
              size="xs"
              variant="ghost"
              class="gap-1"
              :disabled="busy"
              @click="cancelEditing(msg)"
            >
              <X class="size-3.5" />
              取消
            </Button>
            <Button
              size="xs"
              class="gap-1"
              :disabled="busy || !canSubmitEdit(msg)"
              @click="submitEditing(msg)"
            >
              <Check class="size-3.5" />
              保存并重发
            </Button>
          </div>
        </div>

        <div
          v-else
          class="max-w-[82%] min-w-0 flex flex-col items-end gap-1.5"
        >
          <div
            v-if="msg.images?.length"
            class="flex flex-wrap justify-end gap-1.5"
          >
            <ImagePreview
              v-for="(img, i) in msg.images"
              :key="i"
              :src="img"
              alt="消息附件"
              :gallery="msg.images"
              :index="i"
              class="max-w-44 max-h-44 rounded-xl border border-border/60"
            />
          </div>
          <span
            v-else-if="msg.hasImage"
            class="text-muted-foreground text-xs"
          >
            [图片附件]
          </span>

          <div
            v-if="msg.attachmentNames?.length"
            class="flex flex-wrap justify-end gap-1.5"
          >
            <span
              v-for="name in msg.attachmentNames"
              :key="name"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted/70 border border-border/70 text-xs text-muted-foreground"
            >
              <FileSpreadsheet class="size-3.5 text-brand shrink-0" />
              {{ name }}
            </span>
          </div>

          <div
            v-if="msg.text"
            class="px-3.5 py-2.5 rounded-2xl rounded-tr-sm bg-primary/10 text-foreground text-[13.5px] leading-relaxed whitespace-pre-wrap break-words"
          >
            {{ msg.text }}
          </div>

          <div
            v-if="msg.text || msg.images?.length || msg.hasImage"
            class="flex items-center gap-0.5 opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity"
          >
            <SimpleTooltip
              v-if="msg.text"
              :content="copiedId[msg.id] ? '已复制' : '复制'"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-foreground"
                aria-label="复制消息"
                @click="copyMessage(msg)"
              >
                <Check
                  v-if="copiedId[msg.id]"
                  class="size-3 text-emerald-600 dark:text-emerald-400"
                />
                <Copy
                  v-else
                  class="size-3"
                />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip
              v-if="canEditUser(msg)"
              content="编辑并重新发送"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-foreground"
                aria-label="编辑消息"
                :disabled="busy"
                @click="startEditing(msg)"
              >
                <Pencil class="size-3" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>
      </template>

      <!-- 助手消息：无边框流式排版，减少卡片嵌套 -->
      <template v-else>
        <div class="w-full min-w-0 flex flex-col gap-2">
          <!-- 工作过程: 思考与只读工具调用按时序交错 -->
          <div
            v-if="msg.process.length"
            class="msg-process relative pl-3.5"
            :class="{ 'is-thinking': hasReasoning(msg) && !msg.reasoningDone }"
          >
            <button
              v-if="hasReasoning(msg)"
              type="button"
              class="inline-flex items-center gap-1.5 mb-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
              @click="toggleThinking(msg)"
            >
              <BrainCircuit class="msg-think__icon size-3.5 shrink-0" />
              <span class="msg-think__title font-medium">{{ thinkLabel(msg) }}</span>
              <ChevronDown
                class="size-3 transition-transform duration-200"
                :class="{ 'rotate-180': isThinkingOpen(msg) }"
              />
            </button>

            <div class="flex flex-col gap-1.5">
              <template
                v-for="block in processBlocks(msg)"
                :key="block.id"
              >
                <div
                  v-if="block.type === 'reasoning' && isThinkingOpen(msg)"
                  class="p-2.5 rounded-lg bg-muted/45 border border-border/60 text-muted-foreground whitespace-pre-wrap break-words leading-relaxed text-xs"
                >
                  {{ block.text }}
                </div>
                <AssistantToolCallList
                  v-else-if="block.type === 'tools'"
                  :tools="block.tools"
                />
              </template>
            </div>
          </div>

          <!-- 首字等待态 -->
          <div
            v-if="msg.status === 'sending' && !msg.text && !msg.process.length"
            class="inline-flex items-center gap-1.5 h-6 px-0.5"
          >
            <span class="msg-typing__dot size-1.5 rounded-full bg-brand" />
            <span class="msg-typing__dot size-1.5 rounded-full bg-brand" />
            <span class="msg-typing__dot size-1.5 rounded-full bg-brand" />
          </div>

          <!-- 正文 -->
          <StreamingMarkdown
            v-if="msg.text"
            :content="msg.text"
            :streaming="msg.status === 'sending'"
          />

          <!-- 错误提示 -->
          <div
            v-if="msg.status === 'error'"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs"
          >
            <span class="flex-1 break-words">{{ msg.error ?? '请求出错，请稍后重试' }}</span>
            <Button
              size="xs"
              variant="outline"
              class="border-destructive/30 hover:bg-destructive/15 shrink-0"
              @click="emit('retry', msg.id)"
            >
              重试
            </Button>
          </div>

          <!-- 单条消息内多项待确认操作汇总 -->
          <div
            v-if="batchActions(msg).length >= 2"
            class="flex items-center justify-between gap-2 pt-1"
          >
            <span class="text-xs text-muted-foreground tabular-nums">
              共 {{ batchActions(msg).length }} 项待确认操作
            </span>
            <Popconfirm
              v-if="batchHighRisk(msg) && !batchRunning(msg)"
              title="确认全部执行"
              description="其中包含高风险操作，执行前请核对预览明细。"
              positive-text="确认全部执行"
              negative-text="取消"
              @positive-click="emit('confirm-all', msg.id)"
            >
              <template #trigger>
                <Button
                  size="xs"
                  variant="outline"
                  class="border-primary text-primary"
                >
                  全部执行 {{ batchActions(msg).length }} 项
                </Button>
              </template>
            </Popconfirm>
            <Button
              v-else
              size="xs"
              variant="outline"
              class="border-primary text-primary"
              :disabled="batchRunning(msg)"
              @click="emit('confirm-all', msg.id)"
            >
              全部执行 {{ batchActions(msg).length }} 项
            </Button>
          </div>

          <!-- 审批卡片 -->
          <AssistantActionCard
            v-for="action in msg.actions"
            :key="action.id"
            :action="action"
            @confirm="emit('confirm', msg.id, action.id)"
            @reject="emit('reject', msg.id, action.id)"
            @rollback="emit('rollback', msg.id, action.id)"
            @save="(patch) => emit('save', msg.id, action.id, patch)"
            @schedule="(ts) => emit('schedule', msg.id, action.id, ts)"
            @cancel-schedule="emit('cancel-schedule', msg.id, action.id)"
          />

          <!-- 轻量操作栏 + 弱化 Token 提示 -->
          <div
            v-if="msg.status !== 'sending' && (msg.text || msg.usage)"
            class="flex items-center gap-1 pt-0.5 text-muted-foreground opacity-65 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity"
          >
            <SimpleTooltip
              v-if="msg.text"
              :content="copiedId[msg.id] ? '已复制' : '复制回复'"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-foreground"
                aria-label="复制回复"
                @click="copyMessage(msg)"
              >
                <Check
                  v-if="copiedId[msg.id]"
                  class="size-3 text-emerald-600 dark:text-emerald-400"
                />
                <Copy
                  v-else
                  class="size-3"
                />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="重新生成">
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-foreground"
                aria-label="重新生成"
                :disabled="busy"
                @click="emit('rerun', msg.id)"
              >
                <RotateCw class="size-3" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip
              v-if="msg.usage"
              :content="formatUsageTooltip(msg)"
            >
              <span class="ml-1 text-[11px] text-muted-foreground/75 tabular-nums select-none cursor-default">
                {{ formatTokens(msg.usage.totalTokens) }} tokens
              </span>
            </SimpleTooltip>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.msg-process::before {
  content: '';
  position: absolute;
  left: 2px;
  top: 4px;
  bottom: 4px;
  width: 2px;
  border-radius: 1px;
  background: var(--border, rgba(128, 128, 128, 0.22));
}
.msg-process.is-thinking::before {
  background: linear-gradient(var(--brand, #23ade5), var(--border, rgba(128, 128, 128, 0.22)));
}
.msg-process.is-thinking .msg-think__icon {
  color: var(--brand, #23ade5);
  animation: msg-think-pulse 1.6s ease-in-out infinite;
}
.msg-process.is-thinking .msg-think__title {
  color: var(--brand, #23ade5);
}
@keyframes msg-think-pulse {
  0%,
  100% {
    opacity: 0.5;
    transform: scale(0.95);
  }
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}
.msg-typing__dot {
  opacity: 0.35;
  animation: msg-typing-bounce 1.3s ease-in-out infinite;
}
.msg-typing__dot:nth-child(2) {
  animation-delay: 0.18s;
}
.msg-typing__dot:nth-child(3) {
  animation-delay: 0.36s;
}
@keyframes msg-typing-bounce {
  0%,
  70%,
  100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  35% {
    opacity: 1;
    transform: translateY(-3px);
  }
}
</style>
