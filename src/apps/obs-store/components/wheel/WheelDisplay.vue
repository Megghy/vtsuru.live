<script setup lang="ts">
import { Crown, Sparkles, Star } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import { DEFAULT_WHEEL_STATE } from './types'
import type { WheelAction, WheelPrizeRarity, WheelSpinRecord, WheelState } from './types'
import { computeSectorArcs, easeOutQuart, resolveSectorAtRotation } from './wheelPhysics'

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
  noShadow?: boolean
}>()

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction } = useObsBridge<WheelState, WheelAction>({
  componentId: 'wheel',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_WHEEL_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const displayMode = computed(() => state.value.displayMode ?? 'wheel')
const activeTier = computed(() =>
  (state.value.tiers ?? []).find((t) => t.id === state.value.activeTierId) ?? null,
)
const gridColumns = computed(() => {
  const count = state.value.segments.length
  if (count <= 4) return 2
  if (count <= 9) return 3
  return 4
})

const canvasRef = ref<HTMLCanvasElement | null>(null)
const rotationDeg = ref(0)
const isSpinning = ref(false)
const pointerKick = ref(false)
const activeGridIndex = ref<number>(-1)
const winnerInfo = ref<{
  label: string
  user?: string
  tierName?: string
  rarity?: WheelPrizeRarity
} | null>(null)

const PASTEL_PALETTE = ['#fda4af', '#93c5fd', '#c4b5fd', '#86efac', '#fcd34d', '#67e8f9', '#f9a8d4', '#a5b4fc']

let animFrameId: number | null = null
let lastPlayedSpinId = ''
let lastTickSectorIdx = -1
let audioCtx: AudioContext | null = null
let winnerTimer: ReturnType<typeof setTimeout> | undefined
let pointerKickTimer: ReturnType<typeof setTimeout> | undefined
let unbindAction: (() => void) | undefined

function clearPointerKick() {
  if (pointerKickTimer) {
    clearTimeout(pointerKickTimer)
    pointerKickTimer = undefined
  }
  pointerKick.value = false
}

function playTickSound(isWin = false) {
  if (!state.value.soundEnabled) return
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    audioCtx ??= new AudioCtx()
    if (audioCtx.state === 'suspended') void audioCtx.resume()

    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = isWin ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(isWin ? 880 : 620, audioCtx.currentTime)
    if (isWin) {
      osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.14)
    }

    gain.gain.setValueAtTime(isWin ? 0.14 : 0.05, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (isWin ? 0.28 : 0.035))

    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start()
    osc.stop(audioCtx.currentTime + (isWin ? 0.3 : 0.04))
  } catch {
    // 浏览器未交互或音频策略阻止时静默忽略
  }
}

