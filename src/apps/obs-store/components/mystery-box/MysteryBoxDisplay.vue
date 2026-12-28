<script setup lang="ts">
import {
  CloudRain,
  Crown,
  Gift,
  PackageOpen,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import { DEFAULT_MYSTERY_BOX_STATE, formatYuan, roundYuan } from './types'
import type { MysteryBoxAction, MysteryBoxLastPull, MysteryBoxQueryResult, MysteryBoxState } from './types'

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
  noShadow?: boolean
}>()

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction } = useObsBridge<MysteryBoxState, MysteryBoxAction>({
  componentId: 'mystery-box',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_MYSTERY_BOX_STATE,
  role: 'viewer',
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))

const netProfit = computed(() => roundYuan(state.value.totalValue - state.value.totalCost))
const isPositive = computed(() => netProfit.value >= 0)

const periodBadgeLabel = computed(() => {
  const map: Record<string, string> = {
    session: '本场',
    day: '今日',
    week: '本周',
    month: '本月',
    year: '年度',
  }
  return map[state.value.activePeriod ?? 'session'] ?? '本场'
})

const luckyRank = computed(() => {
  if (!state.value.userStats.length) return []
  return state.value.userStats.toSorted((a, b) => b.netProfit - a.netProfit || b.totalValue - a.totalValue).slice(0, 2)
})

const unluckyRank = computed(() => {
  const users = state.value.userStats
  if (!users.length) return []
  const sorted = users.toSorted((a, b) => a.netProfit - b.netProfit || b.totalCost - a.totalCost)
  if (users.length <= 2) {
    const luckyKeys = new Set(luckyRank.value.map((u) => u.key))
    return sorted.filter((u) => u.netProfit < 0 && !luckyKeys.has(u.key)).slice(0, 2)
  }
  return sorted.slice(0, 2)
})

const failedAvatars = ref<Record<string, boolean>>({})
function onAvatarError(key: string) {
  failedAvatars.value = { ...failedAvatars.value, [key]: true }
}

const topGifts = computed(() => state.value.giftStats.slice(0, 4))

// 最新一发飘字/大爆庆祝动效
const flashPull = ref<MysteryBoxLastPull | null>(null)
const isMegaFlash = computed(() => {
  if (!flashPull.value) return false
  const threshold = Math.max(1, Number(state.value.highValueThresholdYuan ?? 50))
  return flashPull.value.profit > 0 && flashPull.value.value >= threshold
})
let flashTimer: ReturnType<typeof setTimeout> | undefined
let lastFlashedId = ''
let hasInitialized = false

function triggerFlash(pull: MysteryBoxLastPull) {
  if (!pull?.id || pull.id === lastFlashedId) return
  lastFlashedId = pull.id
  flashPull.value = pull
  if (flashTimer) clearTimeout(flashTimer)
  const threshold = Math.max(1, Number(state.value.highValueThresholdYuan ?? 50))
  const holdMs = pull.profit > 0 && pull.value >= threshold ? 4600 : 3200
  flashTimer = setTimeout(() => {
    flashPull.value = null
  }, holdMs)
}

// 弹幕自助查询结果浮卡
const queryCard = ref<MysteryBoxQueryResult | null>(null)
let queryTimer: ReturnType<typeof setTimeout> | undefined

function showQueryResult(result: MysteryBoxQueryResult) {
  queryCard.value = result
  if (queryTimer) clearTimeout(queryTimer)
  queryTimer = setTimeout(() => {
    queryCard.value = null
  }, 5600)
}

// 定时轮播欧皇/非酋播报条
const broadcastBanner = ref<{ title: string; subtitle: string } | null>(null)
let broadcastHideTimer: ReturnType<typeof setTimeout> | undefined
let rotateTimer: ReturnType<typeof setInterval> | undefined
let rotateStep = 0

function showBroadcast(title: string, subtitle: string) {
  broadcastBanner.value = { title, subtitle }
  if (broadcastHideTimer) clearTimeout(broadcastHideTimer)
  broadcastHideTimer = setTimeout(() => {
    broadcastBanner.value = null
  }, 4200)
}

