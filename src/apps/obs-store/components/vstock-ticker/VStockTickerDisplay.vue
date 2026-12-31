<script setup lang="ts">
import { Crown, Flame, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsThemeSurface } from '@/apps/obs-store/components/shared/theme'
import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import {
  buildSparklinePath,
  fetchVStockWidget,
  formatVStockChangePct,
  formatVStockPrice,
  pickVStockSparklineSeries,
  resolveVStockTrend,
  type VStockWidgetData,
} from '@/shared/api/vstock'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import {
  DEFAULT_VSTOCK_TICKER_STATE,
  SAMPLE_VSTOCK_WIDGET_DATA,
  type VStockTickerAction,
  type VStockTickerState,
} from './types'

const props = withDefaults(
  defineProps<{
    channelId?: string
    userId?: number
    inlineMode?: boolean
    noShadow?: boolean
    forceSample?: boolean
    previewState?: VStockTickerState
  }>(),
  {
    inlineMode: false,
    noShadow: false,
    forceSample: false,
    previewState: undefined,
  },
)

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state: bridgeState } = useObsBridge<VStockTickerState, VStockTickerAction>({
  componentId: 'vstock-ticker',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_VSTOCK_TICKER_STATE,
  role: 'viewer',
})

const state = computed<VStockTickerState>(() => props.previewState ?? bridgeState.value)

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const queryRoomId = computed<number | null>(() => {
  const raw = Array.isArray(route.query.roomId) ? route.query.roomId[0] : route.query.roomId
  if (!raw) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) && n > 0 ? n : null
})

const effectiveRoomId = computed<number | null>(() => queryRoomId.value ?? state.value.roomId ?? null)

const remoteData = ref<VStockWidgetData | null>(null)
const fetchStatus = ref<'idle' | 'loading' | 'ok' | 'not_found' | 'error'>('idle')
const flashDirection = ref<'up' | 'down' | null>(null)
let pollTimer: ReturnType<typeof setTimeout> | undefined
let flashTimer: ReturnType<typeof setTimeout> | undefined
let activeController: AbortController | null = null
let pollToken = 0

function stopPolling() {
  pollToken++
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = undefined
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = undefined
  flashDirection.value = null
  activeController?.abort()
  activeController = null
}

async function runPollCycle(token: number, rid: number) {
  const controller = new AbortController()
  activeController = controller
  if (!remoteData.value || remoteData.value.roomId !== rid) {
    fetchStatus.value = 'loading'
  }
  const prevPrice = remoteData.value?.roomId === rid ? remoteData.value.currentPrice : null
  const res = await fetchVStockWidget(rid, { signal: controller.signal, force: true })
  if (token !== pollToken || controller.signal.aborted) return
  if (res.status === 'ok') {
    if (prevPrice !== null && res.data.currentPrice !== prevPrice) {
      flashDirection.value = res.data.currentPrice > prevPrice ? 'up' : 'down'
      if (flashTimer) clearTimeout(flashTimer)
      flashTimer = setTimeout(() => {
        flashDirection.value = null
      }, 900)
    }
    remoteData.value = res.data
    fetchStatus.value = 'ok'
  } else {
    if (res.status === 'not_found') remoteData.value = null
    fetchStatus.value = res.status
  }
  pollTimer = setTimeout(() => {
    if (token === pollToken) void runPollCycle(token, rid)
  }, 20_000)
}

function restartPolling() {
  stopPolling()
  const rid = effectiveRoomId.value
  if (props.forceSample || !rid) {
    fetchStatus.value = 'idle'
    if (!rid) remoteData.value = null
    return
  }
  const token = pollToken
  void runPollCycle(token, rid)
}

watch([effectiveRoomId, () => props.forceSample], () => {
  restartPolling()
})

onMounted(() => {
  restartPolling()
})

onUnmounted(() => {
  stopPolling()
})

const displayData = computed<VStockWidgetData | null>(() => {
  if (props.forceSample) return SAMPLE_VSTOCK_WIDGET_DATA
  if (remoteData.value && remoteData.value.roomId === effectiveRoomId.value) return remoteData.value
  return null
})

const trend = computed(() => resolveVStockTrend(displayData.value?.changePct ?? 0, state.value.colorScheme))
const trendBadgeBg = computed(() => `color-mix(in srgb, ${trend.value.colorHex} 18%, transparent)`)

const sparklineGeom = computed(() =>
  buildSparklinePath(
    pickVStockSparklineSeries(displayData.value),
    state.value.layout === 'ticker' ? 88 : 136,
    state.value.layout === 'ticker' ? 26 : 42,
    3,
  ),
)

const surface = computed(() => resolveObsThemeSurface(state.value.theme, state.value.accentColor, false))

const containerStyle = computed(() => ({
  background: surface.value.surfaceBg,
  border: surface.value.surfaceBorder,
  color: surface.value.textColor,
  textShadow: surface.value.textShadow,
  boxShadow: props.noShadow ? 'none' : surface.value.boxShadow,
  backdropFilter: surface.value.backdropFilter,
  fontFamily: customFontCss.value || undefined,
}))
</script>

