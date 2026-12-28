<script setup lang="ts">
import {
  Anchor,
  CalendarDays,
  Crown,
  Gift,
  MessageSquareQuote,
  Sparkles,
  Ticket,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type { FanJournalQuoteItem, FanReviewJournalResponse } from '@/api/fanJournal'
import { EventDataTypes } from '@/api/generated/model'

import { buildJournalThemeTokens, rgbaFromHex } from './colorExtract'
import JournalImage from './JournalImage.vue'
import {
  buildCalendarMonths,
  formatJournalDate,
  formatJournalDateTime,
  formatYuan,
  getGuardLevelLabel,
  getGuardTierColor,
} from './utils'
import {
  getJournalPalette,
  type FanJournalMode,
  type FanJournalSettings,
} from './types'

const props = defineProps<{
  data: FanReviewJournalResponse
  settings: FanJournalSettings
  mode: FanJournalMode
  streamerPortraitUrl?: string
  stickerUrl?: string
  viewerAvatarOverrideUrl?: string
  selectedQuotes: FanJournalQuoteItem[]
  letterBody: string
  letterSignature: string
}>()

const captureRootRef = ref<HTMLElement | null>(null)

const palette = computed(() => getJournalPalette(props.settings.paletteId))
const tokens = computed(() => {
  const primary = props.settings.useCustomColors ? props.settings.customPrimary : palette.value.primary
  const secondary = props.settings.useCustomColors ? props.settings.customSecondary : palette.value.secondary
  return buildJournalThemeTokens(props.settings.themeMode, primary, secondary)
})

const paperRootStyle = computed(() => ({
  '--journal-canvas': tokens.value.canvas,
  '--journal-canvas-alt': tokens.value.canvasAlt,
  '--journal-surface': tokens.value.surface,
  '--journal-surface-soft': tokens.value.surfaceSoft,
  '--journal-ink': tokens.value.ink,
  '--journal-subtle': tokens.value.subtle,
  '--journal-line': tokens.value.line,
  '--journal-accent': tokens.value.accent,
  '--journal-accent-text': tokens.value.accentText,
  '--journal-accent-soft': tokens.value.accentSoft,
  '--journal-accent-on-solid': tokens.value.accentOnSolid,
  '--journal-secondary': tokens.value.secondary,
  '--journal-secondary-text': tokens.value.secondaryText,
  '--journal-secondary-soft': tokens.value.secondarySoft,
  '--journal-tape': tokens.value.tape,
  '--journal-grid-dot': rgbaFromHex(tokens.value.accent, tokens.value.isDark ? 0.14 : 0.11),
  '--journal-shadow': tokens.value.isDark
    ? '0 10px 28px rgba(0, 0, 0, 0.36)'
    : '0 8px 24px rgba(56, 38, 30, 0.08)',
  '--journal-serif': '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif',
  '--journal-sans': '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
}))

const periodLabel = computed(() => {
  const start = formatJournalDate(props.data.periodStart)
  const end = formatJournalDate(props.data.periodEnd)
  if (!start || !end) return ''
  return `${start} — ${end}`
})

const firstMetText = computed(() => {
  const custom = props.settings.customFirstSeenText.trim()
  if (custom) return custom
  return formatJournalDate(props.data.firstSeenAt) || formatJournalDate(props.data.periodStart)
})

const displayViewerAvatar = computed(() => props.viewerAvatarOverrideUrl || props.data.avatar || '')
const displayStreamerPortrait = computed(() => props.streamerPortraitUrl || props.data.streamerAvatar || '')

const effectiveVisitDays = computed(() => {
  const manual = props.settings.overrideVisitDays.trim()
  if (manual) return manual
  const val = props.settings.statBasis === 'total' ? props.data.totalVisitDays : props.data.periodVisitDays
  return String(val)
})

const effectiveDanmakuCount = computed(() =>
  props.settings.statBasis === 'total' ? props.data.totalDanmakuCount : props.data.periodDanmakuCount,
)

const effectiveTotalPrice = computed(() =>
  props.settings.statBasis === 'total' ? props.data.totalPrice : props.data.periodTotalPrice,
)

const filteredMajorGifts = computed(() => {
  const minYuan = Math.max(0, Number(props.settings.minMajorGiftYuan) || 0)
  return props.data.majorGifts
    .filter((g) => {
      if (!props.settings.includeGuard && g.eventType === EventDataTypes.Guard) return false
      if (!props.settings.includeSc && g.eventType === EventDataTypes.SC) return false
      return g.price >= minYuan
    })
    .slice(0, props.settings.maxMajorGifts)
})

const calendarMonths = computed(() => buildCalendarMonths(props.data.calendarDays, 12))
const calendarGridClass = computed(() => {
  const n = calendarMonths.value.length
  if (n <= 1) return 'fj-cal-grid--1'
  if (n === 2) return 'fj-cal-grid--2'
  if (n <= 6) return 'fj-cal-grid--3'
  return 'fj-cal-grid--4'
})

const calendarRangeLabel = computed(() => {
  const months = calendarMonths.value
  if (months.length <= 1) return months[0]?.label ?? ''
  return `${months[0].label} — ${months[months.length - 1].label}`
})

const calendarSummary = computed(() => {
  let visited = 0
  let gifted = 0
  let guarded = 0
  for (const m of calendarMonths.value) {
    visited += m.visitedCount
    gifted += m.giftedCount
    guarded += m.guardedCount
  }
  return { visited, gifted, guarded }
})

const letterParagraphs = computed(() => {
  const raw = props.letterBody.trim()
  if (!raw) return []
  return raw
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 8)
})

