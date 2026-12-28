<script setup lang="ts">
import {
  BellRing,
  Cake,
  CalendarCheck,
  Crown,
  Gift,
  MessageSquareQuote,
  ShoppingBag,
  Sparkles,
  UserPlus,
} from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { createEventDeduper, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  DEFAULT_ALERT_BOX_STATE,
  formatAlertPrice,
  renderAlertTemplate,
  resolveAlertPresentation,
} from './types'
import type { AlertBoxAction, AlertBoxState, AlertEventKind, AlertPayload } from './types'

const props = withDefaults(
  defineProps<{
    channelId?: string
    userId?: number
    inlineMode?: boolean
    noShadow?: boolean
  }>(),
  {
    inlineMode: false,
    noShadow: false,
  },
)

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction } = useObsBridge<AlertBoxState, AlertBoxAction>({
  componentId: 'alert-box',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_ALERT_BOX_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const queue = ref<AlertPayload[]>([])
const activeAlert = ref<AlertPayload | null>(null)
const activeDurationMs = ref(4500)
const progressKey = ref(0)
const mediaLoadFailed = ref(false)
const avatarLoadFailed = ref(false)
const eventDeduper = createEventDeduper(200)

let activeTimer: ReturnType<typeof setTimeout> | undefined
let gapTimer: ReturnType<typeof setTimeout> | undefined
let audioSafetyTimer: ReturnType<typeof setTimeout> | undefined
let currentAudio: HTMLAudioElement | null = null
let previewAudio: HTMLAudioElement | null = null
let sharedAudioCtx: AudioContext | null = null
let audioDoneFlag = true
let timerDoneFlag = true

const iconMap: Record<AlertEventKind, typeof Sparkles> = {
  guard: Crown,
  enter: Sparkles,
  sc: MessageSquareQuote,
  gift: Gift,
  point_redeem: ShoppingBag,
  checkin: CalendarCheck,
  follow: UserPlus,
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor()
  }
  return sharedAudioCtx
}

function playSynthChime(kind: AlertEventKind, force = false) {
  if (!force && !state.value.playSound) return
  const volume = Math.max(0, Math.min(100, state.value.soundVolume ?? 45)) / 100
  if (volume <= 0) return

  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }

  const sequences: Record<AlertEventKind, number[]> = {
    guard: [523.25, 659.25, 783.99, 1046.5],
    enter: [587.33, 783.99, 1046.5],
    sc: [587.33, 739.99, 880],
    gift: [659.25, 880, 1174.66],
    point_redeem: [523.25, 698.46, 880],
    checkin: [587.33, 880],
    follow: [523.25, 659.25],
  }

  const notes = sequences[kind] ?? [587.33, 880]
  const now = ctx.currentTime
  const gainPeak = volume * 0.14

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = kind === 'guard' || kind === 'sc' || kind === 'enter' ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(freq, now + idx * 0.08)

    const start = now + idx * 0.08
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.36)
  })
}

function stopPreviewAudio() {
  if (previewAudio) {
    previewAudio.onended = null
    previewAudio.onerror = null
    previewAudio.pause()
    previewAudio.src = ''
    previewAudio = null
  }
}

function stopCurrentAudio(resolvePending = false) {
  if (audioSafetyTimer) {
    clearTimeout(audioSafetyTimer)
    audioSafetyTimer = undefined
  }
  if (currentAudio) {
    currentAudio.onended = null
    currentAudio.onerror = null
    currentAudio.pause()
    currentAudio.src = ''
    currentAudio = null
  }
  if (resolvePending && !audioDoneFlag) {
    audioDoneFlag = true
    finishActiveIfReady()
  }
}

function clearTimers() {
  if (activeTimer) {
    clearTimeout(activeTimer)
    activeTimer = undefined
  }
  if (gapTimer) {
    clearTimeout(gapTimer)
    gapTimer = undefined
  }
  stopCurrentAudio(false)
  stopPreviewAudio()
}

