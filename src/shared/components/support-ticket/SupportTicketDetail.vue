<script setup lang="ts">
import { ArrowLeft, Bot, Check, CheckCircle2, Copy, Globe, Mail, Send, Settings } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { ACCOUNT } from '@/api/account'
import type { SupportTicketDetail } from '@/api/client-types'
import { SupportTicketAuthorType, SupportTicketSource, SupportTicketStatus } from '@/api/generated/model'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import {
  addSupportTicketMessage,
  resolveSupportTicket,
  updateSupportTicketPreferences,
} from '@/shared/services/supportTickets'
import {
  extractPastedImageFiles,
  formatTicketRelativeTime,
  imagesForMessage,
  isOwnTicketMessage,
  SUPPORT_TICKET_MAX_IMAGES,
  supportTicketStatusMeta,
  supportTicketTypeLabel,
} from '@/shared/supportTicket'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { ImagePreview } from '@/shared/ui/image-preview'
import {
  createLocalImageItem,
  getPendingUploadFiles,
  ImageUpload,
  type UploadImageItem,
} from '@/shared/ui/image-upload'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Spin } from '@/shared/ui/spin'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, getUserErrorMessage, toast } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    ticket?: SupportTicketDetail
    loading: boolean
    editable: boolean
    alwaysShowBack?: boolean
  }>(),
  {
    alwaysShowBack: false,
  },
)

const emit = defineEmits<{
  back: []
  refresh: []
}>()

const router = useRouter()
const reply = ref('')
const replyFiles = ref<UploadImageItem[]>([])
const sending = ref(false)
const resolving = ref(false)
const savingPreferences = ref(false)
const showPreferences = ref(false)
const isPublic = ref(false)
const emailOnStaffReply = ref(false)
const copiedLink = ref(false)
const timeline = ref<HTMLElement>()
let copiedTimer: ReturnType<typeof setTimeout> | undefined

const messages = computed(() => props.ticket?.messages ?? [])
const canSend = computed(() => Boolean(reply.value.trim() || replyFiles.value.length))
const statusMeta = computed(() => (props.ticket ? supportTicketStatusMeta[props.ticket.status] : undefined))
const hasVerifiedEmail = computed(() => Boolean(ACCOUNT.value?.isEmailVerified))

watch(
  () => props.ticket?.id,
  (nextId, prevId) => {
    if (prevId !== undefined && nextId !== prevId) {
      reply.value = ''
      replyFiles.value = []
      showPreferences.value = false
    }
  },
)

watch(
  () => props.ticket,
  async (ticket) => {
    if (!ticket) return
    isPublic.value = ticket.isPublic
    emailOnStaffReply.value = ticket.emailOnStaffReply
    await nextTick()
    timeline.value?.scrollTo({ top: timeline.value.scrollHeight })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})

function authorLabel(authorType: SupportTicketAuthorType) {
  if (authorType === SupportTicketAuthorType.Staff) return '站长'
  if (authorType === SupportTicketAuthorType.System) return '状态更新'
  return props.editable ? '我' : '用户'
}

function handleReplyPaste(event: ClipboardEvent) {
  if (sending.value) return
  const { files, truncated } = extractPastedImageFiles(event, replyFiles.value.length, SUPPORT_TICKET_MAX_IMAGES)
  if (!files.length) {
    if (truncated) toast.warning(`每条回复最多附带 ${SUPPORT_TICKET_MAX_IMAGES} 张图片`)
    return
  }
  event.preventDefault()
  replyFiles.value = [...replyFiles.value, ...files.map((file) => createLocalImageItem(file))]
  if (truncated) {
    toast.warning(`已粘贴 ${files.length} 张图片，超出上限（最多 ${SUPPORT_TICKET_MAX_IMAGES} 张）的部分已忽略`)
  }
}

async function copyTicketLink() {
  if (!props.ticket) return
  const url = `${window.location.origin}/feedback/${props.ticket.id}`
  const ok = await copyToClipboard(url, `已复制工单 #${props.ticket.id} 链接`)
  if (!ok) return
  copiedLink.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedLink.value = false
  }, 1500)
}

async function sendReply() {
  const targetTicketId = props.ticket?.id
  const content = reply.value.trim()
  const filesToUpload = getPendingUploadFiles(replyFiles.value)
  if (!targetTicketId || (!content && !filesToUpload.length)) return
  sending.value = true
  try {
    const uploaded = filesToUpload.length ? await uploadFiles(filesToUpload, FileStore.Tickets) : []
    await addSupportTicketMessage(
      targetTicketId,
      content,
      uploaded.map((file) => file.id),
    )
    if (props.ticket?.id === targetTicketId) {
      reply.value = ''
      replyFiles.value = []
    }
    emit('refresh')
  } catch (error) {
    toast.error(getUserErrorMessage(error, '发送回复失败'))
  } finally {
    sending.value = false
  }
}

