<script setup lang="ts">
import { ArrowUp, FileSpreadsheet, Image as ImageIcon, Mic, MicOff, Square, X } from 'lucide-vue-next'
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
const images = computed(() => store.draftImages)
const attachments = computed(() => store.draftAttachments)
const textareaRef = ref<{ $el?: HTMLElement; focus?: () => void } | null>(null)

const MAX_IMAGES = 5
const MAX_IMAGE_SIZE = 8 * 1024 * 1024
const MAX_ATTACHMENTS = 3
const MAX_ATTACHMENT_SIZE = 512 * 1024
const TEXT_EXT_RE = /\.(?:csv|txt|md|json|tsv)$/i

const canSubmit = computed(
  () => !props.loading && Boolean(text.value.trim() || images.value.length || attachments.value.length),
)

function resolveNativeTextarea(): HTMLTextAreaElement | null {
  const el = textareaRef.value?.$el
  if (!el) return null
  return el instanceof HTMLTextAreaElement ? el : el.querySelector('textarea')
}

function resizeTextarea() {
  const el = resolveNativeTextarea()
  if (!el) return
  el.style.height = 'auto'
  const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 168)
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

async function handleDroppedFiles(files: File[]) {
  const imgFiles: File[] = []
  const textFiles: File[] = []
  let skipped = 0

  for (const f of files) {
    if (f.type.startsWith('image/')) {
      imgFiles.push(f)
    } else if (
      TEXT_EXT_RE.test(f.name) ||
      f.type === 'text/csv' ||
      f.type === 'text/plain' ||
      f.type === 'application/json'
    ) {
      textFiles.push(f)
    } else {
      skipped++
    }
  }

  if (imgFiles.length) await addImages(imgFiles)
  if (textFiles.length) await addTextAttachments(textFiles)
  if (skipped > 0) {
    toast.warning(`仅支持图片或 CSV/TXT/MD/JSON/TSV 文件，已跳过 ${skipped} 个文件`)
  }
}

function focus() {
  const el = resolveNativeTextarea()
  if (el) el.focus()
  else textareaRef.value?.focus?.()
}

defineExpose({ fill, focus, handleDroppedFiles })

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
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submit()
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
  if (!speechSupported) return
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
  <div
    class="rounded-2xl border border-border/90 bg-card shadow-xs transition-colors focus-within:border-brand/65 focus-within:ring-2 focus-within:ring-brand/12"
  >
    <!-- 附件预览条 -->
    <div
      v-if="images.length || attachments.length"
      class="flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-1"
    >
      <div
        v-for="(img, i) in images"
        :key="`img-${i}`"
        class="relative shrink-0 size-14 rounded-lg overflow-hidden border border-border"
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
        class="inline-flex items-center gap-1.5 max-w-[220px] px-2.5 py-1 rounded-lg border border-border/80 bg-muted/50 text-xs text-foreground"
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

    <!-- 输入区 -->
    <Textarea
      ref="textareaRef"
      v-model="text"
      rows="1"
      placeholder="描述需求，支持粘贴截图或拖入 CSV / 文本文件…"
      class="w-full min-h-[44px] max-h-[168px] resize-none border-0 bg-transparent shadow-none px-3.5 pt-3 pb-1.5 text-[13.5px] leading-relaxed focus-visible:ring-0 focus-visible:border-0"
      @keydown="onKeydown"
      @paste="onPaste"
    />

    <!-- 底部工具栏 -->
    <div class="flex items-center justify-between gap-2 px-2.5 pb-2 pt-0.5">
      <div class="flex items-center gap-0.5">
        <SimpleTooltip :content="`添加图片（可粘贴或拖入），最多 ${MAX_IMAGES} 张`">
          <Button
            variant="ghost"
            size="icon-xs"
            class="rounded-lg text-muted-foreground hover:text-foreground"
            aria-label="添加图片"
            :disabled="images.length >= MAX_IMAGES"
            @click="openImagePicker()"
          >
            <ImageIcon class="size-4" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip :content="`上传 CSV / TXT / JSON / MD 文件，最多 ${MAX_ATTACHMENTS} 个`">
          <Button
            variant="ghost"
            size="icon-xs"
            class="rounded-lg text-muted-foreground hover:text-foreground"
            aria-label="上传文本或表格文件"
            :disabled="attachments.length >= MAX_ATTACHMENTS"
            @click="openFilePicker()"
          >
            <FileSpreadsheet class="size-4" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="speechSupported"
          :content="listening ? '停止语音输入' : '语音输入'"
        >
          <Button
            variant="ghost"
            size="icon-xs"
            class="rounded-lg text-muted-foreground hover:text-foreground"
            :class="{ 'composer-mic-on text-brand!': listening }"
            aria-label="语音输入"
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
      </div>

      <div class="flex items-center gap-2">
        <span class="text-[11px] text-muted-foreground/70 hidden sm:inline select-none">
          Enter 发送 · Shift+Enter 换行
        </span>

        <SimpleTooltip
          v-if="loading"
          content="停止生成"
        >
          <Button
            variant="destructive"
            size="icon-xs"
            class="rounded-lg"
            aria-label="停止生成"
            @click="emit('stop')"
          >
            <Square class="size-3.5 fill-current" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          v-else
          content="发送"
        >
          <Button
            size="icon-xs"
            class="rounded-lg"
            aria-label="发送消息"
            :disabled="!canSubmit"
            @click="submit"
          >
            <ArrowUp class="size-4" />
          </Button>
        </SimpleTooltip>
      </div>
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
    transform: scale(1.12);
    opacity: 0.72;
  }
}
</style>