function resetRotateTimer() {
  if (rotateTimer) {
    clearInterval(rotateTimer)
    rotateTimer = undefined
  }
  const sec = Number(state.value.autoRotateRankSec ?? 0)
  if (!Number.isFinite(sec) || sec <= 0) return
  rotateTimer = setInterval(() => {
    const showLucky = rotateStep % 2 === 0
    rotateStep++
    if (showLucky && luckyRank.value[0]) {
      const top = luckyRank.value[0]
      showBroadcast(
        `当前欧皇 · ${top.uname}`,
        `共拆 ${top.opens} 盒 · 净盈亏 ${formatYuan(top.netProfit, true)}`,
      )
    } else if (!showLucky && unluckyRank.value[0]) {
      const bottom = unluckyRank.value[0]
      showBroadcast(
        `当前非酋 · ${bottom.uname}`,
        `共拆 ${bottom.opens} 盒 · 净盈亏 ${formatYuan(bottom.netProfit, true)}`,
      )
    }
  }, Math.max(8, sec) * 1000)
}

watch(() => state.value.autoRotateRankSec, resetRotateTimer, { immediate: true })

watch(
  () => state.value.lastPull?.id,
  (id) => {
    if (!hasInitialized) {
      hasInitialized = true
      lastFlashedId = id ?? ''
      return
    }
    if (!id) {
      lastFlashedId = ''
      return
    }
    if (id !== lastFlashedId && state.value.lastPull) {
      triggerFlash(state.value.lastPull)
    }
  },
)

let disposeAction: (() => void) | undefined

onMounted(() => {
  disposeAction = onAction((action) => {
    if (action.type === 'PULL_FLASH') {
      hasInitialized = true
      triggerFlash(action.pull)
    } else if (action.type === 'QUERY_USER_RESULT') {
      showQueryResult(action.result)
    } else if (action.type === 'BROADCAST_RANK') {
      showBroadcast(action.title, action.subtitle)
    } else if (action.type === 'RESET') {
      hasInitialized = true
      flashPull.value = null
      queryCard.value = null
      broadcastBanner.value = null
      lastFlashedId = ''
      failedAvatars.value = {}
    }
  })
})

onUnmounted(() => {
  disposeAction?.()
  if (flashTimer) clearTimeout(flashTimer)
  if (queryTimer) clearTimeout(queryTimer)
  if (broadcastHideTimer) clearTimeout(broadcastHideTimer)
  if (rotateTimer) clearInterval(rotateTimer)
})
</script>