const showLetterSection = computed(
  () => props.mode === 'streamer' && props.settings.sections.letter && letterParagraphs.value.length > 0,
)

const portraitImageStyle = computed(() => {
  const scale = Math.min(4, Math.max(1, props.settings.portraitZoom / 100))
  const posX = Math.min(100, Math.max(0, props.settings.portraitOffsetX))
  const posY = Math.min(100, Math.max(0, props.settings.portraitOffsetY))
  return {
    objectPosition: `${posX}% ${posY}%`,
    transformOrigin: `${posX}% ${posY}%`,
    transform: `scale(${scale})`,
  }
})

const stickerSizePx = computed(() => Math.round(96 * Math.min(1.8, Math.max(0.55, props.settings.stickerScale / 100))))

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

const giftEventBadge = (type: EventDataTypes) => {
  if (type === EventDataTypes.Guard) return '航海'
  if (type === EventDataTypes.SC) return 'SC'
  return '礼物'
}

const serialCode = computed(() => {
  const tail = (props.data.canonicalOUId || String(props.data.streamerId)).slice(-6).toUpperCase()
  return `NO.${tail}`
})

defineExpose({
  getCaptureElement: () => captureRootRef.value,
})
</script>

<template>
  <article
    ref="captureRootRef"
    class="fj-poster"
    :class="tokens.isDark ? 'fj-poster--night' : 'fj-poster--paper'"
    :style="paperRootStyle"
  >
    <!-- 装饰性星光/纸感背景层 -->
    <div
      class="fj-poster__texture"
      aria-hidden="true"
    />
    <div
      v-if="tokens.isDark"
      class="fj-poster__stars"
      aria-hidden="true"
    >
      <span class="fj-star fj-star--1" />
      <span class="fj-star fj-star--2" />
      <span class="fj-star fj-star--3" />
      <span class="fj-star fj-star--4" />
      <span class="fj-star fj-star--5" />
      <span class="fj-star fj-star--6" />
    </div>

    <!-- 顶部刊头与印章 -->
    <header class="fj-header">
      <div class="fj-header__meta">
        <span class="fj-header__kicker">
          <Sparkles class="fj-inline-icon" />
          {{ settings.subtitle || 'FAN REVIEW JOURNAL' }}
        </span>
        <span class="fj-header__serial">{{ serialCode }}</span>
      </div>

      <div class="fj-header__main">
        <div class="fj-header__title-wrap">
          <h1 class="fj-header__title">
            {{ settings.title || `${data.streamerName} 与 ${data.displayName} 的相遇手账` }}
          </h1>
          <div class="fj-header__subline">
            <span v-if="periodLabel">{{ periodLabel }}</span>
            <span
              v-if="firstMetText"
              class="fj-dot"
            >·</span>
            <span v-if="firstMetText">初遇于 {{ firstMetText }}</span>
            <span
              v-if="data.isActiveGuard && data.guardLevel > 0"
              class="fj-guard-pill"
              :style="{
                color: getGuardTierColor(data.guardLevel, tokens.isDark),
                borderColor: rgbaFromHex(getGuardTierColor(data.guardLevel, tokens.isDark), 0.4),
                backgroundColor: rgbaFromHex(getGuardTierColor(data.guardLevel, tokens.isDark), 0.12),
              }"
            >
              <Crown class="fj-inline-icon" />
              在舰{{ getGuardLevelLabel(data.guardLevel) }}
            </span>
          </div>
        </div>

        <div
          class="fj-seal-stamp"
          aria-hidden="true"
        >
          <span class="fj-seal-stamp__inner">
            <span class="fj-seal-stamp__top">MEMORY</span>
            <span class="fj-seal-stamp__mid">{{ data.streamerName.slice(0, 4) }}</span>
            <span class="fj-seal-stamp__bot">ARCHIVE</span>
          </span>
        </div>
      </div>

      <div class="fj-header__rule">
        <span class="fj-header__rule-line" />
        <span class="fj-header__rule-diamond" />
        <span class="fj-header__rule-line" />
      </div>
    </header>

    <!-- 区块 1：我和你的照片（拍立得双人相框 + Q版贴纸） -->
    <section
      v-if="settings.sections.photos"
      class="fj-section fj-photos"
    >
      <div class="fj-photos__stage">
        <!-- 左：主播拍立得 -->
        <div class="fj-polaroid fj-polaroid--left">
          <div
            class="fj-tape fj-tape--left"
            aria-hidden="true"
          />
          <div class="fj-polaroid__frame">
            <div class="fj-polaroid__img-wrap">
              <JournalImage
                :src="displayStreamerPortrait"
                :alt="data.streamerName"
                :img-style="portraitImageStyle"
              >
                <template #fallback>
                  <div class="fj-polaroid__fallback">
                    <span>{{ data.streamerName.slice(0, 1) }}</span>
                  </div>
                </template>
              </JournalImage>
            </div>
            <img
              v-if="stickerUrl"
              :src="stickerUrl"
              alt="贴纸"
              class="fj-polaroid__sticker"
              :style="{ width: `${stickerSizePx}px`, height: `${stickerSizePx}px` }"
            />
          </div>
          <div class="fj-polaroid__caption">
            <span class="fj-polaroid__role">STREAMER</span>
            <strong class="fj-polaroid__name">{{ data.streamerName }}</strong>
          </div>
        </div>

        <!-- 中央连结徽章 -->
        <div
          class="fj-photos__connector"
          aria-hidden="true"
        >
          <span class="fj-connector-line" />
          <span class="fj-connector-badge">
            <Sparkles class="fj-connector-icon" />
          </span>
          <span class="fj-connector-line" />
        </div>

        <!-- 右：观众拍立得 -->
        <div class="fj-polaroid fj-polaroid--right">
          <div
            class="fj-tape fj-tape--right"
            aria-hidden="true"
          />
          <div class="fj-polaroid__frame">
            <div class="fj-polaroid__img-wrap">
              <JournalImage
                :src="displayViewerAvatar"
                :alt="data.displayName"
              >
                <template #fallback>
                  <div class="fj-polaroid__fallback">
                    <span>{{ data.displayName.slice(0, 1) }}</span>
                  </div>
                </template>
              </JournalImage>
            </div>
          </div>
          <div class="fj-polaroid__caption">
            <span class="fj-polaroid__role">WITH YOU</span>
            <strong class="fj-polaroid__name">{{ data.displayName }}</strong>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 2：相遇/本月票根 -->
    <section
      v-if="settings.sections.firstTicket && data.firstDanmaku"
      class="fj-section"
    >
      <div class="fj-ticket">
        <div class="fj-ticket__stub">
          <Ticket class="fj-ticket__icon" />
          <span class="fj-ticket__stub-label">FIRST</span>
          <span class="fj-ticket__stub-label">ENTRY</span>
        </div>
        <div class="fj-ticket__perf" />
        <div class="fj-ticket__body">
          <div class="fj-ticket__meta">
            <span class="fj-ticket__tag">相遇票根 · 第一句话</span>
            <span class="fj-ticket__time">{{ formatJournalDateTime(data.firstDanmaku.time) }}</span>
          </div>
          <p class="fj-ticket__quote">“{{ data.firstDanmaku.message }}”</p>
          <div
            v-if="data.firstDanmaku.liveTitle"
            class="fj-ticket__live"
          >
            场次：{{ data.firstDanmaku.liveTitle }}
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 3：来过几天（统计概览） -->
    <section
      v-if="settings.sections.stats"
      class="fj-section"
    >
      <div class="fj-stats-row">
        <div
          v-if="!settings.hideVisitDays"
          class="fj-stat-card fj-stat-card--hero"
        >
          <span class="fj-stat-card__label">来过几天</span>
          <div class="fj-stat-card__value">
            <strong>{{ effectiveVisitDays }}</strong>
            <span class="fj-stat-card__unit">天</span>
          </div>
        </div>

        <div class="fj-stat-card">
          <span class="fj-stat-card__label">{{ settings.statBasis === 'total' ? '累计弹幕' : '本期弹幕' }}</span>
          <div class="fj-stat-card__value">
            <strong>{{ effectiveDanmakuCount }}</strong>
            <span class="fj-stat-card__unit">条</span>
          </div>
        </div>

        <div class="fj-stat-card">
          <span class="fj-stat-card__label">礼物份数</span>
          <div class="fj-stat-card__value">
            <strong>{{ data.periodGiftCount }}</strong>
            <span class="fj-stat-card__unit">份</span>
          </div>
        </div>

        <div class="fj-stat-card">
          <span class="fj-stat-card__label">礼物种类</span>
          <div class="fj-stat-card__value">
            <strong>{{ data.periodGiftKindCount }}</strong>
            <span class="fj-stat-card__unit">种</span>
          </div>
        </div>

        <div
          v-if="settings.showGiftAmount && effectiveTotalPrice > 0"
          class="fj-stat-card"
        >
          <span class="fj-stat-card__label">{{ settings.statBasis === 'total' ? '累计心意' : '本期心意' }}</span>
          <div class="fj-stat-card__value fj-stat-card__value--sm">
            <strong>{{ formatYuan(effectiveTotalPrice) }}</strong>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 4：来过的日子（打卡日历矩阵） -->
    <section
      v-if="settings.sections.calendar && calendarMonths.length > 0"
      class="fj-section fj-card"
    >
      <div class="fj-section-head">
        <div class="fj-section-head__left">
          <CalendarDays class="fj-section-icon" />
          <h2>来过的日子</h2>
          <span
            v-if="calendarRangeLabel"
            class="fj-section-head__note"
          >
            {{ calendarRangeLabel }}
          </span>
        </div>
        <div class="fj-legend">
          <span class="fj-legend__item">
            <span class="fj-legend__dot fj-legend__dot--visit" />
            来访 {{ calendarSummary.visited }}
          </span>
          <span class="fj-legend__item">
            <span class="fj-legend__dot fj-legend__dot--gift" />
            送礼 {{ calendarSummary.gifted }}
          </span>
          <span class="fj-legend__item">
            <span class="fj-legend__dot fj-legend__dot--guard" />
            上舰 {{ calendarSummary.guarded }}
          </span>
        </div>
      </div>

      <div
        class="fj-cal-grid"
        :class="calendarGridClass"
      >
        <div
          v-for="month in calendarMonths"
          :key="month.key"
          class="fj-cal-month"
        >
          <div class="fj-cal-month__head">
            <span class="fj-cal-month__title">{{ month.label }}</span>
            <span class="fj-cal-month__meta">{{ month.visitedCount }}d</span>
          </div>
          <div class="fj-cal-weekdays">
            <span
              v-for="wd in weekdays"
              :key="wd"
            >
              {{ wd }}
            </span>
          </div>
          <div class="fj-cal-cells">
            <div
              v-for="cell in month.cells"
              :key="cell.date"
              class="fj-cal-cell"
              :class="{
                'fj-cal-cell--blank': cell.isBlank,
                'fj-cal-cell--visited': cell.visited && !cell.gifted && !cell.guarded,
                'fj-cal-cell--gifted': cell.gifted && !cell.guarded,
                'fj-cal-cell--guarded': cell.guarded,
              }"
            >
              <span v-if="!cell.isBlank">{{ cell.dayNum }}</span>
              <span
                v-if="!cell.isBlank && (cell.gifted || cell.guarded)"
                class="fj-cal-cell__mark"
                :class="cell.guarded ? 'fj-cal-cell__mark--guard' : 'fj-cal-cell__mark--gift'"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 5：收到的礼物（大额票卡 + 常送小礼物墙） -->
    <section
      v-if="settings.sections.gifts && (filteredMajorGifts.length > 0 || (settings.showSmallGiftWall && data.smallGiftWall.length > 0))"
      class="fj-section fj-card"
    >
      <div class="fj-section-head">
        <div class="fj-section-head__left">
          <Gift class="fj-section-icon" />
          <h2>收到的礼物</h2>
        </div>
        <span class="fj-section-head__note">
          {{ settings.showGiftAmount ? `大额门槛 ≥ ¥${settings.minMajorGiftYuan}` : '心意珍藏' }}
        </span>
      </div>

      <div
        v-if="filteredMajorGifts.length > 0"
        class="fj-gift-tickets"
      >
        <div
          v-for="(gift, idx) in filteredMajorGifts"
          :key="`${gift.time}-${gift.giftName}-${idx}`"
          class="fj-gift-card"
        >
          <div class="fj-gift-card__icon">
            <JournalImage
              v-if="gift.iconUrl"
              :src="gift.iconUrl"
              :alt="gift.giftName"
              fit="contain"
            >
              <template #fallback>
                <Crown
                  v-if="gift.eventType === EventDataTypes.Guard"
                  class="fj-gift-fallback-icon"
                />
                <Gift
                  v-else
                  class="fj-gift-fallback-icon"
                />
              </template>
            </JournalImage>
            <Crown
              v-else-if="gift.eventType === EventDataTypes.Guard"
              class="fj-gift-fallback-icon"
            />
            <Gift
              v-else
              class="fj-gift-fallback-icon"
            />
          </div>
          <div class="fj-gift-card__body">
            <div class="fj-gift-card__top">
              <span class="fj-gift-card__name">{{ gift.giftName }}</span>
              <span class="fj-gift-card__badge">{{ giftEventBadge(gift.eventType) }}</span>
            </div>
            <div class="fj-gift-card__meta">
              <span>{{ formatJournalDateTime(gift.time) }}</span>
              <span>× {{ gift.num }}</span>
            </div>
          </div>
          <div
            v-if="settings.showGiftAmount"
            class="fj-gift-card__price"
          >
            {{ formatYuan(gift.price) }}
          </div>
        </div>
      </div>

      <div
        v-if="settings.showSmallGiftWall && data.smallGiftWall.length > 0"
        class="fj-small-gifts"
      >
        <div class="fj-small-gifts__label">常送小礼物</div>
        <div class="fj-small-gifts__wall">
          <div
            v-for="item in data.smallGiftWall.slice(0, 14)"
            :key="item.giftName"
            class="fj-small-gift-chip"
          >
            <span class="fj-small-gift-chip__icon">
              <JournalImage
                v-if="item.iconUrl"
                :src="item.iconUrl"
                :alt="item.giftName"
                fit="contain"
              >
                <template #fallback>
                  <Gift class="fj-small-gift-fallback" />
                </template>
              </JournalImage>
              <Gift
                v-else
                class="fj-small-gift-fallback"
              />
            </span>
            <span class="fj-small-gift-chip__name">{{ item.giftName }}</span>
            <span class="fj-small-gift-chip__count">×{{ item.count }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 6：说过的话（纸条摘录，最多 6 条） -->
    <section
      v-if="settings.sections.quotes && selectedQuotes.length > 0"
      class="fj-section fj-card"
    >
      <div class="fj-section-head">
        <div class="fj-section-head__left">
          <MessageSquareQuote class="fj-section-icon" />
          <h2>说过的话</h2>
        </div>
        <span class="fj-section-head__note">摘录 {{ Math.min(6, selectedQuotes.length) }} 句</span>
      </div>

      <div class="fj-quotes-grid">
        <div
          v-for="(q, idx) in selectedQuotes.slice(0, 6)"
          :key="`${q.time}-${idx}`"
          class="fj-quote-slip"
          :class="idx % 2 === 0 ? 'fj-quote-slip--tilt-a' : 'fj-quote-slip--tilt-b'"
        >
          <span
            class="fj-quote-slip__mark"
            aria-hidden="true"
          >“</span>
          <p class="fj-quote-slip__text">{{ q.message }}</p>
          <div class="fj-quote-slip__meta">
            <span v-if="q.liveTitle" class="fj-quote-slip__live">{{ q.liveTitle }}</span>
            <span>{{ q.time > 0 ? formatJournalDate(q.time, 'MM.dd HH:mm') : '精选摘录' }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 区块 7：上舰记录（航海日志与起航印章） -->
    <section
      v-if="settings.sections.guards && data.guardRecords.length > 0"
      class="fj-section fj-card fj-guards"
    >
      <div class="fj-section-head">
        <div class="fj-section-head__left">
          <Anchor class="fj-section-icon" />
          <h2>航海大日志</h2>
        </div>
        <span class="fj-section-head__note">共 {{ data.guardRecords.length }} 条记录</span>
      </div>

      <div class="fj-guard-list">
        <div
          v-for="(rec, idx) in data.guardRecords.slice(0, 8)"
          :key="`${rec.time}-${idx}`"
          class="fj-guard-row"
        >
          <span
            class="fj-guard-row__dot"
            :style="{ backgroundColor: getGuardTierColor(rec.guardLevel, tokens.isDark) }"
          />
          <span class="fj-guard-row__date">{{ formatJournalDate(rec.time) }}</span>
          <span class="fj-guard-row__tier">
            <Crown
              class="fj-inline-icon"
              :style="{ color: getGuardTierColor(rec.guardLevel, tokens.isDark) }"
            />
            {{ rec.guardName || getGuardLevelLabel(rec.guardLevel) }}
          </span>
          <span class="fj-guard-row__num">起航 × {{ rec.num }} 个月</span>
          <span
            v-if="settings.showGiftAmount"
            class="fj-guard-row__price"
          >
            {{ formatYuan(rec.price) }}
          </span>
        </div>
      </div>
    </section>

    <!-- 区块 8：主播留言（仅主播模式且非空时显示） -->
    <section
      v-if="showLetterSection"
      class="fj-section fj-letter"
    >
      <div class="fj-letter__head">
        <span class="fj-letter__kicker">A NOTE FOR YOU</span>
        <h2 class="fj-letter__title">致 · {{ data.displayName }}</h2>
      </div>
      <div class="fj-letter__lines">
        <p
          v-for="(para, idx) in letterParagraphs"
          :key="idx"
          class="fj-letter__para"
        >
          {{ para }}
        </p>
      </div>
      <div class="fj-letter__sign">
        <span class="fj-letter__sign-line" />
        <span class="fj-letter__sign-name">{{ letterSignature.trim() || data.streamerName }}</span>
      </div>
    </section>

    <!-- 页脚 -->
    <footer class="fj-footer">
      <div class="fj-footer__left">
        <span>VTSURU · REVIEW JOURNAL</span>
        <span class="fj-dot">·</span>
        <span>{{ data.streamerName }}</span>
      </div>
      <div class="fj-footer__right">
        <span>{{ periodLabel }}</span>
        <span class="fj-dot">·</span>
        <span>{{ serialCode }}</span>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.fj-poster {
  position: relative;
  width: 800px;
  padding: 48px 52px 42px;
  box-sizing: border-box;
  overflow: hidden;
  font-family: var(--journal-sans);
  color: var(--journal-ink);
  background: linear-gradient(180deg, var(--journal-canvas) 0%, var(--journal-canvas-alt) 100%);
  -webkit-font-smoothing: antialiased;
}

.fj-poster--paper {
  box-shadow: inset 0 0 0 1px rgba(105, 82, 68, 0.14);
}

.fj-poster--night {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
}

.fj-poster__texture {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image: radial-gradient(var(--journal-grid-dot) 1px, transparent 1px);
  background-size: 22px 22px;
  opacity: 0.72;
}

.fj-poster__stars {
  pointer-events: none;
  position: absolute;
  inset: 0;
}

.fj-star {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 9999px;
  background: var(--journal-secondary);
  box-shadow: 0 0 12px var(--journal-secondary);
  opacity: 0.55;
}

.fj-star--1 { top: 44px; left: 96px; }
.fj-star--2 { top: 120px; right: 88px; width: 5px; height: 5px; }
.fj-star--3 { top: 340px; left: 32px; }
.fj-star--4 { bottom: 260px; right: 44px; width: 3px; height: 3px; }
.fj-star--5 { bottom: 112px; left: 74px; }
.fj-star--6 { top: 68px; right: 240px; width: 3px; height: 3px; }

.fj-header,
.fj-section,
.fj-footer {
  position: relative;
  z-index: 1;
}

/* 顶部刊头 */
.fj-header__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--journal-accent-text);
  margin-bottom: 14px;
}

