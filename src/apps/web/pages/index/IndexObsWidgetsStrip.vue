<script setup lang="ts">
import { useDocumentVisibility, useIntersectionObserver } from '@vueuse/core'
import { ArrowUpRight, Check, Clock, Dices, Pause, Play, RotateCcw, Sparkles, Target } from 'lucide-vue-next'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'

import { isLoggedIn } from '@/api/account'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import { computeClockData, computeCountdownData, computeStopwatchData } from '@/apps/obs-store/components/clock/clockPresentation'
import DotMatrixClock from '@/apps/obs-store/components/clock/styles/DotMatrixClock.vue'
import { CLOCK_THEME_PRESETS, DEFAULT_CLOCK_STATE, type ClockState } from '@/apps/obs-store/components/clock/types'
import {
  computeGoalEventDelta,
  computeGoalProgressPercent,
  formatCountdownClock,
  getNextMilestone,
  getVisibleRemainingMs,
} from '@/apps/obs-store/components/goal/goalEngine'
import { DEFAULT_GOAL_STATE, type GoalState } from '@/apps/obs-store/components/goal/types'
import { WHEEL_PRESETS, type WheelSegment } from '@/apps/obs-store/components/wheel/types'
import {
  computeSectorArcs,
  computeSpinTargetAngle,
  pickWeightedIndex,
} from '@/apps/obs-store/components/wheel/wheelPhysics'
import { getCategoryCounts, getReadyComponentsCount, OBS_CATEGORIES } from '@/apps/obs-store/registry'
import { useObsStoreNavigation } from '@/apps/obs-store/useObsStoreNavigation'
import { Button } from '@/shared/ui/button'

import { getIndexSpotlightObsComponents } from './indexData'
import { clamp, easeOutCubic, lerp, useElementScrollProgress } from './useIndexMotion'

const props = defineProps<{
  scrollY: number
  isDesktop: boolean
  isReduced: boolean
}>()

// 非默认时钟样式按需异步加载，首屏零额外字体请求
const FlipClock = defineAsyncComponent(
  () => import('@/apps/obs-store/components/clock/styles/FlipClock.vue'),
)
const NixieClock = defineAsyncComponent(
  () => import('@/apps/obs-store/components/clock/styles/NixieClock.vue'),
)

const { openObsStore } = useObsStoreNavigation()
const readyObsCount = computed(() => getReadyComponentsCount())
const categoryCounts = computed(() => getCategoryCounts())
const displayCategories = computed(() => OBS_CATEGORIES.filter((c) => c.id !== 'all'))
const spotlightComponents = computed(() => getIndexSpotlightObsComponents())

const sectionEl = useTemplateRef<HTMLElement>('sectionEl')
const scrollState = useElementScrollProgress(sectionEl, {
  enterStartRatio: 0.98,
  enterEndRatio: 0.36,
})

const headerStyle = computed(() => {
  if (props.isReduced) return undefined
  const t = easeOutCubic(clamp(scrollState.enter * 1.45, 0, 1))
  return {
    transform: `translate3d(0, ${lerp(22, 0, t).toFixed(1)}px, 0)`,
    opacity: lerp(0.15, 1, t).toFixed(3),
  }
})

type DemoWidgetId = 'wheel' | 'goal' | 'clock'
const activeWidget = ref<DemoWidgetId>('wheel')

const isInView = ref(true)
const docVisibility = useDocumentVisibility()

useIntersectionObserver(sectionEl, ([entry]) => {
  isInView.value = entry?.isIntersecting ?? true
})

// ==================== 共享定时器（离屏自动暂停） ====================
const nowMs = ref(Date.now())
let tickerId: ReturnType<typeof setInterval> | null = null

type DemoClockStyle = 'dotmatrix' | 'flip' | 'nixie'
const clockState = reactive<ClockState>({
  ...structuredClone(DEFAULT_CLOCK_STATE),
  theme: 'dotmatrix',
  mode: 'clock',
  showSeconds: true,
  accentColor: '#38bdf8',
  textColor: '#f8fafc',
  countdownDuration: 30,
  timerElapsed: 0,
  timerStartTime: 0,
  timerRunning: false,
  timerEndText: 'START',
})

