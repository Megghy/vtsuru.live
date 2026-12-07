<script setup lang="ts">
import { FileSpreadsheet, Image as ImageIcon, Mic, MicOff, Send, Square, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useFilePicker, validatePickedFiles } from '@/shared/composables/useFilePicker'
import { Button } from '@/shared/ui/button'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { toast } from '@/shared/utils'

import type { AssistantTextAttachment } from '../api/assistant'
import { useAssistantStore } from '../store/useAssistantStore'

const props = defineProps<{ loading: boolean }>()
const emit = defineEmits<{
  (e: 'send', text: string, images: string[], attachments: AssistantTextAttachment[]): void
  (e: 'stop'): void
}>()

const store = useAssistantStore()
const text = computed({
  get: () => store.draftText,
  set: (val: string) => {
    store.draftText = val
  },
})
/** 待发送图片 (base64 data URL) */
const images = computed(() => store.draftImages)
/** 待发送文本/表格文件 (CSV / TXT / JSON / MD) */
const attachments = computed(() => store.draftAttachments)
const textareaRef = ref<{ $el?: HTMLElement; focus?: () => void } | null>(null)

function resolveNativeTextarea(): HTMLTextAreaElement | null {
  const el = textareaRef.value?.$el
  if (!el) return null
  return el instanceof HTMLTextAreaElement ? el : el.querySelector('textarea')
}

function resizeTextarea() {
  const el = resolveNativeTextarea()
  if (!el) return
  el.style.height = 'auto'
  const nextHeight = Math.min(Math.max(el.scrollHeight, 38), 144)
  el.style.height = `${nextHeight}px`
}

watch(text, () => {
  void nextTick(resizeTextarea)
})

onMounted(() => {
  void nextTick(resizeTextarea)
})

async function fill(value: string) {
  text.value = value
  await nextTick()
  resizeTextarea()
  const el = resolveNativeTextarea()
  if (el) {
    el.focus()
    el.selectionStart = el.selectionEnd = value.length
    el.scrollTop = el.scrollHeight
  } else {
    textareaRef.value?.focus?.()
  }
}

defineExpose({ fill })

const MAX_IMAGES = 5
const MAX_IMAGE_SIZE = 8 * 1024 * 1024
const MAX_ATTACHMENTS = 3
const MAX_ATTACHMENT_SIZE = 512 * 1024

function submit() {
  const value = text.value.trim()
  if ((!value && !images.value.length && !attachments.value.length) || props.loading) return
  emit('send', value, [...images.value], [...attachments.value])
  store.draftText = ''
  store.draftImages = []
  store.draftAttachments = []
  void nextTick(resizeTextarea)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submit()
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function addImages(files: File[]) {
  const valid = validatePickedFiles(files, {
    accept: 'image/*',
    maxSize: MAX_IMAGE_SIZE,
    maxFiles: MAX_IMAGES - images.value.length,
  })
  for (const file of valid) {
    images.value.push(await readAsDataUrl(file))
  }
}

async function addTextAttachments(files: File[]) {
  const remaining = MAX_ATTACHMENTS - attachments.value.length
  if (remaining <= 0) {
    toast.warning(`单次最多上传 ${MAX_ATTACHMENTS} 个文本文件`)
    return
  }
  for (const file of files.slice(0, remaining)) {
    if (file.size > MAX_ATTACHMENT_SIZE) {
      toast.warning(`文件「${file.name}」超过 512KB，已跳过`)
      continue
    }
    const content = await file.text()
    attachments.value.push({
      name: file.name,
      content,
      mimeType: file.type || 'text/plain',
    })
  }
}

const { open: openImagePicker } = useFilePicker({
  accept: 'image/*',
  multiple: true,
  maxSize: MAX_IMAGE_SIZE,
  resolveOptions: () => ({
    maxFiles: MAX_IMAGES - images.value.length,
  }),
  onSelect: addImages,
})

const { open: openFilePicker } = useFilePicker({
  accept: '.csv,.txt,.md,.json,.tsv,text/csv,text/plain,application/json',
  multiple: true,
  maxSize: MAX_ATTACHMENT_SIZE,
  resolveOptions: () => ({
    maxFiles: MAX_ATTACHMENTS - attachments.value.length,
  }),
  onSelect: addTextAttachments,
})

function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return
  const imgFiles: File[] = []
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile()
      if (f) imgFiles.push(f)
    }
  }
  if (imgFiles.length) {
    e.preventDefault()
    void addImages(imgFiles)
  }
}

function removeImage(index: number) {
  images.value.splice(index, 1)
}

function removeAttachment(index: number) {
  attachments.value.splice(index, 1)
}

const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
const speechSupported = !!SpeechRecognitionCtor
const listening = ref(false)
let recognition: any = null
let speechBaseText = ''

