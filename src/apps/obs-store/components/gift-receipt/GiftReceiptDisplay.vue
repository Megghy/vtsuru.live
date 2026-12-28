<script setup lang="ts">
import { Award, Crown, Sparkles, Star, Ticket } from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { createEventDeduper, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  buildBarcodePattern,
  DEFAULT_GIFT_RECEIPT_STATE,
  formatReceiptPrice,
  formatReceiptTime,
  getReceiptPaletteTokens,
  MAX_CLOUD_RECEIPT_ITEMS,
} from './types'
import type { GiftReceiptAction, GiftReceiptState, ReceiptItem } from './types'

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

const { state, onAction } = useObsBridge<GiftReceiptState, GiftReceiptAction>({
  componentId: 'gift-receipt',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_GIFT_RECEIPT_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const eventDeduper = createEventDeduper(240)
const localItems = ref<ReceiptItem[]>([])
const isPrinting = ref(false)
const isIdleHidden = ref(false)
const printingKey = ref(0)
const paperRef = ref<HTMLElement | null>(null)
const failedImages = ref<Record<string, boolean>>({})

let idleTimer: ReturnType<typeof setTimeout> | undefined
let printTimer: ReturnType<typeof setTimeout> | undefined
let sharedAudioCtx: AudioContext | null = null

const palette = computed(() => getReceiptPaletteTokens(state.value.palette))

function replaceReceipts(items: ReceiptItem[]) {
  eventDeduper.clear()
  if (!Array.isArray(items) || items.length === 0) {
    localItems.value = []
    isIdleHidden.value = false
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = undefined
    }
    return
  }
  const unique: ReceiptItem[] = []
  const seenIds = new Set<string>()
  for (const item of items) {
    if (!item?.id || seenIds.has(item.id)) continue
    seenIds.add(item.id)
    eventDeduper.hasOrAdd(item.id)
    unique.push(item)
  }
  localItems.value = unique.slice(-MAX_CLOUD_RECEIPT_ITEMS)
  isIdleHidden.value = false
  scheduleIdleHide()
}

function mergeSnapshotItems(items: ReceiptItem[]) {
  if (!Array.isArray(items)) return
  if (items.length === 0) {
    if (localItems.value.length > 0) replaceReceipts([])
    return
  }
  if (localItems.value.length === 0) {
    replaceReceipts(items)
    return
  }
  const uniqueIncoming: ReceiptItem[] = []
  const seenIncoming = new Set<string>()
  for (const item of items) {
    if (!item?.id || seenIncoming.has(item.id)) continue
    seenIncoming.add(item.id)
    uniqueIncoming.push(item)
  }
  if (uniqueIncoming.length === 0) {
    replaceReceipts([])
    return
  }
  const baseIds = localItems.value.map((x) => x.id)
  const nextIds = uniqueIncoming.map((x) => x.id)
  const firstNextIdxInBase = baseIds.indexOf(nextIds[0])
  let isIncrementalOrStale = false
  if (firstNextIdxInBase >= 0) {
    const overlapLen = Math.min(baseIds.length - firstNextIdxInBase, nextIds.length)
    isIncrementalOrStale = true
    for (let i = 0; i < overlapLen; i++) {
      if (baseIds[firstNextIdxInBase + i] !== nextIds[i]) {
        isIncrementalOrStale = false
        break
      }
    }
  }
  if (!isIncrementalOrStale) {
    replaceReceipts(uniqueIncoming)
    return
  }
  const existingIds = new Set(baseIds)
  for (const item of uniqueIncoming) {
    if (existingIds.has(item.id)) continue
    existingIds.add(item.id)
    pushReceipt(item, false)
  }
}

watch(
  () => state.value.recentItems,
  (items) => {
    if (!Array.isArray(items)) return
    mergeSnapshotItems(items)
  },
  { immediate: true, deep: true },
)

const visibleItems = computed(() => {
  const limit = Math.max(1, Math.min(12, state.value.maxVisible || 5))
  return localItems.value.slice(-limit)
})

const latestItem = computed(() => visibleItems.value[visibleItems.value.length - 1] ?? null)

const sessionTotal = computed(() =>
  localItems.value.reduce((acc, item) => acc + (Number.isFinite(item.price) ? item.price : 0), 0),
)

const barcodeBars = computed(() =>
  buildBarcodePattern(latestItem.value?.serial || `${state.value.serialPrefix}-EMPTY`),
)

const printDurationMs = computed(() => Math.max(350, Math.min(2200, state.value.printSpeedMs || 900)))

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) sharedAudioCtx = new Ctor()
  return sharedAudioCtx
}