.fj-header__kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
}

.fj-header__serial {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--journal-subtle);
  letter-spacing: 0.12em;
}

.fj-header__main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.fj-header__title-wrap {
  flex: 1;
  min-width: 0;
}

.fj-header__title {
  margin: 0;
  font-family: var(--journal-serif);
  font-size: 32px;
  line-height: 1.28;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--journal-ink);
  word-break: break-word;
}

.fj-header__subline {
  margin-top: 10px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

.fj-dot {
  opacity: 0.45;
}

.fj-guard-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 9999px;
  border: 1px solid;
  font-size: 11px;
  font-weight: 600;
}

.fj-seal-stamp {
  width: 78px;
  height: 78px;
  border-radius: 9999px;
  border: 2px solid var(--journal-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  transform: rotate(-10deg);
  flex-shrink: 0;
  opacity: 0.9;
}

.fj-seal-stamp__inner {
  width: 66px;
  height: 66px;
  border-radius: 9999px;
  border: 1px dashed var(--journal-accent);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--journal-accent-text);
  line-height: 1.15;
}

.fj-seal-stamp__top,
.fj-seal-stamp__bot {
  font-size: 7.5px;
  letter-spacing: 0.16em;
  font-weight: 700;
}

.fj-seal-stamp__mid {
  font-family: var(--journal-serif);
  font-size: 13px;
  font-weight: 700;
  margin: 2px 0;
}