const goalState = reactive<GoalState>({
  ...structuredClone(DEFAULT_GOAL_STATE),
  title: '十月 30 舰耐久冲刺',
  current: 16,
  target: 30,
  unit: '舰',
  countdownEndAt: Date.now() + 92 * 60 * 1000,
  pausedRemainingMs: 92 * 60 * 1000,
  countdownPaused: false,
  secondsPerJianzhang: 1800,
  secondsPerYuan: 10,
  milestones: [
    { id: 'm1', target: 10, label: '解锁新杂谈背景' },
    { id: 'm2', target: 20, label: '开启歌回加场' },
    { id: 'm3', target: 30, label: '公开新衣剪影' },
  ],
})

const shouldTick = computed(() => {
  if (!isInView.value || docVisibility.value !== 'visible') return false
  if (activeWidget.value === 'clock') return true
  if (activeWidget.value === 'goal') return !goalState.countdownPaused
  return false
})

function syncTicker() {
  if (!shouldTick.value) {
    if (tickerId) {
      clearInterval(tickerId)
      tickerId = null
    }
    return
  }
  nowMs.value = Date.now()
  if (!tickerId) {
    tickerId = setInterval(() => {
      nowMs.value = Date.now()
      if (clockState.mode === 'countdown' && clockState.timerRunning) {
        const cd = computeCountdownData(clockState, nowMs.value)
        if (cd.isFinished) {
          clockState.timerRunning = false
          clockState.timerElapsed = clockState.countdownDuration * 1000
        }
      }
    }, 250)
  }
}

watch(shouldTick, syncTicker)

// ==================== 1. 物理大转盘（默认主角，共享 wheelPhysics） ====================
type WheelPresetKey = 'song' | 'punish' | 'gift'
const wheelPresetKey = ref<WheelPresetKey>('song')
const wheelCanvas = useTemplateRef<HTMLCanvasElement>('wheelCanvas')
const wheelRotation = ref(0)
const isWheelSpinning = ref(false)
const wheelWinner = ref<string | null>(null)
let wheelRafId: number | null = null

const currentWheelPreset = computed(() => WHEEL_PRESETS[wheelPresetKey.value] ?? WHEEL_PRESETS.song)
const wheelAriaLabel = computed(() => {
  const labels = currentWheelPreset.value.segments.map((item) => item.label).join('、')
  return `${currentWheelPreset.value.title}转盘，选项包括：${labels}`
})

function drawWheelCanvas() {
  const canvas = wheelCanvas.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const size = 252
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const px = Math.round(size * dpr)
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px
    canvas.height = px
  }

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, size, size)

  const cx = size / 2
  const cy = size / 2
  const radius = size * 0.43
  const segments = currentWheelPreset.value.segments
  const arcs = computeSectorArcs(segments, true)
  const rotRad = (wheelRotation.value * Math.PI) / 180

  ctx.beginPath()
  ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2)
  ctx.fillStyle = '#181c26'
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.stroke()

  for (const arc of arcs) {
    const startRad = ((arc.startDeg - 90) * Math.PI) / 180 + rotRad
    const endRad = ((arc.endDeg - 90) * Math.PI) / 180 + rotRad

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, radius, startRad, endRad)
    ctx.closePath()
    ctx.fillStyle = arc.segment.color
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(14,17,24,0.65)'
    ctx.stroke()

    const midRad = (startRad + endRad) / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(midRad)
    ctx.fillStyle = '#ffffff'
    ctx.font = '600 11px InterVariable, "Noto Sans SC", sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    const label = arc.segment.label.length > 6 ? `${arc.segment.label.slice(0, 6)}…` : arc.segment.label
    ctx.fillText(label, radius - 12, 0)
    ctx.restore()
  }

  ctx.beginPath()
  ctx.arc(cx, cy, 18, 0, Math.PI * 2)
  ctx.fillStyle = '#0e1118'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#38bdf8'
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(cx, cy, 4, 0, Math.PI * 2)
  ctx.fillStyle = '#38bdf8'
  ctx.fill()

  ctx.restore()
}

function stopWheelAnimation() {
  if (wheelRafId) {
    cancelAnimationFrame(wheelRafId)
    wheelRafId = null
  }
  isWheelSpinning.value = false
}

