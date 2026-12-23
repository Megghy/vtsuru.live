<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { AlertCircle, CheckCircle2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type {
  ObsDisplayBadge,
  ObsDisplayCurrent,
  ObsDisplayFeedback,
  ObsDisplayFooterTag,
  ObsDisplayItem,
  ObsDisplayTone,
} from '@/apps/obs/components/shared/obsDisplay'
import ObsScrollViewport from '@/apps/obs/components/shared/ObsScrollViewport.vue'
import ObsSurfaceShell from '@/apps/obs/components/shared/ObsSurfaceShell.vue'
import type { ObsListContentConfig, ObsWidgetAppearance } from '@/apps/obs/core/obsWidgetConfig'

const props = withDefaults(
  defineProps<{
    appearance: ObsWidgetAppearance
    content: ObsListContentConfig
    title: string
    countText: string
    current: ObsDisplayCurrent
    items: ObsDisplayItem[]
    footerTags?: ObsDisplayFooterTag[]
    feedback?: ObsDisplayFeedback | null
    emptyText: string
    hidden?: boolean
  }>(),
  {
    footerTags: () => [],
    feedback: null,
    hidden: false,
  },
)

const nowMs = ref(Date.now())
useIntervalFn(
  () => {
    if (props.current.progress?.isPlaying) {
      nowMs.value = Date.now()
    }
  },
  500,
  { immediate: true },
)

const displayTitle = computed(() => props.content.customTitle.trim() || props.title)
const isBare = computed(() => props.appearance.surface.mode === 'bare')
const isMinimal = computed(() => props.appearance.surface.mode === 'minimal')
const isLight = computed(() => props.appearance.surface.mode !== 'bare' && props.appearance.presetId === 'glass-light')
const isReverse = computed(() => props.appearance.layout.direction === 'reverse')
const variant = computed(() => props.appearance.layout.variant)
const density = computed(() => props.appearance.layout.density)

function isColorTransparent(color?: string): boolean {
  if (!color) return true
  const normalized = color.trim().toLowerCase()
  if (normalized === 'transparent') return true
  const match = normalized.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)/)
  if (match && Number(match[1]) === 0) return true
  return /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/.test(normalized) && normalized.endsWith('00')
}

const hasItemBox = computed(() => {
  if (isMinimal.value) return false
  if (!isBare.value) return true
  const ic = props.appearance.itemCard
  return ic.borderWidth > 0 || !isColorTransparent(ic.backgroundColor)
})

const hasCurrentBox = computed(() => {
  if (isMinimal.value) return false
  if (!isBare.value) return true
  const ic = props.appearance.itemCard
  return ic.borderWidth > 0 || !isColorTransparent(ic.currentBackgroundColor)
})

const itemCardStyle = computed(() => {
  if (isMinimal.value) {
    return {
      borderBottomStyle: 'solid' as const,
      borderBottomWidth: 'var(--obs-item-border-width)',
      borderBottomColor: 'var(--obs-item-border-color)',
    }
  }
  if (!hasItemBox.value) return undefined
  return {
    backgroundColor: 'var(--obs-item-bg)',
    borderStyle: 'solid' as const,
    borderWidth: 'var(--obs-item-border-width)',
    borderColor: 'var(--obs-item-border-color)',
    borderRadius: 'var(--obs-item-radius)',
  }
})

const currentCardStyle = computed(() => {
  if (isMinimal.value) {
    return {
      borderBottomStyle: 'solid' as const,
      borderBottomWidth: 'var(--obs-item-border-width)',
      borderBottomColor: 'var(--obs-current-border-color)',
    }
  }
  if (!hasCurrentBox.value) return undefined
  return {
    backgroundColor: 'var(--obs-current-bg)',
    borderStyle: 'solid' as const,
    borderWidth: 'var(--obs-item-border-width)',
    borderColor: 'var(--obs-current-border-color)',
    borderRadius: 'var(--obs-item-radius)',
  }
})