<template>
  <div class="vstock-obs-root w-full h-full flex items-center justify-center p-2 select-none">
    <div
      v-if="displayData"
      class="vstock-surface relative overflow-hidden transition-colors duration-300"
      :class="[
        state.layout === 'ticker'
          ? 'inline-flex items-center gap-3 rounded-full px-4 py-2 max-w-full'
          : 'w-full max-w-[360px] rounded-2xl px-4 py-3.5',
      ]"
      :style="containerStyle"
    >
      <!-- 横条模式 -->
      <template v-if="state.layout === 'ticker'">
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="size-2 rounded-full shrink-0"
            :style="{ backgroundColor: displayData.isLiving ? '#10b981' : '#94a3b8' }"
          />
          <span class="text-sm font-bold truncate max-w-[120px]">{{ displayData.anchorName }}</span>
        </div>

        <div class="flex items-baseline gap-1.5 shrink-0 font-mono">
          <span
            class="text-base font-extrabold tracking-tight tabular-nums"
            :style="flashDirection ? { color: trend.colorHex } : undefined"
          >
            {{ formatVStockPrice(displayData.currentPrice) }}
          </span>
          <span
            class="text-[11px] font-semibold"
            :style="{ color: surface.mutedTextColor }"
          >
            V
          </span>
        </div>

        <span
          class="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-xs font-bold shrink-0 tabular-nums"
          :style="{ color: trend.colorHex, backgroundColor: trendBadgeBg }"
        >
          <component
            :is="trend.isDown ? TrendingDown : TrendingUp"
            class="size-3"
          />
          {{ formatVStockChangePct(displayData.changePct) }}
        </span>

        <svg
          v-if="state.showSparkline && sparklineGeom"
          viewBox="0 0 88 26"
          class="w-[88px] h-[26px] shrink-0 overflow-visible"
          aria-hidden="true"
        >
          <path
            :d="sparklineGeom.linePath"
            fill="none"
            :stroke="trend.colorHex"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle
            :cx="sparklineGeom.lastX"
            :cy="sparklineGeom.lastY"
            r="2.5"
            :fill="trend.colorHex"
          />
        </svg>

        <span
          v-if="state.showClub && displayData.club.chiefName"
          class="inline-flex items-center gap-1 text-xs shrink-0 max-w-[120px] truncate"
          :style="{ color: surface.mutedTextColor }"
        >
          <Crown class="size-3 shrink-0 text-amber-400" />
          <span class="truncate">{{ displayData.club.chiefName }}</span>
        </span>

        <span
          v-if="state.showWatermark"
          class="font-mono text-[10px] tracking-tight opacity-65 shrink-0"
          :style="{ color: surface.mutedTextColor }"
        >
          vstock.icu
        </span>
      </template>

      <!-- 完整行情卡片模式 -->
      <template v-else>
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span
                class="size-2 rounded-full shrink-0"
                :style="{ backgroundColor: displayData.isLiving ? '#10b981' : '#94a3b8' }"
              />
              <span class="text-sm font-bold truncate">{{ displayData.anchorName }}</span>
              <span
                v-if="state.showClub && displayData.club.level > 0"
                class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0"
                :style="{ backgroundColor: 'color-mix(in srgb, currentColor 12%, transparent)' }"
              >
                Lv.{{ displayData.club.level }}
              </span>
            </div>
            <div class="mt-1.5 flex items-baseline gap-2 font-mono">
              <span
                class="text-2xl font-black tracking-tight tabular-nums leading-none"
                :style="flashDirection ? { color: trend.colorHex } : undefined"
              >
                {{ formatVStockPrice(displayData.currentPrice) }}
              </span>
              <span
                class="text-xs font-medium"
                :style="{ color: surface.mutedTextColor }"
              >
                V币
              </span>
              <span
                class="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums"
                :style="{ color: trend.colorHex, backgroundColor: trendBadgeBg }"
              >
                <component
                  :is="trend.isDown ? TrendingDown : TrendingUp"
                  class="size-3"
                />
                {{ formatVStockChangePct(displayData.changePct) }}
              </span>
            </div>
          </div>

          <svg
            v-if="state.showSparkline && sparklineGeom"
            viewBox="0 0 136 42"
            class="w-[120px] h-[42px] shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              :d="sparklineGeom.areaPath"
              :fill="trend.colorHex"
              fill-opacity="0.14"
            />
            <path
              :d="sparklineGeom.linePath"
              fill="none"
              :stroke="trend.colorHex"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle
              :cx="sparklineGeom.lastX"
              :cy="sparklineGeom.lastY"
              r="2.8"
              :fill="trend.colorHex"
            />
          </svg>
        </div>

        <div
          v-if="state.showClub || state.showWatermark"
          class="mt-2.5 pt-2 flex items-center justify-between gap-2 text-[11px]"
          :style="{
            borderTop: '1px solid color-mix(in srgb, currentColor 14%, transparent)',
            color: surface.mutedTextColor,
          }"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              v-if="state.showClub && displayData.club.chiefName"
              class="inline-flex items-center gap-1 min-w-0"
            >
              <Crown class="size-3 shrink-0 text-amber-400" />
              <span class="truncate">{{ displayData.club.chiefName }}</span>
            </span>
            <span
              v-else-if="state.showClub"
              class="truncate"
            >
              股东会 {{ displayData.club.memberCount }} 人
            </span>
            <span
              v-if="state.showClub && displayData.club.liveSupportCount > 0"
              class="inline-flex items-center gap-0.5 shrink-0 font-mono"
            >
              <Flame class="size-3 text-amber-400" />
              {{ displayData.club.liveSupportCount }}
            </span>
          </div>
          <span
            v-if="state.showWatermark"
            class="font-mono text-[10px] tracking-tight opacity-75 shrink-0"
          >
            vstock.icu
          </span>
        </div>
      </template>
    </div>

    <div
      v-else
      class="rounded-xl px-4 py-3 text-xs text-center"
      :style="containerStyle"
    >
      <template v-if="fetchStatus === 'loading'">正在加载 VStock 行情...</template>
      <template v-else-if="fetchStatus === 'not_found'">该房间号暂未收录于 VStock</template>
      <template v-else-if="fetchStatus === 'error'">VStock 行情暂不可用</template>
      <template v-else>请在控制台填写 B 站房间号</template>
    </div>
  </div>
</template>
