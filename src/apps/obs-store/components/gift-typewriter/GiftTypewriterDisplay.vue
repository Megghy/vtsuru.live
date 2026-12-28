<script setup lang="ts">
import { Crown } from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { createEventDeduper, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  DEFAULT_GIFT_TYPEWRITER_STATE,
  renderComboPsLine,
} from './types'
import type { GiftTypewriterAction, GiftTypewriterState, TypewriterEntry } from './types'

const props = withDefaults(
  defineProps<{
    channelId?: string
    userId?: number
    inlineMode?: boolean
    previewState?: GiftTypewriterState
  }>(),
  {
    inlineMode: false,
  },
)

const KEY_ROWS: readonly (readonly string[])[] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
]
const ALL_LETTER_KEYS = KEY_ROWS.flat()

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

// 控制台内联预览直接透传 previewState，跳过重复桥接订阅并实现皮肤/参数零延迟响应
const bridge = props.previewState
  ? null
  : useObsBridge<GiftTypewriterState, GiftTypewriterAction>({
      componentId: 'gift-typewriter',
      channelId: targetChannel,
      userId: () => props.userId,
      defaultState: DEFAULT_GIFT_TYPEWRITER_STATE,
      role: 'viewer',
    })

const state = computed(() => props.previewState ?? bridge!.state.value)

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const eventDeduper = createEventDeduper(200)
const activeEntry = ref<TypewriterEntry | null>(null)
const typedHeader = ref('')
const typedComment = ref('')
const typedSlip = ref('')
const slipStruck = ref(false)
const typedCorrection = ref('')
const typedPsLines = ref<string[]>([])
const isTyping = ref(false)
const showStamp = ref(false)
const sheetAnimKey = ref(0)
const stickerFailed = ref(false)

// 机械键盘与滑架实时联动状态
const pressedKey = ref<string | null>(null)
const carriageProgress = ref(0.08)
const leverFlicking = ref(false)
const strikerFlash = ref(false)

let sharedAudioCtx: AudioContext | null = null
let activeRunId = 0
let unmounted = false
const pendingPsQueue: string[] = []
const pendingTimeouts = new Set<ReturnType<typeof setTimeout>>()

function scheduleTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> | null {
  if (unmounted) return null
  const id = setTimeout(() => {
    pendingTimeouts.delete(id)
    if (unmounted) return
    fn()
  }, ms)
  pendingTimeouts.add(id)
  return id
}

function clearPendingTimeouts() {
  for (const id of pendingTimeouts) {
    clearTimeout(id)
  }
  pendingTimeouts.clear()
}

function getAudioContext(): AudioContext | null {
  if (unmounted || typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) sharedAudioCtx = new Ctor()
  return sharedAudioCtx
}

function triggerKeyPressVisual(ch: string, charIndex: number, holdMs: number) {
  const isSpaceLike = !ch.trim() || /[，。！？、,.!?\s·]/.test(ch)
  const key = isSpaceLike
    ? 'SPACE'
    : ALL_LETTER_KEYS[(ch.charCodeAt(0) + charIndex * 7) % ALL_LETTER_KEYS.length] ?? 'A'
  pressedKey.value = key
  strikerFlash.value = true
  carriageProgress.value = Math.min(0.92, 0.08 + ((charIndex % 22) / 22) * 0.82)

  scheduleTimeout(() => {
    if (pressedKey.value === key) pressedKey.value = null
    strikerFlash.value = false
  }, Math.max(36, Math.min(95, Math.round(holdMs * 0.8))))
}

function triggerCarriageReturnVisual() {
  leverFlicking.value = true
  carriageProgress.value = 0.08
  scheduleTimeout(() => {
    leverFlicking.value = false
  }, 280)
}

function playKeyClick(force = false) {
  if (!force && !state.value.playSound) return
  const vol = Math.max(0, Math.min(100, state.value.soundVolume ?? 40)) / 100
  if (vol <= 0) return
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

  const now = ctx.currentTime
  const bufSize = Math.floor(ctx.sampleRate * 0.016)
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.2)
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1600 + Math.random() * 900, now)
  filter.Q.setValueAtTime(1.8, now)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(vol * 0.22, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  src.start(now)
  src.stop(now + 0.02)
}

function playCarriageBell(force = false) {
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
  osc.frequency.setValueAtTime(2093, now)
  gain.gain.setValueAtTime(vol * 0.14, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.48)
}

function wait(ms: number): Promise<boolean> {
  const runId = activeRunId
  return new Promise((resolve) => {
    const id = scheduleTimeout(() => {
      resolve(runId === activeRunId && !unmounted)
    }, ms)
    if (!id) resolve(false)
  })
}

async function typeInto(target: { value: string }, fullText: string, runId: number): Promise<boolean> {
  const baseSpeed = Math.max(18, Math.min(140, state.value.typeSpeedMs || 52))
  for (let i = 0; i < fullText.length; i++) {
    if (runId !== activeRunId || unmounted) return false
    const ch = fullText[i] ?? ''
    target.value += ch
    const delay = ch === '，' || ch === '。' || ch === '！' ? baseSpeed * 2.2 : baseSpeed
    triggerKeyPressVisual(ch, i, delay)
    if (ch.trim()) {
      try {
        playKeyClick()
      } catch {
        // ignore autoplay restriction
      }
    }
    const ok = await wait(delay)
    if (!ok) return false
  }
  return true
}

