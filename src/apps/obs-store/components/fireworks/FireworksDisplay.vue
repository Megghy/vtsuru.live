<script setup lang="ts">
import { Crown, Sparkles } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { createEventDeduper, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  createSampleFireworksNodes,
  DEFAULT_FIREWORKS_STATE,
  getFireworksPaletteColors,
} from './types'
import type {
  FireworksAction,
  FireworksLaunchPayload,
  FireworksState,
  FireworksViewerNode,
} from './types'

interface Rocket {
  x: number
  y: number
  vx: number
  vy: number
  targetY: number
  color: string
  payload?: FireworksLaunchPayload
  trail: { x: number; y: number }[]
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  alpha: number
  decay: number
  radius: number
  gravity: number
  drag: number
  flicker: boolean
  trail: { x: number; y: number }[]
}

interface TextParticle {
  x: number
  y: number
  tx: number
  ty: number
  vx: number
  vy: number
  alpha: number
  size: number
  color: string
  life: number
  maxLife: number
}

interface NameplateItem {
  id: string
  user: string
  avatar?: string
  badge?: string
  guardLevel?: number
  itemName: string
  count: number
  message?: string
  leftPct: number
  topPct: number
  accent: string
  expiresAt: number
}

const props = withDefaults(
  defineProps<{
    channelId?: string
    userId?: number
    inlineMode?: boolean
  }>(),
  {
    inlineMode: false,
  },
)

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction } = useObsBridge<FireworksState, FireworksAction>({
  componentId: 'fireworks',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_FIREWORKS_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const nameplates = ref<NameplateItem[]>([])
const failedAvatars = ref<Record<string, boolean>>({})
const countdownSec = ref<number | null>(null)
const eventDeduper = createEventDeduper(240)

let width = 800
let height = 450
let dpr = 1
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let countdownTimer: ReturnType<typeof setInterval> | undefined
let scheduleCheckTimer: ReturnType<typeof setInterval> | undefined
let nameplatePruneTimer: ReturnType<typeof setTimeout> | undefined
let triggeredIsoCache = ''
let sharedAudioCtx: AudioContext | null = null
let unmounted = false
const pendingTimeouts = new Set<ReturnType<typeof setTimeout>>()

function scheduleTimeout(fn: () => void, delayMs: number) {
  if (unmounted) return
  const id = setTimeout(() => {
    pendingTimeouts.delete(id)
    if (unmounted) return
    fn()
  }, delayMs)
  pendingTimeouts.add(id)
}

function clearPendingTimeouts() {
  for (const id of pendingTimeouts) {
    clearTimeout(id)
  }
  pendingTimeouts.clear()
  if (nameplatePruneTimer) {
    clearTimeout(nameplatePruneTimer)
    nameplatePruneTimer = undefined
  }
}

function pruneExpiredNameplatesAndSchedule() {
  if (nameplatePruneTimer) {
    clearTimeout(nameplatePruneTimer)
    nameplatePruneTimer = undefined
  }
  const now = Date.now()
  if (nameplates.value.length > 0 && nameplates.value.some((n) => n.expiresAt <= now)) {
    nameplates.value = nameplates.value.filter((n) => n.expiresAt > now)
  }
  if (unmounted || nameplates.value.length === 0) return
  const earliest = Math.min(...nameplates.value.map((n) => n.expiresAt))
  const delay = Math.max(20, earliest - now + 20)
  nameplatePruneTimer = setTimeout(() => {
    nameplatePruneTimer = undefined
    pruneExpiredNameplatesAndSchedule()
  }, delay)
}

const rockets: Rocket[] = []
const sparks: Spark[] = []
const textParticles: TextParticle[] = []

const orbitNodes = computed<FireworksViewerNode[]>(() => {
  const real = state.value.recentNodes ?? []
  return real.length > 0 ? real.slice(0, 12) : createSampleFireworksNodes()
})

function orbitStyle(index: number, total: number) {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2
  const rx = props.inlineMode ? 36 : 32
  const ry = props.inlineMode ? 38 : 34
  return {
    left: `${50 + Math.cos(angle) * rx}%`,
    top: `${50 + Math.sin(angle) * ry}%`,
    animationDelay: `${index * 0.12}s`,
  }
}

function getAudioContext(): AudioContext | null {
  if (unmounted || typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) sharedAudioCtx = new Ctor()
  return sharedAudioCtx
}

function playLaunchSound(force = false) {
  if (!force && !state.value.playSound) return
  const vol = Math.max(0, Math.min(100, state.value.soundVolume ?? 40)) / 100
  if (vol <= 0) return
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(180, now)
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.34)
  gain.gain.setValueAtTime(vol * 0.06, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.38)
}

function playBurstSound(force = false) {
  if (!force && !state.value.playSound) return
  const vol = Math.max(0, Math.min(100, state.value.soundVolume ?? 40)) / 100
  if (vol <= 0) return
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

  const now = ctx.currentTime
  const dur = 0.48
  const bufSize = Math.floor(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.8)
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(920, now)
  filter.frequency.exponentialRampToValueAtTime(180, now + dur)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(vol * 0.24, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start(now)
  src.stop(now + dur + 0.02)
}

function pickColor(): string {
  const colors = getFireworksPaletteColors(state.value.palette)
  return colors[Math.floor(Math.random() * colors.length)] ?? '#fbbf24'
}

function spawnRocket(payload?: FireworksLaunchPayload, overrideXRatio?: number, overrideYRatio?: number) {
  const x = (overrideXRatio ?? (0.18 + Math.random() * 0.64)) * width
  const targetY = (overrideYRatio ?? (0.18 + Math.random() * 0.34)) * height
  const travelY = height - targetY
  const gravity = 0.16
  const vy = -Math.sqrt(Math.max(40, 2 * gravity * travelY)) * (0.94 + Math.random() * 0.1)
  rockets.push({
    x,
    y: height + 10,
    vx: (Math.random() - 0.5) * 1.4,
    vy,
    targetY,
    color: pickColor(),
    payload,
    trail: [],
  })
  try {
    playLaunchSound()
  } catch {
    // ignore
  }
  ensureLoop()
}

function burstAt(x: number, y: number, primaryColor: string, payload?: FireworksLaunchPayload) {
  const scale = Math.max(0.5, Math.min(1.8, state.value.particleScale || 1))
  const count = Math.round((props.inlineMode ? 68 : 110) * scale)
  const colors = getFireworksPaletteColors(state.value.palette)
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.08
    const speed = (2.1 + Math.random() * 3.8) * scale * (props.inlineMode ? 0.62 : 1)
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? colors[i % colors.length] ?? primaryColor : primaryColor,
      alpha: 1,
      decay: 0.011 + Math.random() * 0.012,
      radius: (1.6 + Math.random() * 1.8) * Math.min(1.35, scale),
      gravity: 0.055,
      drag: 0.968,
      flicker: Math.random() > 0.6,
      trail: [],
    })
  }
  try {
    playBurstSound()
  } catch {
    // ignore
  }

  if (payload && state.value.showNameplate) {
    const durationMs = Math.max(2, Math.min(15, state.value.nameplateDurationSec || 5)) * 1000
    const leftPct = Math.max(16, Math.min(84, (x / Math.max(1, width)) * 100))
    const topPct = Math.max(18, Math.min(72, (y / Math.max(1, height)) * 100))
    nameplates.value = [
      ...nameplates.value.slice(-5),
      {
        id: `${payload.id}-${Date.now()}`,
        user: payload.user,
        avatar: payload.avatar,
        badge: payload.badge,
        guardLevel: payload.guardLevel,
        itemName: payload.itemName,
        count: payload.count,
        message: payload.message,
        leftPct,
        topPct,
        accent: primaryColor,
        expiresAt: Date.now() + durationMs,
      },
    ]
    pruneExpiredNameplatesAndSchedule()
  }
}