function finishActiveIfReady() {
  if (!timerDoneFlag || !audioDoneFlag) return
  stopCurrentAudio(false)
  activeAlert.value = null
  if (queue.value.length > 0) {
    gapTimer = setTimeout(() => {
      gapTimer = undefined
      playNext()
    }, 260)
  }
}

function playPreviewAudio(audioUrl: string): boolean {
  if (!audioUrl || !/^https?:\/\/|^\//i.test(audioUrl)) return false
  const volume = Math.max(0, Math.min(100, state.value.soundVolume ?? 45)) / 100
  if (volume <= 0) return false
  stopPreviewAudio()
  const audio = new Audio(audioUrl)
  audio.volume = volume
  previewAudio = audio
  const cleanup = () => {
    if (previewAudio === audio) {
      previewAudio.onended = null
      previewAudio.onerror = null
      previewAudio = null
    }
  }
  audio.onended = cleanup
  audio.onerror = cleanup
  void audio.play().catch(cleanup)
  return true
}

function playCustomAudio(audioUrl: string, waitForEnd: boolean, force = false): boolean {
  if ((!force && !state.value.playSound) || !audioUrl) return false
  if (!/^https?:\/\/|^\//i.test(audioUrl)) return false
  const volume = Math.max(0, Math.min(100, state.value.soundVolume ?? 45)) / 100
  if (volume <= 0) return false

  stopCurrentAudio(true)
  const audio = new Audio(audioUrl)
  audio.volume = volume
  currentAudio = audio

  if (waitForEnd) {
    audioDoneFlag = false
    const onDone = () => {
      if (currentAudio !== audio) return
      if (audioSafetyTimer) {
        clearTimeout(audioSafetyTimer)
        audioSafetyTimer = undefined
      }
      audioDoneFlag = true
      finishActiveIfReady()
    }
    audio.onended = onDone
    audio.onerror = onDone
    // 上限保护 45 秒，避免异常流永久卡队列
    audioSafetyTimer = setTimeout(() => {
      audioSafetyTimer = undefined
      if (currentAudio === audio && !audioDoneFlag) {
        audioDoneFlag = true
        finishActiveIfReady()
      }
    }, 45_000)
  }

  void audio.play().catch(() => {
    if (waitForEnd && currentAudio === audio) {
      if (audioSafetyTimer) {
        clearTimeout(audioSafetyTimer)
        audioSafetyTimer = undefined
      }
      audioDoneFlag = true
      finishActiveIfReady()
    }
  })
  return true
}

function playNext() {
  if (activeAlert.value || queue.value.length === 0) return
  const next = queue.value.shift()
  if (!next) return

  const resolved = resolveAlertPresentation(state.value, next)
  const duration = Math.max(1500, Math.min(25000, resolved.durationMs || state.value.durationMs || 4500))

  activeAlert.value = next
  activeDurationMs.value = duration
  progressKey.value++
  timerDoneFlag = false
  audioDoneFlag = true

  activeTimer = setTimeout(() => {
    activeTimer = undefined
    timerDoneFlag = true
    finishActiveIfReady()
  }, duration)

  try {
    const playedCustom = playCustomAudio(resolved.audioUrl, Boolean(state.value.waitForAudioEnd))
    if (!playedCustom) {
      playSynthChime(next.kind)
    }
  } catch {
    audioDoneFlag = true
  }
}

function enqueueAlert(payload: AlertPayload) {
  if (!payload?.id) return
  if (eventDeduper.hasOrAdd(payload.id)) return

  if (queue.value.length >= 25) {
    queue.value.shift()
  }
  queue.value.push(payload)
  playNext()
}

function clearQueue() {
  clearTimers()
  timerDoneFlag = true
  audioDoneFlag = true
  queue.value = []
  activeAlert.value = null
}

const unbindAction = onAction((action) => {
  if (action.type === 'TRIGGER_ALERT') {
    enqueueAlert(action.payload)
  } else if (action.type === 'CLEAR_QUEUE') {
    clearQueue()
  }
})

function playTestSound(kind: AlertEventKind, customAudioUrl?: string) {
  try {
    if (customAudioUrl && playPreviewAudio(customAudioUrl)) return
    playSynthChime(kind, true)
  } catch {
    // 浏览器音频策略阻止或无音频设备时忽略
  }
}

onUnmounted(() => {
  unbindAction()
  clearTimers()
  if (sharedAudioCtx) {
    void sharedAudioCtx.close().catch(() => {})
    sharedAudioCtx = null
  }
})

defineExpose({
  enqueueAlert,
  clearQueue,
  playTestSound,
})

const resolvedPresentation = computed(() =>
  activeAlert.value ? resolveAlertPresentation(state.value, activeAlert.value) : null,
)
const safeMediaUrl = computed(() => {
  const url = resolvedPresentation.value?.mediaUrl?.trim() || ''
  return /^https?:\/\/|^\//i.test(url) ? url : ''
})

watch(
  () => [activeAlert.value?.id, safeMediaUrl.value],
  () => {
    mediaLoadFailed.value = false
    avatarLoadFailed.value = false
  },
)

const activeAccent = computed(() => resolvedPresentation.value?.accentColor || '#38bdf8')
const activeMessage = computed(() =>
  activeAlert.value && resolvedPresentation.value
    ? renderAlertTemplate(resolvedPresentation.value.template, activeAlert.value)
    : '',
)
const activeBadge = computed(() => resolvedPresentation.value?.badge || 'EVENT')
const activeLayout = computed(() => resolvedPresentation.value?.layoutMode || state.value.layoutMode || 'card')
const activeIcon = computed(() => {
  if (resolvedPresentation.value?.celebrationKind === 'birthday') return Cake
  return activeAlert.value ? iconMap[activeAlert.value.kind] : Sparkles
})
const activePriceLabel = computed(() => {
  const alert = activeAlert.value
  if (!alert || !alert.price || alert.price <= 0) return ''
  if (alert.kind === 'point_redeem' || alert.kind === 'checkin') {
    return `${formatAlertPrice(alert.price)} 积分`
  }
  return `￥${formatAlertPrice(alert.price)}`
})

const transitionName = computed(() => `alert-${state.value.animation || 'pop'}`)
const durationCss = computed(() => `${activeDurationMs.value}ms`)
</script>

<template>
  <div
    class="alert-obs-root"
    :class="[
      `theme-${state.theme}`,
      `layout-${activeLayout}`,
      `orient-${state.orientation || 'landscape'}`,
      {
        'is-inline': props.inlineMode,
        'is-no-shadow': props.noShadow,
        'is-light-backdrop': Boolean(state.lightBackdrop),
      },
    ]"
    :style="{
      '--alert-accent': activeAccent,
      '--alert-duration': durationCss,
      fontFamily: customFontCss,
    }"
  >
    <Transition :name="transitionName" mode="out-in">
      <!-- 全屏庆典模式 -->
      <div
        v-if="activeAlert && resolvedPresentation && activeLayout === 'fullscreen'"
        :key="`fs-${activeAlert.id}`"
        class="alert-fullscreen-stage"
      >
        <div class="alert-fs-aura" />
        <div class="alert-fs-card alert-card">
          <div class="alert-fs-badge-row">
            <span class="alert-kind-chip">{{ activeBadge }}</span>
            <span v-if="resolvedPresentation.isVip" class="alert-vip-pill">VIP 专属礼遇</span>
            <span v-if="activePriceLabel" class="alert-price-pill">{{ activePriceLabel }}</span>
          </div>

          <div class="alert-fs-visual">
            <img
              v-if="safeMediaUrl && !mediaLoadFailed"
              :src="safeMediaUrl"
              referrerpolicy="no-referrer"
              alt=""
              class="alert-fs-media"
              @error="mediaLoadFailed = true"
            >
            <img
              v-else-if="state.showAvatar && activeAlert.avatar && !avatarLoadFailed"
              :src="activeAlert.avatar"
              referrerpolicy="no-referrer"
              alt=""
              class="alert-fs-avatar"
              @error="avatarLoadFailed = true"
            >
            <div v-else class="alert-fs-icon">
              <component :is="activeIcon" class="size-10" />
            </div>
          </div>

          <div class="alert-fs-title">{{ resolvedPresentation.title }}</div>
          <div class="alert-fs-user">{{ activeAlert.user || '神秘观众' }}</div>
          <p class="alert-fs-message">{{ activeMessage }}</p>

          <div v-if="state.showProgressBar" class="alert-progress-track">
            <div :key="progressKey" class="alert-progress-fill" />
          </div>
        </div>
      </div>

      <!-- Q 版立绘互动弹窗模式 -->
      <div
        v-else-if="activeAlert && resolvedPresentation && activeLayout === 'chibi'"
        :key="`chibi-${activeAlert.id}`"
        class="alert-chibi-stage"
      >
        <div class="alert-chibi-figure">
          <img
            v-if="safeMediaUrl && !mediaLoadFailed"
            :src="safeMediaUrl"
            referrerpolicy="no-referrer"
            alt=""
            class="alert-chibi-img"
            @error="mediaLoadFailed = true"
          >
          <img
            v-else-if="state.showAvatar && activeAlert.avatar && !avatarLoadFailed"
            :src="activeAlert.avatar"
            referrerpolicy="no-referrer"
            alt=""
            class="alert-chibi-avatar"
            @error="avatarLoadFailed = true"
          >
          <div v-else class="alert-chibi-icon">
            <component :is="activeIcon" class="size-9" />
          </div>
        </div>

        <div class="alert-card alert-chibi-bubble">
          <div class="alert-chibi-header">
            <span class="alert-kind-chip">{{ activeBadge }}</span>
            <span class="alert-user-name">{{ activeAlert.user || '神秘观众' }}</span>
            <span v-if="activePriceLabel" class="alert-price-pill">{{ activePriceLabel }}</span>
          </div>
          <p class="alert-chibi-text">{{ activeMessage }}</p>
          <div v-if="state.showProgressBar" class="alert-progress-track">
            <div :key="progressKey" class="alert-progress-fill" />
          </div>
        </div>
      </div>

      <!-- 经典卡片播报模式 -->
      <div
        v-else-if="activeAlert && resolvedPresentation"
        :key="activeAlert.id"
        class="alert-card"
      >
        <div class="alert-accent-bar" />

        <div class="alert-body">
          <div class="alert-visual">
            <img
              v-if="safeMediaUrl && !mediaLoadFailed"
              :src="safeMediaUrl"
              referrerpolicy="no-referrer"
              alt=""
              class="alert-media-img"
              @error="mediaLoadFailed = true"
            >
            <img
              v-else-if="state.showAvatar && activeAlert.avatar && !avatarLoadFailed"
              :src="activeAlert.avatar"
              referrerpolicy="no-referrer"
              alt=""
              class="alert-avatar-img"
              @error="avatarLoadFailed = true"
            >
            <div
              v-else
              class="alert-icon-badge"
            >
              <component :is="activeIcon" class="alert-icon-svg" />
            </div>
          </div>

          <div class="alert-content">
            <div class="alert-header">
              <span class="alert-kind-chip">{{ activeBadge }}</span>
              <span class="alert-title">{{ resolvedPresentation.title }}</span>
              <span
                v-if="activePriceLabel"
                class="alert-price-pill"
              >
                {{ activePriceLabel }}
              </span>
            </div>

            <div class="alert-user-row">
              <span class="alert-user-name">{{ activeAlert.user || '神秘观众' }}</span>
              <span
                v-if="activeAlert.item && activeAlert.kind !== 'sc'"
                class="alert-item-tag"
              >
                {{ activeAlert.item }}<template v-if="(activeAlert.count ?? 1) > 1"> ×{{ activeAlert.count }}</template>
              </span>
            </div>

            <p class="alert-message">{{ activeMessage }}</p>
          </div>
        </div>

        <div
          v-if="state.showProgressBar"
          class="alert-progress-track"
        >
          <div
            :key="progressKey"
            class="alert-progress-fill"
          />
        </div>
      </div>

      <div
        v-else-if="props.inlineMode"
        key="idle-placeholder"
        class="alert-idle-card"
      >
        <div class="alert-idle-icon">
          <BellRing class="size-4" />
        </div>
        <div class="alert-idle-text">
          <div class="alert-idle-title">播报待机中</div>
          <div class="alert-idle-desc">无事件时 OBS 画面保持透明</div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.alert-obs-root {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  user-select: none;
  pointer-events: none;
}

