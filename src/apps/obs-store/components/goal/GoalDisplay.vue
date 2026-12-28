<script setup lang="ts">
import { Check, Flag, Sparkles, TimerOff } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { createEventDeduper, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  computeGoalEventDelta,
  computeGoalProgressPercent,
  getCountdownClockState,
  getNextMilestone,
  getSortedMilestones,
} from './goalEngine'
import { DEFAULT_GOAL_STATE } from './types'
import type { GoalAction, GoalState } from './types'

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
  noShadow?: boolean
}>()

const route = useRoute()
const account = useAccount()
const danmakuClient = useDanmakuClient()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction, userId } = useObsBridge<GoalState, GoalAction>({
  componentId: 'goal',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_GOAL_STATE,
  role: 'viewer',
})

const localProgressOffset = ref(0)
const localAddedMs = ref(0)
const directDeduper = createEventDeduper(400)

watch(
  () => state.value.current,
  () => {
    localProgressOffset.value = 0
  },
)

watch(
  () => [state.value.countdownEndAt, state.value.pausedRemainingMs] as const,
  (next, prev) => {
    if (!prev) return
    const [nextEnd, nextPaused] = next
    const [prevEnd, prevPaused] = prev
    const endChanged = nextEnd !== prevEnd
    const pausedChanged = nextPaused !== prevPaused
    if (endChanged && pausedChanged) return
    if (endChanged || pausedChanged) {
      localAddedMs.value = 0
    }
  },
)

const effectiveCurrent = computed(() => Number((state.value.current + localProgressOffset.value).toFixed(2)))
const effectiveState = computed<GoalState>(() => ({
  ...state.value,
  current: effectiveCurrent.value,
  countdownEndAt: state.value.countdownEndAt + localAddedMs.value,
  pausedRemainingMs: state.value.overtimeMode
    ? state.value.pausedRemainingMs + localAddedMs.value
    : Math.max(0, state.value.pausedRemainingMs + localAddedMs.value),
}))

const showProgress = computed(() => state.value.mode === 'goal' || state.value.mode === 'combo')
const showCountdown = computed(() => state.value.mode === 'subathon' || state.value.mode === 'combo')

const nowMs = ref(Date.now())
let clockTimer: ReturnType<typeof setInterval> | undefined

function syncClockTimer() {
  const shouldTick = showCountdown.value && !state.value.countdownPaused
  if (shouldTick) {
    nowMs.value = Date.now()
    if (clockTimer === undefined) {
      clockTimer = setInterval(() => {
        nowMs.value = Date.now()
      }, 250)
    }
  } else if (clockTimer !== undefined) {
    clearInterval(clockTimer)
    clockTimer = undefined
  }
}

watch([showCountdown, () => state.value.countdownPaused], syncClockTimer, { immediate: true })

let unbindAction: (() => void) | undefined
let audioCtx: AudioContext | null = null

function playZeroAlertChime() {
  if (state.value.zeroSoundEnabled === false) return
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    audioCtx ??= new AudioCtx()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
    const notes = [587.33, 880, 1174.66]
    notes.forEach((freq, idx) => {
      if (!audioCtx) return
      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      const t = audioCtx.currentTime + idx * 0.14
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.001, t)
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
      osc.connect(gain)
      gain.connect(audioCtx.destination)
      osc.start(t)
      osc.stop(t + 0.34)
    })
  } catch {
    // 浏览器未交互拦截音频时静默忽略
  }
}

onUnmounted(() => {
  if (clockTimer !== undefined) clearInterval(clockTimer)
  if (deltaTimer !== undefined) clearTimeout(deltaTimer)
  unbindAction?.()
  danmakuClient.offEvent('all', handleDirectEvent)
  if (audioCtx) {
    void audioCtx.close().catch(() => {})
    audioCtx = null
  }
})

const progressPercent = computed(() => computeGoalProgressPercent(effectiveCurrent.value, state.value.target))
const displayPercentText = computed(() => {
  if (!state.value.target || state.value.target <= 0) return '0%'
  const raw = Math.round((effectiveCurrent.value / state.value.target) * 100)
  return `${Math.max(0, raw)}%`
})

