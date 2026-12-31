<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'

import { attachCustomHtmlBridge } from '../../../runtime/customHtmlBridge'
import type { SandboxConsoleEntry, VtsuruSandboxSdkTheme } from '../../../runtime/customHtmlBridge'
import CustomHtmlHostDialogs from '../../../runtime/CustomHtmlHostDialogs.vue'
import { clearPageDebugErrors, recordPageDebugError } from '../../../runtime/pageDebug'
import { useCustomHtmlBridge } from '../../../runtime/useCustomHtmlBridge'
import type { BiliProfile } from '../../../types'
import BlockCard from '../../BlockCard.vue'
import type { CompiledCustomVue } from '../../customHtmlCompile'
import { CUSTOM_HTML_MIN_AUTO_HEIGHT, normalizeCustomHtmlProps } from '../../customHtmlContract'
import { buildCustomHtmlDocument } from '../../customHtmlDocument'
import type { CustomHtmlTheme } from '../../customHtmlRuntime'

const props = defineProps<{
  blockProps: unknown
  theme?: CustomHtmlTheme
  userInfo?: ResponseUserInfo
  biliInfo?: BiliProfile
  pageSlug?: string | null
  pageMode?: 'block' | 'custom'
  enableConsole?: boolean
}>()
const emit = defineEmits<{
  console: [entry: SandboxConsoleEntry]
  error: [message: string]
}>()
const route = useRoute()
const debugScope = `custom-vue:${Math.random().toString(36).slice(2, 8)}`
const host = ref<HTMLElement | null>(null)
const frame = ref<HTMLIFrameElement | null>(null)
const contentHeight = ref(CUSTOM_HTML_MIN_AUTO_HEIGHT)
const runtimeError = ref('')
const themeReady = ref(Boolean(props.theme))
const compiled = shallowRef<CompiledCustomVue>({ js: '', css: '', issues: [] })
const compiledSource = ref<string | null>(null)
const detectedTheme = ref<CustomHtmlTheme>({
  fg: '#18181b',
  fgMuted: '#71717a',
  bg: '#ffffff',
  bgElevated: '#ffffff',
  border: '#e4e4e7',
  primary: '#18a058',
  primaryReadable: '#166534',
  radius: '8px',
  borderWidth: '1px',
  borderStyle: 'solid',
  shadow: 'none',
  colorScheme: 'light',
})
let themeObserver: MutationObserver | null = null
let detachBridge: ReturnType<typeof attachCustomHtmlBridge> | null = null

const config = computed(() => normalizeCustomHtmlProps(props.blockProps))
const activeTheme = computed(() => props.theme ?? detectedTheme.value)
const sdkTheme = computed<VtsuruSandboxSdkTheme>(() => ({
  isDark: activeTheme.value.colorScheme === 'dark',
  primaryColor: activeTheme.value.primary,
  accentColor: activeTheme.value.primaryReadable,
  bgColor: activeTheme.value.bg,
  fgColor: activeTheme.value.fg,
  popoverBg: activeTheme.value.bgElevated,
  cardBg: activeTheme.value.card ?? activeTheme.value.bgElevated,
  cardFg: activeTheme.value.cardForeground ?? activeTheme.value.fg,
  secondaryBg: activeTheme.value.secondary ?? activeTheme.value.bgElevated,
  secondaryFg: activeTheme.value.secondaryForeground ?? activeTheme.value.fg,
  mutedBg: activeTheme.value.muted ?? activeTheme.value.bgElevated,
  accentBg: activeTheme.value.accent ?? activeTheme.value.bgElevated,
  accentFg: activeTheme.value.accentForeground ?? activeTheme.value.fg,
  borderColor: activeTheme.value.border,
  inputColor: activeTheme.value.input ?? activeTheme.value.border,
  ringColor: activeTheme.value.ring ?? activeTheme.value.primary,
  mutedColor: activeTheme.value.fgMuted,
  radius: activeTheme.value.radius,
  borderWidth: activeTheme.value.borderWidth,
  borderStyle: activeTheme.value.borderStyle,
  shadow: activeTheme.value.shadow,
  fontFamily: activeTheme.value.fontFamily,
}))
const { handlers, dialog, cancelPending } = useCustomHtmlBridge({
  userInfo: () => props.userInfo,
  biliInfo: () => props.biliInfo,
  pageSlug: () => props.pageSlug ?? (typeof route?.params.pageSlug === 'string' ? route.params.pageSlug : null),
  pageMode: () => props.pageMode ?? 'block',
  immersive: () => config.value.immersive,
  assets: () => config.value.assets,
  theme: sdkTheme,
})
const initialTheme = shallowRef<CustomHtmlTheme | null>(props.theme ?? null)
const compileError = computed(() => compiled.value.issues.map((item) => item.message).join('；'))
const documentResult = shallowRef({ srcdoc: '', channelId: '', issues: compiled.value.issues })
const iframeHeight = computed(() => {
  const measured = Math.max(CUSTOM_HTML_MIN_AUTO_HEIGHT, contentHeight.value)
  return config.value.heightMode === 'fixed'
    ? config.value.height
    : config.value.heightMode === 'auto'
      ? Math.min(config.value.maxHeight, measured)
      : measured
})

watchDebounced(
  () => config.value.source,
  async (source) => {
    const { compileCustomVueSfc } = await import('../../customHtmlCompile')
    if (config.value.source !== source) return
    compiled.value = compileCustomVueSfc(source)
    compiledSource.value = source
  },
  { debounce: 200, immediate: true },
)