function playPrinterSound(force = false) {
  if (!force && !state.value.playSound) return
  const vol = Math.max(0, Math.min(100, state.value.soundVolume ?? 35)) / 100
  if (vol <= 0) return
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

  const now = ctx.currentTime
  const ticks = 9
  for (let i = 0; i < ticks; i++) {
    const t = now + i * 0.048
    const bufSize = Math.floor(ctx.sampleRate * 0.018)
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let j = 0; j < bufSize; j++) {
      data[j] = (Math.random() * 2 - 1) * (1 - j / bufSize)
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1900 + (i % 3) * 320, t)
    filter.Q.setValueAtTime(2.4, t)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(vol * 0.14, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02)
    noise.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    noise.start(t)
    noise.stop(t + 0.022)
  }
}

function scheduleIdleHide() {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }
  const sec = state.value.autoHideIdleSec ?? 0
  if (sec <= 0 || props.inlineMode) {
    isIdleHidden.value = false
    return
  }
  idleTimer = setTimeout(() => {
    idleTimer = undefined
    isIdleHidden.value = true
  }, sec * 1000)
}

watch(
  () => state.value.autoHideIdleSec,
  () => {
    if ((state.value.autoHideIdleSec ?? 0) <= 0) {
      isIdleHidden.value = false
    }
    scheduleIdleHide()
  },
)

function pushReceipt(item: ReceiptItem, playSfx = true) {
  if (!item?.id) return
  if (eventDeduper.hasOrAdd(item.id) || localItems.value.some((existing) => existing.id === item.id)) return
  localItems.value = [...localItems.value.slice(-(MAX_CLOUD_RECEIPT_ITEMS - 1)), item]
  isIdleHidden.value = false
  isPrinting.value = true
  printingKey.value++
  if (printTimer) clearTimeout(printTimer)
  printTimer = setTimeout(() => {
    printTimer = undefined
    isPrinting.value = false
  }, printDurationMs.value + 120)
  if (playSfx) {
    try {
      playPrinterSound()
    } catch {
      // ignore blocked autoplay
    }
  }
  scheduleIdleHide()
}

function clearReceipts() {
  eventDeduper.clear()
  localItems.value = []
  isIdleHidden.value = false
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }
}

function revealReceipt() {
  isIdleHidden.value = false
  scheduleIdleHide()
}

function getPaperElement(): HTMLElement | null {
  return paperRef.value
}

function markImageFailed(key: string) {
  failedImages.value = { ...failedImages.value, [key]: true }
}

const unbindAction = onAction((action) => {
  if (action.type === 'PRINT_RECEIPT') {
    pushReceipt(action.item)
  } else if (action.type === 'CLEAR_RECEIPTS') {
    clearReceipts()
  } else if (action.type === 'REPLACE_RECEIPTS') {
    replaceReceipts(action.items)
  } else if (action.type === 'SHOW_RECEIPT') {
    revealReceipt()
  }
})

onUnmounted(() => {
  unbindAction()
  if (idleTimer) clearTimeout(idleTimer)
  if (printTimer) clearTimeout(printTimer)
  if (sharedAudioCtx) {
    void sharedAudioCtx.close().catch(() => {})
    sharedAudioCtx = null
  }
})

defineExpose({
  pushReceipt,
  clearReceipts,
  replaceReceipts,
  revealReceipt,
  playPrinterSound,
  getPaperElement,
})

const kindLabel = (kind: ReceiptItem['kind']) => {
  if (kind === 'guard') return '大航海'
  if (kind === 'sc') return 'SC 留言'
  return '投喂礼物'
}
</script>