.alert-card {
  position: relative;
  width: 100%;
  max-width: 512px;
  overflow: hidden;
  border-radius: 16px;
  box-sizing: border-box;
}

.alert-accent-bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: 4px;
  background: var(--alert-accent, #38bdf8);
}

.alert-body {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px 16px 20px;
}

.alert-visual {
  flex-shrink: 0;
}

.alert-media-img,
.alert-avatar-img {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  object-fit: cover;
  display: block;
  border: 2px solid color-mix(in srgb, var(--alert-accent, #38bdf8) 65%, transparent);
}

.alert-icon-badge {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--alert-accent, #38bdf8) 18%, transparent);
  border: 1px solid color-mix(in srgb, var(--alert-accent, #38bdf8) 45%, transparent);
  color: var(--alert-accent, #38bdf8);
}

.alert-icon-svg {
  width: 26px;
  height: 26px;
}

.alert-content {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.alert-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.alert-kind-chip {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--alert-accent, #38bdf8) 22%, transparent);
  color: var(--alert-accent, #38bdf8);
}

.alert-vip-pill {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f59e0b, #eab308);
  color: #1c1917;
}

.alert-title {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.82;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.alert-price-pill {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--alert-accent, #38bdf8);
  color: #090d16;
}

.alert-user-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.alert-user-name {
  font-size: 19px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.alert-item-tag {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--alert-accent, #38bdf8);
}

.alert-message {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  opacity: 0.92;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

/* 全屏庆典形态 */
.alert-fullscreen-stage {
  position: relative;
  width: 100%;
  max-width: 760px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.orient-portrait .alert-fullscreen-stage {
  max-width: 420px;
}

.alert-fs-aura {
  position: absolute;
  inset: -18px;
  border-radius: 36px;
  background: radial-gradient(
    circle at 50% 42%,
    color-mix(in srgb, var(--alert-accent, #38bdf8) 38%, transparent),
    transparent 68%
  );
  filter: blur(18px);
  animation: fs-pulse 2.4s ease-in-out infinite;
}

@keyframes fs-pulse {
  0%,
  100% {
    opacity: 0.72;
    transform: scale(0.98);
  }
  50% {
    opacity: 1;
    transform: scale(1.03);
  }
}

.alert-fs-card {
  position: relative;
  max-width: 100%;
  width: 100%;
  border-radius: 22px;
  padding: 26px 28px 22px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.alert-fs-badge-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.alert-fs-badge-row .alert-price-pill {
  margin-left: 0;
}

.alert-fs-visual {
  margin: 4px 0;
}

.alert-fs-media {
  max-height: 180px;
  max-width: 240px;
  object-fit: contain;
  border-radius: 14px;
  display: block;
}

.alert-fs-avatar {
  width: 92px;
  height: 92px;
  border-radius: 999px;
  object-fit: cover;
  border: 3px solid var(--alert-accent, #38bdf8);
  box-shadow: 0 0 24px color-mix(in srgb, var(--alert-accent, #38bdf8) 45%, transparent);
}

.alert-fs-icon {
  width: 84px;
  height: 84px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--alert-accent, #38bdf8) 20%, transparent);
  border: 2px solid color-mix(in srgb, var(--alert-accent, #38bdf8) 60%, transparent);
  color: var(--alert-accent, #38bdf8);
}

.alert-fs-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.8;
}

.alert-fs-user {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--alert-accent, #38bdf8);
}

.alert-fs-message {
  margin: 2px 0 6px;
  font-size: 15px;
  line-height: 1.55;
  max-width: 560px;
  opacity: 0.94;
}

/* Q 版立绘互动弹窗形态 */
.alert-chibi-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 440px;
}

.alert-chibi-figure {
  position: relative;
  z-index: 2;
  margin-bottom: -14px;
  animation: chibi-bounce 520ms cubic-bezier(0.22, 1.32, 0.36, 1);
}

@keyframes chibi-bounce {
  0% {
    transform: translateY(18px) scale(0.84);
    opacity: 0;
  }
  100% {
    transform: translateY(0) scale(1);
    opacity: 1;
  }
}

.alert-chibi-img {
  max-height: 164px;
  max-width: 220px;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.34));
}

.alert-chibi-avatar {
  width: 96px;
  height: 96px;
  border-radius: 24px;
  object-fit: cover;
  border: 3px solid var(--alert-accent, #38bdf8);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.32);
}

.alert-chibi-icon {
  width: 82px;
  height: 82px;
  border-radius: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--alert-accent, #38bdf8) 24%, rgba(15, 23, 42, 0.85));
  border: 2px solid var(--alert-accent, #38bdf8);
  color: var(--alert-accent, #38bdf8);
}

.alert-chibi-bubble {
  padding: 20px 18px 12px;
  border-radius: 20px;
  text-align: center;
}

.alert-chibi-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.alert-chibi-header .alert-price-pill {
  margin-left: 0;
}

.alert-chibi-text {
  margin: 8px 0 10px;
  font-size: 14px;
  line-height: 1.5;
  opacity: 0.94;
}

.alert-progress-track {
  width: 100%;
  height: 3px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
  border-radius: 999px;
}

.alert-progress-fill {
  width: 100%;
  height: 100%;
  background: var(--alert-accent, #38bdf8);
  transform-origin: left center;
  animation: alert-countdown var(--alert-duration, 4500ms) linear forwards;
}

@keyframes alert-countdown {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}

/* 待机占位（仅 inlineMode） */
.alert-idle-card {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 440px;
  padding: 14px 18px;
  border-radius: 12px;
  border: 1px dashed rgba(148, 163, 184, 0.4);
  background: rgba(15, 23, 42, 0.45);
  color: #e2e8f0;
  backdrop-filter: blur(8px);
}

.alert-idle-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
}

.alert-idle-title {
  font-size: 12px;
  font-weight: 600;
}

.alert-idle-desc {
  margin-top: 2px;
  font-size: 11px;
  opacity: 0.72;
}

/* 主题：card */
.theme-card .alert-card {
  background: rgba(16, 18, 26, 0.92);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.46);
}

/* 主题：minimal */
.theme-minimal .alert-card {
  background: rgba(12, 14, 20, 0.56);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.18);
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
}

/* 主题：neon */
.theme-neon .alert-card {
  background: rgba(8, 10, 18, 0.94);
  color: #f8fafc;
  border: 1.5px solid var(--alert-accent, #38bdf8);
  box-shadow: 0 0 22px color-mix(in srgb, var(--alert-accent, #38bdf8) 42%, transparent);
}

.theme-neon .alert-user-name,
.theme-neon .alert-fs-user {
  text-shadow: 0 0 12px color-mix(in srgb, var(--alert-accent, #38bdf8) 65%, transparent);
}

/* 主题：glass */
.theme-glass .alert-card {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.08));
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.3);
  backdrop-filter: blur(18px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.26);
}

/* noShadow 模式 */
.is-no-shadow .alert-card,
.is-no-shadow .alert-user-name,
.is-no-shadow .alert-idle-card {
  box-shadow: none !important;
  text-shadow: none !important;
}

/* 入场动效 */
.alert-slide-enter-active,
.alert-slide-leave-active,
.alert-scale-enter-active,
.alert-scale-leave-active,
.alert-pop-enter-active,
.alert-pop-leave-active {
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.alert-slide-enter-from {
  opacity: 0;
  transform: translateX(-36px);
}
.alert-slide-leave-to {
  opacity: 0;
  transform: translateX(28px);
}

.alert-scale-enter-from {
  opacity: 0;
  transform: scale(0.86);
}
.alert-scale-leave-to {
  opacity: 0;
  transform: scale(0.92);
}

.alert-pop-enter-from {
  opacity: 0;
  transform: translateY(20px) scale(0.9);
}
.alert-pop-leave-to {
  opacity: 0;
  transform: translateY(-14px) scale(0.96);
}
</style>