async function resolve() {
  const targetTicketId = props.ticket?.id
  if (!targetTicketId) return
  resolving.value = true
  try {
    await resolveSupportTicket(targetTicketId)
    toast.success('工单已标记为已解决')
    emit('refresh')
  } catch (error) {
    toast.error(getUserErrorMessage(error, '更新工单状态失败'))
  } finally {
    resolving.value = false
  }
}

async function savePreferences() {
  const targetTicketId = props.ticket?.id
  if (!targetTicketId) return
  savingPreferences.value = true
  try {
    await updateSupportTicketPreferences(targetTicketId, {
      isPublic: isPublic.value,
      emailOnStaffReply: emailOnStaffReply.value,
    })
    showPreferences.value = false
    toast.success('工单设置已保存')
    emit('refresh')
  } catch (error) {
    toast.error(getUserErrorMessage(error, '保存工单设置失败'))
  } finally {
    savingPreferences.value = false
  }
}

function goEmailSetting() {
  showPreferences.value = false
  void router.push({ name: 'manage-index', query: { tab: 'setting' } })
}

function formatRelative(time: number) {
  return formatTicketRelativeTime(time)
}
</script>

<template>
  <section class="flex flex-col min-w-0 min-h-0 h-full overflow-hidden border border-border/80 rounded-lg bg-card">
    <div
      v-if="loading"
      class="flex-1 py-16 flex-center"
    >
      <Spin />
    </div>
    <Empty
      v-else-if="!ticket"
      class="flex-1 py-16"
      description="从左侧选择一个工单查看详情"
    />
    <template v-else>
      <header class="shrink-0 flex items-start justify-between gap-3 px-4 py-3 border-b border-border/60">
        <div class="flex items-start gap-2 min-w-0">
          <Button
            v-if="alwaysShowBack"
            variant="ghost"
            size="xs"
            class="gap-1 -ml-1.5 mt-0.5 text-muted-foreground shrink-0"
            aria-label="返回列表"
            @click="emit('back')"
          >
            <ArrowLeft class="size-3.5" />
            <span class="hidden sm:inline">返回列表</span>
          </Button>
          <Button
            v-else
            variant="ghost"
            size="icon-sm"
            class="-ml-1.5 text-muted-foreground shrink-0 md:hidden"
            aria-label="返回工单列表"
            @click="emit('back')"
          >
            <ArrowLeft class="size-4" />
          </Button>

          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-sm font-semibold text-foreground wrap-anywhere m-0">{{ ticket.title }}</h2>
              <Badge
                v-if="statusMeta"
                :variant="statusMeta.badgeVariant"
                size="xs"
              >
                {{ statusMeta.label }}
              </Badge>
            </div>
            <div class="flex items-center gap-2 text-muted-foreground text-[11px] flex-wrap tabular-nums">
              <span class="font-mono">#{{ ticket.id }}</span>
              <span>· {{ supportTicketTypeLabel(ticket.type) }}</span>
              <span
                v-if="ticket.source === SupportTicketSource.Assistant"
                class="inline-flex items-center gap-0.5"
              >
                · <Bot class="size-3" /> AI 助手
              </span>
              <span
                v-if="ticket.isPublic"
                class="inline-flex items-center gap-0.5"
              >
                · <Globe class="size-3" /> 公开
              </span>
              <span
                v-if="editable && ticket.emailOnStaffReply"
                class="inline-flex items-center gap-0.5"
              >
                · <Mail class="size-3" /> 邮件提醒
              </span>
              <span v-if="formatRelative(ticket.createTime)">· 创建于 {{ formatRelative(ticket.createTime) }}</span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <SimpleTooltip :content="copiedLink ? '已复制链接' : '复制工单链接'">
            <Button
              variant="ghost"
              size="icon-sm"
              class="text-muted-foreground"
              aria-label="复制工单链接"
              @click="copyTicketLink"
            >
              <Check
                v-if="copiedLink"
                class="size-3.5 text-emerald-500"
              />
              <Copy
                v-else
                class="size-3.5"
              />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip
            v-if="editable"
            content="工单设置"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              class="text-muted-foreground"
              aria-label="工单设置"
              @click="showPreferences = true"
            >
              <Settings class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </header>

      <div
        ref="timeline"
        class="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 text-xs"
      >
        <div
          v-for="(item, index) in messages"
          :key="item.id"
          class="flex flex-col gap-1"
          :class="{
            'items-end': isOwnTicketMessage(editable, item.authorType),
            'items-start':
              !isOwnTicketMessage(editable, item.authorType) && item.authorType !== SupportTicketAuthorType.System,
            'items-center py-1.5 text-muted-foreground text-[11px]': item.authorType === SupportTicketAuthorType.System,
          }"
        >
          <template v-if="item.authorType === SupportTicketAuthorType.System">
            <div class="inline-flex items-center gap-2 rounded-full bg-muted/60 px-2.5 py-0.5 tabular-nums">
              <span>{{ item.content }}</span>
              <span
                v-if="formatRelative(item.createTime)"
                class="opacity-70"
              >
                {{ formatRelative(item.createTime) }}
              </span>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center gap-1.5 text-muted-foreground text-[11px] tabular-nums">
              <strong class="font-medium text-foreground">{{ authorLabel(item.authorType) }}</strong>
              <span v-if="formatRelative(item.createTime)">{{ formatRelative(item.createTime) }}</span>
            </div>
            <div
              class="p-3 rounded-lg border max-w-[85%] space-y-2 leading-relaxed whitespace-pre-wrap break-words"
              :class="
                isOwnTicketMessage(editable, item.authorType)
                  ? 'bg-primary/10 border-primary/20 text-foreground'
                  : item.authorType === SupportTicketAuthorType.Staff
                    ? 'bg-brand/8 border-brand/25 text-foreground'
                    : 'bg-muted/40 border-border text-foreground'
              "
            >
              <div
                v-if="imagesForMessage(ticket, item, index).length"
                class="flex flex-wrap gap-1.5"
              >
                <ImagePreview
                  v-for="(image, imgIdx) in imagesForMessage(ticket, item, index)"
                  :key="image.id"
                  :src="image.path"
                  :alt="image.name || '工单附件'"
                  :gallery="imagesForMessage(ticket, item, index)"
                  :index="imgIdx"
                  class="size-16"
                />
              </div>
              <p
                v-if="item.content"
                class="m-0 text-xs"
              >
                {{ item.content }}
              </p>
            </div>
          </template>
        </div>
      </div>

      <footer
        v-if="editable"
        class="shrink-0 px-4 py-3 border-t border-border/60 bg-muted/15 space-y-2 text-xs"
      >
        <ImageUpload
          v-model="replyFiles"
          :max-files="SUPPORT_TICKET_MAX_IMAGES"
          :disabled="sending"
          size="xs"
        />

        <Textarea
          v-model="reply"
          rows="2"
          maxlength="5000"
          placeholder="补充信息或回复站长（支持粘贴截图，Ctrl+Enter 发送）"
          class="resize-none bg-background"
          @paste="handleReplyPaste"
          @keydown.ctrl.enter.prevent="sendReply"
          @keydown.meta.enter.prevent="sendReply"
        />

        <div class="flex-between gap-2">
          <Popconfirm
            v-if="ticket.status !== SupportTicketStatus.Resolved"
            title="确认解决?"
            positive-text="确认解决"
            negative-text="取消"
            @positive-click="resolve"
          >
            <template #trigger>
              <Button
                variant="outline"
                class="gap-1.5 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
                :disabled="resolving"
              >
                <CheckCircle2 class="size-3.5" />
                <span>问题已解决</span>
              </Button>
            </template>
            标记后仍可通过回复重新打开工单。
          </Popconfirm>
          <div v-else />

          <Button
            class="gap-1.5"
            :disabled="!canSend || sending"
            @click="sendReply"
          >
            <Send class="size-3.5" />
            <span>回复</span>
          </Button>
        </div>
      </footer>
    </template>

    <Dialog v-model:open="showPreferences">
      <DialogContent class="sm:max-w-md p-4 space-y-3">
        <DialogHeader class="pb-2 border-b border-border/60">
          <DialogTitle class="text-sm">工单设置</DialogTitle>
        </DialogHeader>

        <div class="space-y-3 text-xs">
          <label class="flex items-start gap-2 cursor-pointer">
            <Checkbox
              v-model:checked="isPublic"
              class="mt-0.5"
            />
            <div class="flex flex-col gap-0.5">
              <span class="font-medium text-foreground">公开此工单</span>
              <span class="text-muted-foreground text-[11px]">
                其他人可以查看工单内容和处理进度，不会公开你的身份信息。
              </span>
            </div>
          </label>

          <label class="flex items-start gap-2 cursor-pointer">
            <Checkbox
              v-model:checked="emailOnStaffReply"
              class="mt-0.5"
            />
            <div class="flex flex-col gap-0.5">
              <span class="font-medium text-foreground">站长回复时发送邮件</span>
              <span class="text-muted-foreground text-[11px]">站内通知不受此选项影响。</span>
              <span
                v-if="emailOnStaffReply && !hasVerifiedEmail"
                class="text-amber-600 dark:text-amber-400 text-[11px]"
              >
                当前账号尚未验证邮箱，验证后才会收到邮件通知。
                <button
                  type="button"
                  class="underline font-medium cursor-pointer"
                  @click.prevent="goEmailSetting"
                >
                  前往验证
                </button>
              </span>
            </div>
          </label>
        </div>

        <DialogFooter class="pt-2 border-t border-border/60">
          <Button
            variant="outline"
            @click="showPreferences = false"
          >
            取消
          </Button>
          <Button
            :disabled="savingPreferences"
            @click="savePreferences"
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>