.fj-header__rule {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.fj-header__rule-line {
  flex: 1;
  height: 1px;
  background: var(--journal-line);
}

.fj-header__rule-diamond {
  width: 7px;
  height: 7px;
  transform: rotate(45deg);
  background: var(--journal-accent);
}

.fj-inline-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

/* 通用区块 */
.fj-section {
  margin-top: 26px;
}

.fj-card {
  border-radius: 16px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  padding: 22px 24px;
  box-shadow: var(--journal-shadow);
}

.fj-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.fj-section-head__left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.fj-section-head__left h2 {
  margin: 0;
  font-family: var(--journal-serif);
  font-size: 18px;
  font-weight: 700;
  color: var(--journal-ink);
}

.fj-section-icon {
  width: 17px;
  height: 17px;
  color: var(--journal-accent);
}

.fj-section-head__note {
  font-size: 12px;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

/* 拍立得照片 */
.fj-photos__stage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 12px 6px 6px;
}

.fj-polaroid {
  position: relative;
  width: 248px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  padding: 12px 12px 16px;
  box-shadow: var(--journal-shadow);
  border-radius: 4px;
}

.fj-polaroid--left {
  transform: rotate(-2.2deg);
}

.fj-polaroid--right {
  transform: rotate(2.1deg);
}

.fj-tape {
  position: absolute;
  top: -12px;
  width: 78px;
  height: 22px;
  background: var(--journal-tape);
  border-left: 1px dashed rgba(255, 255, 255, 0.35);
  border-right: 1px dashed rgba(255, 255, 255, 0.35);
  z-index: 3;
}

.fj-tape--left {
  left: 50%;
  transform: translateX(-50%) rotate(-4deg);
}

.fj-tape--right {
  left: 50%;
  transform: translateX(-50%) rotate(5deg);
}

.fj-polaroid__frame {
  position: relative;
  width: 100%;
  height: 214px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--journal-surface-soft);
}