<template>
  <div
    class="receipt-stage"
    :class="[
      `skin-${state.skin}`,
      `palette-${state.palette}`,
      {
        'is-light-backdrop': state.lightBackdrop,
        'is-inline': inlineMode,
        'is-idle-hidden': isIdleHidden,
      },
    ]"
    :style="{
      '--receipt-accent': palette.accent,
      '--receipt-secondary': palette.secondary,
      '--receipt-print-ms': `${printDurationMs}ms`,
      fontFamily: customFontCss || undefined,
    }"
  >
    <div class="printer-slot" aria-hidden="true">
      <div class="printer-slot-lip" />
      <div class="printer-slot-slit" />
      <div class="printer-slot-led" :class="{ 'is-active': isPrinting }" />
    </div>

    <div class="receipt-viewport">
      <div
        :key="printingKey"
        ref="paperRef"
        class="receipt-paper"
        :class="{ 'is-printing': isPrinting }"
      >
        <!-- Ticket side notches for concert-ticket skin -->
        <template v-if="state.skin === 'concert-ticket'">
          <span class="ticket-notch ticket-notch-left" aria-hidden="true" />
          <span class="ticket-notch ticket-notch-right" aria-hidden="true" />
        </template>

        <!-- Header -->
        <header class="receipt-header">
          <div class="receipt-kicker">
            <Ticket v-if="state.skin === 'concert-ticket'" class="size-3.5" />
            <Sparkles v-else-if="state.skin === 'prism-strip'" class="size-3.5" />
            <Award v-else class="size-3.5" />
            <span>{{ state.serialPrefix || 'VT' }} RECEIPT</span>
          </div>
          <h2 class="receipt-store">{{ state.storeName || 'VTsuru 心意便利店' }}</h2>
          <p v-if="state.welcomeText" class="receipt-welcome">{{ state.welcomeText }}</p>
        </header>

        <div class="receipt-divider" />

        <!-- Meta line -->
        <div class="receipt-meta">
          <span>NO. {{ latestItem?.serial || `${state.serialPrefix || 'VT'}-0000` }}</span>
          <span v-if="state.showTimestamp">
            {{ latestItem ? formatReceiptTime(latestItem.timestamp) : '等待出票' }}
          </span>
        </div>

        <div class="receipt-divider is-thin" />

        <!-- Empty state -->
        <div v-if="visibleItems.length === 0" class="receipt-empty">
          <p class="receipt-empty-title">出票机待命中</p>
          <p class="receipt-empty-sub">收到礼物、SC 或上舰后自动逐行吐纸</p>
        </div>

        <!-- Receipt items -->
        <div v-else class="receipt-items">
          <article
            v-for="(item, idx) in visibleItems"
            :key="item.id"
            class="receipt-row"
            :class="[
              `tier-${item.specialTier}`,
              { 'is-latest': idx === visibleItems.length - 1 },
            ]"
          >
            <div v-if="item.specialTier !== 'none'" class="receipt-seal-banner">
              <Crown v-if="item.specialTier === 'supreme'" class="size-3" />
              <Star v-else class="size-3" />
              <span>{{ item.specialTier === 'supreme' ? '特等尊荣回执 · SUPREME' : '特别典藏回执 · SPECIAL' }}</span>
            </div>

            <div class="receipt-row-main">
              <img
                v-if="state.showAvatar && item.avatar && !failedImages[`av-${item.id}`]"
                :src="item.avatar"
                :alt="item.user"
                class="receipt-avatar"
                referrerpolicy="no-referrer"
                @error="markImageFailed(`av-${item.id}`)"
              />
              <div class="receipt-row-info">
                <div class="receipt-row-top">
                  <span class="receipt-user">{{ item.user }}</span>
                  <span class="receipt-kind">{{ kindLabel(item.kind) }}</span>
                </div>
                <div class="receipt-row-item">
                  <span>{{ item.itemName }}</span>
                  <span class="receipt-qty">×{{ item.count || 1 }}</span>
                </div>
              </div>
              <div class="receipt-price">
                <span class="receipt-currency">¥</span>
                <span>{{ formatReceiptPrice(item.price) }}</span>
              </div>
            </div>

            <p v-if="item.message" class="receipt-msg">“{{ item.message }}”</p>

            <div v-if="item.stickerUrl && !failedImages[`st-${item.id}`]" class="receipt-sticker-wrap">
              <img
                :src="item.stickerUrl"
                alt=""
                class="receipt-sticker"
                referrerpolicy="no-referrer"
                @error="markImageFailed(`st-${item.id}`)"
              />
            </div>
          </article>
        </div>

        <div class="receipt-divider" />

        <!-- Totals -->
        <div class="receipt-total-block">
          <div class="receipt-total-line">
            <span>{{ state.totalLabel || '本单合计' }}</span>
            <span class="receipt-total-count">{{ localItems.length }} 笔心意</span>
          </div>
          <div class="receipt-total-amount">
            <span>TOTAL</span>
            <strong>¥{{ formatReceiptPrice(sessionTotal) }}</strong>
          </div>
        </div>

        <div class="receipt-divider is-thin" />

        <!-- Footer -->
        <footer class="receipt-footer">
          <p v-if="state.thankMessage" class="receipt-thanks">{{ state.thankMessage }}</p>
          <p v-if="state.footerNote" class="receipt-note">{{ state.footerNote }}</p>

          <svg
            v-if="state.showBarcode"
            class="receipt-barcode"
            viewBox="0 0 128 32"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect
              v-for="(bar, bi) in barcodeBars"
              :key="bi"
              :x="bar.x"
              y="0"
              :width="bar.w"
              height="32"
              fill="currentColor"
            />
          </svg>
          <div v-if="state.showBarcode" class="receipt-barcode-num">
            {{ latestItem?.serial || `${state.serialPrefix || 'VT'}-0000-0000` }}
          </div>
        </footer>

        <div v-if="state.skin === 'warm-paper'" class="receipt-sawtooth" aria-hidden="true" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.receipt-stage {
  position: relative;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  padding-top: 8px;
  color: #2c241d;
  transition:
    opacity 0.4s ease,
    transform 0.4s ease;
}

