<script setup lang="ts">
import { ImagePlus, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import QuestionThreadContext from '@/domains/question-box/QuestionThreadContext.vue'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import RichMessageText from '@/shared/components/RichMessageText.vue'
import VoiceAudioPlayer from '@/shared/components/VoiceAudioPlayer.vue'
import VoiceRecorderField from '@/shared/components/VoiceRecorderField.vue'
import type { RecordedVoice } from '@/shared/composables/useVoiceRecorder'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Textarea } from '@/shared/ui/textarea'
import { useMessage } from '@/shared/utils'
import { useQuestionBox } from '@/domains/question-box/useQuestionBox'

const MAX_REPLY_IMAGES = 9
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const QUICK_PHRASES = ['收到啦，谢谢提问！', '直播间已经读过啦~', '好问题，安排上了！']

interface PendingImage {
  file: File
  previewUrl: string
}

const show = defineModel<boolean>('show', { required: true })
const useQB = useQuestionBox()
const message = useMessage()

const replyMessage = ref('')
const publishReply = ref(false)
const pendingImages = ref<PendingImage[]>([])
const pendingVoice = ref<RecordedVoice | null>(null)
const removeExistingVoice = ref(false)
const isVoiceRecording = ref(false)
const voiceRecorderRef = ref<InstanceType<typeof VoiceRecorderField>>()
const fileInputRef = ref<HTMLInputElement>()
const threadContext = computed(() => (useQB.currentQuestion ? useQB.threadContext(useQB.currentQuestion) : []))

const existingAnswerVoiceUrl = computed(() =>
  removeExistingVoice.value ? null : useQB.currentQuestion?.answerVoice?.path || null,
)
const canSubmitReply = computed(
  () =>
    !useQB.isRepling &&
    !isVoiceRecording.value &&
    Boolean(replyMessage.value.trim() || pendingVoice.value || existingAnswerVoiceUrl.value),
)

function draftKey(id: number) {
  return `vtsuru-qa-reply-draft:${id}`
}

function revokePendingImages() {
  for (const item of pendingImages.value) {
    URL.revokeObjectURL(item.previewUrl)
  }
  pendingImages.value = []
}

watch(show, (open) => {
  if (open && useQB.currentQuestion) {
    publishReply.value = false
    revokePendingImages()
    pendingVoice.value = null
    removeExistingVoice.value = false
    voiceRecorderRef.value?.clear()
    const savedDraft = localStorage.getItem(draftKey(useQB.currentQuestion.id))
    replyMessage.value = savedDraft ?? useQB.currentQuestion.answer?.message ?? ''
  } else if (!open) {
    revokePendingImages()
    pendingVoice.value = null
    removeExistingVoice.value = false
    voiceRecorderRef.value?.clear()
  }
})

watch(replyMessage, (val) => {
  const id = useQB.currentQuestion?.id
  if (!show.value || !id) return
  if (val.trim()) {
    localStorage.setItem(draftKey(id), val)
  } else {
    localStorage.removeItem(draftKey(id))
  }
})

function appendFiles(fileList: FileList | File[]) {
  const incoming = Array.from(fileList)
  for (const file of incoming) {
    if (!file.type.startsWith('image/')) {
      message.warning(`「${file.name}」不是有效的图片格式`)
      continue
    }
    if (file.size > MAX_IMAGE_SIZE) {
      message.warning(`图片「${file.name}」不能超过 10MB`)
      continue
    }
    if (pendingImages.value.length >= MAX_REPLY_IMAGES) {
      message.warning(`最多只能附加 ${MAX_REPLY_IMAGES} 张图片`)
      break
    }
    pendingImages.value.push({
      file,
      previewUrl: URL.createObjectURL(file),
    })
  }
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) {
    appendFiles(input.files)
  }
  input.value = ''
}

function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return
  const files: File[] = []
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile()
      if (f) files.push(f)
    }
  }
  if (files.length) appendFiles(files)
}

function removePendingImage(index: number) {
  const [removed] = pendingImages.value.splice(index, 1)
  if (removed) URL.revokeObjectURL(removed.previewUrl)
}