<template>
  <div
    class="mb-obs-root"
    :class="[
      `theme-${state.theme}`,
      `mode-${state.viewMode}`,
      {
        'is-inline': props.inlineMode,
        'no-shadow': props.noShadow,
        'is-light-backdrop': Boolean(state.lightBackdrop),
      },
    ]"
    :style="{ '--mb-accent': state.accentColor, fontFamily: customFontCss }"
  >
    <div class="mb-card">
      <!-- 最新出货闪卡浮层 -->
      <Transition name="mb-flash">
        <div
          v-if="flashPull"
          class="mb-flash-banner"
          :class="isMegaFlash ? 'is-mega' : flashPull.profit > 0 ? 'is-jackpot' : 'is-loss'"
        >
          <Crown
            v-if="isMegaFlash"
            class="mb-flash-icon"
          />
          <Sparkles
            v-else-if="flashPull.profit > 0"
            class="mb-flash-icon"
          />
          <Gift
            v-else
            class="mb-flash-icon"
          />
          <div class="mb-flash-text">
            <span
              v-if="isMegaFlash"
              class="mb-mega-badge"
            >
              欧气大爆
            </span>
            <span class="mb-flash-user">{{ flashPull.uname }}</span>
            <span class="mb-flash-desc">
              开出 {{ flashPull.giftName }}{{ flashPull.num > 1 ? ` ×${flashPull.num}` : '' }}
            </span>
          </div>
          <span class="mb-flash-profit">{{ formatYuan(flashPull.profit, true) }}</span>
        </div>
      </Transition>

      <!-- 弹幕自助查询个人战绩浮卡 -->
      <Transition name="mb-flash">
        <div
          v-if="queryCard"
          class="mb-query-card"
        >
          <div class="mb-query-head">
            <Search class="size-3.5 shrink-0" />
            <span class="mb-query-user">{{ queryCard.uname }} 的盲盒战绩</span>
            <span class="mb-query-rank">第 {{ queryCard.rank }} / {{ queryCard.totalUsers }} 名</span>
          </div>
          <div class="mb-query-stats">
            <span>拆盒 {{ queryCard.opens }}</span>
            <span>投入 {{ formatYuan(queryCard.totalCost) }}</span>
            <span>价值 {{ formatYuan(queryCard.totalValue) }}</span>
            <strong :class="queryCard.netProfit >= 0 ? 'text-gain' : 'text-loss'">
              {{ formatYuan(queryCard.netProfit, true) }}
            </strong>
          </div>
        </div>
      </Transition>

      <!-- 定时播报横幅 -->
      <Transition name="mb-flash">
        <div
          v-if="broadcastBanner && !queryCard && !flashPull"
          class="mb-broadcast-bar"
        >
          <strong>{{ broadcastBanner.title }}</strong>
          <span>{{ broadcastBanner.subtitle }}</span>
        </div>
      </Transition>

      <!-- 顶部标题栏 -->
      <div class="mb-header">
        <div class="mb-title-group">
          <PackageOpen class="mb-title-icon" />
          <span class="mb-title">{{ state.title || '盲盒盈亏统计' }}</span>
          <span class="mb-count-pill">{{ periodBadgeLabel }} · {{ state.totalOpens }} 盒</span>
        </div>
        <div
          class="mb-profit-pill"
          :class="isPositive ? 'is-gain' : 'is-loss'"
        >
          <TrendingUp
            v-if="isPositive"
            class="mb-pill-icon"
          />
          <TrendingDown
            v-else
            class="mb-pill-icon"
          />
          <span>{{ formatYuan(netProfit, true) }}</span>
        </div>
      </div>

      <!-- 核心三指标 -->
      <div class="mb-kpi-grid">
        <div class="mb-kpi-cell">
          <span class="mb-kpi-label">总投入</span>
          <span class="mb-kpi-value">{{ formatYuan(state.totalCost) }}</span>
        </div>
        <div class="mb-kpi-cell">
          <span class="mb-kpi-label">开出价值</span>
          <span class="mb-kpi-value">{{ formatYuan(state.totalValue) }}</span>
        </div>
        <div class="mb-kpi-cell">
          <span class="mb-kpi-label">净盈亏</span>
          <span
            class="mb-kpi-value"
            :class="isPositive ? 'text-gain' : 'text-loss'"
          >
            {{ formatYuan(netProfit, true) }}
          </span>
        </div>
      </div>

      <!-- 完整模式：欧皇/非酋榜 + 出货统计 -->
      <template v-if="state.viewMode === 'full'">
        <div
          v-if="state.showRankings"
          class="mb-rank-grid"
        >
          <div class="mb-rank-box is-lucky">
            <div class="mb-rank-head">
              <Crown class="mb-rank-icon" />
              <span>欧皇榜</span>
            </div>
            <div
              v-if="luckyRank.length"
              class="mb-rank-list"
            >
              <div
                v-for="(user, idx) in luckyRank"
                :key="user.key"
                class="mb-rank-row"
              >
                <span class="mb-rank-user">
                  <span class="mb-rank-idx">{{ idx + 1 }}</span>
                  <img
                    v-if="user.uface && !failedAvatars[user.key]"
                    :src="user.uface"
                    :alt="user.uname"
                    referrerpolicy="no-referrer"
                    class="mb-rank-avatar"
                    @error="onAvatarError(user.key)"
                  />
                  <span
                    v-else
                    class="mb-rank-avatar-fallback"
                  >
                    {{ user.uname.slice(0, 1) || '?' }}
                  </span>
                  <span class="mb-rank-name">{{ user.uname }}</span>
                </span>
                <span
                  class="mb-rank-val"
                  :class="user.netProfit >= 0 ? 'text-gain' : 'text-loss'"
                >
                  {{ formatYuan(user.netProfit, true) }}
                </span>
              </div>
            </div>
            <div
              v-else
              class="mb-empty-hint"
            >
              等待拆盒...
            </div>
          </div>

          <div class="mb-rank-box is-unlucky">
            <div class="mb-rank-head">
              <CloudRain class="mb-rank-icon" />
              <span>非酋榜</span>
            </div>
            <div
              v-if="unluckyRank.length"
              class="mb-rank-list"
            >
              <div
                v-for="(user, idx) in unluckyRank"
                :key="user.key"
                class="mb-rank-row"
              >
                <span class="mb-rank-user">
                  <span class="mb-rank-idx">{{ idx + 1 }}</span>
                  <img
                    v-if="user.uface && !failedAvatars[user.key]"
                    :src="user.uface"
                    :alt="user.uname"
                    referrerpolicy="no-referrer"
                    class="mb-rank-avatar"
                    @error="onAvatarError(user.key)"
                  />
                  <span
                    v-else
                    class="mb-rank-avatar-fallback"
                  >
                    {{ user.uname.slice(0, 1) || '?' }}
                  </span>
                  <span class="mb-rank-name">{{ user.uname }}</span>
                </span>
                <span
                  class="mb-rank-val"
                  :class="user.netProfit >= 0 ? 'text-gain' : 'text-loss'"
                >
                  {{ formatYuan(user.netProfit, true) }}
                </span>
              </div>
            </div>
            <div
              v-else
              class="mb-empty-hint"
            >
              等待拆盒...
            </div>
          </div>
        </div>

        <div
          v-if="state.showGiftStats"
          class="mb-gifts-section"
        >
          <div class="mb-section-label">出货统计</div>
          <div
            v-if="topGifts.length"
            class="mb-gift-chips"
          >
            <div
              v-for="gift in topGifts"
              :key="gift.name"
              class="mb-gift-chip"
            >
              <span class="mb-gift-name">{{ gift.name }}</span>
              <span class="mb-gift-meta">×{{ gift.count }} · {{ formatYuan(gift.totalValue) }}</span>
            </div>
          </div>
          <div
            v-else
            class="mb-empty-hint"
          >
            暂无盲盒出货记录
          </div>
        </div>
      </template>

      <!-- 紧凑模式：最近一发记录 -->
      <div
        v-else-if="state.lastPull"
        class="mb-compact-last"
      >
        <span class="mb-compact-tag">最新</span>
        <span class="mb-compact-desc"> {{ state.lastPull.uname }} 开出 {{ state.lastPull.giftName }} </span>
        <span
          class="mb-compact-val"
          :class="state.lastPull.profit >= 0 ? 'text-gain' : 'text-loss'"
        >
          {{ formatYuan(state.lastPull.profit, true) }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mb-obs-root {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px 8px 8px;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  user-select: none;
}

.mb-card {
  position: relative;
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}

.mb-flash-banner {
  position: absolute;
  top: -12px;
  left: 10px;
  right: 10px;
  z-index: 12;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 10px;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
  pointer-events: none;
}

.mb-flash-banner.is-mega {
  background: linear-gradient(135deg, #b45309, #f59e0b 55%, #eab308);
  border: 1.5px solid #fef08a;
  box-shadow: 0 0 24px rgba(245, 158, 11, 0.65);
}

.mb-flash-banner.is-jackpot {
  background: linear-gradient(135deg, #059669, #10b981);
  border: 1px solid rgba(167, 243, 208, 0.6);
}

.mb-flash-banner.is-loss {
  background: linear-gradient(135deg, #be123c, #f43f5e);
  border: 1px solid rgba(254, 205, 211, 0.5);
}

.mb-mega-badge {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.22);
  font-size: 10px;
  font-weight: 800;
  flex-shrink: 0;
}

.mb-query-card {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 10px;
  z-index: 15;
  padding: 10px 12px;
  border-radius: 11px;
  background: rgba(15, 23, 42, 0.96);
  border: 1.5px solid var(--mb-accent, #f59e0b);
  color: #f8fafc;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.mb-query-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
}

.mb-query-user {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mb-query-rank {
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mb-accent, #f59e0b) 28%, transparent);
  color: #fde68a;
  font-size: 10px;
  flex-shrink: 0;
}

.mb-query-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.mb-broadcast-bar {
  position: absolute;
  top: -12px;
  left: 12px;
  right: 12px;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid color-mix(in srgb, var(--mb-accent, #f59e0b) 60%, transparent);
  color: #f8fafc;
  font-size: 11px;
}

.mb-flash-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

.mb-flash-text {
  display: flex;
  align-items: baseline;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.mb-flash-user {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 700;
}

.mb-flash-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.94;
}

.mb-flash-profit {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mb-flash-enter-active,
.mb-flash-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.mb-flash-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}

.mb-flash-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.96);
}

.mb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mb-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mb-title-icon {
  width: 16px;
  height: 16px;
  color: var(--mb-accent, #f59e0b);
  flex-shrink: 0;
}

.mb-title {
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mb-count-pill {
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.is-light-backdrop .mb-count-pill,
.theme-washi .mb-count-pill {
  background: rgba(15, 23, 42, 0.08);
}

.mb-profit-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mb-profit-pill.is-gain {
  background: rgba(16, 185, 129, 0.2);
  color: #34d399;
  border: 1px solid rgba(52, 211, 153, 0.45);
}

.mb-profit-pill.is-loss {
  background: rgba(244, 63, 94, 0.2);
  color: #fb7185;
  border: 1px solid rgba(251, 113, 133, 0.45);
}

.is-light-backdrop .mb-profit-pill.is-gain,
.theme-washi .mb-profit-pill.is-gain {
  color: #047857;
}

.is-light-backdrop .mb-profit-pill.is-loss,
.theme-washi .mb-profit-pill.is-loss {
  color: #be123c;
}

.mb-pill-icon {
  width: 13px;
  height: 13px;
}

.mb-kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.mb-kpi-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 9px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.is-light-backdrop .mb-kpi-cell,
.theme-washi .mb-kpi-cell,
.is-light-backdrop .mb-rank-box,
.theme-washi .mb-rank-box,
.is-light-backdrop .mb-gift-chip,
.theme-washi .mb-gift-chip,
.is-light-backdrop .mb-compact-last,
.theme-washi .mb-compact-last {
  background: rgba(15, 23, 42, 0.05);
  border-color: rgba(15, 23, 42, 0.12);
}

.mb-kpi-label {
  font-size: 10px;
  opacity: 0.68;
}

.mb-kpi-value {
  font-size: 15px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}

.text-gain {
  color: #10b981;
}

.text-loss {
  color: #f43f5e;
}

.mb-rank-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.mb-rank-box {
  padding: 8px 9px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.mb-rank-head {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
}

.mb-rank-box.is-lucky .mb-rank-head {
  color: #d97706;
}

.mb-rank-box.is-unlucky .mb-rank-head {
  color: #3b82f6;
}

.mb-rank-icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}

.mb-rank-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.mb-rank-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
}

.mb-rank-user {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.mb-rank-idx {
  font-size: 10px;
  font-weight: 700;
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mb-rank-avatar,
.mb-rank-avatar-fallback {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  flex-shrink: 0;
}

.mb-rank-avatar {
  object-fit: cover;
}

.mb-rank-avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 700;
  background: rgba(255, 255, 255, 0.14);
  color: #f8fafc;
}

.mb-rank-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.92;
}

.mb-rank-val {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mb-gifts-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.mb-section-label {
  font-size: 10px;
  font-weight: 600;
  opacity: 0.68;
  letter-spacing: 0.02em;
}

.mb-gift-chips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.mb-gift-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 11px;
  min-width: 0;
}

.mb-gift-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.mb-gift-meta {
  opacity: 0.78;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mb-empty-hint {
  font-size: 11px;
  opacity: 0.5;
}

.mb-compact-last {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 11px;
}

.mb-compact-tag {
  padding: 1px 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--mb-accent, #f59e0b) 25%, transparent);
  color: var(--mb-accent, #f59e0b);
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.mb-compact-desc {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.9;
}

.mb-compact-val {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.theme-card .mb-card {
  background: rgba(17, 17, 22, 0.9);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  padding: 14px 16px;
  border-radius: 14px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
}

.theme-minimal .mb-card {
  color: #ffffff;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
  padding: 8px 10px;
}

.theme-minimal .mb-kpi-cell,
.theme-minimal .mb-rank-box,
.theme-minimal .mb-gift-chip,
.theme-minimal .mb-compact-last {
  background: rgba(0, 0, 0, 0.45);
  border-color: rgba(255, 255, 255, 0.2);
}

.theme-neon .mb-card {
  background: rgba(8, 10, 18, 0.94);
  color: #f8fafc;
  border: 1.5px solid var(--mb-accent, #f59e0b);
  box-shadow: 0 0 20px color-mix(in srgb, var(--mb-accent, #f59e0b) 35%, transparent);
  padding: 14px 16px;
  border-radius: 12px;
}

.theme-glass .mb-card {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.06));
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.28);
  backdrop-filter: blur(16px);
  padding: 14px 16px;
  border-radius: 16px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
}

.no-shadow .mb-card,
.no-shadow .mb-flash-banner,
.no-shadow .mb-query-card {
  box-shadow: none !important;
  text-shadow: none !important;
}
</style>