.receipt-stage.is-idle-hidden {
  opacity: 0;
  transform: translateY(-28px);
  pointer-events: none;
}

/* Printer slot bezel */
.printer-slot {
  position: relative;
  z-index: 3;
  height: 18px;
  margin: 0 -8px;
  border-radius: 10px 10px 6px 6px;
  background: linear-gradient(180deg, #3c3631 0%, #1d1a18 100%);
  box-shadow:
    0 6px 14px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
}

.is-light-backdrop .printer-slot {
  background: linear-gradient(180deg, #52525b 0%, #27272a 100%);
  box-shadow: 0 5px 12px rgba(15, 23, 42, 0.2);
}

.printer-slot-lip {
  position: absolute;
  inset: 2px 14px auto;
  height: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
}

.printer-slot-slit {
  width: calc(100% - 24px);
  height: 4px;
  border-radius: 999px;
  background: #0a0908;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.9);
}

.printer-slot-led {
  position: absolute;
  right: 14px;
  top: 6px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #4b5563;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
}

.printer-slot-led.is-active {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.9);
}

.receipt-viewport {
  position: relative;
  overflow: hidden;
  padding: 0 10px 24px;
  margin-top: -6px;
}

.receipt-paper {
  position: relative;
  padding: 20px 20px 22px;
  font-variant-numeric: tabular-nums;
  transform-origin: top center;
}

.receipt-paper.is-printing {
  animation: receiptFeed var(--receipt-print-ms, 900ms) cubic-bezier(0.22, 0.85, 0.3, 1) both;
}

@keyframes receiptFeed {
  0% {
    transform: translateY(-28%);
    clip-path: inset(0 0 100% 0);
  }
  18% {
    transform: translateY(-18%);
    clip-path: inset(0 0 72% 0);
  }
  42% {
    transform: translateY(-10%);
    clip-path: inset(0 0 46% 0);
  }
  70% {
    transform: translateY(-3%);
    clip-path: inset(0 0 18% 0);
  }
  100% {
    transform: translateY(0);
    clip-path: inset(0 0 0% 0);
  }
}

/* Skin 1: Warm thermal paper */
.skin-warm-paper .receipt-paper {
  background:
    radial-gradient(rgba(96, 72, 46, 0.05) 1px, transparent 0) 0 0 / 8px 8px,
    linear-gradient(180deg, #fffdf8 0%, #f8f1e4 100%);
  color: #2f251c;
  box-shadow:
    0 14px 32px rgba(28, 20, 12, 0.28),
    inset 0 12px 14px -10px rgba(0, 0, 0, 0.16);
  font-family: ui-monospace, 'JetBrains Mono', 'Cascadia Mono', 'PingFang SC', monospace;
}

.skin-warm-paper.is-light-backdrop .receipt-paper {
  border-inline: 1px solid rgba(112, 86, 58, 0.2);
  box-shadow: 0 12px 24px rgba(44, 34, 26, 0.14);
}

.receipt-sawtooth {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -10px;
  height: 11px;
  background:
    linear-gradient(-45deg, transparent 7px, #f8f1e4 7px) 0 0 / 14px 14px repeat-x,
    linear-gradient(45deg, transparent 7px, #f8f1e4 7px) 0 0 / 14px 14px repeat-x;
  filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.12));
}

/* Skin 2: Concert ticket stub */
.skin-concert-ticket .receipt-paper {
  background: linear-gradient(165deg, #fffdf9 0%, #f6f4ef 58%, #eef4f7 100%);
  color: #1e293b;
  border: 1px solid color-mix(in srgb, var(--receipt-accent) 28%, rgba(15, 23, 42, 0.16));
  border-radius: 12px;
  box-shadow:
    0 14px 34px rgba(15, 23, 42, 0.24),
    inset 0 0 0 3px rgba(255, 255, 255, 0.65);
  font-family: 'Noto Serif SC', 'Songti SC', Georgia, 'PingFang SC', serif;
}

.ticket-notch {
  position: absolute;
  top: 96px;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.16);
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.22);
}

.is-light-backdrop .ticket-notch {
  background: #e2e8f0;
  box-shadow: inset 0 1px 3px rgba(15, 23, 42, 0.15);
}

.ticket-notch-left {
  left: -12px;
}

.ticket-notch-right {
  right: -12px;
}

/* Skin 3: Prism strip */
.skin-prism-strip .receipt-paper {
  background: linear-gradient(180deg, rgba(13, 18, 30, 0.94) 0%, rgba(20, 26, 42, 0.92) 100%);
  color: #f1f5f9;
  border: 1px solid transparent;
  border-radius: 4px;
  background-clip: padding-box;
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.16),
    0 14px 36px rgba(0, 0, 0, 0.44);
  font-family: 'Noto Serif SC', 'STSong', 'Songti SC', serif;
}