function spinWheel() {
  if (isWheelSpinning.value) return
  const segments = currentWheelPreset.value.segments
  const targetIdx = pickWeightedIndex(segments)
  if (targetIdx < 0) return

  const startDeg = wheelRotation.value
  const targetDeg = computeSpinTargetAngle(
    startDeg,
    segments,
    targetIdx,
    true,
    props.isReduced ? 1 : 5,
    0.2 + Math.random() * 0.6,
  )
  wheelWinner.value = null

  if (props.isReduced) {
    wheelRotation.value = targetDeg
    wheelWinner.value = segments[targetIdx]?.label ?? null
    drawWheelCanvas()
    return
  }

  isWheelSpinning.value = true
  const startTime = performance.now()
  const durationMs = 2800

  function step(now: number) {
    const t = Math.min(1, (now - startTime) / durationMs)
    const eased = 1 - Math.pow(1 - t, 3.6)
    wheelRotation.value = startDeg + (targetDeg - startDeg) * eased
    drawWheelCanvas()
    if (t < 1) {
      wheelRafId = requestAnimationFrame(step)
    } else {
      isWheelSpinning.value = false
      wheelWinner.value = (segments[targetIdx] as WheelSegment | undefined)?.label ?? null
      wheelRafId = null
    }
  }
  wheelRafId = requestAnimationFrame(step)
}

function selectWheelPreset(key: WheelPresetKey) {
  stopWheelAnimation()
  wheelPresetKey.value = key
  wheelRotation.value = 0
  wheelWinner.value = null
  nextTick(drawWheelCanvas)
}

watch(activeWidget, async (id) => {
  if (id === 'wheel') {
    await nextTick()
    drawWheelCanvas()
  } else {
    stopWheelAnimation()
  }
})

// ==================== 2. 耐久目标加钟（共享 goalEngine） ====================
const goalDeltaFlash = ref('')
let goalFlashTimer: ReturnType<typeof setTimeout> | null = null

const goalPercent = computed(() => computeGoalProgressPercent(goalState.current, goalState.target))
const goalNextMilestone = computed(() => getNextMilestone(goalState.current, goalState.milestones))
const goalClockText = computed(() => formatCountdownClock(getVisibleRemainingMs(goalState, nowMs.value)))

function triggerGoalEvent(kind: 'guard' | 'sc') {
  const now = Date.now()
  const res = computeGoalEventDelta(
    goalState,
    kind === 'guard'
      ? { type: EventDataTypes.Guard, priceYuan: 138, guardLevel: GuardLevel.Jianzhang, num: 1 }
      : { type: EventDataTypes.SC, priceYuan: 30, num: 1 },
    now,
  )
  if (!res) return
  Object.assign(goalState, res.patch)
  nowMs.value = now
  goalDeltaFlash.value = res.deltaText
  if (goalFlashTimer) clearTimeout(goalFlashTimer)
  goalFlashTimer = setTimeout(() => {
    goalDeltaFlash.value = ''
  }, 1800)
}

function toggleGoalPause() {
  const now = Date.now()
  if (goalState.countdownPaused) {
    goalState.countdownEndAt = now + goalState.pausedRemainingMs
    goalState.countdownPaused = false
  } else {
    goalState.pausedRemainingMs = getVisibleRemainingMs(goalState, now)
    goalState.countdownPaused = true
  }
  nowMs.value = now
}

function resetGoalDemo() {
  const now = Date.now()
  goalState.current = 16
  goalState.countdownEndAt = now + 92 * 60 * 1000
  goalState.pausedRemainingMs = 92 * 60 * 1000
  goalState.countdownPaused = false
  goalDeltaFlash.value = ''
  nowMs.value = now
}

// ==================== 3. 时钟与倒计时（辅助挂件） ====================
const clockData = computed(() => computeClockData(clockState, nowMs.value))
const countdownData = computed(() => computeCountdownData(clockState, nowMs.value))
const stopwatchData = computed(() => computeStopwatchData(clockState, nowMs.value))

const activeClockComponent = computed(() => {
  if (clockState.theme === 'flip') return FlipClock
  if (clockState.theme === 'nixie') return NixieClock
  return DotMatrixClock
})

const clockStyleOptions: readonly { id: DemoClockStyle; label: string }[] = [
  { id: 'dotmatrix', label: 'LED 点阵' },
  { id: 'flip', label: '机械翻页' },
  { id: 'nixie', label: '真空辉光管' },
]

function switchClockStyle(next: DemoClockStyle) {
  clockState.theme = next
  if (next === 'nixie') {
    clockState.accentColor = '#ff7700'
    clockState.title = '1.048596%'
  } else {
    clockState.accentColor = '#38bdf8'
    clockState.title = ''
  }
}