const sortedMilestones = computed(() =>
  state.value.showMilestones ? getSortedMilestones(state.value.milestones) : [],
)
const nextMilestone = computed(() => getNextMilestone(effectiveCurrent.value, sortedMilestones.value))
const allMilestonesDone = computed(
  () => sortedMilestones.value.length > 0 && nextMilestone.value === null,
)

const clockState = computed(() => getCountdownClockState(effectiveState.value, nowMs.value))

// 归零触发一次提示音
const zeroNotifiedEndAt = ref(0)
watch(
  () => [clockState.value.isZero, clockState.value.isOvertime, effectiveState.value.countdownEndAt] as const,
  ([isZero, isOvertime, endAt]) => {
    if ((isZero || isOvertime) && endAt > 0 && zeroNotifiedEndAt.value !== endAt) {
      zeroNotifiedEndAt.value = endAt
      playZeroAlertChime()
    }
  },
)

// 飘字提示动效
const deltaBanner = ref('')
const deltaTone = ref<'normal' | 'negative' | 'crit'>('normal')
let deltaTimer: ReturnType<typeof setTimeout> | undefined

function showDelta(text: string, isCrit = false) {
  if (!text) return
  deltaBanner.value = text
  if (isCrit || text.includes('暴击')) {
    deltaTone.value = 'crit'
  } else if (text.includes('-')) {
    deltaTone.value = 'negative'
  } else {
    deltaTone.value = 'normal'
  }
  if (deltaTimer) clearTimeout(deltaTimer)
  deltaTimer = setTimeout(() => {
    deltaBanner.value = ''
  }, 2400)
}

function handleDirectEvent(event: EventModel) {
  if (props.inlineMode || !state.value.directTrackOnObs) return
  if (account.value.id <= 0 || account.value.id !== userId.value) return
  const key = event.eventId || `${event.type}:${event.uid}:${event.time}:${event.price}`
  if (directDeduper.hasOrAdd(key)) return
  const res = computeGoalEventDelta(effectiveState.value, {
    type: event.type,
    priceYuan: event.price ?? 0,
    guardLevel: event.guard_level,
    num: event.num ?? 1,
    giftName: event.msg,
  })
  if (!res) return
  if (res.addedProgress > 0) {
    localProgressOffset.value = Number((localProgressOffset.value + res.addedProgress).toFixed(2))
  }
  if (res.addedSeconds !== 0) {
    localAddedMs.value += res.addedSeconds * 1000
  }
  showDelta(res.deltaText, res.isCrit)
}

watch(
  () => [!props.inlineMode && state.value.directTrackOnObs && account.value.id > 0 && account.value.id === userId.value],
  async ([enabled]) => {
    if (enabled) {
      danmakuClient.onEvent('all', handleDirectEvent)
      try {
        await danmakuClient.ensureOpenlive()
      } catch {
        // 独立 OBS 源无 OpenLive 会话时降级为云端桥接同步
      }
    } else {
      danmakuClient.offEvent('all', handleDirectEvent)
    }
  },
  { immediate: true },
)

watch(
  () => state.value.lastDeltaTick,
  (tick, prev) => {
    if (prev !== undefined && tick !== prev && state.value.lastDeltaText) {
      showDelta(state.value.lastDeltaText)
    }
  },
)

onMounted(() => {
  unbindAction = onAction((action) => {
    if (action.type === 'DELTA_TIME') {
      showDelta(action.label, Boolean(action.isCrit))
    } else if (action.type === 'DELTA_PROGRESS') {
      showDelta(action.label)
    }
  })
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))
</script>