function toggleSpeech() {
  if (!speechSupported || props.loading) return
  if (listening.value) {
    recognition?.stop()
    return
  }

  recognition = new SpeechRecognitionCtor()
  recognition.lang = 'zh-CN'
  recognition.continuous = true
  recognition.interimResults = true
  speechBaseText = text.value ? text.value.trimEnd() + ' ' : ''

  recognition.onresult = (e: any) => {
    let transcript = ''
    for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript
    text.value = speechBaseText + transcript
  }
  recognition.onend = () => {
    listening.value = false
  }
  recognition.onerror = () => {
    listening.value = false
  }

  listening.value = true
  recognition.start()
}

onBeforeUnmount(() => recognition?.abort())
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      v-if="images.length || attachments.length"
      class="flex flex-wrap items-center gap-2 py-1"
    >
      <div
        v-for="(img, i) in images"
        :key="`img-${i}`"
        class="relative shrink-0 size-14 rounded-md overflow-hidden border border-border"
      >
        <ImagePreview
          :src="img"
          :alt="`图片附件 ${i + 1}`"
          :gallery="images"
          :index="i"
          wrapper-class="block size-full"
        >
          <template #default="{ open, thumbSrc, onError }">
            <button
              type="button"
              class="block size-full cursor-zoom-in p-0 border-0 bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
              :aria-label="`放大查看图片 ${i + 1}`"
              @click="open()"
            >
              <img
                :src="thumbSrc || undefined"
                alt="附件"
                class="size-full object-cover block"
                @error="onError"
              />
            </button>
          </template>
        </ImagePreview>
        <Button
          variant="ghost"
          size="none"
          class="z-10 absolute top-0.5 right-0.5 size-4 rounded-full bg-black/65 text-white hover:bg-black/85"
          aria-label="移除图片"
          @click.stop="removeImage(i)"
        >
          <X class="size-3" />
        </Button>
      </div>

      <div
        v-for="(att, i) in attachments"
        :key="`att-${i}`"
        class="inline-flex items-center gap-1.5 max-w-[200px] px-2 py-1 rounded-md border border-border bg-muted/60 text-xs text-foreground"
      >
        <FileSpreadsheet class="size-3.5 text-brand shrink-0" />
        <span class="truncate">{{ att.name }}</span>
        <Button
          variant="ghost"
          size="none"
          class="size-4 rounded-full text-muted-foreground hover:text-foreground shrink-0"
          aria-label="移除文件"
          @click="removeAttachment(i)"
        >
          <X class="size-3" />
        </Button>
      </div>
    </div>

    <div class="flex gap-1.5 items-end">
      <SimpleTooltip :content="`添加图片 (可粘贴截图)，最多 ${MAX_IMAGES} 张`">
        <Button
          variant="ghost"
          size="icon-sm"
          class="rounded-full text-muted-foreground shrink-0"
          aria-label="添加图片"
          :disabled="loading || images.length >= MAX_IMAGES"
          @click="openImagePicker()"
        >
          <ImageIcon class="size-4" />
        </Button>
      </SimpleTooltip>

      <SimpleTooltip :content="`上传 CSV/TXT/JSON/MD 文件 (歌单/发货单/排班)，最多 ${MAX_ATTACHMENTS} 个`">
        <Button
          variant="ghost"
          size="icon-sm"
          class="rounded-full text-muted-foreground shrink-0"
          aria-label="上传文本或表格文件"
          :disabled="loading || attachments.length >= MAX_ATTACHMENTS"
          @click="openFilePicker()"
        >
          <FileSpreadsheet class="size-4" />
        </Button>
      </SimpleTooltip>

      <SimpleTooltip
        v-if="speechSupported"
        :content="listening ? '点击停止语音输入' : '语音输入 (说话转文字)'"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          class="rounded-full text-muted-foreground shrink-0"
          :class="{ 'composer-mic-on text-primary!': listening }"
          aria-label="语音输入"
          :disabled="loading"
          @click="toggleSpeech"
        >
          <MicOff
            v-if="listening"
            class="size-4"
          />
          <Mic
            v-else
            class="size-4"
          />
        </Button>
      </SimpleTooltip>

      <Textarea
        ref="textareaRef"
        v-model="text"
        rows="1"
        placeholder="描述需求，粘贴截图或上传 CSV/文本文件"
        :disabled="loading"
        class="flex-1 min-w-0 min-h-[38px] max-h-36 resize-none py-2 leading-5 bg-inset/70"
        @keydown="onKeydown"
        @paste="onPaste"
      />

      <Button
        v-if="loading"
        variant="destructive"
        class="h-[38px] px-3 flex items-center gap-1 shrink-0"
        @click="emit('stop')"
      >
        <Square class="size-3.5" />
        停止
      </Button>
      <Button
        v-else
        class="h-[38px] px-3 flex items-center gap-1 shrink-0"
        :disabled="!text.trim() && !images.length && !attachments.length"
        @click="submit"
      >
        <Send class="size-3.5" />
        发送
      </Button>
    </div>
  </div>
</template>

<style scoped>
.composer-mic-on {
  animation: composer-mic-pulse 1.4s ease-in-out infinite;
}
@keyframes composer-mic-pulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.15);
    opacity: 0.75;
  }
}
</style>