function drawWheel() {
  if (displayMode.value !== 'wheel') return
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const size = Math.max(220, state.value.sizePx || 420)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetPx = Math.round(size * dpr)
  if (canvas.width !== targetPx || canvas.height !== targetPx) {
    canvas.width = targetPx
    canvas.height = targetPx
  }

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, size, size)

  const cx = size / 2
  const cy = size / 2
  const outerRadius = size * 0.45
  const arcs = computeSectorArcs(state.value.segments, state.value.proportionalAngles)
  const rotRad = (rotationDeg.value * Math.PI) / 180

  const theme = state.value.theme
  const isPastel = theme === 'pastel' || Boolean(state.value.lightBackdrop)
  const isNeon = theme === 'neon' && !state.value.lightBackdrop

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, outerRadius + 8, 0, Math.PI * 2)
  ctx.fillStyle = isNeon ? '#090d16' : isPastel ? '#fff7ed' : 'rgba(18, 18, 24, 0.92)'
  ctx.fill()
  if (isNeon) {
    ctx.strokeStyle = state.value.pointerColor || '#f43f5e'
    ctx.lineWidth = 3
    ctx.stroke()
  } else if (isPastel) {
    ctx.strokeStyle = '#fed7aa'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, outerRadius + 1.5, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.restore()

  arcs.forEach((arc, idx) => {
    const startRad = (arc.startDeg * Math.PI) / 180 + rotRad - Math.PI / 2
    const endRad = (arc.endDeg * Math.PI) / 180 + rotRad - Math.PI / 2
    const soldOut = typeof arc.segment.stock === 'number' && arc.segment.stock <= 0

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, outerRadius, startRad, endRad)
    ctx.closePath()
    ctx.fillStyle = soldOut
      ? '#475569'
      : isPastel
        ? PASTEL_PALETTE[idx % PASTEL_PALETTE.length]
        : arc.segment.color || '#3b82f6'
    ctx.fill()

    ctx.strokeStyle = isPastel ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.35)'
    ctx.lineWidth = isPastel ? 2 : 1.5
    ctx.stroke()

    if (arc.spanDeg >= 8) {
      const midRad = (startRad + endRad) / 2
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(midRad)
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = soldOut ? 'rgba(255,255,255,0.45)' : isPastel ? '#44403c' : '#ffffff'
      const fontSize = Math.max(11, Math.min(16, Math.round(size * 0.036)))
      const fontFamily = customFontCss.value || '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      ctx.font = `700 ${fontSize}px ${fontFamily}`
      if (!props.noShadow && !isPastel) {
        ctx.shadowColor = 'rgba(0,0,0,0.65)'
        ctx.shadowBlur = 4
      }

      const label = arc.segment.label.length > 10 ? `${arc.segment.label.slice(0, 9)}…` : arc.segment.label
      ctx.fillText(label, outerRadius - 18, 0)
      ctx.restore()
    }
  })

  const bulbCount = 16
  for (let i = 0; i < bulbCount; i++) {
    const angle = (i / bulbCount) * Math.PI * 2 + rotRad * 0.25
    const bx = cx + Math.cos(angle) * (outerRadius + 4)
    const by = cy + Math.sin(angle) * (outerRadius + 4)
    ctx.beginPath()
    ctx.arc(bx, by, 2.3, 0, Math.PI * 2)
    ctx.fillStyle = isPastel ? (i % 2 === 0 ? '#fde68a' : '#fbcfe8') : i % 2 === 0 ? '#fef08a' : '#ffffff'
    ctx.fill()
  }

  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.065, 0, Math.PI * 2)
  ctx.fillStyle = isPastel ? '#fffbeb' : '#ffffff'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = state.value.pointerColor || '#f43f5e'
  ctx.stroke()

  ctx.restore()
}

function finishSpin(spin: WheelSpinRecord) {
  animFrameId = null
  isSpinning.value = false
  rotationDeg.value = spin.targetAngleDeg
  activeGridIndex.value = spin.targetIndex
  drawWheel()
  playTickSound(true)
  winnerInfo.value = {
    label: spin.winnerLabel,
    user: spin.winnerUser,
    tierName: spin.tierName,
    rarity: spin.winnerRarity,
  }
  winnerTimer = setTimeout(() => {
    winnerInfo.value = null
  }, 4800)
}

function startGridMarqueeAnimation(spin: WheelSpinRecord) {
  const count = state.value.segments.length
  if (count === 0) return
  const startIndex = activeGridIndex.value >= 0 ? activeGridIndex.value % count : 0
  const loops = Math.max(4, Math.min(7, Math.round((spin.durationMs || 4200) / 800)))
  const deltaToTarget = (spin.targetIndex - startIndex + count) % count
  const totalSteps = loops * count + deltaToTarget
  const duration = Math.max(1200, spin.durationMs)
  const startTime = performance.now()
  let lastStep = -1

  function step(now: number) {
    const progress = Math.min(1, (now - startTime) / duration)
    const eased = easeOutQuart(progress)
    const currentStep = Math.floor(eased * totalSteps)
    if (currentStep !== lastStep) {
      lastStep = currentStep
      activeGridIndex.value = (startIndex + currentStep) % count
      playTickSound(false)
    }
    if (progress < 1) {
      animFrameId = requestAnimationFrame(step)
    } else {
      finishSpin(spin)
    }
  }

  animFrameId = requestAnimationFrame(step)
}

