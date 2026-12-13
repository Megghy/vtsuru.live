<script setup lang="ts">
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
import { computeClockData, computeCountdownData, computeStopwatchData } from './clockPresentation'
import { DEFAULT_CLOCK_STATE } from './types'
import type { ClockAction, ClockState } from './types'

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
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

// 本地高精度时间驱动：仅显示毫秒时启用 rAF，其余场景降为 250ms 定时器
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
  if (isPaused || !state.value.showMilliseconds) {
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
  if (state.value.showMilliseconds) {
    rafId = requestAnimationFrame(tickRaf)
  } else {
    intervalId = setInterval(() => {
      now.value = Date.now()
    }, 250)
  }
}

watch(
  () => state.value.showMilliseconds,
  () => {
    if (!isPaused) startTicker()
  },
)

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
    :class="{ 'is-inline': props.inlineMode, 'has-custom-font': Boolean(customFontCss) }"
    :style="customFontCss ? { '--clock-custom-font': customFontCss } : undefined"
  >
    <!-- 1. 复古电子表 / 卡西欧 -->
    <CasioClock
      v-if="state.theme === 'casio'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 2. 拟物机械翻页钟 -->
    <FlipClock
      v-else-if="state.theme === 'flip'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 3. 瑞士现代杂志版式 -->
    <SwissClock
      v-else-if="state.theme === 'swiss'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 4. 纯透连笔花体字 -->
    <VintageClock
      v-else-if="state.theme === 'vintage'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 5. 工业 LED 点阵屏 -->
    <DotMatrixClock
      v-else-if="state.theme === 'dotmatrix'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 6. 太阳能科学计算器 -->
    <CalculatorClock
      v-else-if="state.theme === 'calculator'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 7. 赛博战术 HUD -->
    <TacticalClock
      v-else-if="state.theme === 'tactical'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 8. 灵动悬浮胶囊 -->
    <PillClock
      v-else-if="state.theme === 'pill'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 9. 软萌猫耳气泡 (Cute) -->
    <CuteClock
      v-else-if="state.theme === 'cute'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 10. 清新日系微风 (Fresh) -->
    <FreshClock
      v-else-if="state.theme === 'fresh'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 11. 8-Bit 像素街机 (Pixel) -->
    <PixelClock
      v-else-if="state.theme === 'pixel'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 12. 真空辉光管 (Nixie) -->
    <NixieClock
      v-else-if="state.theme === 'nixie'"
      :state="state"
      :clock-data="clockData"
      :countdown-data="countdownData"
      :stopwatch-data="stopwatchData"
    />

    <!-- 13. 纯字极简无框 -->
    <MinimalClock
      v-else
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
</style>
