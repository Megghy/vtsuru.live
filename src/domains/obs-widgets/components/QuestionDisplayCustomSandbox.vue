<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import type { ResponseQAInfo, SettingQuestionDisplay } from '@/api/generated/model'
import { compileCustomVueSfc } from '@/domains/user-page/block/customHtmlCompile'
import type { CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'
import { buildCustomHtmlDocument } from '@/domains/user-page/block/customHtmlDocument'
import { inspectCustomSource, type CustomHtmlTheme } from '@/domains/user-page/block/customHtmlRuntime'
import { attachCustomHtmlBridge } from '@/domains/user-page/runtime/customHtmlBridge'
import { resolveFontFamilyCss } from '@/shared/fonts/googleFonts'
import { formatColor, formatColorWithOpacity } from '@/shared/questionDisplay'
import type { QaVoiceRole } from '@/shared/questionVoice'

type DisplayStatus = 'loading' | 'empty' | 'ready' | 'stale' | 'error'

const props = withDefaults(
  defineProps<{
    source: string
    assets?: CustomHtmlAsset[]
    question?: ResponseQAInfo
    setting: SettingQuestionDisplay
    status?: DisplayStatus
    activeImageIndex?: number | null
    playingVoiceRole?: QaVoiceRole | null
    playingVoiceProgress?: number
    preview?: boolean
  }>(),
  {
    assets: () => [],
    status: undefined,
    activeImageIndex: null,
    playingVoiceRole: null,
    playingVoiceProgress: 0,
    preview: false,
  },
)

const frameRef = ref<HTMLIFrameElement | null>(null)
const compileError = ref<string | null>(null)
const runtimeError = ref<string | null>(null)
const srcdoc = ref('')
const channelId = ref('')
let cleanupBridge: ReturnType<typeof attachCustomHtmlBridge> | null = null
let compileSeq = 0

const effectiveStatus = computed<DisplayStatus>(() => props.status ?? (props.question ? 'ready' : 'empty'))

const sandboxTheme = computed<CustomHtmlTheme>(() => {
  const fg = formatColor(props.setting.fontColor) || '#1f2937'
  const bg = formatColorWithOpacity(props.setting.backgroundColor, props.setting.backgroundOpacity ?? 100)
  const border = formatColor(props.setting.borderColor) || 'rgba(255,255,255,0.16)'
  return {
    colorScheme: 'dark',
    fg,
    fgMuted: fg,
    bg: 'transparent',
    bgElevated: bg,
    card: bg,
    cardForeground: fg,
    border,
    primary: '#39b471',
    primaryReadable: '#39b471',
    radius: `${Math.max(0, props.setting.borderRadius ?? 16)}px`,
    borderWidth: `${Math.max(0, props.setting.borderWidth ?? 0)}px`,
    borderStyle: 'solid',
    fontFamily: resolveFontFamilyCss(props.setting.font) || undefined,
  }
})

function buildContextPayload() {
  return {
    widget: 'question-display',
    status: effectiveStatus.value,
    question: props.question ?? null,
    setting: props.setting,
    activeImageIndex: props.activeImageIndex ?? null,
    playingVoiceRole: props.playingVoiceRole ?? null,
    playingVoiceProgress: props.playingVoiceProgress ?? 0,
  }
}

function attachBridge() {
  cleanupBridge?.()
  cleanupBridge = null
  const frame = frameRef.value
  if (!frame || !channelId.value) return
  cleanupBridge = attachCustomHtmlBridge({
    frame,
    channelId: channelId.value,
    handlers: {
      getContext: () => buildContextPayload(),
    },
    onError: (err) => {
      runtimeError.value = err
    },
  })
}

function rebuild() {
  const seq = ++compileSeq
  compileError.value = null
  runtimeError.value = null
  const trimmed = props.source.trim()
  if (!trimmed) {
    srcdoc.value = ''
    return
  }
  const issues = inspectCustomSource(trimmed, props.assets)
  if (issues.length) {
    compileError.value = issues.map((i) => `L${i.line}:${i.column} ${i.message}`).join('\n')
    srcdoc.value = ''
    return
  }
  try {
    const compiled = compileCustomVueSfc(trimmed)
    if (seq !== compileSeq) return
    if (compiled.issues.length || !compiled.js) {
      compileError.value = compiled.issues.map((i) => i.message).join('\n') || '自定义模板编译失败'
      srcdoc.value = ''
      return
    }
    const doc = buildCustomHtmlDocument(
      {
        source: trimmed,
        assets: props.assets,
        heightMode: 'auto',
        height: 200,
        maxHeight: 2000,
        framed: false,
        backgrounded: false,
        immersive: true,
      },
      sandboxTheme.value,
      compiled,
      { enableConsole: props.preview },
    )
    if (doc.issues.length) {
      compileError.value = doc.issues.map((i) => i.message).join('\n')
      srcdoc.value = ''
      return
    }
    channelId.value = doc.channelId
    srcdoc.value = doc.srcdoc
    attachBridge()
  } catch (err) {
    if (seq !== compileSeq) return
    compileError.value = err instanceof Error ? err.message : String(err)
    srcdoc.value = ''
  }
}

watch([() => props.source, () => props.assets], () => void rebuild(), { immediate: true, deep: true })

watch(frameRef, () => {
  if (channelId.value) attachBridge()
})

watch(
  [
    () => props.question,
    () => props.setting,
    effectiveStatus,
    () => props.activeImageIndex,
    () => props.playingVoiceRole,
    () => props.playingVoiceProgress,
  ],
  () => {
    cleanupBridge?.emitContextChange(buildContextPayload())
  },
  { deep: true },
)

onBeforeUnmount(() => {
  cleanupBridge?.()
  cleanupBridge = null
})
</script>

<template>
  <div
    class="relative size-full overflow-hidden"
    data-vtsuru-widget="question-display"
    data-vtsuru-part="root"
    data-vtsuru-mode="custom"
  >
    <iframe
      v-if="srcdoc"
      ref="frameRef"
      :srcdoc="srcdoc"
      sandbox="allow-scripts"
      referrerpolicy="no-referrer"
      class="block size-full border-0 bg-transparent"
      title="提问箱自定义模板"
      @load="attachBridge"
    />
    <div
      v-if="preview && (compileError || runtimeError)"
      class="absolute inset-x-2 bottom-2 rounded-md border border-destructive/50 bg-destructive/90 px-3 py-2 text-xs text-destructive-foreground whitespace-pre-wrap"
    >
      {{ compileError || runtimeError }}
    </div>
  </div>
</template>