function startSpinAnimation(spin: WheelSpinRecord, fromLiveAction = false) {
  if (lastPlayedSpinId === spin.spinId) return
  lastPlayedSpinId = spin.spinId

  if (animFrameId !== null) cancelAnimationFrame(animFrameId)
  if (winnerTimer) clearTimeout(winnerTimer)
  clearPointerKick()

  if (!fromLiveAction) {
    const elapsed = Date.now() - spin.startedAt
    if (elapsed > spin.durationMs + 2500) {
      rotationDeg.value = spin.targetAngleDeg
      activeGridIndex.value = spin.targetIndex
      isSpinning.value = false
      drawWheel()
      return
    }
  }

  winnerInfo.value = null
  isSpinning.value = true

  if ((spin.displayMode ?? displayMode.value) === 'grid') {
    startGridMarqueeAnimation(spin)
    return
  }

  const startRotation = rotationDeg.value
  const totalDelta = spin.targetAngleDeg - startRotation
  const duration = Math.max(1000, spin.durationMs)
  const startTime = performance.now()
  lastTickSectorIdx = -1

  function step(now: number) {
    const progress = Math.min(1, (now - startTime) / duration)
    const eased = easeOutQuart(progress)
    rotationDeg.value = startRotation + totalDelta * eased

    const currentSector = resolveSectorAtRotation(
      state.value.segments,
      rotationDeg.value,
      state.value.proportionalAngles,
    )
    if (currentSector && currentSector.index !== lastTickSectorIdx) {
      lastTickSectorIdx = currentSector.index
      pointerKick.value = true
      if (pointerKickTimer) clearTimeout(pointerKickTimer)
      pointerKickTimer = setTimeout(() => {
        pointerKickTimer = undefined
        pointerKick.value = false
      }, 70)
      playTickSound(false)
    }

    drawWheel()

    if (progress < 1) {
      animFrameId = requestAnimationFrame(step)
    } else {
      finishSpin(spin)
    }
  }

  animFrameId = requestAnimationFrame(step)
}

watch(
  () => [
    state.value.segments,
    state.value.proportionalAngles,
    state.value.theme,
    state.value.displayMode,
    state.value.lightBackdrop,
    state.value.pointerColor,
    state.value.sizePx,
    state.value.fontFamily,
  ],
  () => {
    drawWheel()
    if (state.value.fontFamily) void document.fonts?.ready.then(() => drawWheel())
  },
  { deep: true },
)

watch(
  () => state.value.lastSpin?.spinId,
  (spinId) => {
    if (spinId && state.value.lastSpin) {
      startSpinAnimation(state.value.lastSpin)
    }
  },
  { immediate: true },
)

onMounted(() => {
  drawWheel()
  document.fonts?.addEventListener('loadingdone', drawWheel)
  unbindAction = onAction((action) => {
    if (action.type === 'SPIN') {
      startSpinAnimation(action.spin, true)
    } else if (action.type === 'RESET_ROTATION') {
      if (animFrameId !== null) cancelAnimationFrame(animFrameId)
      if (winnerTimer) clearTimeout(winnerTimer)
      clearPointerKick()
      isSpinning.value = false
      winnerInfo.value = null
      rotationDeg.value = 0
      activeGridIndex.value = -1
      drawWheel()
    }
  })
})

onUnmounted(() => {
  unbindAction?.()
  document.fonts?.removeEventListener('loadingdone', drawWheel)
  if (animFrameId !== null) cancelAnimationFrame(animFrameId)
  if (winnerTimer) clearTimeout(winnerTimer)
  clearPointerKick()
  if (audioCtx) {
    void audioCtx.close().catch(() => {})
    audioCtx = null
  }
})

watch(
  () => props.noShadow,
  () => {
    drawWheel()
  },
)
</script>