.fj-polaroid__img-wrap {
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
}

.fj-polaroid__fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--journal-serif);
  font-size: 64px;
  font-weight: 700;
  color: var(--journal-accent);
  background: var(--journal-accent-soft);
}

.fj-polaroid__sticker {
  position: absolute;
  right: -8px;
  bottom: -8px;
  object-fit: contain;
  z-index: 2;
  filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.2));
}

.fj-polaroid__caption {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.fj-polaroid__role {
  font-size: 9px;
  letter-spacing: 0.22em;
  color: var(--journal-subtle);
}

.fj-polaroid__name {
  font-family: var(--journal-serif);
  font-size: 16px;
  font-weight: 700;
  color: var(--journal-ink);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fj-photos__connector {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 82px;
  flex-shrink: 0;
}

.fj-connector-line {
  flex: 1;
  height: 1px;
  border-top: 1.5px dashed var(--journal-accent);
  opacity: 0.55;
}

.fj-connector-badge {
  width: 30px;
  height: 30px;
  border-radius: 9999px;
  background: var(--journal-accent);
  color: var(--journal-accent-on-solid);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.fj-connector-icon {
  width: 15px;
  height: 15px;
}

/* 相遇票根 */
.fj-ticket {
  display: flex;
  align-items: stretch;
  border-radius: 14px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  box-shadow: var(--journal-shadow);
  overflow: hidden;
}

.fj-ticket__stub {
  width: 86px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: var(--journal-accent-soft);
  color: var(--journal-accent-text);
  padding: 14px 8px;
}

.fj-ticket__icon {
  width: 22px;
  height: 22px;
  margin-bottom: 2px;
}

.fj-ticket__stub-label {
  font-size: 9px;
  letter-spacing: 0.2em;
  font-weight: 700;
}

.fj-ticket__perf {
  width: 0;
  border-left: 2px dashed var(--journal-line);
}

.fj-ticket__body {
  flex: 1;
  min-width: 0;
  padding: 16px 22px;
}

.fj-ticket__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.fj-ticket__tag {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--journal-accent-text);
}

.fj-ticket__time {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--journal-subtle);
}

.fj-ticket__quote {
  margin: 0;
  font-family: var(--journal-serif);
  font-size: 18px;
  line-height: 1.5;
  color: var(--journal-ink);
  word-break: break-word;
}

.fj-ticket__live {
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--journal-subtle);
}

