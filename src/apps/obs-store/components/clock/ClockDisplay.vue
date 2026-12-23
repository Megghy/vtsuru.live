<script setup lang="ts">
import type { Component } from 'vue'
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import CalculatorClock from './styles/CalculatorClock.vue'
import CasioClock from './styles/CasioClock.vue'
import CuteClock from './styles/CuteClock.vue'
import DotMatrixClock from './styles/DotMatrixClock.vue'
import FlipClock from './styles/FlipClock.vue'
import FreshClock from './styles/FreshClock.vue'
import MinimalClock from './styles/MinimalClock.vue'
import NixieClock from './styles/NixieClock.vue'
import PillClock from './styles/PillClock.vue'
import PixelClock from './styles/PixelClock.vue'
import SwissClock from './styles/SwissClock.vue'
import TacticalClock from './styles/TacticalClock.vue'
import VintageClock from './styles/VintageClock.vue'
import {
  computeClockData,
  computeCountdownData,
  computeStopwatchData,
  MILLISECOND_SUPPORTED_THEMES,
} from './clockPresentation'
import { DEFAULT_CLOCK_STATE } from './types'
import type { ClockAction, ClockState, ClockTheme } from './types'

const THEME_COMPONENTS: Record<ClockTheme, Component> = {
  casio: CasioClock,
  flip: FlipClock,
  swiss: SwissClock,
  vintage: VintageClock,
  dotmatrix: DotMatrixClock,
  calculator: CalculatorClock,
  tactical: TacticalClock,
  pill: PillClock,
  cute: CuteClock,
  fresh: FreshClock,
  pixel: PixelClock,
  nixie: NixieClock,
  minimal: MinimalClock,
}

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
  noShadow?: boolean
}>()

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state } = useObsBridge<ClockState, ClockAction>({
  componentId: 'clock',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_CLOCK_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const activeComponent = computed(() => THEME_COMPONENTS[state.value.theme] ?? MinimalClock)
const shouldUseRaf = computed(
  () => state.value.showMilliseconds && MILLISECOND_SUPPORTED_THEMES.has(state.value.theme),
)

// 仅在当前主题支持且开启毫秒显示时启用 60fps rAF，其余场景降为 250ms 定时器
const now = ref(Date.now())
let rafId: number | null = null
let intervalId: ReturnType<typeof setInterval> | null = null
let isPaused = true

function stopTicker() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  if (intervalId !== null) {
    clearInterval(intervalId)
    intervalId = null
  }
}

function tickRaf() {
  if (isPaused || !shouldUseRaf.value) {
    rafId = null
    return
  }
  now.value = Date.now()
  rafId = requestAnimationFrame(tickRaf)
}

function startTicker() {
  stopTicker()
  if (isPaused) return
  now.value = Date.now()
  if (shouldUseRaf.value) {
    rafId = requestAnimationFrame(tickRaf)
  } else {
    intervalId = setInterval(() => {
      now.value = Date.now()
    }, 250)
  }
}

watch(shouldUseRaf, () => {
  if (!isPaused) startTicker()
})

onMounted(() => {
  isPaused = false
  startTicker()
})

onActivated(() => {
  isPaused = false
  startTicker()
})

onDeactivated(() => {
  isPaused = true
  stopTicker()
})

onUnmounted(() => {
  isPaused = true
  stopTicker()
})

const clockData = computed(() => computeClockData(state.value, now.value))
const countdownData = computed(() => computeCountdownData(state.value, now.value))
const stopwatchData = computed(() => computeStopwatchData(state.value, now.value))
</script>

<template>
  <div
    class="clock-obs-wrapper"
    :class="{
      'is-inline': props.inlineMode,
      'has-custom-font': Boolean(customFontCss),
      'is-no-shadow': props.noShadow,
    }"
    :style="customFontCss ? { '--clock-custom-font': customFontCss } : undefined"
  >
    <component
      :is="activeComponent"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />
  </div>
</template>

<style scoped>
.clock-obs-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.clock-obs-wrapper.is-inline {
  width: 100%;
  height: 100%;
}

.clock-obs-wrapper.has-custom-font,
.clock-obs-wrapper.has-custom-font :deep(*) {
  font-family: var(--clock-custom-font) !important;
}

.clock-obs-wrapper.is-no-shadow :deep(*) {
  box-shadow: none !important;
  text-shadow: none !important;
}
</style>