async function drainPendingPsQueue(runId: number) {
  while (pendingPsQueue.length > 0) {
    if (runId !== activeRunId || unmounted) return
    const psLine = pendingPsQueue.shift()!
    const idx = typedPsLines.value.length
    typedPsLines.value = [...typedPsLines.value, '']
    const proxyRef = {
      get value() {
        return typedPsLines.value[idx] ?? ''
      },
      set value(v: string) {
        const copy = [...typedPsLines.value]
        copy[idx] = v
        typedPsLines.value = copy
      },
    }
    triggerCarriageReturnVisual()
    const ok = await typeInto(proxyRef, psLine, runId)
    if (!ok) return
    if (pendingPsQueue.length > 0) {
      if (!(await wait(140))) return
    }
  }
  if (runId === activeRunId && !unmounted) {
    isTyping.value = false
    pressedKey.value = null
    strikerFlash.value = false
    triggerCarriageReturnVisual()
    try {
      playCarriageBell()
    } catch {
      // ignore
    }
  }
}

async function playEntry(entry: TypewriterEntry) {
  if (!entry?.id || unmounted) return
  if (eventDeduper.hasOrAdd(entry.id)) return

  const windowMs = Math.max(5, state.value.comboWindowSec ?? 60) * 1000
  if (
    state.value.enableComboPs &&
    activeEntry.value &&
    activeEntry.value.user === entry.user &&
    Date.now() - activeEntry.value.timestamp <= windowMs &&
    !entry.isSsr
  ) {
    const psLine = renderComboPsLine(state.value.comboTemplate, entry.itemName, entry.count)
    activeEntry.value = {
      ...activeEntry.value,
      timestamp: entry.timestamp,
      price: activeEntry.value.price + entry.price,
      psLines: [...(activeEntry.value.psLines ?? []), psLine],
    }
    pendingPsQueue.push(psLine)
    if (isTyping.value) return
    const runId = ++activeRunId
    isTyping.value = true
    await drainPendingPsQueue(runId)
    return
  }

  const runId = ++activeRunId
  clearPendingTimeouts()
  pendingPsQueue.length = 0
  activeEntry.value = entry
  stickerFailed.value = false
  typedHeader.value = ''
  typedComment.value = ''
  typedSlip.value = ''
  slipStruck.value = false
  typedCorrection.value = ''
  typedPsLines.value = []
  showStamp.value = false
  isTyping.value = true
  pressedKey.value = null
  strikerFlash.value = false
  carriageProgress.value = 0.08
  sheetAnimKey.value++

  const headerLine = `致 ${entry.user} · ${entry.itemName} ×${entry.count}`
  if (!(await typeInto(typedHeader, headerLine, runId))) return
  triggerCarriageReturnVisual()
  if (!(await wait(160))) return

  if (entry.tsundereSlip) {
    if (!(await typeInto(typedSlip, entry.tsundereSlip, runId))) return
    if (!(await wait(420))) return
    if (runId !== activeRunId || unmounted) return
    slipStruck.value = true
    if (!(await wait(320))) return
    if (!(await typeInto(typedCorrection, entry.tsundereCorrection || entry.comment, runId))) return
  } else {
    if (!(await typeInto(typedComment, entry.comment, runId))) return
  }

  if (runId !== activeRunId || unmounted) return
  if (!(await wait(200))) return
  showStamp.value = true
  if (pendingPsQueue.length > 0) {
    await drainPendingPsQueue(runId)
    return
  }
  isTyping.value = false
  pressedKey.value = null
  strikerFlash.value = false
  triggerCarriageReturnVisual()
  try {
    playCarriageBell()
  } catch {
    // ignore
  }
}

function clearPaper() {
  activeRunId++
  clearPendingTimeouts()
  pendingPsQueue.length = 0
  activeEntry.value = null
  typedHeader.value = ''
  typedComment.value = ''
  typedSlip.value = ''
  slipStruck.value = false
  typedCorrection.value = ''
  typedPsLines.value = []
  showStamp.value = false
  isTyping.value = false
  pressedKey.value = null
  strikerFlash.value = false
  leverFlicking.value = false
  carriageProgress.value = 0.08
}

watch(
  () => state.value.recentEntries,
  (entries) => {
    if (!Array.isArray(entries) || entries.length === 0) return
    const latest = entries[entries.length - 1]
    if (latest && (!activeEntry.value || activeEntry.value.id !== latest.id)) {
      void playEntry(latest)
    }
  },
  { immediate: true, deep: true },
)

const unbindAction = bridge
  ? bridge.onAction((action) => {
      if (action.type === 'TYPE_ENTRY') {
        void playEntry(action.entry)
      } else if (action.type === 'CLEAR_PAPER') {
        clearPaper()
      }
    })
  : () => {}

function playTestSound() {
  triggerKeyPressVisual('A', 2, 70)
  playKeyClick(true)
  scheduleTimeout(() => {
    triggerKeyPressVisual('S', 5, 70)
    playKeyClick(true)
  }, 75)
  scheduleTimeout(() => {
    triggerCarriageReturnVisual()
    playCarriageBell(true)
  }, 180)
}

onUnmounted(() => {
  unmounted = true
  activeRunId++
  unbindAction()
  clearPendingTimeouts()
  pendingPsQueue.length = 0
  if (sharedAudioCtx) {
    void sharedAudioCtx.close().catch(() => {})
    sharedAudioCtx = null
  }
})