/* 数据概览 */
.fj-stats-row {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.fj-stat-card {
  flex: 1;
  min-width: 0;
  border-radius: 14px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  padding: 16px 14px;
  text-align: center;
  box-shadow: var(--journal-shadow);
}

.fj-stat-card--hero {
  background: var(--journal-accent-soft);
  border-color: var(--journal-accent);
}

.fj-stat-card__label {
  display: block;
  font-size: 11.5px;
  color: var(--journal-subtle);
  letter-spacing: 0.06em;
}

.fj-stat-card--hero .fj-stat-card__label {
  color: var(--journal-accent-text);
  font-weight: 600;
}

.fj-stat-card__value {
  margin-top: 6px;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 3px;
  font-variant-numeric: tabular-nums;
}

.fj-stat-card__value strong {
  font-family: var(--journal-serif);
  font-size: 28px;
  line-height: 1.1;
  color: var(--journal-ink);
}

.fj-stat-card--hero .fj-stat-card__value strong {
  color: var(--journal-accent-text);
}

.fj-stat-card__value--sm strong {
  font-size: 22px;
}

.fj-stat-card__unit {
  font-size: 12px;
  color: var(--journal-subtle);
}

/* 日历矩阵 */
.fj-legend {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11.5px;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

.fj-legend__item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.fj-legend__dot {
  width: 9px;
  height: 9px;
  border-radius: 9999px;
}

.fj-legend__dot--visit {
  background: var(--journal-accent-soft);
  border: 1.5px solid var(--journal-accent);
}

.fj-legend__dot--gift {
  background: var(--journal-secondary);
}

.fj-legend__dot--guard {
  background: var(--journal-accent);
}

.fj-cal-grid {
  display: grid;
  gap: 14px;
}

.fj-cal-grid--1 {
  grid-template-columns: 1fr;
}

.fj-cal-grid--2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.fj-cal-grid--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.fj-cal-grid--4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.fj-cal-grid--4 .fj-cal-month {
  padding: 8px 9px;
}

.fj-cal-grid--4 .fj-cal-month__title {
  font-size: 11px;
}

.fj-cal-grid--4 .fj-cal-month__meta {
  font-size: 9.5px;
}

.fj-cal-grid--4 .fj-cal-weekdays,
.fj-cal-grid--4 .fj-cal-cells {
  gap: 2px;
}

.fj-cal-grid--4 .fj-cal-cell {
  font-size: 8.5px;
  border-radius: 4px;
}

.fj-cal-month {
  border-radius: 10px;
  background: var(--journal-surface-soft);
  border: 1px solid var(--journal-line);
  padding: 10px 12px;
}

.fj-cal-month__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.fj-cal-month__title {
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--journal-ink);
}

.fj-cal-month__meta {
  font-size: 10.5px;
  color: var(--journal-accent-text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.fj-cal-weekdays,
.fj-cal-cells {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 3px;
}

.fj-cal-weekdays {
  margin-bottom: 4px;
  text-align: center;
  font-size: 9.5px;
  color: var(--journal-subtle);
}

.fj-cal-cell {
  position: relative;
  aspect-ratio: 1;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: var(--journal-subtle);
  background: transparent;
}

.fj-cal-cell--blank {
  visibility: hidden;
}

.fj-cal-cell--visited {
  background: var(--journal-accent-soft);
  color: var(--journal-accent-text);
  font-weight: 700;
}

.fj-cal-cell--gifted {
  background: var(--journal-secondary-soft);
  color: var(--journal-secondary-text);
  font-weight: 700;
}

.fj-cal-cell--guarded {
  background: var(--journal-accent);
  color: var(--journal-accent-on-solid);
  font-weight: 700;
}

.fj-cal-cell__mark {
  position: absolute;
  bottom: 2px;
  width: 4px;
  height: 4px;
  border-radius: 9999px;
}

.fj-cal-cell__mark--gift {
  background: var(--journal-secondary);
}

.fj-cal-cell__mark--guard {
  background: var(--journal-accent-on-solid);
}

/* 礼物票卡 */
.fj-gift-tickets {
  display: grid;
  gap: 10px;
}

.fj-gift-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--journal-surface-soft);
  border: 1px solid var(--journal-line);
}

.fj-gift-card__icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  flex-shrink: 0;
}