function setClockMode(mode: 'clock' | 'countdown') {
  clockState.mode = mode
  if (mode === 'countdown') {
    clockState.timerElapsed = 0
    clockState.timerStartTime = Date.now()
    clockState.timerRunning = true
  } else {
    clockState.timerRunning = false
  }
  nowMs.value = Date.now()
}

function toggleCountdownRun() {
  const now = Date.now()
  if (clockState.timerRunning) {
    clockState.timerElapsed += Math.max(0, now - clockState.timerStartTime)
    clockState.timerRunning = false
  } else {
    const cd = computeCountdownData(clockState, now)
    if (cd.isFinished) clockState.timerElapsed = 0
    clockState.timerStartTime = now
    clockState.timerRunning = true
  }
  nowMs.value = now
}

function resetCountdown() {
  clockState.timerElapsed = 0
  clockState.timerStartTime = Date.now()
  clockState.timerRunning = false
  nowMs.value = Date.now()
}

const activeComponentLabel = computed(() => {
  if (activeWidget.value === 'wheel') return '物理大转盘'
  if (activeWidget.value === 'goal') return '目标进度与耐久加钟'
  return '直播时钟与倒计时'
})

onMounted(() => {
  syncTicker()
  drawWheelCanvas()
})

onBeforeUnmount(() => {
  if (tickerId) clearInterval(tickerId)
  stopWheelAnimation()
  if (goalFlashTimer) clearTimeout(goalFlashTimer)
})
</script>