watch(
  [compiled, compiledSource, config, () => initialTheme.value ?? detectedTheme.value],
  () => {
    if (compiledSource.value !== config.value.source) return
    if (compiled.value.issues.length) {
      documentResult.value = { srcdoc: '', channelId: '', issues: compiled.value.issues }
      return
    }
    documentResult.value = buildCustomHtmlDocument(
      config.value,
      initialTheme.value ?? detectedTheme.value,
      compiled.value,
      { enableConsole: props.enableConsole },
    )
  },
)

function readTheme() {
  if (!host.value) return
  const style = getComputedStyle(host.value)
  const nextTheme: CustomHtmlTheme = {
    fg: style.getPropertyValue('--foreground').trim() || '#18181b',
    fgMuted: style.getPropertyValue('--muted-foreground').trim() || '#71717a',
    bg: style.getPropertyValue('--background').trim() || '#ffffff',
    bgElevated: style.getPropertyValue('--popover').trim() || '#ffffff',
    card: style.getPropertyValue('--card').trim() || undefined,
    cardForeground: style.getPropertyValue('--card-foreground').trim() || undefined,
    secondary: style.getPropertyValue('--secondary').trim() || undefined,
    secondaryForeground: style.getPropertyValue('--secondary-foreground').trim() || undefined,
    muted: style.getPropertyValue('--muted').trim() || undefined,
    accent: style.getPropertyValue('--accent').trim() || undefined,
    accentForeground: style.getPropertyValue('--accent-foreground').trim() || undefined,
    border: style.getPropertyValue('--border').trim() || '#e4e4e7',
    input: style.getPropertyValue('--input').trim() || undefined,
    ring: style.getPropertyValue('--ring').trim() || undefined,
    primary: style.getPropertyValue('--primary').trim() || '#18a058',
    primaryReadable:
      style.getPropertyValue('--vtsuru-card-primary').trim() ||
      style.getPropertyValue('--primary').trim() ||
      '#166534',
    radius: style.getPropertyValue('--radius').trim() || '8px',
    borderWidth:
      style.getPropertyValue('--ui-border-width').trim() ||
      style.getPropertyValue('--border-width').trim() ||
      '1px',
    borderStyle:
      style.getPropertyValue('--ui-border-style').trim() ||
      style.getPropertyValue('--border-style').trim() ||
      'solid',
    shadow: style.getPropertyValue('--ui-shadow').trim() || 'none',
    fontFamily: style.getPropertyValue('--vtsuru-page-font-family').trim() || undefined,
    colorScheme: style.colorScheme || 'light',
  }
  if (
    Object.keys(nextTheme).some(
      (key) => nextTheme[key as keyof CustomHtmlTheme] !== detectedTheme.value[key as keyof CustomHtmlTheme],
    )
  ) {
    detectedTheme.value = nextTheme
  }
  themeReady.value = true
  initialTheme.value ??= nextTheme
}

function connectBridge() {
  cancelPending()
  detachBridge?.()
  detachBridge = frame.value
    ? attachCustomHtmlBridge({
        frame: frame.value,
        channelId: documentResult.value.channelId,
        handlers: handlers.value,
        onHeight: (height) => {
          contentHeight.value = height
        },
        onError: (error) => {
          runtimeError.value = error
          recordPageDebugError('custom-vue', debugScope, error)
          emit('error', error)
        },
        onConsole: props.enableConsole
          ? (entry) => {
              emit('console', entry)
            }
          : undefined,
      })
    : null
}

watch(
  () => documentResult.value.srcdoc,
  () => {
    contentHeight.value = CUSTOM_HTML_MIN_AUTO_HEIGHT
    runtimeError.value = ''
    clearPageDebugErrors(debugScope)
  },
)
watch(compileError, (msg) => {
  clearPageDebugErrors(debugScope)
  if (msg) {
    recordPageDebugError('custom-vue', debugScope, msg)
    emit('error', msg)
  }
})
watch(() => [frame.value, documentResult.value.channelId, handlers.value], connectBridge, { flush: 'post' })
watch(sdkTheme, (theme) => detachBridge?.emitThemeChange(theme))
watch(
  () => [props.userInfo, props.biliInfo, props.pageSlug],
  () => {
    const getContext = handlers.value.getContext
    if (getContext) detachBridge?.emitContextChange(getContext(undefined))
  },
  { deep: true },
)

onMounted(() => {
  readTheme()
  connectBridge()
  themeObserver = new MutationObserver(readTheme)
  for (let element = host.value; element; element = element.parentElement) {
    themeObserver.observe(element, { attributes: true, attributeFilter: ['class', 'style'] })
  }
})

onBeforeUnmount(() => {
  cancelPending()
  clearPageDebugErrors(debugScope)
  themeObserver?.disconnect()
  detachBridge?.()
})
</script>

<template>
  <div class="custom-html-block w-full min-w-0">
    <BlockCard
      :framed="config.framed"
      :backgrounded="config.backgrounded"
      :content-style="{ padding: 0, overflow: 'hidden' }"
    >
      <div
        ref="host"
        class="@container w-full min-w-0 [&_iframe]:block [&_iframe]:w-full [&_iframe]:min-h-20 [&_iframe]:border-0 [&_iframe]:bg-transparent"
      >
        <div
          v-if="runtimeError || compileError"
          role="alert"
          class="p-4 text-destructive"
        >
          自定义代码执行失败：{{ runtimeError || compileError }}
        </div>
        <iframe
          v-if="themeReady && documentResult.srcdoc"
          ref="frame"
          :srcdoc="documentResult.srcdoc"
          :style="{ height: `${iframeHeight}px`, minHeight: config.heightMode === 'viewport' ? '100dvh' : undefined }"
          title="自定义内容"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerpolicy="no-referrer"
          loading="lazy"
          @load="connectBridge"
        />
      </div>
    </BlockCard>
    <CustomHtmlHostDialogs
      :dialog="dialog"
      :user-info="userInfo"
    />
  </div>
</template>