.fj-gift-fallback-icon {
  width: 20px;
  height: 20px;
  color: var(--journal-accent);
}

.fj-gift-card__body {
  flex: 1;
  min-width: 0;
}

.fj-gift-card__top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fj-gift-card__name {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--journal-ink);
}

.fj-gift-card__badge {
  font-size: 10px;
  padding: 1px 7px;
  border-radius: 9999px;
  background: var(--journal-accent-soft);
  color: var(--journal-accent-text);
  font-weight: 600;
}

.fj-gift-card__meta {
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11.5px;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

.fj-gift-card__price {
  font-family: var(--journal-serif);
  font-size: 18px;
  font-weight: 700;
  color: var(--journal-accent-text);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.fj-small-gifts {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--journal-line);
}

.fj-small-gifts__label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--journal-subtle);
  margin-bottom: 10px;
}

.fj-small-gifts__wall {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.fj-small-gift-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 6px;
  border-radius: 9999px;
  background: var(--journal-surface-soft);
  border: 1px solid var(--journal-line);
  font-size: 11.5px;
}

.fj-small-gift-chip__icon {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.fj-small-gift-fallback {
  width: 14px;
  height: 14px;
  color: var(--journal-secondary);
}

.fj-small-gift-chip__name {
  color: var(--journal-ink);
  font-weight: 500;
}

.fj-small-gift-chip__count {
  color: var(--journal-accent-text);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* 弹幕摘录纸条 */
.fj-quotes-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.fj-quote-slip {
  position: relative;
  border-radius: 10px;
  padding: 14px 16px 12px 28px;
  background: var(--journal-surface-soft);
  border: 1px solid var(--journal-line);
  border-left: 3px solid var(--journal-accent);
}

.fj-quote-slip--tilt-a {
  transform: rotate(-0.6deg);
}

.fj-quote-slip--tilt-b {
  transform: rotate(0.6deg);
}

.fj-quote-slip__mark {
  position: absolute;
  top: 6px;
  left: 9px;
  font-family: Georgia, serif;
  font-size: 26px;
  line-height: 1;
  color: var(--journal-accent);
  opacity: 0.45;
}

.fj-quote-slip__text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--journal-ink);
  word-break: break-word;
}