function applyQuickPhrase(phrase: string) {
  replyMessage.value = replyMessage.value.trim() ? `${replyMessage.value.trim()}\n${phrase}` : phrase
}

async function submitReply() {
  if (!useQB.currentQuestion || !canSubmitReply.value) return
  const question = useQB.currentQuestion
  const targetId = question.id
  const shouldPublish = publishReply.value && !question.isPublic && question.senderAllowsPublic !== false
  const ok = await useQB.reply(
    targetId,
    replyMessage.value.trim(),
    pendingImages.value.map((p) => p.file),
    {
      voice: pendingVoice.value?.file ?? null,
      voiceDurationSeconds: pendingVoice.value?.durationSeconds,
      removeVoice: removeExistingVoice.value && !pendingVoice.value,
    },
  )
  if (ok) {
    localStorage.removeItem(draftKey(targetId))
    revokePendingImages()
    pendingVoice.value = null
    removeExistingVoice.value = false
    voiceRecorderRef.value?.clear()
    show.value = false
    if (shouldPublish) {
      const updated = useQB.recieveQuestions.find((item) => item.id === targetId)
      if (updated && !updated.isPublic) await useQB.setPublic(updated, true)
    }
  }
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    void submitReply()
  }
}

onBeforeUnmount(revokePendingImages)
</script>