function spawnParticleText(rawText?: string) {
  const text = (rawText ?? state.value.particleText ?? 'HAPPY 2027').trim()
  if (!text) return
  if (typeof document === 'undefined') return

  const off = document.createElement('canvas')
  const offW = Math.max(360, Math.min(1200, Math.floor(width)))
  const offH = Math.max(120, Math.min(420, Math.floor(height * 0.42)))
  off.width = offW
  off.height = offH
  const octx = off.getContext('2d')
  if (!octx) return

  const baseSize = Math.floor(Math.min(offW / Math.max(4, text.length * 0.78), offH * 0.62))
  const fontSize = Math.max(28, Math.min(150, baseSize))
  octx.clearRect(0, 0, offW, offH)
  octx.fillStyle = '#fde68a'
  octx.textAlign = 'center'
  octx.textBaseline = 'middle'
  octx.font = `800 ${fontSize}px ${customFontCss.value || '"Noto Sans SC", "PingFang SC", system-ui, sans-serif'}`
  octx.fillText(text, offW / 2, offH / 2)

  const img = octx.getImageData(0, 0, offW, offH).data
  const sampleStep = props.inlineMode ? 6 : 7
  const offsetX = (width - offW) / 2
  const offsetY = (height - offH) / 2 - height * 0.04
  const goldPalette = ['#fef3c7', '#fde68a', '#fbbf24', '#f59e0b', '#ffffff']

  textParticles.length = 0
  for (let y = 0; y < offH; y += sampleStep) {
    for (let x = 0; x < offW; x += sampleStep) {
      const idx = (y * offW + x) * 4 + 3
      if ((img[idx] ?? 0) > 120) {
        const tx = offsetX + x
        const ty = offsetY + y
        textParticles.push({
          x: width / 2 + (Math.random() - 0.5) * width * 0.45,
          y: height / 2 + (Math.random() - 0.5) * height * 0.35,
          tx,
          ty,
          vx: 0,
          vy: 0,
          alpha: 1,
          size: (props.inlineMode ? 1.8 : 2.5) + Math.random() * 1.4,
          color: goldPalette[Math.floor(Math.random() * goldPalette.length)] ?? '#fde68a',
          life: 0,
          maxLife: 290 + Math.floor(Math.random() * 70),
        })
      }
    }
  }
  ensureLoop()
}