<template>
  <section
    id="obs-widgets"
    ref="sectionEl"
    class="relative overflow-x-clip border-y border-border/70 bg-inset/30 dark:bg-muted/20 backdrop-blur-[2px] py-16 sm:py-22"
  >
    <div class="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
      <div
        class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between will-change-transform"
        :style="headerStyle"
      >
        <div class="max-w-2xl">
          <h2 class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            OBS 组件库：{{ readyObsCount }} 款实时直播组件
          </h2>
          <p class="mt-2 text-sm text-muted-foreground sm:text-base">
            下方为真实组件交互演示，可直接点击试用；在组件库调好样式后复制 OBS 源链接即可使用。
          </p>
        </div>

        <Button
          variant="outline"
          class="self-start sm:self-auto gap-1.5"
          @click="openObsStore()"
        >
          {{ isLoggedIn ? `进入 OBS 组件库（${readyObsCount} 款）` : `免登录试用 ${readyObsCount} 款组件` }}
          <ArrowUpRight class="size-3.5" />
        </Button>
      </div>

      <!-- 主体 12 列：左 7 列真实互动演播试玩 + 右 5 列精选组件清册 -->
      <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        <div class="lg:col-span-7 flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#0E1118] text-zinc-100 shadow-lg">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
            <div
              class="inline-flex items-center gap-1 rounded-lg bg-white/[0.05] p-1"
              role="group"
              aria-label="选择互动试玩组件"
            >
              <button
                v-for="tab in [
                  { id: 'wheel', label: '物理大转盘', icon: Dices },
                  { id: 'goal', label: '耐久目标加钟', icon: Target },
                  { id: 'clock', label: '时钟与倒计时', icon: Clock },
                ] as const"
                :key="tab.id"
                type="button"
                :aria-pressed="activeWidget === tab.id"
                class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                :class="
                  activeWidget === tab.id
                    ? 'bg-brand text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                "
                @click="activeWidget = tab.id"
              >
                <component
                  :is="tab.icon"
                  class="size-3.5"
                />
                {{ tab.label }}
              </button>
            </div>

            <span class="text-[11px] text-zinc-400">
              {{
                activeWidget === 'wheel'
                  ? '自定义权重 · 物理减速'
                  : activeWidget === 'goal'
                    ? '监听舰长与 SC · 自动加钟'
                    : `${CLOCK_THEME_PRESETS.length} 套样式预设 · 本地时间`
              }}
            </span>
          </div>

          <!-- 中央真实组件渲染区 -->
          <div class="relative flex min-h-[304px] flex-1 items-center justify-center bg-[#090B10] px-4 py-6 sm:px-6">
            <Transition
              name="page-fade"
              mode="out-in"
              @enter="activeWidget === 'wheel' && drawWheelCanvas()"
            >
              <!-- 1. 物理大转盘 -->
              <div
                v-if="activeWidget === 'wheel'"
                key="wheel"
                class="flex flex-col items-center gap-5 sm:flex-row sm:gap-8"
              >
              <div class="relative flex items-center justify-center">
                <span
                  class="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 border-x-[7px] border-t-[13px] border-x-transparent border-t-rose-500 drop-shadow"
                  aria-hidden="true"
                />
                <canvas
                  ref="wheelCanvas"
                  role="img"
                  :aria-label="wheelAriaLabel"
                  width="252"
                  height="252"
                  class="size-[224px] sm:size-[252px]"
                />
              </div>

              <div class="flex min-w-[180px] flex-col items-center gap-3 text-center sm:items-start sm:text-left">
                <div class="text-xs font-medium text-zinc-400">
                  {{ currentWheelPreset.title }}
                </div>
                <div
                  role="status"
                  aria-live="polite"
                  class="min-h-[30px] text-lg font-bold text-white"
                >
                  <span v-if="wheelWinner">{{ wheelWinner }}</span>
                  <span
                    v-else-if="isWheelSpinning"
                    class="text-brand"
                  >
                    抽取中…
                  </span>
                  <span
                    v-else
                    class="text-sm font-normal text-zinc-500"
                  >
                    点击下方开始抽取
                  </span>
                </div>
                <button
                  type="button"
                  :disabled="isWheelSpinning"
                  class="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-xs font-semibold text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  @click="spinWheel"
                >
                  <Dices class="size-3.5" />
                  {{ isWheelSpinning ? '旋转中' : '开始抽取' }}
                </button>
              </div>
            </div>

              <!-- 2. 耐久目标与加钟引擎 -->
              <div
                v-else-if="activeWidget === 'goal'"
                key="goal"
                class="w-full max-w-[460px] space-y-4"
              >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="text-sm font-bold text-white">{{ goalState.title }}</div>
                  <div class="mt-0.5 text-xs text-zinc-400">
                    <template v-if="goalNextMilestone">
                      下一里程碑：{{ goalNextMilestone.target }}{{ goalState.unit }}（{{ goalNextMilestone.label }}）
                    </template>
                    <template v-else>
                      <span class="inline-flex items-center gap-1 text-emerald-400">
                        <Check class="size-3.5" />
                        已达成全部里程碑
                      </span>
                    </template>
                  </div>
                </div>

                <div class="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-right">
                  <div class="text-[10px] text-zinc-400">耐久剩余</div>
                  <div class="font-mono text-sm font-bold text-brand tabular-nums">
                    {{ goalClockText }}
                  </div>
                </div>
              </div>

              <div>
                <div class="mb-1.5 flex items-baseline justify-between text-xs">
                  <span class="font-mono font-bold text-white tabular-nums">
                    {{ goalState.current }} / {{ goalState.target }} {{ goalState.unit }}
                  </span>
                  <span class="font-mono text-zinc-400 tabular-nums">
                    {{ goalPercent.toFixed(0) }}%
                  </span>
                </div>
                <div class="relative h-3 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    class="h-full w-full origin-left rounded-full bg-gradient-to-r from-brand to-sky-300 transition-transform duration-300"
                    :style="{ transform: `scaleX(${Math.min(1, goalPercent / 100)})` }"
                  />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-opacity hover:opacity-90 cursor-pointer"
                    @click="triggerGoalEvent('guard')"
                  >
                    <Sparkles class="size-3.5" />
                    模拟 +1 舰长（+30 分）
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
                    @click="triggerGoalEvent('sc')"
                  >
                    模拟 SC ￥30（+5 分）
                  </button>
                </div>

                <span
                  v-if="goalDeltaFlash"
                  role="status"
                  class="font-mono text-xs font-semibold text-emerald-400"
                >
                  {{ goalDeltaFlash }}
                </span>
              </div>
            </div>

              <!-- 3. 真实时钟样式 -->
              <div
                v-else
                key="clock"
                class="flex w-full flex-col items-center justify-center overflow-x-auto py-1"
              >
                <component
                  :is="activeClockComponent"
                  :state="clockState"
                  :clock-data="clockData"
                  :countdown-data="countdownData"
                  :stopwatch-data="stopwatchData"
                />
              </div>
            </Transition>
          </div>

          <!-- 底部参数微调 + 商店跳转 -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-xs sm:px-5">
            <template v-if="activeWidget === 'wheel'">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  v-for="preset in [
                    { key: 'song', label: '歌回随机' },
                    { key: 'punish', label: '惩罚挑战' },
                    { key: 'gift', label: '舰长福利' },
                  ] as const"
                  :key="preset.key"
                  type="button"
                  :aria-pressed="wheelPresetKey === preset.key"
                  class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer"
                  :class="
                    wheelPresetKey === preset.key
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                  "
                  @click="selectWheelPreset(preset.key)"
                >
                  {{ preset.label }}
                </button>
              </div>
            </template>

            <template v-else-if="activeWidget === 'goal'">
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-zinc-200 hover:bg-white/10 cursor-pointer"
                  @click="toggleGoalPause"
                >
                  <component
                    :is="goalState.countdownPaused ? Play : Pause"
                    class="size-3"
                  />
                  {{ goalState.countdownPaused ? '继续计时' : '暂停计时' }}
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-zinc-300 hover:bg-white/10 cursor-pointer"
                  @click="resetGoalDemo"
                >
                  <RotateCcw class="size-3" />
                  重置演示
                </button>
              </div>
            </template>

            <template v-else>
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  v-for="opt in clockStyleOptions"
                  :key="opt.id"
                  type="button"
                  :aria-pressed="clockState.theme === opt.id"
                  class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer"
                  :class="
                    clockState.theme === opt.id
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                  "
                  @click="switchClockStyle(opt.id)"
                >
                  {{ opt.label }}
                </button>
                <span class="mx-1 text-white/15">|</span>
                <button
                  type="button"
                  class="rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-zinc-200 hover:bg-white/10 cursor-pointer"
                  @click="setClockMode(clockState.mode === 'clock' ? 'countdown' : 'clock')"
                >
                  {{ clockState.mode === 'clock' ? '30s 倒计时' : '切回时钟' }}
                </button>
                <template v-if="clockState.mode === 'countdown'">
                  <button
                    type="button"
                    :aria-label="clockState.timerRunning ? '暂停倒计时' : '开始倒计时'"
                    class="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 text-zinc-200 hover:bg-white/10 cursor-pointer"
                    @click="toggleCountdownRun"
                  >
                    <component
                      :is="clockState.timerRunning ? Pause : Play"
                      class="size-3"
                    />
                  </button>
                  <button
                    type="button"
                    aria-label="重置倒计时"
                    class="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 text-zinc-300 hover:bg-white/10 cursor-pointer"
                    @click="resetCountdown"
                  >
                    <RotateCcw class="size-3" />
                  </button>
                </template>
              </div>
            </template>

            <button
              type="button"
              class="inline-flex items-center gap-1 font-medium text-brand hover:underline underline-offset-4 cursor-pointer"
              @click="openObsStore(activeWidget)"
            >
              自定义{{ activeComponentLabel }}
              <ArrowUpRight class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- 右 5 列：分类计数 + 6 款高辨识度组件清册 -->
        <div class="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                v-for="cat in displayCategories"
                :key="cat.id"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-md border border-border bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-brand/60 hover:text-brand cursor-pointer"
                @click="openObsStore()"
              >
                <component
                  :is="cat.icon"
                  v-if="cat.icon"
                  class="size-3.5 text-muted-foreground"
                />
                <span>{{ cat.name }}</span>
                <span class="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {{ categoryCounts[cat.id] }}
                </span>
              </button>
            </div>

            <ul class="mt-4 divide-y divide-border/75 border-y border-border/75">
              <li
                v-for="comp in spotlightComponents"
                :key="comp.id"
              >
                <button
                  type="button"
                  class="group flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  @click="openObsStore(comp.id)"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-muted-foreground ring-1 ring-border/80 group-hover:text-brand transition-colors">
                      <component
                        :is="comp.icon"
                        class="size-4"
                      />
                    </span>
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="truncate text-sm font-semibold text-foreground group-hover:text-brand transition-colors">
                          {{ comp.name }}
                        </span>
                        <span
                          v-if="comp.defaultResolution"
                          class="hidden sm:inline font-mono text-[11px] text-muted-foreground/80 tabular-nums"
                        >
                          {{ comp.defaultResolution.width }}×{{ comp.defaultResolution.height }}
                        </span>
                      </div>
                      <p class="mt-0.5 truncate text-xs text-muted-foreground">
                        {{ comp.shortDescription }}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight class="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                </button>
              </li>
            </ul>
          </div>

          <p class="mt-3.5 text-xs text-muted-foreground">
            另含实时语音字幕、直播日程、计数器、语音头像框、盲盒盈亏统计等，均可直接添加为 OBS 浏览器源。
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