<template>
  <div
    class="wheel-obs-root"
    :class="[
      `theme-${state.theme}`,
      {
        'is-inline': props.inlineMode,
        'is-light-backdrop': Boolean(state.lightBackdrop),
        'is-no-shadow': props.noShadow,
      },
    ]"
    :style="{
      '--wheel-accent': state.pointerColor || '#f43f5e',
      fontFamily: customFontCss,
    }"
  >
    <div class="wheel-header-row">
      <div
        v-if="state.title"
        class="wheel-title-pill"
        :style="{ borderColor: state.pointerColor }"
      >
        <span>{{ state.title }}</span>
        <span
          v-if="activeTier"
          class="wheel-tier-tag"
        >
          {{ activeTier.name }}
        </span>
      </div>
      <span
        v-if="(state.pendingQueueCount ?? 0) > 0"
        class="wheel-queue-pill"
      >
        待抽 {{ state.pendingQueueCount }}
      </span>
    </div>

    <!-- 形态 1：圆形大转盘 -->
    <div
      v-if="displayMode === 'wheel'"
      class="wheel-stage"
      :style="{
        width: `${state.sizePx}px`,
        height: `${state.sizePx}px`,
      }"
    >
      <div
        class="wheel-pointer"
        :class="{ 'is-kicked': pointerKick }"
        :style="{ borderTopColor: state.pointerColor }"
      />

      <canvas
        ref="canvasRef"
        class="wheel-canvas"
        :style="{
          width: `${state.sizePx}px`,
          height: `${state.sizePx}px`,
        }"
      />

      <Transition name="winner-pop">
        <div
          v-if="winnerInfo"
          class="wheel-winner-banner"
          :class="winnerInfo.rarity ? `rarity-${winnerInfo.rarity}` : ''"
          :style="{ borderColor: state.pointerColor }"
        >
          <span class="winner-kicker">
            {{ winnerInfo.user ? `${winnerInfo.user} 抽中` : '抽中结果' }}
            <template v-if="winnerInfo.rarity === 'surprise'"> · 惊喜大奖</template>
            <template v-else-if="winnerInfo.rarity === 'priority'"> · 优先核销</template>
          </span>
          <strong class="winner-label">{{ winnerInfo.label }}</strong>
        </div>
      </Transition>
    </div>

    <!-- 形态 2：跑马灯逐灯九宫格 -->
    <div
      v-else
      class="marquee-stage"
      :style="{ width: `${Math.min(540, Math.max(320, state.sizePx))}px` }"
    >
      <div
        class="marquee-grid"
        :style="{ gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))` }"
      >
        <div
          v-for="(seg, idx) in state.segments"
          :key="seg.id"
          class="marquee-cell"
          :class="{
            'is-lit': activeGridIndex === idx,
            'is-sold-out': typeof seg.stock === 'number' && seg.stock <= 0,
            'is-surprise': seg.rarity === 'surprise',
            'is-priority': seg.rarity === 'priority',
          }"
          :style="{ '--cell-color': seg.color || '#3b82f6' }"
        >
          <div class="marquee-cell-top">
            <span class="marquee-cell-dot" />
            <span
              v-if="seg.rarity === 'surprise'"
              class="marquee-rarity-tag is-surprise"
            >
              <Crown class="size-2.5" />
              大奖
            </span>
            <span
              v-else-if="seg.rarity === 'priority'"
              class="marquee-rarity-tag is-priority"
            >
              <Star class="size-2.5" />
              优先
            </span>
            <span
              v-if="typeof seg.stock === 'number'"
              class="marquee-stock"
            >
              {{ seg.stock > 0 ? `余 ${seg.stock}` : '已空' }}
            </span>
          </div>
          <div class="marquee-cell-label">{{ seg.label }}</div>
        </div>
      </div>

      <Transition name="winner-pop">
        <div
          v-if="winnerInfo"
          class="wheel-winner-banner is-grid-banner"
          :class="winnerInfo.rarity ? `rarity-${winnerInfo.rarity}` : ''"
          :style="{ borderColor: state.pointerColor }"
        >
          <span class="winner-kicker">
            <Sparkles class="inline size-3 mr-1" />
            {{ winnerInfo.user ? `${winnerInfo.user} 抽中` : '逐灯落点' }}
            <template v-if="winnerInfo.tierName"> · {{ winnerInfo.tierName }}</template>
          </span>
          <strong class="winner-label">{{ winnerInfo.label }}</strong>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.wheel-obs-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
}

.wheel-header-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.wheel-title-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 999px;
  background: rgba(15, 18, 28, 0.88);
  color: #ffffff;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.03em;
  border: 2px solid #f43f5e;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}

.wheel-tier-tag {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--wheel-accent, #f43f5e) 26%, transparent);
  color: #fde68a;
}

.wheel-queue-pill {
  padding: 5px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--wheel-accent, #f43f5e) 90%, #000);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.wheel-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
}

.wheel-pointer {
  position: absolute;
  top: -4px;
  left: 50%;
  transform: translateX(-50%);
  transform-origin: 50% 0%;
  width: 0;
  height: 0;
  border-left: 13px solid transparent;
  border-right: 13px solid transparent;
  border-top: 26px solid #f43f5e;
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55));
  z-index: 10;
  transition: transform 0.07s ease-out;
}

.wheel-pointer.is-kicked {
  transform: translateX(-50%) rotate(-14deg);
}

.wheel-canvas {
  display: block;
  max-width: 100%;
  height: auto !important;
}