<template>
  <Dialog v-model:open="show">
    <DialogContent class="max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin">
      <DialogHeader>
        <DialogTitle class="text-sm">{{ useQB.currentQuestion?.answer ? '修改回复' : '回复提问' }}</DialogTitle>
      </DialogHeader>

      <template v-if="useQB.currentQuestion">
        <div class="space-y-3 py-1">
          <div class="flex-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-muted-foreground shrink-0">正在回复给：</span>
              <span class="font-semibold text-foreground truncate">
                {{ useQB.currentQuestion.isAnonymous ? useQB.currentQuestion.anonymousName || '匿名用户' : useQB.currentQuestion.sender?.name || '观众' }}
              </span>
            </div>
            <span
              v-if="useQB.currentQuestion.tag"
              class="text-[11px] text-muted-foreground shrink-0"
            >
              #{{ useQB.currentQuestion.tag }}
            </span>
          </div>

          <QuestionThreadContext
            v-if="threadContext.length"
            :items="threadContext"
            answer-label="我的回复"
            class="max-h-36 overflow-y-auto scrollbar-thin"
          />

          <div
            v-if="useQB.currentQuestion.question?.message?.trim()"
            class="p-3 rounded-lg bg-muted/40 text-xs text-foreground max-h-44 overflow-y-auto scrollbar-thin border border-border"
          >
            <RichMessageText
              :text="useQB.currentQuestion.question?.message"
              compact-links
              message-class="text-xs text-foreground leading-relaxed"
            />
          </div>

          <VoiceAudioPlayer
            v-if="useQB.currentQuestion.questionVoice?.path"
            :src="useQB.currentQuestion.questionVoice.path"
            :duration-seconds="useQB.currentQuestion.questionVoiceDurationSeconds"
            :transcript="useQB.currentQuestion.questionVoiceTranscript"
            :transcript-status="useQB.currentQuestion.questionVoiceTranscriptStatus"
            compact
            label="提问语音"
          />

          <div
            v-if="useQB.currentQuestion.questionImages && useQB.currentQuestion.questionImages.length > 0"
            class="flex items-center gap-2 flex-wrap"
          >
            <ImagePreview
              v-for="(img, imgIdx) in useQB.currentQuestion.questionImages"
              :key="img.id || imgIdx"
              :src="img.path || ''"
              :alt="img.name || '提问附图'"
              :gallery="useQB.currentQuestion.questionImages"
              :index="imgIdx"
              class="h-16 w-20"
            />
          </div>

          <Separator />

          <div class="space-y-2">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[11px] text-muted-foreground">快捷短语：</span>
              <Button
                v-for="phrase in QUICK_PHRASES"
                :key="phrase"
                type="button"
                variant="outline"
                size="xs"
                @click="applyQuickPhrase(phrase)"
              >
                {{ phrase }}
              </Button>
              <AssistantTriggerButton
                v-if="useQB.currentQuestion"
                size="xs"
                label="AI 起草回复"
                tooltip="结合你的人设口吻为当前提问起草回复方案"
                entity-type="qa"
                :entity-id="String(useQB.currentQuestion.id)"
                :entity-label="`提问 #${useQB.currentQuestion.id}`"
                :extra="{ question: (useQB.currentQuestion.question?.message || '').slice(0, 120) }"
                :prompt="`帮我按我的人设口吻为提问 #${useQB.currentQuestion.id} 起草一条回复`"
                @before-open="show = false"
              />
            </div>

            <Textarea
              v-model="replyMessage"
              placeholder="请输入回复内容（支持纯语音、粘贴图片、Ctrl + Enter 快捷发送，草稿自动暂存）..."
              maxlength="10000"
              :rows="5"
              @keydown="handleKeydown"
              @paste="onPaste"
            />

            <VoiceRecorderField
              ref="voiceRecorderRef"
              :max-duration-seconds="120"
              :disabled="useQB.isRepling"
              :remove-disabled="useQB.isRepling"
              :existing-voice-url="existingAnswerVoiceUrl"
              :existing-duration-seconds="useQB.currentQuestion.answerVoiceDurationSeconds"
              compact
              label="录制语音回复"
              @change="(voice) => (pendingVoice = voice)"
              @recording-change="(recording) => (isVoiceRecording = recording)"
              @remove-existing="removeExistingVoice = true"
              @error="(msg) => message.error(msg)"
            />

            <div class="flex-between gap-2 text-[11px] text-muted-foreground">
              <div class="flex items-center gap-2">
                <input
                  ref="fileInputRef"
                  type="file"
                  accept="image/*"
                  multiple
                  class="hidden"
                  @change="onFileChange"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  class="gap-1"
                  :disabled="pendingImages.length >= MAX_REPLY_IMAGES"
                  @click="fileInputRef?.click()"
                >
                  <ImagePlus class="size-3.5" />
                  添加附图 ({{ pendingImages.length }}/{{ MAX_REPLY_IMAGES }})
                </Button>
                <span
                  v-if="useQB.currentQuestion.answerImages?.length && !pendingImages.length"
                  class="text-muted-foreground"
                >
                  已附 {{ useQB.currentQuestion.answerImages.length }} 张图（上传新图将替换）
                </span>
              </div>
              <span class="tabular-nums">{{ replyMessage.length }} / 10000</span>
            </div>

            <div
              v-if="pendingImages.length > 0"
              class="flex items-center gap-2 flex-wrap pt-1"
            >
              <div
                v-for="(item, idx) in pendingImages"
                :key="item.previewUrl"
                class="relative group rounded-md overflow-hidden border border-border size-16 bg-muted/40"
              >
                <img
                  :src="item.previewUrl"
                  alt=""
                  class="size-full object-cover"
                />
                <button
                  type="button"
                  aria-label="移除图片"
                  class="absolute top-0.5 right-0.5 size-4 rounded-full bg-black/70 text-white flex-center opacity-90 hover:opacity-100"
                  @click="removePendingImage(idx)"
                >
                  <X class="size-2.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <SettingRow
          v-if="!useQB.currentQuestion.isPublic"
          v-model="publishReply"
          type="switch"
          variant="compact"
          title="同时设为公开展示"
          :disabled="useQB.currentQuestion.senderAllowsPublic === false || useQB.isRepling"
          :description="useQB.currentQuestion.senderAllowsPublic === false ? '提问者选择了不公开' : undefined"
        />
        <DialogFooter class="flex-between sm:justify-between w-full pt-2">
          <span class="text-[11px] text-muted-foreground">按 Ctrl + Enter 快捷发送</span>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              @click="show = false"
            >
              取消
            </Button>
            <Button
              :disabled="!canSubmitReply"
              :loading="useQB.isRepling"
              @click="submitReply"
            >
              {{ useQB.currentQuestion?.answer ? '保存修改' : '发送回复' }}
            </Button>
          </div>
        </DialogFooter>
      </template>
    </DialogContent>
  </Dialog>
</template>