.skin-prism-strip .receipt-paper::before {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 5px;
  padding: 1px;
  background: linear-gradient(
    140deg,
    rgba(167, 243, 208, 0.65),
    rgba(147, 197, 253, 0.72),
    rgba(244, 114, 182, 0.65),
    rgba(253, 230, 138, 0.62)
  );
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.skin-prism-strip.is-light-backdrop .receipt-paper {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(244, 247, 252, 0.94) 100%);
  color: #0f172a;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.14);
}

/* Header */
.receipt-header {
  text-align: center;
  padding-bottom: 10px;
}

.receipt-kicker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--receipt-accent);
  font-weight: 600;
  margin-bottom: 5px;
}

.skin-prism-strip:not(.is-light-backdrop) .receipt-kicker {
  color: var(--receipt-secondary);
}

.receipt-store {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.25;
}

.receipt-welcome {
  margin: 5px 0 0;
  font-size: 11px;
  opacity: 0.72;
  line-height: 1.45;
}

.receipt-divider {
  border-top: 1.5px dashed currentColor;
  opacity: 0.28;
  margin: 10px 0;
}

.receipt-divider.is-thin {
  border-top-width: 1px;
  opacity: 0.2;
}

.receipt-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 10.5px;
  opacity: 0.72;
  letter-spacing: 0.05em;
}