function launchSalvo(count = 5) {
  const safeCount = Math.max(2, Math.min(12, count))
  for (let i = 0; i < safeCount; i++) {
    scheduleTimeout(() => {
      const xRatio = 0.14 + (0.72 * i) / Math.max(1, safeCount - 1) + (Math.random() - 0.5) * 0.06
      spawnRocket(undefined, Math.max(0.1, Math.min(0.9, xRatio)), 0.16 + Math.random() * 0.28)
    }, i * 210)
  }
}

function launchPayload(payload: FireworksLaunchPayload) {
  if (!payload?.id || eventDeduper.hasOrAdd(payload.id)) return
  const bursts = Math.max(1, Math.min(6, payload.burstCount ?? 1))
  spawnRocket(payload)
  for (let i = 1; i < bursts; i++) {
    scheduleTimeout(() => spawnRocket(), i * 240)
  }
}

function startCountdown(seconds = 10) {
  if (countdownTimer) clearInterval(countdownTimer)
  countdownSec.value = Math.max(3, Math.min(60, Math.round(seconds)))
  countdownTimer = setInterval(() => {
    if (countdownSec.value === null) {
      if (countdownTimer) clearInterval(countdownTimer)
      return
    }
    if (countdownSec.value <= 1) {
      clearInterval(countdownTimer)
      countdownTimer = undefined
      countdownSec.value = null
      launchSalvo(7)
      spawnParticleText()
      return
    }
    countdownSec.value -= 1
  }, 1000)
}

function clearAll() {
  clearPendingTimeouts()
  rockets.length = 0
  sparks.length = 0
  textParticles.length = 0
  nameplates.value = []
  countdownSec.value = null
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = undefined
  }
  const ctx = canvasRef.value?.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, width, height)
  }
}

function ensureLoop() {
  if (rafId !== null) return
  rafId = requestAnimationFrame(step)
}