<template>
  <div
    class="goal-obs-root"
    :class="[
      `theme-${state.theme}`,
      {
        'is-inline': props.inlineMode,
        'is-no-shadow': props.noShadow,
        'is-light-backdrop': Boolean(state.lightBackdrop),
      },
    ]"
    :style="{ '--goal-accent': state.accentColor, fontFamily: customFontCss }"
  >
    <div class="goal-container">
      <div class="goal-top-row">
        <div class="goal-titles">
          <div class="goal-title">{{ state.title || '直播目标' }}</div>
          <div
            v-if="state.subtitle"
            class="goal-subtitle"
          >
            {{ state.subtitle }}
          </div>
        </div>

        <Transition name="delta-pop">
          <div
            v-if="deltaBanner"
            class="goal-delta-chip"
            :class="`is-${deltaTone}`"
          >
            <Sparkles
              v-if="deltaTone === 'crit'"
              class="delta-chip-icon"
            />
            <span>{{ deltaBanner }}</span>
          </div>
        </Transition>

        <div
          v-if="showCountdown"
          class="goal-clock"
          :class="{
            'is-paused': state.countdownPaused,
            'is-overtime': clockState.isOvertime,
            'is-zero': clockState.isZero,
          }"
        >
          <span class="clock-text">{{ clockState.formatted }}</span>
          <span
            v-if="state.countdownPaused"
            class="clock-status"
          >
            PAUSED
          </span>
          <span
            v-else-if="clockState.isOvertime"
            class="clock-status is-overtime-tag"
          >
            OVERTIME
          </span>
        </div>
      </div>

      <div
        v-if="showCountdown && clockState.isZero && state.zeroBannerText"
        class="goal-zero-banner"
      >
        <TimerOff class="size-3.5 shrink-0" />
        <span>{{ state.zeroBannerText }}</span>
      </div>

      <template v-if="showProgress">
        <div class="goal-bar-wrap">
          <div class="goal-bar-track">
            <div
              class="goal-bar-fill"
              :style="{ transform: `scaleX(${progressPercent / 100})` }"
            />
          </div>

          <!-- 阶段里程碑刻度点 -->
          <div
            v-if="sortedMilestones.length && state.target > 0"
            class="goal-milestone-ticks"
          >
            <span
              v-for="ms in sortedMilestones"
              :key="ms.id"
              class="milestone-tick"
              :class="{ 'is-reached': effectiveCurrent >= ms.target }"
              :style="{ left: `${Math.min(100, (ms.target / state.target) * 100)}%` }"
              :aria-label="`${ms.target}${state.unit} · ${ms.label}`"
            />
          </div>
        </div>

        <div class="goal-metrics-row">
          <span class="metric-current">
            <strong>{{ effectiveCurrent }}</strong>
            <span class="metric-sep">/</span>
            <span>{{ state.target }}</span>
            <span
              v-if="state.unit"
              class="metric-unit"
            >
              {{ state.unit }}
            </span>
          </span>

          <div class="goal-right-meta">
            <span
              v-if="nextMilestone"
              class="milestone-pill"
            >
              <Flag class="milestone-icon" />
              <span>{{ nextMilestone.target }}{{ state.unit }} {{ nextMilestone.label }}</span>
            </span>
            <span
              v-else-if="allMilestonesDone"
              class="milestone-pill is-done"
            >
              <Check class="milestone-icon" />
              <span>全部阶段已达成</span>
            </span>

            <span
              v-if="state.showPercent"
              class="metric-percent"
            >
              {{ displayPercentText }}
            </span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.goal-obs-root {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px 8px 8px;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  user-select: none;
}