.receipt-empty {
  padding: 26px 8px;
  text-align: center;
  opacity: 0.68;
}

.receipt-empty-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.receipt-empty-sub {
  margin: 4px 0 0;
  font-size: 11px;
}

/* Items */
.receipt-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.receipt-row {
  padding: 8px 0;
  border-bottom: 1px dotted rgba(128, 128, 128, 0.28);
}

.receipt-row:last-child {
  border-bottom: none;
}

.receipt-row.tier-special {
  padding: 9px 10px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--receipt-secondary) 68%, transparent);
  background: color-mix(in srgb, var(--receipt-secondary) 10%, transparent);
}

.receipt-row.tier-supreme {
  padding: 10px 11px;
  border-radius: 7px;
  border: 1.5px solid #d97706;
  background: linear-gradient(
    135deg,
    rgba(251, 191, 36, 0.2),
    rgba(245, 158, 11, 0.08),
    rgba(253, 230, 138, 0.22)
  );
  box-shadow: inset 0 0 0 1px rgba(254, 243, 199, 0.4);
}

.receipt-seal-banner {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #b45309;
  margin-bottom: 6px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(217, 119, 6, 0.45);
  background: rgba(254, 243, 199, 0.6);
}

.skin-prism-strip:not(.is-light-backdrop) .receipt-seal-banner {
  color: #fde68a;
  background: rgba(217, 119, 6, 0.24);
  border-color: rgba(253, 230, 138, 0.45);
}

.receipt-row-main {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.receipt-avatar {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid color-mix(in srgb, var(--receipt-accent) 30%, transparent);
}

.receipt-row-info {
  flex: 1;
  min-width: 0;
}

.receipt-row-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.receipt-user {
  font-size: 12.5px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.receipt-kind {
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 3px;
  border: 1px solid currentColor;
  opacity: 0.62;
  flex-shrink: 0;
}

.receipt-row-item {
  margin-top: 2px;
  font-size: 11.5px;
  opacity: 0.84;
  display: flex;
  align-items: center;
  gap: 4px;
}

.receipt-qty {
  font-weight: 600;
  opacity: 0.85;
}

.receipt-price {
  flex-shrink: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--receipt-accent);
  white-space: nowrap;
}

.skin-prism-strip:not(.is-light-backdrop) .receipt-price {
  color: var(--receipt-secondary);
}

.receipt-currency {
  font-size: 10.5px;
  margin-right: 1px;
}

.receipt-msg {
  margin: 6px 0 0;
  padding: 5px 8px;
  font-size: 11px;
  line-height: 1.45;
  border-left: 2px solid color-mix(in srgb, var(--receipt-accent) 55%, transparent);
  opacity: 0.88;
  word-break: break-word;
}

.receipt-sticker-wrap {
  margin-top: 6px;
  display: flex;
  justify-content: flex-end;
}

.receipt-sticker {
  max-width: 72px;
  max-height: 72px;
  object-fit: contain;
  border-radius: 4px;
}

/* Totals */
.receipt-total-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.receipt-total-line {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  opacity: 0.72;
}

.receipt-total-amount {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12px;
  letter-spacing: 0.08em;
}

.receipt-total-amount strong {
  font-size: 19px;
  font-weight: 800;
  color: var(--receipt-accent);
}

.skin-prism-strip:not(.is-light-backdrop) .receipt-total-amount strong {
  color: var(--receipt-secondary);
}

/* Footer */
.receipt-footer {
  text-align: center;
  padding-top: 2px;
}

.receipt-thanks {
  margin: 0;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.5;
}

.receipt-note {
  margin: 4px 0 0;
  font-size: 10.5px;
  opacity: 0.66;
  line-height: 1.4;
}

.receipt-barcode {
  display: block;
  width: 78%;
  height: 30px;
  margin: 12px auto 3px;
  opacity: 0.84;
}

.receipt-barcode-num {
  font-size: 9.5px;
  letter-spacing: 0.22em;
  opacity: 0.58;
}
</style>