/* 跑马灯逐灯网格 */
.marquee-stage {
  position: relative;
  max-width: 100%;
  padding: 14px;
  border-radius: 18px;
  background: rgba(15, 18, 28, 0.9);
  border: 2px solid color-mix(in srgb, var(--wheel-accent, #f43f5e) 55%, rgba(255, 255, 255, 0.16));
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  box-sizing: border-box;
}

.marquee-grid {
  display: grid;
  gap: 8px;
}

.marquee-cell {
  position: relative;
  min-height: 74px;
  padding: 9px 10px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  border: 1.5px solid color-mix(in srgb, var(--cell-color) 42%, rgba(255, 255, 255, 0.12));
  color: #f8fafc;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  transition: transform 90ms ease, box-shadow 90ms ease, border-color 90ms ease, background-color 90ms ease;
}

.marquee-cell.is-surprise {
  background: linear-gradient(145deg, rgba(245, 158, 11, 0.16), rgba(255, 255, 255, 0.05));
}

.marquee-cell.is-lit {
  transform: scale(1.045);
  background: color-mix(in srgb, var(--cell-color) 36%, rgba(15, 23, 42, 0.85));
  border-color: #fde047;
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.45),
    0 0 22px color-mix(in srgb, var(--cell-color) 65%, transparent);
  z-index: 2;
}

.marquee-cell.is-sold-out {
  opacity: 0.42;
  filter: grayscale(0.75);
}

.marquee-cell-top {
  display: flex;
  align-items: center;
  gap: 5px;
}

.marquee-cell-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--cell-color);
  flex-shrink: 0;
}

.marquee-rarity-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 700;
}

.marquee-rarity-tag.is-surprise {
  background: rgba(245, 158, 11, 0.28);
  color: #fde68a;
}

.marquee-rarity-tag.is-priority {
  background: rgba(56, 189, 248, 0.24);
  color: #bae6fd;
}

.marquee-stock {
  margin-left: auto;
  font-size: 10px;
  font-weight: 600;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

.marquee-cell-label {
  font-size: 13px;
  font-weight: 800;
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.wheel-winner-banner {
  position: absolute;
  inset: auto 12%;
  bottom: 18%;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 12px 20px;
  border-radius: 14px;
  background: rgba(12, 14, 22, 0.94);
  border: 2px solid #f43f5e;
  color: #fff;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  text-align: center;
}

.wheel-winner-banner.is-grid-banner {
  inset: auto 10%;
  bottom: 12px;
}

.wheel-winner-banner.rarity-surprise {
  background: linear-gradient(135deg, rgba(120, 53, 15, 0.96), rgba(180, 83, 9, 0.94));
  border-color: #fde047 !important;
}

.winner-kicker {
  font-size: 11px;
  font-weight: 600;
  opacity: 0.8;
  letter-spacing: 0.04em;
}

.winner-label {
  font-size: 20px;
  font-weight: 800;
}

.winner-pop-enter-active,
.winner-pop-leave-active {
  transition: opacity 0.22s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.winner-pop-enter-from,
.winner-pop-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.92);
}

.wheel-obs-root.theme-pastel .wheel-title-pill,
.wheel-obs-root.theme-pastel .wheel-winner-banner,
.wheel-obs-root.is-light-backdrop .wheel-title-pill,
.wheel-obs-root.is-light-backdrop .wheel-winner-banner {
  background: rgba(255, 251, 235, 0.95);
  color: #44403c;
  box-shadow: 0 6px 18px rgba(120, 90, 70, 0.18);
}

.wheel-obs-root.theme-pastel .marquee-stage,
.wheel-obs-root.is-light-backdrop .marquee-stage {
  background: rgba(255, 252, 245, 0.94);
  border-color: rgba(146, 118, 86, 0.35);
}

.wheel-obs-root.theme-pastel .marquee-cell,
.wheel-obs-root.is-light-backdrop .marquee-cell {
  background: rgba(15, 23, 42, 0.04);
  color: #1e293b;
}

.wheel-obs-root.theme-pastel .marquee-cell.is-lit,
.wheel-obs-root.is-light-backdrop .marquee-cell.is-lit {
  background: color-mix(in srgb, var(--cell-color) 28%, #ffffff);
  color: #0f172a;
}

.wheel-obs-root.theme-pastel .wheel-tier-tag,
.wheel-obs-root.is-light-backdrop .wheel-tier-tag {
  color: #9a3412;
}

.wheel-obs-root.theme-pastel .winner-kicker,
.wheel-obs-root.is-light-backdrop .winner-kicker {
  color: #78716c;
  opacity: 1;
}

.is-no-shadow .wheel-title-pill,
.is-no-shadow .wheel-winner-banner,
.is-no-shadow .marquee-stage {
  box-shadow: none !important;
}
</style>