const visibleItems = computed(() => {
  const max = props.appearance.layout.maxItems
  if (variant.value === 'compact-bar') {
    const limit = max > 0 ? Math.min(max, 2) : 2
    return props.items.slice(0, limit)
  }
  return max > 0 ? props.items.slice(0, max) : props.items
})

const truncatedExtraCount = computed(() => {
  const max = props.appearance.layout.maxItems
  if (variant.value === 'compact-bar') {
    return Math.max(0, props.items.length - visibleItems.value.length)
  }
  if (max > 0 && props.items.length > max) {
    return props.items.length - max
  }
  return 0
})

const effectiveCurrentMs = computed(() => {
  const p = props.current.progress
  if (!p) return 0
  if (!p.isPlaying || !p.receivedAtMs) return Math.max(0, p.currentMs)
  const elapsed = Math.max(0, nowMs.value - p.receivedAtMs)
  return p.durationMs > 0 ? Math.min(p.durationMs, p.currentMs + elapsed) : p.currentMs + elapsed
})

const progressRatio = computed(() => {
  const p = props.current.progress
  if (!p || p.durationMs <= 0) return 0
  return Math.min(1, Math.max(0, effectiveCurrentMs.value / p.durationMs))
})

function formatDurationMs(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const densityGapClass = computed(() => {
  if (density.value === 'compact') return 'gap-1'
  if (density.value === 'relaxed') return 'gap-2.5'
  return 'gap-1.5'
})

const itemPaddingClass = computed(() => {
  if (isBare.value && !hasItemBox.value) {
    return density.value === 'compact' ? 'py-0.5' : density.value === 'relaxed' ? 'py-1.5' : 'py-1'
  }
  if (density.value === 'compact') return 'px-2 py-1'
  if (density.value === 'relaxed') return 'px-3 py-2.5'
  return 'px-2.5 py-1.5'
})

const alignRowClass = computed(() => {
  switch (props.appearance.layout.align) {
    case 'center':
      return 'justify-center text-center'
    case 'right':
      return 'flex-row-reverse text-right'
    default:
      return 'justify-start text-left'
  }
})

const alignJustifyClass = computed(() => {
  switch (props.appearance.layout.align) {
    case 'center':
      return 'justify-center'
    case 'right':
      return 'justify-end'
    default:
      return 'justify-start'
  }
})

function badgeToneClass(tone: ObsDisplayTone = 'muted'): string {
  const style = props.appearance.surface.badgeStyle
  const light = isLight.value
  if (style === 'plain-text') {
    switch (tone) {
      case 'accent':
        return 'text-[var(--obs-accent)] font-bold'
      case 'success':
        return light ? 'text-emerald-700 font-bold' : 'text-emerald-300 font-bold'
      case 'warning':
        return light ? 'text-amber-700 font-bold' : 'text-amber-300 font-bold'
      case 'danger':
        return light ? 'text-rose-700 font-bold' : 'text-rose-300 font-bold'
      case 'default':
        return 'text-[var(--obs-fg)] font-semibold'
      default:
        return 'text-[var(--obs-muted)]'
    }
  }
  if (style === 'outline') {
    switch (tone) {
      case 'accent':
        return 'border border-[var(--obs-accent)]/50 text-[var(--obs-accent)]'
      case 'success':
        return light ? 'border border-emerald-600/45 text-emerald-700' : 'border border-emerald-400/45 text-emerald-300'
      case 'warning':
        return light ? 'border border-amber-600/50 text-amber-700' : 'border border-amber-400/45 text-amber-300'
      case 'danger':
        return light ? 'border border-rose-600/45 text-rose-700' : 'border border-rose-400/45 text-rose-300'
      default:
        return 'border border-current/20 text-[var(--obs-muted)]'
    }
  }
  // pill
  switch (tone) {
    case 'accent':
      return 'bg-[var(--obs-accent)]/18 text-[var(--obs-accent)]'
    case 'success':
      return light ? 'bg-emerald-500/15 text-emerald-800' : 'bg-emerald-500/18 text-emerald-300'
    case 'warning':
      return light ? 'bg-amber-500/18 text-amber-800' : 'bg-amber-500/18 text-amber-300'
    case 'danger':
      return light ? 'bg-rose-500/15 text-rose-800' : 'bg-rose-500/18 text-rose-300'
    case 'default':
      return light ? 'bg-slate-900/10 text-[var(--obs-fg)]' : 'bg-white/14 text-[var(--obs-fg)]'
    default:
      return light ? 'bg-slate-900/6 text-[var(--obs-muted)]' : 'bg-white/8 text-[var(--obs-muted)]'
  }
}

function formatPlainBadge(badge: ObsDisplayBadge): string {
  return `[${badge.text}]`
}

const feedbackBoxClass = computed(() => {
  if (!props.feedback) return ''
  const isDanger = props.feedback.tone === 'danger'
  const light = isLight.value
  if (isBare.value || isMinimal.value) {
    if (light) {
      return isDanger
        ? 'border-l-2 border-rose-500/90 pl-2 py-0.5 text-rose-800'
        : 'border-l-2 border-emerald-600/90 pl-2 py-0.5 text-emerald-800'
    }
    return isDanger
      ? 'border-l-2 border-rose-400/90 pl-2 py-0.5 text-rose-200'
      : 'border-l-2 border-emerald-400/90 pl-2 py-0.5 text-emerald-200'
  }
  if (light) {
    return isDanger
      ? 'px-2.5 py-1.5 border border-rose-500/40 bg-rose-500/12 text-rose-800'
      : 'px-2.5 py-1.5 border border-emerald-600/40 bg-emerald-500/12 text-emerald-800'
  }
  return isDanger
    ? 'px-2.5 py-1.5 border border-rose-400/35 bg-rose-500/18 text-rose-100'
    : 'px-2.5 py-1.5 border border-emerald-400/35 bg-emerald-500/18 text-emerald-100'
})

const feedbackIconClass = computed(() => {
  if (props.feedback?.tone === 'danger') {
    return isLight.value ? 'text-rose-600' : 'text-rose-300'
  }
  return isLight.value ? 'text-emerald-600' : 'text-emerald-300'
})
</script>

<template>
  <ObsSurfaceShell
    :appearance="appearance"
    :hidden="hidden"
  >
    <!-- 单行横向播报条模式 (ticker-row) -->
    <div
      v-if="variant === 'ticker-row'"
      class="w-full h-full flex items-center gap-3 overflow-hidden"
    >
      <div
        v-if="content.showHeader"
        class="flex items-center gap-1.5 shrink-0"
      >
        <span
          v-if="content.showStatusDot"
          class="size-2 rounded-full shrink-0"
          :class="current.active ? 'bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse' : 'bg-[var(--obs-muted)]/60'"
        />
        <span class="font-bold tracking-wide text-[0.95em]">{{ displayTitle }}</span>
        <span
          v-if="content.showCount && countText"
          class="text-[0.8em] text-[var(--obs-muted)]"
        >
          ({{ countText }})
        </span>
      </div>

      <div class="flex-1 min-w-0 flex items-center gap-2 overflow-hidden">
        <template v-if="feedback">
          <AlertCircle
            v-if="feedback.tone === 'danger'"
            class="size-[0.95em] shrink-0"
            :class="isLight ? 'text-rose-600' : 'text-rose-300'"
          />
          <CheckCircle2
            v-else
            class="size-[0.95em] shrink-0"
            :class="isLight ? 'text-emerald-600' : 'text-emerald-300'"
          />
          <span
            v-if="feedback.userName"
            class="font-bold truncate shrink-0 max-w-[35%]"
            :class="
              feedback.tone === 'danger'
                ? isLight ? 'text-rose-800' : 'text-rose-200'
                : isLight ? 'text-emerald-800' : 'text-emerald-200'
            "
          >
            {{ feedback.userName }}
          </span>
          <span
            class="truncate"
            :class="
              feedback.tone === 'danger'
                ? isLight ? 'text-rose-700' : 'text-rose-100'
                : isLight ? 'text-emerald-700' : 'text-emerald-100'
            "
          >
            {{ feedback.text }}
          </span>
        </template>
        <template v-else-if="content.showCurrent && current.active">
          <span class="text-[0.78em] font-bold uppercase tracking-wider text-[var(--obs-accent)] shrink-0">NOW</span>
          <span class="font-bold truncate">{{ current.title }}</span>
          <span
            v-if="current.subtitle"
            class="text-[0.85em] text-[var(--obs-muted)] truncate shrink-0"
          >
            · {{ current.subtitle }}
          </span>
        </template>
        <template v-else-if="visibleItems.length > 0">
          <span class="text-[0.78em] font-bold uppercase tracking-wider text-[var(--obs-accent)] shrink-0">NEXT</span>
          <span class="font-semibold truncate">{{ visibleItems[0].primary }}</span>
          <span
            v-if="content.showSecondary && visibleItems[0].secondary"
            class="text-[0.85em] text-[var(--obs-muted)] truncate"
          >
            {{ visibleItems[0].secondary }}
          </span>
        </template>
        <span
          v-else-if="content.showEmptyState"
          class="text-[0.85em] text-[var(--obs-muted)] truncate"
        >
          {{ emptyText }}
        </span>

        <div
          v-if="!feedback && visibleItems.length > (current.active ? 0 : 1)"
          class="hidden sm:flex items-center gap-2 text-[0.82em] text-[var(--obs-muted)] truncate"
        >
          <span class="opacity-45">|</span>
          <span
            v-for="(item, idx) in visibleItems.slice(current.active ? 0 : 1, 4)"
            :key="item.id"
            class="truncate"
          >
            #{{ idx + 1 }} {{ item.primary }}
          </span>
        </div>
      </div>
    </div>

    <!-- 标准列表 / 紧凑条模式 (card-list | compact-bar) -->
    <div
      v-else
      class="w-full h-full flex min-h-0 gap-2"
      :class="isReverse ? 'flex-col-reverse' : 'flex-col'"
    >
      <!-- 1. 头部栏 -->
      <div
        v-if="content.showHeader"
        class="w-full flex items-center gap-2 shrink-0"
        :class="[
          alignRowClass,
          !isBare && appearance.surface.mode !== 'minimal' ? 'pb-1.5 border-b border-current/10' : 'pb-0.5',
        ]"
      >
        <div
          class="flex items-center gap-2 min-w-0 flex-1"
          :class="alignJustifyClass"
        >
          <span
            v-if="content.showStatusDot"
            class="size-2 rounded-full shrink-0 transition-colors"
            :class="
              current.active
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)] animate-pulse'
                : 'bg-[var(--obs-muted)]/60'
            "
          />
          <span class="font-bold tracking-wide text-[1.08em] truncate">{{ displayTitle }}</span>
        </div>

        <span
          v-if="content.showCount && countText"
          class="text-[0.78em] shrink-0 px-1.5 py-0.5 rounded-md"
          :class="
            appearance.surface.badgeStyle === 'plain-text'
              ? 'text-[var(--obs-muted)] font-semibold px-0'
              : isLight
                ? 'bg-slate-900/8 text-[var(--obs-muted)] font-semibold'
                : 'bg-white/10 text-[var(--obs-muted)] font-semibold'
          "
        >
          {{ countText }}
        </span>
      </div>

      <!-- 2. 当前进行中焦点区 -->
      <div
        v-if="content.showCurrent"
        class="w-full shrink-0"
        :class="
          isMinimal
            ? 'py-1.5'
            : hasCurrentBox
              ? 'p-2.5'
              : 'py-1'
        "
        :style="currentCardStyle"
      >
        <div
          class="flex items-center gap-2.5 min-w-0"
          :class="alignRowClass"
        >
          <img
            v-if="content.showCurrentAvatar && current.active && current.avatarUrl && !current.hideAvatar"
            :src="current.avatarUrl"
            alt=""
            class="size-8 rounded-full object-cover shrink-0 ring-1"
            :class="isLight ? 'ring-slate-900/15' : 'ring-white/20'"
            referrerpolicy="no-referrer"
          />
          <div class="flex-1 min-w-0">
            <div
              class="flex items-center gap-1.5 min-w-0"
              :class="alignJustifyClass"
            >
              <span class="text-[0.72em] font-extrabold uppercase tracking-wider text-[var(--obs-accent)] shrink-0">
                {{ current.active ? 'NOW' : 'IDLE' }}
              </span>
              <span
                class="font-bold text-[1.02em] truncate"
                :class="current.active ? 'text-[var(--obs-fg)]' : 'text-[var(--obs-muted)]'"
              >
                {{ current.active ? current.title : current.emptyText }}
              </span>
            </div>

            <div
              v-if="current.active && current.subtitle"
              class="text-[0.82em] text-[var(--obs-muted)] mt-0.5 truncate"
            >
              {{ current.subtitle }}
            </div>

            <div
              v-if="current.active && content.showBadges && (current.badges?.length ?? 0) > 0"
              class="flex flex-wrap gap-1 mt-1"
              :class="alignJustifyClass"
            >
              <span
                v-for="(badge, bIdx) in current.badges"
                :key="`cur-b-${bIdx}-${badge.text}`"
                class="text-[0.74em] leading-tight"
                :class="[
                  appearance.surface.badgeStyle === 'plain-text' ? '' : 'px-1.5 py-0.5 rounded',
                  badgeToneClass(badge.tone),
                ]"
              >
                {{ appearance.surface.badgeStyle === 'plain-text' ? formatPlainBadge(badge) : badge.text }}
              </span>
            </div>
          </div>
        </div>

        <!-- 车队多人网格 -->
        <div
          v-if="current.active && current.members && current.members.length > 1"
          class="grid grid-cols-2 gap-1.5 mt-2"
        >
          <div
            v-for="member in current.members"
            :key="member.id"
            class="min-w-0"
            :class="hasItemBox ? 'px-2 py-1' : 'py-0.5'"
            :style="hasItemBox ? itemCardStyle : undefined"
          >
            <div class="text-[0.84em] font-semibold truncate">{{ member.name }}</div>
            <div
              v-if="content.showSecondary && member.subtitle"
              class="text-[0.74em] text-[var(--obs-muted)] truncate"
            >
              {{ member.subtitle }}
            </div>
          </div>
        </div>

        <!-- 当前播放实时歌词（单行） -->
        <div
          v-if="current.active && content.showCurrentLyric && current.lyric"
          class="mt-1.5 text-[0.82em] text-[var(--obs-accent)] truncate"
          :class="
            appearance.layout.align === 'center'
              ? 'text-center'
              : appearance.layout.align === 'right'
                ? 'text-right'
                : 'text-left'
          "
        >
          {{ current.lyric }}
        </div>

        <!-- 当前播放进度条 -->
        <div
          v-if="current.active && content.showCurrentProgress && current.progress && current.progress.durationMs > 0"
          class="mt-2 space-y-1"
        >
          <div class="w-full h-1 rounded-full bg-current/15 overflow-hidden">
            <div
              class="h-full rounded-full bg-[var(--obs-accent)]"
              :style="{ width: `${(progressRatio * 100).toFixed(1)}%` }"
            />
          </div>
          <div class="flex-between text-[0.72em] text-[var(--obs-muted)]">
            <span>{{ formatDurationMs(effectiveCurrentMs) }}</span>
            <span>{{ formatDurationMs(current.progress.durationMs) }}</span>
          </div>
        </div>
      </div>

      <!-- 3. 等待队列容器 -->
      <ObsScrollViewport
        v-if="visibleItems.length > 0"
        :item-count="visibleItems.length"
        :scroll-mode="variant === 'compact-bar' ? 'none' : appearance.layout.scrollMode"
        :speed-multiplier="appearance.layout.scrollSpeed"
      >
        <div
          class="flex flex-col"
          :class="[densityGapClass, isReverse ? 'flex-col-reverse' : '']"
        >
          <div
            v-for="(item, index) in visibleItems"
            :key="item.id"
            class="w-full transition-colors"
            :class="[
              itemPaddingClass,
              isMinimal ? 'last:!border-b-0' : '',
            ]"
            :style="itemCardStyle"
          >
            <div
              class="flex items-start gap-2 min-w-0"
              :class="alignRowClass"
            >
              <!-- 序号 -->
              <span
                v-if="content.indexStyle !== 'none'"
                class="shrink-0 font-bold leading-none select-none mt-0.5"
                :class="[
                  content.indexStyle === 'badge' && !isBare
                    ? 'min-w-5 h-5 px-1 rounded flex-center text-[0.74em] ' +
                      (index === 0
                        ? isLight
                          ? 'bg-[var(--obs-accent)] text-white'
                          : 'bg-[var(--obs-accent)] text-slate-950'
                        : index < 3
                          ? isLight
                            ? 'bg-slate-900/12 text-[var(--obs-fg)]'
                            : 'bg-white/15 text-[var(--obs-fg)]'
                          : isLight
                            ? 'bg-slate-900/6 text-[var(--obs-muted)]'
                            : 'bg-white/8 text-[var(--obs-muted)]')
                    : 'text-[0.84em] min-w-5 ' + (index === 0 ? 'text-[var(--obs-accent)]' : 'text-[var(--obs-muted)]'),
                ]"
              >
                {{
                  content.indexStyle === 'hash' || (content.indexStyle === 'badge' && isBare)
                    ? `#${index + 1}`
                    : content.indexStyle === 'number'
                      ? `${index + 1}.`
                      : index + 1
                }}
              </span>

              <!-- 文本与徽章 -->
              <div class="flex-1 min-w-0">
                <div
                  class="flex items-baseline gap-2 min-w-0"
                  :class="alignRowClass"
                >
                  <span class="font-semibold truncate flex-1 min-w-0">{{ item.primary }}</span>

                  <span
                    v-if="content.showTimestamp && item.timestampText"
                    class="text-[0.74em] text-[var(--obs-muted)] shrink-0"
                  >
                    {{ item.timestampText }}
                  </span>

                  <div
                    v-if="content.showBadges && content.badgePosition === 'inline' && (item.badges?.length ?? 0) > 0"
                    class="flex items-center gap-1.5 shrink-0 max-w-[62%] overflow-hidden"
                  >
                    <span
                      v-for="(badge, bIdx) in item.badges"
                      :key="`${item.id}-ib-${bIdx}`"
                      class="text-[0.74em] leading-tight truncate max-w-28"
                      :class="[
                        appearance.surface.badgeStyle === 'plain-text' ? '' : 'px-1.5 py-0.5 rounded',
                        badgeToneClass(badge.tone),
                      ]"
                    >
                      {{ appearance.surface.badgeStyle === 'plain-text' ? formatPlainBadge(badge) : badge.text }}
                    </span>
                  </div>
                </div>

                <!-- 副文本（原唱 / 备注）—— 全样式统一渲染 -->
                <div
                  v-if="content.showSecondary && item.secondary"
                  class="text-[0.8em] text-[var(--obs-muted)] truncate mt-0.5"
                >
                  {{ item.secondary }}
                </div>

                <!-- 次行徽章 -->
                <div
                  v-if="content.showBadges && content.badgePosition === 'below' && (item.badges?.length ?? 0) > 0"
                  class="flex flex-wrap gap-1 mt-1"
                  :class="alignJustifyClass"
                >
                  <span
                    v-for="(badge, bIdx) in item.badges"
                    :key="`${item.id}-bb-${bIdx}`"
                    class="text-[0.73em] leading-tight"
                    :class="[
                      appearance.surface.badgeStyle === 'plain-text' ? '' : 'px-1.5 py-0.5 rounded',
                      badgeToneClass(badge.tone),
                    ]"
                  >
                    {{ appearance.surface.badgeStyle === 'plain-text' ? formatPlainBadge(badge) : badge.text }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div
            v-if="truncatedExtraCount > 0"
            class="text-[0.76em] text-[var(--obs-muted)] pt-0.5"
            :class="alignJustifyClass"
          >
            还有 {{ truncatedExtraCount }} 项未展开
          </div>
        </div>
      </ObsScrollViewport>

      <div
        v-else-if="content.showEmptyState"
        class="flex-1 min-h-0 w-full flex-center text-[0.88em] text-[var(--obs-muted)]"
      >
        {{ emptyText }}
      </div>
      <div
        v-else
        class="flex-1 min-h-0"
      />

      <!-- 3.5 内联状态反馈条 -->
      <Transition
        enter-active-class="transition-opacity duration-200"
        leave-active-class="transition-opacity duration-200"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
      >
        <div
          v-if="feedback"
          :key="feedback.id"
          class="w-full shrink-0 text-[0.82em] leading-snug"
          :class="feedbackBoxClass"
          :style="!isBare && !isMinimal ? { borderRadius: 'var(--obs-item-radius)' } : undefined"
        >
          <div
            class="flex items-start gap-1.5 min-w-0"
            :class="alignRowClass"
          >
            <AlertCircle
              v-if="feedback.tone === 'danger'"
              class="size-[1em] shrink-0 mt-[0.15em]"
              :class="feedbackIconClass"
            />
            <CheckCircle2
              v-else
              class="size-[1em] shrink-0 mt-[0.15em]"
              :class="feedbackIconClass"
            />
            <div class="flex-1 min-w-0 break-words">
              <span
                v-if="feedback.userName"
                class="font-bold mr-1"
              >
                {{ feedback.userName }}
              </span>
              <span>{{ feedback.text }}</span>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 4. 底部规则栏 -->
      <div
        v-if="content.showFooterRules && footerTags.length > 0 && variant !== 'compact-bar'"
        class="w-full shrink-0 pt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[0.76em]"
        :class="[
          alignJustifyClass,
          !isBare ? 'border-t border-current/10' : '',
        ]"
      >
        <template v-if="content.footerRuleStyle === 'inline' || appearance.surface.badgeStyle === 'plain-text'">
          <span
            v-for="(tag, idx) in footerTags"
            :key="tag.type"
            class="inline-flex items-baseline gap-1 text-[var(--obs-muted)]"
          >
            <span v-if="idx > 0" class="opacity-40 mr-1">·</span>
            <span>{{ tag.label }}:</span>
            <span class="font-semibold text-[var(--obs-fg)]">{{ tag.value }}</span>
          </span>
        </template>
        <template v-else>
          <span
            v-for="tag in footerTags"
            :key="tag.type"
            class="inline-flex items-baseline gap-1 px-1.5 py-0.5 rounded"
            :class="isLight ? 'bg-slate-900/6' : 'bg-white/[0.06]'"
          >
            <span class="text-[var(--obs-muted)]">{{ tag.label }}</span>
            <span class="font-semibold text-[var(--obs-fg)]">{{ tag.value }}</span>
          </span>
        </template>
      </div>
    </div>
  </ObsSurfaceShell>
</template>