defineExpose({
  playEntry,
  clearPaper,
  playTestSound,
})

const safeStickerUrl = computed(() => {
  const url = activeEntry.value?.stickerUrl?.trim() || ''
  return /^https?:\/\/|^\//i.test(url) ? url : ''
})

const formattedEntryTime = computed(() => {
  const ts = activeEntry.value?.timestamp
  if (!ts) return ''
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
})

const formattedPrice = computed(() => {
  const price = activeEntry.value?.price ?? 0
  if (price <= 0) return ''
  return `¥${price.toFixed(price % 1 === 0 ? 0 : 2)}`
})

const carriageStyle = computed(() => ({
  transform: `translateX(${Math.round(carriageProgress.value * 240)}px)`,
}))
</script>

<template>
  <div
    class="tw-root"
    :class="[
      `skin-${state.skin}`,
      {
        'is-light-backdrop': state.lightBackdrop,
        'is-ssr': activeEntry?.isSsr,
        'is-typing': isTyping,
      },
    ]"
    :style="{ fontFamily: customFontCss || undefined }"
  >
    <!-- 信笺纸张（从滚筒缝隙送出） -->
    <div class="tw-paper-stage">
      <div
        :key="sheetAnimKey"
        class="tw-paper"
        :class="{ 'is-ssr-paper': activeEntry?.isSsr }"
      >
        <div class="tw-paper-grain" aria-hidden="true" />
        <div v-if="activeEntry?.isSsr" class="tw-ssr-frame" aria-hidden="true" />
        <div v-if="activeEntry?.isSsr" class="tw-ssr-sheen" aria-hidden="true" />

        <div class="tw-paper-header">
          <span class="tw-paper-serial tabular-nums">
            <Crown v-if="activeEntry?.isSsr" class="size-3.5 shrink-0" />
            <span v-if="activeEntry?.isSsr">特藏金笺</span>
            <span v-else-if="formattedEntryTime">{{ formattedEntryTime }}</span>
            <span v-else>信笺已装填</span>
          </span>
          <span v-if="formattedPrice" class="tw-paper-price tabular-nums">
            {{ formattedPrice }}
          </span>
        </div>

        <div v-if="!activeEntry" class="tw-empty">
          <p class="tw-empty-line">
            <span>等待下一份心意投递</span>
            <span class="tw-cursor is-idle" />
          </p>
        </div>

        <div v-else class="tw-paper-body">
          <p class="tw-line tw-header-line">
            <span>{{ typedHeader }}</span>
            <span v-if="isTyping && !typedSlip && !typedComment && typedPsLines.length === 0" class="tw-cursor" />
          </p>

          <p v-if="typedSlip" class="tw-line tw-tsundere-line">
            <span class="tw-slip-wrap" :class="{ 'is-struck': slipStruck }">{{ typedSlip }}</span>
            <span v-if="typedCorrection" class="tw-correction">{{ typedCorrection }}</span>
            <span v-if="isTyping && !typedPsLines.length" class="tw-cursor" />
          </p>

          <p v-else-if="typedComment" class="tw-line tw-comment-line">
            <span>{{ typedComment }}</span>
            <span v-if="isTyping && !typedPsLines.length" class="tw-cursor" />
          </p>

          <div v-if="typedPsLines.length > 0" class="tw-ps-block">
            <p v-for="(ps, pi) in typedPsLines" :key="pi" class="tw-line tw-ps-line">
              <span>{{ ps }}</span>
              <span v-if="isTyping && pi === typedPsLines.length - 1" class="tw-cursor" />
            </p>
          </div>
        </div>

        <!-- 贴纸与印章独立底栏：始终位于正文与 P.S. 下方，永不遮挡文字 -->
        <div v-if="activeEntry && showStamp" class="tw-paper-footer">
          <div class="tw-sticker-slot">
            <img
              v-if="safeStickerUrl && !stickerFailed"
              :src="safeStickerUrl"
              alt=""
              class="tw-sticker"
              referrerpolicy="no-referrer"
              @error="stickerFailed = true"
            />
          </div>

          <div
            class="tw-stamp"
            :class="{ 'is-ssr-stamp': activeEntry.isSsr }"
            :style="{ '--stamp-color': activeEntry.stampColor }"
          >
            <span class="tw-stamp-inner">{{ activeEntry.stampText }}</span>
          </div>
        </div>

        <!-- 纸张插入压纸槽的自然阴影 -->
        <div class="tw-paper-throat-shadow" aria-hidden="true" />
      </div>
    </div>

    <!-- 机械打字机实体机身 -->
    <div class="tw-machine" aria-hidden="true">
      <!-- 一体化镀铬回车拉杆（与左滚筒支架相连） -->
      <svg
        class="tw-return-lever"
        :class="{ 'is-flicking': leverFlicking }"
        viewBox="0 0 54 30"
        fill="none"
      >
        <defs>
          <linearGradient id="twLeverMetal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--tw-metal-hi)" />
            <stop offset="55%" stop-color="var(--tw-metal-mid)" />
            <stop offset="100%" stop-color="var(--tw-metal-lo)" />
          </linearGradient>
        </defs>
        <path
          d="M42 26 L42 15 Q42 9 35 9 L14 7"
          stroke="url(#twLeverMetal)"
          stroke-width="4.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <rect x="4" y="3.5" width="18" height="7" rx="3.5" transform="rotate(-7 13 7)" fill="url(#twLeverMetal)" />
        <circle cx="42" cy="25.5" r="3.6" fill="url(#twLeverMetal)" />
      </svg>

      <!-- 压纸滚筒总成（滚花旋钮 + 橡胶滚筒 + 刻度压纸杆 + 滑动游标） -->
      <div class="tw-carriage">
        <div class="tw-knob tw-knob-left">
          <span class="tw-knob-cap" />
          <span class="tw-knob-shaft" />
        </div>

        <div class="tw-platen">
          <div class="tw-platen-specular" />
          <div class="tw-paper-lip" />

          <div class="tw-bail-assembly">
            <span class="tw-bail-arm tw-bail-arm-l" />
            <div class="tw-bail-bar">
              <span class="tw-bail-ticks" />
              <span class="tw-bail-roller tw-bail-roller-l" />
              <span class="tw-bail-roller tw-bail-roller-r" />
              <span class="tw-carriage-guide" :class="{ 'is-striking': strikerFlash }" :style="carriageStyle" />
            </div>
            <span class="tw-bail-arm tw-bail-arm-r" />
          </div>
        </div>

        <div class="tw-knob tw-knob-right">
          <span class="tw-knob-shaft" />
          <span class="tw-knob-cap" />
        </div>
      </div>

      <!-- 立体雕塑珐琅机壳 -->
      <div class="tw-chassis">
        <!-- 顶部色带盖板与金属铭牌 -->
        <div class="tw-hood">
          <div class="tw-hood-seam" />
          <div class="tw-type-slot">
            <span class="tw-striker-bar" :class="{ 'is-striking': strikerFlash }" />
          </div>
          <div class="tw-nameplate">
            <span class="tw-rivet" />
            <span class="tw-brand-text">VTSURU</span>
            <span class="tw-rivet" />
          </div>
        </div>

        <!-- 凹陷式复古键盘井 -->
        <div class="tw-keywell">
          <div
            v-for="(row, rIdx) in KEY_ROWS"
            :key="rIdx"
            class="tw-key-row"
            :class="`is-row-${rIdx}`"
          >
            <span
              v-for="legend in row"
              :key="legend"
              class="tw-key"
              :class="{ 'is-pressed': pressedKey === legend }"
            >
              <span class="tw-key-cap">{{ legend }}</span>
            </span>
          </div>

          <div class="tw-space-row">
            <span class="tw-shift-key" />
            <span class="tw-spacebar" :class="{ 'is-pressed': pressedKey === 'SPACE' }" />
            <span class="tw-shift-key" />
          </div>
        </div>
      </div>

      <div class="tw-desk-shadow" />
    </div>
  </div>
</template>

<style scoped>
/* === 色彩与材质变量系统（按 4 套实体工业皮肤定义） === */
.tw-root {
  --tw-sheet-top: #fdfaf2;
  --tw-sheet-bottom: #f3ead7;
  --tw-ink: #322419;
  --tw-ink-muted: rgba(74, 54, 38, 0.62);
  --tw-rule: rgba(145, 118, 86, 0.16);
  --tw-sheet-line: rgba(143, 116, 84, 0.34);
  --tw-accent: #a63428;

  --tw-body-top: #f3e9d6;
  --tw-body-mid: #e1cfa9;
  --tw-body-bottom: #c7b089;
  --tw-body-edge: #ad946d;
  --tw-body-highlight: rgba(255, 253, 245, 0.72);
  --tw-body-pinstripe: rgba(154, 121, 70, 0.35);

  --tw-well-fill: #2f241b;
  --tw-well-shadow: #1e1610;

  --tw-metal-hi: #f5e2b5;
  --tw-metal-mid: #c8a45c;
  --tw-metal-lo: #85652c;
  --tw-plate-fill: linear-gradient(180deg, #3c2b1e 0%, #241911 100%);
  --tw-plate-ink: #f3dc9e;

  --tw-key-rim-hi: #f2dfb3;
  --tw-key-rim-lo: #987a42;
  --tw-key-cap-top: #fffcf4;
  --tw-key-cap-bottom: #ebe1cc;
  --tw-key-legend: #433224;
  --tw-space-top: #4b392c;
  --tw-space-bottom: #2a1f17;

  --tw-knob-hi: #563e2c;
  --tw-knob-lo: #23170e;

  position: relative;
  width: 100%;
  max-width: 472px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 16px 14px;
  font-family: 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', Georgia, serif;
}

/* 2. 复古双色 — Hermes 3000 松青珐琅 + 拉丝精钢 */
.skin-retro-duotone {
  --tw-sheet-top: #fbfaf5;
  --tw-sheet-bottom: #efece2;
  --tw-ink: #1e2928;
  --tw-ink-muted: rgba(38, 62, 59, 0.62);
  --tw-rule: rgba(56, 94, 88, 0.14);
  --tw-sheet-line: rgba(54, 88, 82, 0.3);
  --tw-accent: #276158;

  --tw-body-top: #65948b;
  --tw-body-mid: #4a766d;
  --tw-body-bottom: #33554e;
  --tw-body-edge: #243f3a;
  --tw-body-highlight: rgba(218, 245, 239, 0.34);
  --tw-body-pinstripe: rgba(226, 240, 236, 0.28);

  --tw-well-fill: #1c2c29;
  --tw-well-shadow: #111c1a;

  --tw-metal-hi: #eef3f2;
  --tw-metal-mid: #aebbb8;
  --tw-metal-lo: #697774;
  --tw-plate-fill: linear-gradient(180deg, #273e3a 0%, #172724 100%);
  --tw-plate-ink: #e2eeeb;

  --tw-key-rim-hi: #e8efed;
  --tw-key-rim-lo: #7a8a86;
  --tw-key-cap-top: #f7f3e8;
  --tw-key-cap-bottom: #e2dac6;
  --tw-key-legend: #223532;
  --tw-space-top: #2f4944;
  --tw-space-bottom: #1b2c29;

  --tw-knob-hi: #425250;
  --tw-knob-lo: #1b2423;
}

/* 3. 深夜黑金 — 1930s 烤漆钢琴黑 + 香槟镀金 */
.skin-midnight-gold {
  --tw-sheet-top: #1d1e25;
  --tw-sheet-bottom: #14151b;
  --tw-ink: #f2e8d2;
  --tw-ink-muted: rgba(229, 208, 160, 0.64);
  --tw-rule: rgba(212, 175, 55, 0.14);
  --tw-sheet-line: rgba(212, 175, 55, 0.42);
  --tw-accent: #e0b857;

  --tw-body-top: #2c2d36;
  --tw-body-mid: #1c1d24;
  --tw-body-bottom: #101116;
  --tw-body-edge: #8f722c;
  --tw-body-highlight: rgba(255, 244, 214, 0.16);
  --tw-body-pinstripe: rgba(217, 179, 86, 0.55);

  --tw-well-fill: #08090c;
  --tw-well-shadow: #030304;

  --tw-metal-hi: #f6df9d;
  --tw-metal-mid: #c8a247;
  --tw-metal-lo: #7b5f1c;
  --tw-plate-fill: linear-gradient(180deg, #16161c 0%, #09090d 100%);
  --tw-plate-ink: #edd07e;

  --tw-key-rim-hi: #ebd186;
  --tw-key-rim-lo: #8b6c22;
  --tw-key-cap-top: #292a34;
  --tw-key-cap-bottom: #17181f;
  --tw-key-legend: #ebd7a5;
  --tw-space-top: #2a2b35;
  --tw-space-bottom: #13141a;

  --tw-knob-hi: #cfa94d;
  --tw-knob-lo: #6e5418;
}

/* 4. 薄荷方格 — 日系文具薄荷釉面 + 手账细格纸 */
.skin-mint-grid {
  --tw-sheet-top: #f8fffd;
  --tw-sheet-bottom: #eefaf6;
  --tw-ink: #14403a;
  --tw-ink-muted: rgba(20, 82, 74, 0.6);
  --tw-rule: rgba(20, 158, 140, 0.13);
  --tw-sheet-line: rgba(45, 168, 150, 0.34);
  --tw-accent: #d44d63;

  --tw-body-top: #bce5da;
  --tw-body-mid: #92ccc0;
  --tw-body-bottom: #6eb0a2;
  --tw-body-edge: #4e8e80;
  --tw-body-highlight: rgba(255, 255, 255, 0.58);
  --tw-body-pinstripe: rgba(255, 255, 255, 0.45);

  --tw-well-fill: #1e423c;
  --tw-well-shadow: #122b27;

  --tw-metal-hi: #f4fbf9;
  --tw-metal-mid: #b2cbc5;
  --tw-metal-lo: #6b8982;
  --tw-plate-fill: linear-gradient(180deg, #1d4e47 0%, #12342f 100%);
  --tw-plate-ink: #d9f7ef;

  --tw-key-rim-hi: #eef9f6;
  --tw-key-rim-lo: #7aa199;
  --tw-key-cap-top: #ffffff;
  --tw-key-cap-bottom: #e5f4f0;
  --tw-key-legend: #174c45;
  --tw-space-top: #28635a;
  --tw-space-bottom: #173f39;

  --tw-knob-hi: #216b61;
  --tw-knob-lo: #0f3a34;
}

/* === 信笺纸张区域 === */
.tw-paper-stage {
  position: relative;
  z-index: 2;
  width: 82%;
  margin-bottom: -14px;
}

.tw-paper {
  position: relative;
  min-height: 204px;
  padding: 18px 22px 28px;
  border-radius: 3px 3px 0 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: var(--tw-ink);
  border: 1px solid var(--tw-sheet-line);
  border-bottom: none;
  background:
    repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 25px,
      var(--tw-rule) 25px,
      var(--tw-rule) 26px
    ),
    linear-gradient(180deg, var(--tw-sheet-top) 0%, var(--tw-sheet-bottom) 100%);
  background-position: 0 46px, 0 0;
  box-shadow:
    0 12px 26px rgba(0, 0, 0, 0.22),
    0 2px 5px rgba(0, 0, 0, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.65);
  animation: paperFeedIn 0.42s cubic-bezier(0.22, 0.88, 0.34, 1) both;
}

.skin-mint-grid .tw-paper {
  background:
    linear-gradient(var(--tw-rule) 1px, transparent 1px) 0 0 / 15px 15px,
    linear-gradient(90deg, var(--tw-rule) 1px, transparent 1px) 0 0 / 15px 15px,
    linear-gradient(180deg, var(--tw-sheet-top) 0%, var(--tw-sheet-bottom) 100%);
}

.skin-midnight-gold .tw-paper {
  box-shadow:
    0 14px 30px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(236, 206, 126, 0.18);
}

.is-light-backdrop .tw-paper {
  box-shadow:
    0 10px 22px rgba(15, 23, 42, 0.14),
    0 2px 4px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.75);
}

/* 纸张微纤维纹理 */
.tw-paper-grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.28;
  background-image: radial-gradient(rgba(120, 95, 65, 0.18) 0.5px, transparent 0.5px);
  background-size: 9px 9px;
}

.skin-midnight-gold .tw-paper-grain {
  opacity: 0.16;
  background-image: radial-gradient(rgba(235, 210, 145, 0.22) 0.5px, transparent 0.5px);
}

.tw-paper-throat-shadow {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 18px;
  pointer-events: none;
  background: linear-gradient(180deg, transparent 0%, rgba(16, 12, 8, 0.2) 100%);
}

@keyframes paperFeedIn {
  from {
    transform: translateY(28px);
    opacity: 0.35;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

/* SSR 典藏金箔纸 */
.tw-paper.is-ssr-paper {
  background:
    repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 25px,
      rgba(161, 98, 7, 0.12) 25px,
      rgba(161, 98, 7, 0.12) 26px
    ),
    linear-gradient(140deg, #fff8d9 0%, #f9df8e 42%, #edc45d 72%, #fff3c7 100%) !important;
  color: #421f06 !important;
  border-color: #b47316 !important;
  box-shadow:
    0 14px 32px rgba(180, 108, 12, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.8) !important;
}

.tw-ssr-frame {
  position: absolute;
  inset: 6px 6px 14px;
  border: 1px solid rgba(146, 64, 14, 0.32);
  pointer-events: none;
}

.tw-ssr-sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    112deg,
    transparent 24%,
    rgba(255, 255, 255, 0.52) 47%,
    rgba(255, 255, 255, 0.12) 55%,
    transparent 74%
  );
  animation: ssrSheen 3.2s ease-in-out infinite;
  pointer-events: none;
}

@keyframes ssrSheen {
  0% {
    transform: translateX(-125%);
  }
  100% {
    transform: translateX(125%);
  }
}

/* 信纸顶部双线版头 */
.tw-paper-header {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 7px;
  border-bottom: 3px double var(--tw-sheet-line);
  font-size: 11px;
  color: var(--tw-ink-muted);
}

.tw-paper.is-ssr-paper .tw-paper-header {
  color: rgba(113, 52, 10, 0.85);
  border-bottom-color: rgba(146, 64, 14, 0.42);
}

.tw-paper-serial {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  letter-spacing: 0.08em;
  font-weight: 600;
}

.tw-paper-price {
  font-weight: 700;
  color: var(--tw-accent);
  letter-spacing: 0.03em;
}

.tw-paper.is-ssr-paper .tw-paper-price {
  color: #92400e;
}

/* 待机空信笺 */
.tw-empty {
  position: relative;
  z-index: 1;
  padding: 28px 2px 10px;
}

.tw-empty-line {
  margin: 0;
  font-size: 13px;
  color: var(--tw-ink-muted);
  letter-spacing: 0.06em;
}

/* 正文排版 */
.tw-paper-body {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tw-line {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.85;
  word-break: break-word;
  letter-spacing: 0.02em;
}

.tw-header-line {
  font-size: 13px;
  font-weight: 700;
  padding-bottom: 2px;
}

.tw-slip-wrap {
  position: relative;
  display: inline;
  margin-right: 6px;
}

.tw-slip-wrap.is-struck {
  opacity: 0.56;
  text-decoration-line: line-through;
  text-decoration-style: double;
  text-decoration-thickness: 1.5px;
  text-decoration-color: #c82d2d;
}

.tw-correction {
  font-weight: 600;
}

.tw-ps-block {
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px dashed var(--tw-sheet-line);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tw-ps-line {
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--tw-ink-muted);
}

.tw-cursor {
  display: inline-block;
  width: 2px;
  height: 14px;
  margin-left: 3px;
  vertical-align: -2px;
  background: var(--tw-accent);
  animation: cursorBlink 0.78s steps(2, start) infinite;
}

.tw-cursor.is-idle {
  opacity: 0.65;
  animation-duration: 1.15s;
}

@keyframes cursorBlink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}

/* 贴纸与印章独立底栏 */
.tw-paper-footer {
  position: relative;
  z-index: 2;
  margin-top: auto;
  padding-top: 10px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.tw-sticker-slot {
  min-width: 1px;
  display: flex;
  align-items: flex-end;
}

.tw-sticker {
  max-width: 52px;
  max-height: 52px;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.16));
}

/* 雕刻双框橡皮印章 */
.tw-stamp {
  flex-shrink: 0;
  padding: 2px;
  border: 2px solid var(--stamp-color, #b91c1c);
  border-radius: 3px;
  color: var(--stamp-color, #b91c1c);
  transform: rotate(-7deg);
  background: color-mix(in srgb, var(--stamp-color, #b91c1c) 5%, transparent);
  animation: stampThud 0.26s cubic-bezier(0.22, 1.38, 0.36, 1) both;
}

.tw-stamp-inner {
  display: block;
  padding: 2px 9px;
  border: 1px solid color-mix(in srgb, var(--stamp-color, #b91c1c) 58%, transparent);
  border-radius: 1.5px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  line-height: 1.35;
}

.tw-stamp.is-ssr-stamp {
  border-color: #92400e;
  color: #78350f;
  background: rgba(180, 83, 9, 0.12);
}

.tw-stamp.is-ssr-stamp .tw-stamp-inner {
  border-color: rgba(146, 64, 14, 0.55);
}

@keyframes stampThud {
  from {
    transform: rotate(-13deg) scale(1.6);
    opacity: 0;
  }
  to {
    transform: rotate(-7deg) scale(1);
    opacity: 0.92;
  }
}

/* === 机械打字机实体机身 === */
.tw-machine {
  position: relative;
  z-index: 3;
  width: 100%;
}

/* 左侧一体化镀铬回车拉杆 */
.tw-return-lever {
  position: absolute;
  left: 6px;
  top: -19px;
  z-index: 5;
  width: 54px;
  height: 30px;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.32));
  transform-origin: 42px 26px;
  transition: transform 0.16s cubic-bezier(0.25, 0.9, 0.35, 1);
  pointer-events: none;
}

.tw-return-lever.is-flicking {
  transform: translateX(8px) rotate(12deg);
}

/* 压纸滚筒总成 */
.tw-carriage {
  position: relative;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 2px;
}

.tw-knob {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.tw-knob-cap {
  width: 16px;
  height: 26px;
  border-radius: 5px;
  background:
    repeating-linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.14) 0px,
      rgba(255, 255, 255, 0.14) 2px,
      rgba(0, 0, 0, 0.26) 2px,
      rgba(0, 0, 0, 0.26) 4px
    ),
    linear-gradient(180deg, var(--tw-knob-hi) 0%, var(--tw-knob-lo) 100%);
  box-shadow:
    0 3px 6px rgba(0, 0, 0, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.tw-knob-left .tw-knob-cap {
  border-radius: 6px 2px 2px 6px;
}

.tw-knob-right .tw-knob-cap {
  border-radius: 2px 6px 6px 2px;
}

.tw-knob-shaft {
  width: 9px;
  height: 8px;
  background: linear-gradient(180deg, var(--tw-metal-hi) 0%, var(--tw-metal-mid) 55%, var(--tw-metal-lo) 100%);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.tw-platen {
  position: relative;
  flex: 1;
  height: 34px;
  border-radius: 7px 7px 4px 4px;
  background: linear-gradient(
    180deg,
    #3d434d 0%,
    #23272f 32%,
    #14171d 72%,
    #0b0d11 100%
  );
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 0.16),
    inset 0 -3px 5px rgba(0, 0, 0, 0.6),
    0 6px 14px rgba(0, 0, 0, 0.34);
  display: flex;
  align-items: center;
  padding: 0 14px;
}

.tw-platen-specular {
  position: absolute;
  left: 10px;
  right: 10px;
  top: 4px;
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.16) 20%,
    rgba(255, 255, 255, 0.16) 80%,
    transparent
  );
  pointer-events: none;
}

.tw-paper-lip {
  position: absolute;
  left: 6%;
  right: 6%;
  bottom: 3px;
  height: 5px;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(180deg, var(--tw-metal-hi) 0%, var(--tw-metal-mid) 60%, var(--tw-metal-lo) 100%);
  opacity: 0.85;
}

.tw-bail-assembly {
  position: relative;
  z-index: 2;
  width: 100%;
  display: flex;
  align-items: center;
}

.tw-bail-arm {
  width: 6px;
  height: 14px;
  border-radius: 2px;
  background: linear-gradient(180deg, var(--tw-metal-hi), var(--tw-metal-lo));
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.tw-bail-bar {
  position: relative;
  flex: 1;
  height: 6px;
  border-radius: 2px;
  background: linear-gradient(180deg, var(--tw-metal-hi) 0%, var(--tw-metal-mid) 55%, var(--tw-metal-lo) 100%);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.42);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16%;
}

.tw-bail-ticks {
  position: absolute;
  inset: 1px 10px;
  background: repeating-linear-gradient(
    90deg,
    rgba(25, 25, 25, 0.5) 0px,
    rgba(25, 25, 25, 0.5) 1px,
    transparent 1px,
    transparent 8px
  );
  opacity: 0.65;
}

.tw-bail-roller {
  position: relative;
  z-index: 1;
  width: 13px;
  height: 12px;
  border-radius: 3px;
  background: linear-gradient(180deg, #4b5563 0%, #1f2937 55%, #111827 100%);
  border: 1px solid rgba(255, 255, 255, 0.25);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
}

/* 随敲击平移的金属打字游标 */
.tw-carriage-guide {
  position: absolute;
  left: 16px;
  top: -3px;
  z-index: 3;
  width: 12px;
  height: 12px;
  border-radius: 2px 2px 50% 50%;
  background: linear-gradient(180deg, var(--tw-metal-hi), var(--tw-metal-lo));
  border: 1px solid rgba(0, 0, 0, 0.35);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.45);
  transition: transform 0.09s linear;
}

.tw-carriage-guide.is-striking {
  filter: brightness(1.18);
}

/* === 立体雕塑珐琅机身 === */
.tw-chassis {
  position: relative;
  z-index: 3;
  margin: -8px 6px 0;
  padding: 14px 16px 15px;
  border-radius: 16px 16px 22px 22px;
  border: 1.5px solid var(--tw-body-edge);
  background:
    radial-gradient(120% 70% at 50% 0%, var(--tw-body-highlight) 0%, transparent 56%),
    linear-gradient(180deg, var(--tw-body-top) 0%, var(--tw-body-mid) 52%, var(--tw-body-bottom) 100%);
  box-shadow:
    0 18px 34px rgba(0, 0, 0, 0.32),
    0 4px 10px rgba(0, 0, 0, 0.2),
    inset 0 2px 1px var(--tw-body-highlight),
    inset 0 -3px 6px rgba(0, 0, 0, 0.16);
}

.tw-hood {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 2px;
  margin-bottom: 11px;
}

.tw-hood-seam {
  position: absolute;
  left: 4px;
  right: 4px;
  top: 50%;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--tw-body-pinstripe) 14%,
    var(--tw-body-pinstripe) 86%,
    transparent
  );
}

.tw-type-slot {
  position: absolute;
  top: -10px;
  left: 50%;
  width: 66px;
  height: 7px;
  transform: translateX(-50%);
  border-radius: 0 0 8px 8px;
  background: #141210;
  box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.8);
  display: flex;
  justify-content: center;
  align-items: flex-end;
  overflow: hidden;
}

.tw-striker-bar {
  width: 8px;
  height: 5px;
  border-radius: 2px 2px 0 0;
  background: linear-gradient(180deg, var(--tw-metal-hi), var(--tw-metal-lo));
  transform: translateY(3px);
  transition: transform 0.045s ease-out;
}

.tw-striker-bar.is-striking {
  transform: translateY(-1px);
}

/* 铆钉金属铭牌 */
.tw-nameplate {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2.5px 12px;
  border-radius: 999px;
  background: var(--tw-plate-fill);
  border: 1px solid var(--tw-metal-mid);
  box-shadow:
    0 2px 4px rgba(0, 0, 0, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

.tw-brand-text {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.28em;
  padding-left: 0.28em;
  color: var(--tw-plate-ink);
  font-family: ui-sans-serif, system-ui, sans-serif;
}

.tw-rivet {
  width: 3.5px;
  height: 3.5px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, var(--tw-metal-hi), var(--tw-metal-lo));
}

/* === 凹陷式键盘井与金属包边圆形机械键 === */
.tw-keywell {
  padding: 10px 10px 9px;
  border-radius: 12px 12px 15px 15px;
  background: linear-gradient(180deg, var(--tw-well-shadow) 0%, var(--tw-well-fill) 28%, var(--tw-well-fill) 100%);
  border: 1px solid rgba(0, 0, 0, 0.35);
  box-shadow:
    inset 0 5px 10px rgba(0, 0, 0, 0.52),
    0 1px 0 var(--tw-body-highlight);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.tw-key-row {
  display: flex;
  justify-content: center;
  gap: 6px;
}

.tw-key-row.is-row-1 {
  padding-left: 4px;
}

.tw-key-row.is-row-2 {
  padding-right: 4px;
}

.tw-key {
  width: 26px;
  height: 26px;
  padding: 2px;
  border-radius: 999px;
  background: linear-gradient(160deg, var(--tw-key-rim-hi) 0%, var(--tw-key-rim-lo) 100%);
  box-shadow:
    0 3px 0 rgba(0, 0, 0, 0.55),
    0 4px 5px rgba(0, 0, 0, 0.35);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.055s ease-out, box-shadow 0.055s ease-out;
}

.tw-key.is-pressed {
  transform: translateY(2.5px) scale(0.95);
  box-shadow:
    0 0.5px 0 rgba(0, 0, 0, 0.55),
    0 1px 2px rgba(0, 0, 0, 0.3);
}

.tw-key-cap {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: radial-gradient(circle at 38% 30%, var(--tw-key-cap-top) 0%, var(--tw-key-cap-bottom) 100%);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.55);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 700;
  color: var(--tw-key-legend);
  font-family: ui-sans-serif, system-ui, sans-serif;
  line-height: 1;
  user-select: none;
}

.tw-space-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 2px;
}

.tw-shift-key {
  width: 30px;
  height: 16px;
  border-radius: 999px;
  background: linear-gradient(180deg, var(--tw-space-top) 0%, var(--tw-space-bottom) 100%);
  border: 1.5px solid var(--tw-key-rim-lo);
  box-shadow: 0 2.5px 0 rgba(0, 0, 0, 0.52);
}

.tw-spacebar {
  width: 176px;
  height: 17px;
  border-radius: 8px;
  background: linear-gradient(180deg, var(--tw-space-top) 0%, var(--tw-space-bottom) 100%);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 3px 0 rgba(0, 0, 0, 0.56),
    0 4px 6px rgba(0, 0, 0, 0.35);
  transition: transform 0.055s ease-out, box-shadow 0.055s ease-out;
}

.tw-spacebar.is-pressed {
  transform: translateY(2px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 1px 0 rgba(0, 0, 0, 0.55);
}

.tw-desk-shadow {
  width: 88%;
  height: 12px;
  margin: -5px auto 0;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.34) 0%, transparent 72%);
  pointer-events: none;
}

.is-light-backdrop .tw-desk-shadow {
  background: radial-gradient(ellipse at center, rgba(15, 23, 42, 0.2) 0%, transparent 72%);
}
</style>