.goal-container {
  width: 100%;
  max-width: 560px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  position: relative;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.goal-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.goal-titles {
  min-width: 0;
  flex: 1;
}

.goal-title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.goal-subtitle {
  font-size: 11px;
  opacity: 0.72;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.goal-clock {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.clock-text {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0.03em;
  line-height: 1;
}

.goal-clock.is-overtime .clock-text {
  color: #fbbf24;
}

.goal-clock.is-zero .clock-text {
  color: #fb7185;
}

.clock-status {
  font-size: 9px;
  font-weight: 700;
  padding: 2px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.14);
  letter-spacing: 0.08em;
}

.clock-status.is-overtime-tag {
  background: rgba(245, 158, 11, 0.24);
  color: #fde68a;
  border: 1px solid rgba(251, 191, 36, 0.5);
}

.goal-clock.is-paused {
  opacity: 0.78;
}

.goal-zero-banner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--goal-accent, #f43f5e) 22%, rgba(0, 0, 0, 0.25));
  border: 1px solid color-mix(in srgb, var(--goal-accent, #f43f5e) 55%, transparent);
  font-size: 12px;
  font-weight: 700;
}

.goal-delta-chip {
  position: absolute;
  top: -15px;
  right: 12px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--goal-accent, #f43f5e);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.goal-delta-chip.is-negative {
  background: linear-gradient(135deg, #0284c7, #2563eb);
}

.goal-delta-chip.is-crit {
  background: linear-gradient(135deg, #d97706, #f59e0b);
  color: #1c1917;
  box-shadow: 0 0 16px rgba(245, 158, 11, 0.65);
}

.delta-chip-icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
}

.delta-pop-enter-active,
.delta-pop-leave-active {
  transition: opacity 0.2s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.delta-pop-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.92);
}

.delta-pop-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.96);
}

.goal-bar-wrap {
  position: relative;
  width: 100%;
}

.goal-bar-track {
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.is-light-backdrop .goal-bar-track,
.theme-washi .goal-bar-track {
  background: rgba(15, 23, 42, 0.12);
}

.goal-bar-fill {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: var(--goal-accent, #f43f5e);
  transform-origin: left center;
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.goal-milestone-ticks {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.milestone-tick {
  position: absolute;
  top: 50%;
  width: 6px;
  height: 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.45);
  border: 1.5px solid rgba(15, 23, 42, 0.85);
  transform: translate(-50%, -50%);
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.milestone-tick.is-reached {
  background: #ffffff;
  border-color: var(--goal-accent, #f43f5e);
}

.goal-metrics-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.goal-right-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.milestone-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 240px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.14);
  font-size: 11px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.is-light-backdrop .milestone-pill,
.theme-washi .milestone-pill {
  background: rgba(15, 23, 42, 0.06);
  border-color: rgba(15, 23, 42, 0.14);
}

.milestone-pill.is-done {
  background: color-mix(in srgb, var(--goal-accent, #f43f5e) 24%, transparent);
  border-color: color-mix(in srgb, var(--goal-accent, #f43f5e) 45%, transparent);
}

.milestone-icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
  color: var(--goal-accent, #f43f5e);
}

.metric-current {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  flex-shrink: 0;
}

.metric-current strong {
  font-size: 16px;
  font-weight: 800;
}

.metric-sep {
  opacity: 0.55;
}

.metric-unit {
  opacity: 0.8;
  font-size: 12px;
}

.metric-percent {
  font-weight: 700;
  color: var(--goal-accent, #f43f5e);
  flex-shrink: 0;
}

/* 主题 1: card */
.theme-card .goal-container {
  background: rgba(17, 17, 22, 0.88);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  padding: 16px 20px;
  border-radius: 14px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
}

/* 主题 2: minimal */
.theme-minimal .goal-container {
  color: #ffffff;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
  padding: 8px 12px;
}

.theme-minimal .goal-bar-track {
  background: rgba(0, 0, 0, 0.45);
  border: 1px solid rgba(255, 255, 255, 0.25);
}

/* 主题 3: neon */
.theme-neon .goal-container {
  background: rgba(8, 10, 18, 0.92);
  color: #f8fafc;
  border: 1.5px solid var(--goal-accent, #f43f5e);
  box-shadow: 0 0 18px color-mix(in srgb, var(--goal-accent, #f43f5e) 35%, transparent);
  padding: 16px 20px;
  border-radius: 12px;
}

.theme-neon .clock-text {
  text-shadow: 0 0 12px color-mix(in srgb, var(--goal-accent, #f43f5e) 70%, transparent);
}

/* 主题 4: glass */
.theme-glass .goal-container {
  background: rgba(15, 23, 42, 0.72);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.28);
  backdrop-filter: blur(16px);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
  padding: 16px 20px;
  border-radius: 16px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
}

.is-no-shadow .goal-container,
.is-no-shadow .goal-delta-chip,
.is-no-shadow .clock-text {
  box-shadow: none !important;
  text-shadow: none !important;
}
</style>