.fj-quote-slip__meta {
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  font-size: 10.5px;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

.fj-quote-slip__live {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 航海记录 */
.fj-guard-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fj-guard-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
  border-radius: 10px;
  background: var(--journal-surface-soft);
  border: 1px solid var(--journal-line);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.fj-guard-row__dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.fj-guard-row__date {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: var(--journal-subtle);
  width: 90px;
  flex-shrink: 0;
}

.fj-guard-row__tier {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
  color: var(--journal-ink);
  width: 78px;
  flex-shrink: 0;
}

.fj-guard-row__num {
  flex: 1;
  color: var(--journal-subtle);
  font-size: 12.5px;
}

.fj-guard-row__price {
  font-weight: 700;
  color: var(--journal-accent-text);
}

/* 主播留言信笺 */
.fj-letter {
  border-radius: 16px;
  padding: 26px 32px 24px;
  background: var(--journal-surface);
  border: 1px solid var(--journal-line);
  box-shadow: var(--journal-shadow);
  background-image: repeating-linear-gradient(
    to bottom,
    transparent,
    transparent 31px,
    var(--journal-line) 31px,
    var(--journal-line) 32px
  );
  background-position: 0 74px;
}

.fj-letter__head {
  margin-bottom: 14px;
}

.fj-letter__kicker {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: var(--journal-accent-text);
  font-weight: 700;
}

.fj-letter__title {
  margin: 4px 0 0;
  font-family: var(--journal-serif);
  font-size: 20px;
  color: var(--journal-ink);
}

.fj-letter__lines {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fj-letter__para {
  margin: 0;
  font-family: var(--journal-serif);
  font-size: 15px;
  line-height: 2.13;
  color: var(--journal-ink);
  text-indent: 2em;
  word-break: break-word;
}

.fj-letter__sign {
  margin-top: 20px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.fj-letter__sign-line {
  width: 48px;
  height: 1px;
  background: var(--journal-accent);
  opacity: 0.6;
}

.fj-letter__sign-name {
  font-family: var(--journal-serif);
  font-size: 16px;
  font-weight: 700;
  color: var(--journal-accent-text);
}

/* 页脚 */
.fj-footer {
  margin-top: 30px;
  padding-top: 16px;
  border-top: 1px solid var(--journal-line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--journal-subtle);
  font-variant-numeric: tabular-nums;
}

.fj-footer__left,
.fj-footer__right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
</style>