function step() {
  rafId = null
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!ctx || !canvas) return

  // Prune expired nameplates
  const now = Date.now()
  if (nameplates.value.length > 0 && nameplates.value.some((n) => n.expiresAt <= now)) {
    nameplates.value = nameplates.value.filter((n) => n.expiresAt > now)
  }

  // Destination-out trail fade keeps OBS background strictly transparent
  const trailAlpha = 1 - Math.max(0.2, Math.min(0.95, state.value.trailLength || 0.72)) * 0.85
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.08, Math.min(0.36, trailAlpha))})`
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'source-over'

  // Update rockets
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]!
    r.trail.push({ x: r.x, y: r.y })
    if (r.trail.length > 10) r.trail.shift()
    r.x += r.vx
    r.y += r.vy
    r.vy += 0.16

    // Draw rocket head + trail
    if (r.trail.length > 1) {
      ctx.beginPath()
      ctx.moveTo(r.trail[0]!.x, r.trail[0]!.y)
      for (const pt of r.trail) ctx.lineTo(pt.x, pt.y)
      ctx.strokeStyle = r.color
      ctx.lineWidth = props.inlineMode ? 1.8 : 2.6
      ctx.globalAlpha = 0.75
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.beginPath()
    ctx.arc(r.x, r.y, props.inlineMode ? 2.4 : 3.2, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()

    if (r.y <= r.targetY || r.vy >= 0) {
      burstAt(r.x, r.y, r.color, r.payload)
      rockets.splice(i, 1)
    }
  }

  // Update burst sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!
    s.trail.push({ x: s.x, y: s.y })
    if (s.trail.length > 6) s.trail.shift()
    s.vx *= s.drag
    s.vy *= s.drag
    s.vy += s.gravity
    s.x += s.vx
    s.y += s.vy
    s.alpha -= s.decay

    if (s.alpha <= 0.02) {
      sparks.splice(i, 1)
      continue
    }
    const drawAlpha = s.flicker ? s.alpha * (0.65 + Math.random() * 0.35) : s.alpha
    if (s.trail.length > 1) {
      ctx.beginPath()
      ctx.moveTo(s.trail[0]!.x, s.trail[0]!.y)
      for (const pt of s.trail) ctx.lineTo(pt.x, pt.y)
      ctx.strokeStyle = s.color
      ctx.lineWidth = Math.max(1, s.radius * 0.75)
      ctx.globalAlpha = drawAlpha * 0.65
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2)
    ctx.fillStyle = s.color
    ctx.globalAlpha = drawAlpha
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // Update golden dot-matrix text particles
  for (let i = textParticles.length - 1; i >= 0; i--) {
    const p = textParticles[i]!
    p.life += 1
    const dx = p.tx - p.x
    const dy = p.ty - p.y
    p.vx = (p.vx + dx * 0.085) * 0.74
    p.vy = (p.vy + dy * 0.085) * 0.74
    p.x += p.vx
    p.y += p.vy

    if (p.life > p.maxLife * 0.78) {
      p.alpha = Math.max(0, 1 - (p.life - p.maxLife * 0.78) / (p.maxLife * 0.22))
      p.y += 0.35
    }
    if (p.life >= p.maxLife || p.alpha <= 0.01) {
      textParticles.splice(i, 1)
      continue
    }
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
    ctx.fillStyle = p.color
    ctx.globalAlpha = p.alpha * (0.78 + Math.random() * 0.22)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  if (rockets.length > 0 || sparks.length > 0 || textParticles.length > 0) {
    rafId = requestAnimationFrame(step)
  } else {
    // Final transparent sweep so OBS never retains ghost pixels
    ctx.clearRect(0, 0, width, height)
  }
}

function resizeCanvas() {
  const root = rootRef.value
  const canvas = canvasRef.value
  if (!root || !canvas) return
  const rect = root.getBoundingClientRect()
  width = Math.max(320, Math.floor(rect.width))
  height = Math.max(180, Math.floor(rect.height))
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  const ctx = canvas.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function checkScheduledCountdown() {
  const iso = state.value.targetTimeIso?.trim()
  if (!iso || iso === triggeredIsoCache) return
  const targetMs = new Date(iso).getTime()
  if (!Number.isFinite(targetMs)) return
  const diffSec = (targetMs - Date.now()) / 1000
  if (diffSec > 0 && diffSec <= 10.6 && countdownSec.value === null) {
    triggeredIsoCache = iso
    startCountdown(Math.ceil(diffSec))
  }
}

watch(
  () => state.value.targetTimeIso,
  () => {
    triggeredIsoCache = ''
  },
)

const unbindAction = onAction((action) => {
  if (action.type === 'LAUNCH') {
    launchPayload(action.payload)
  } else if (action.type === 'SALVO') {
    launchSalvo(action.count)
  } else if (action.type === 'START_COUNTDOWN') {
    startCountdown(action.seconds ?? 10)
  } else if (action.type === 'SHOW_PARTICLE_TEXT') {
    spawnParticleText(action.text)
  } else if (action.type === 'CLEAR') {
    clearAll()
  }
})

function playTestSound() {
  playLaunchSound(true)
  scheduleTimeout(() => playBurstSound(true), 320)
}

onMounted(() => {
  resizeCanvas()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    resizeObserver = new ResizeObserver(resizeCanvas)
    resizeObserver.observe(rootRef.value)
  }
  scheduleCheckTimer = setInterval(checkScheduledCountdown, 500)
})

onUnmounted(() => {
  unmounted = true
  unbindAction()
  clearPendingTimeouts()
  if (rafId !== null) cancelAnimationFrame(rafId)
  if (resizeObserver) resizeObserver.disconnect()
  if (countdownTimer) clearInterval(countdownTimer)
  if (scheduleCheckTimer) clearInterval(scheduleCheckTimer)
  if (sharedAudioCtx) {
    void sharedAudioCtx.close().catch(() => {})
    sharedAudioCtx = null
  }
})

defineExpose({
  launchPayload,
  launchSalvo,
  startCountdown,
  spawnParticleText,
  playTestSound,
  clearAll,
})
</script>

<template>
  <div
    ref="rootRef"
    class="fw-stage"
    :class="{ 'is-inline': inlineMode }"
    :style="{ fontFamily: customFontCss || undefined }"
  >
    <canvas ref="canvasRef" class="fw-canvas" />

    <!-- Floating viewer nameplates -->
    <TransitionGroup name="fw-plate" tag="div" class="fw-nameplates">
      <div
        v-for="plate in nameplates"
        :key="plate.id"
        class="fw-plate"
        :style="{
          left: `${plate.leftPct}%`,
          top: `${plate.topPct}%`,
          '--plate-accent': plate.accent,
        }"
      >
        <img
          v-if="plate.avatar && !failedAvatars[plate.id]"
          :src="plate.avatar"
          :alt="plate.user"
          class="fw-plate-avatar"
          referrerpolicy="no-referrer"
          @error="failedAvatars[plate.id] = true"
        />
        <div v-else class="fw-plate-avatar fw-plate-avatar-fallback">
          <Crown v-if="plate.guardLevel === 1 || plate.guardLevel === 2" class="size-3.5" />
          <Sparkles v-else class="size-3.5" />
        </div>
        <div class="fw-plate-body">
          <div class="fw-plate-top">
            <span class="fw-plate-user">{{ plate.user }}</span>
            <span v-if="plate.badge" class="fw-plate-badge">{{ plate.badge }}</span>
          </div>
          <div class="fw-plate-item">{{ plate.itemName }} ×{{ plate.count }}</div>
          <div v-if="plate.message" class="fw-plate-msg">{{ plate.message }}</div>
        </div>
      </div>
    </TransitionGroup>

    <!-- 10-second milestone countdown overlay -->
    <Transition name="fw-cd">
      <div v-if="countdownSec !== null" class="fw-countdown-layer">
        <div class="fw-orbit-ring">
          <div
            v-for="(node, idx) in orbitNodes"
            :key="node.id"
            class="fw-orbit-node"
            :style="orbitStyle(idx, orbitNodes.length)"
          >
            <img
              v-if="node.avatar && !failedAvatars[`nd-${node.id}`]"
              :src="node.avatar"
              :alt="node.user"
              class="fw-orbit-avatar"
              referrerpolicy="no-referrer"
              @error="failedAvatars[`nd-${node.id}`] = true"
            />
            <span v-else class="fw-orbit-initial">{{ node.user.slice(0, 1) }}</span>
            <span class="fw-orbit-name">{{ node.user }}</span>
          </div>
        </div>

        <div class="fw-cd-center">
          <div v-if="state.countdownLabel" class="fw-cd-label">{{ state.countdownLabel }}</div>
          <div :key="countdownSec" class="fw-cd-digit">{{ countdownSec }}</div>
        </div>
      </div>
    </Transition>

    <div v-if="inlineMode && countdownSec === null && nameplates.length === 0" class="fw-inline-hint">
      全屏透明画布（无事件时完全透明） · 点击左侧测试按钮预览烟花与节点倒计时
    </div>
  </div>
</template>

<style scoped>
.fw-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 100vh;
  overflow: hidden;
  background: transparent;
  pointer-events: none;
}

.fw-stage.is-inline {
  min-height: 0;
  aspect-ratio: 16 / 9;
  border-radius: 6px;
}

.fw-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.fw-inline-hint {
  position: absolute;
  inset: auto 16px 14px;
  text-align: center;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.72);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
  pointer-events: none;
}

/* Floating viewer nameplates */
.fw-nameplates {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.fw-plate {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 280px;
  padding: 8px 13px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid color-mix(in srgb, var(--plate-accent, #fbbf24) 68%, rgba(255, 255, 255, 0.3));
  box-shadow:
    0 8px 26px rgba(0, 0, 0, 0.4),
    0 0 22px color-mix(in srgb, var(--plate-accent, #fbbf24) 38%, transparent);
  backdrop-filter: blur(10px);
  color: #f8fafc;
}

.fw-plate-avatar {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1.5px solid var(--plate-accent, #fbbf24);
}

.fw-plate-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--plate-accent, #fbbf24) 24%, rgba(15, 23, 42, 0.8));
  color: #fef3c7;
}

.fw-plate-body {
  min-width: 0;
}

.fw-plate-top {
  display: flex;
  align-items: center;
  gap: 5px;
}

.fw-plate-user {
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fw-plate-badge {
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--plate-accent, #fbbf24) 28%, transparent);
  border: 1px solid color-mix(in srgb, var(--plate-accent, #fbbf24) 65%, transparent);
  color: #fef3c7;
  flex-shrink: 0;
}

.fw-plate-item {
  font-size: 11px;
  opacity: 0.88;
}

.fw-plate-msg {
  font-size: 10.5px;
  opacity: 0.76;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fw-plate-enter-active,
.fw-plate-leave-active {
  transition:
    opacity 0.45s ease,
    transform 0.45s cubic-bezier(0.22, 0.85, 0.3, 1);
}
.fw-plate-enter-from {
  opacity: 0;
  transform: translate(-50%, -35%) scale(0.84);
}
.fw-plate-leave-to {
  opacity: 0;
  transform: translate(-50%, -68%) scale(0.92);
}

/* 10s countdown */
.fw-countdown-layer {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.fw-orbit-ring {
  position: absolute;
  inset: 0;
}

.fw-orbit-node {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  animation: nodeFloat 2.6s ease-in-out infinite alternate;
}

@keyframes nodeFloat {
  from {
    transform: translate(-50%, -54%);
  }
  to {
    transform: translate(-50%, -46%);
  }
}

.fw-orbit-avatar,
.fw-orbit-initial {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 2px solid rgba(253, 230, 138, 0.85);
  box-shadow: 0 0 16px rgba(251, 191, 36, 0.45);
  object-fit: cover;
}

.fw-orbit-initial {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(30, 41, 59, 0.82);
  color: #fef3c7;
  font-size: 13px;
  font-weight: 700;
}

.fw-orbit-name {
  font-size: 10px;
  color: #fef3c7;
  text-shadow: 0 1px 5px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}

.fw-cd-center {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.fw-cd-label {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.24em;
  color: #fde68a;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.85);
}

.fw-cd-digit {
  font-size: clamp(64px, 12vw, 180px);
  line-height: 1;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #fffbeb;
  text-shadow:
    0 0 28px rgba(251, 191, 36, 0.9),
    0 0 64px rgba(244, 63, 94, 0.55),
    0 6px 20px rgba(0, 0, 0, 0.7);
  animation: cdPulse 0.86s cubic-bezier(0.22, 0.85, 0.3, 1) both;
}

@keyframes cdPulse {
  0% {
    transform: scale(1.42);
    opacity: 0.3;
  }
  35% {
    transform: scale(0.96);
    opacity: 1;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

.fw-cd-enter-active,
.fw-cd-leave-active {
  transition: opacity 0.35s ease;
}
.fw-cd-enter-from,
.fw-cd-leave-to {
  opacity: 0;
}
</style>
