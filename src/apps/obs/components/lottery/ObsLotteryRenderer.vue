<script setup lang="ts">
import { computed } from 'vue'
import { Vue3Marquee } from 'vue3-marquee'

import type { LiveLotteryUserInfo } from '@/api/generated/model'
import { LiveLotteryTypes } from '@/api/generated/model'
import ObsScrollViewport from '@/apps/obs/components/shared/ObsScrollViewport.vue'
import ObsSurfaceShell from '@/apps/obs/components/shared/ObsSurfaceShell.vue'
import type { ObsLotteryContentConfig, ObsWidgetAppearance } from '@/apps/obs/core/obsWidgetConfig'
import { DEFAULT_LOTTERY_AVATAR, formatLotteryAvatar } from '@/apps/open-live/components/lottery/lotteryUtils'

const props = withDefaults(
  defineProps<{
    appearance: ObsWidgetAppearance
    content: ObsLotteryContentConfig
    users: LiveLotteryUserInfo[]
    resultUsers: LiveLotteryUserInfo[]
    lotteryType: LiveLotteryTypes
    hidden?: boolean
  }>(),
  {
    hidden: false,
  },
)

const isDrawing = computed(() => props.lotteryType === LiveLotteryTypes.Drawing)
const isResult = computed(() => props.lotteryType === LiveLotteryTypes.Result)
const isBare = computed(() => props.appearance.surface.mode === 'bare')
const isLight = computed(() => props.appearance.surface.mode !== 'bare' && props.appearance.presetId === 'glass-light')
const mode = computed(() => {
  const v = props.appearance.layout.variant
  return v === 'banner' || v === 'compact' || v === 'grid' ? v : 'card'
})

const headerTitle = computed(() => {
  const custom = props.content.customTitle.trim()
  if (custom) return isResult.value ? `${custom} · 中奖` : custom
  return isResult.value ? '中奖结果' : '直播抽奖'
})

const countBadgeText = computed(() => {
  if (isResult.value) return `中奖 ${props.resultUsers.length} 人`
  if (isDrawing.value) return '正在抽取...'
  return `${props.users.length} 人参与`
})

const visibleUsers = computed(() => {
  const max = props.appearance.layout.maxItems
  return max > 0 ? props.users.slice(0, max) : props.users
})

const visibleResults = computed(() => {
  const max = props.appearance.layout.maxItems
  return max > 0 ? props.resultUsers.slice(0, max) : props.resultUsers
})

function handleImageError(e: Event) {
  const img = e.target as HTMLImageElement
  if (img.src !== DEFAULT_LOTTERY_AVATAR) {
    img.src = DEFAULT_LOTTERY_AVATAR
  }
}

function userKey(user: LiveLotteryUserInfo, idx: number): string {
  return user.openId || (user.uId ? String(user.uId) : `u-${idx}`)
}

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
</script>

<template>
  <ObsSurfaceShell
    :appearance="appearance"
    :hidden="hidden"
  >
    <!-- 1. 横向长条模式 (banner) -->
    <div
      v-if="mode === 'banner'"
      class="w-full h-full flex items-center gap-3 overflow-hidden"
    >
      <div
        v-if="content.showHeader"
        class="flex items-center gap-2 shrink-0"
      >
        <span
          class="size-2 rounded-full shrink-0"
          :class="
            isDrawing
              ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24] animate-ping'
              : isResult
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-[var(--obs-accent)] animate-pulse'
          "
        />
        <span class="font-bold text-[0.95em] whitespace-nowrap">{{ headerTitle }}</span>
        <span
          v-if="content.showCount"
          class="text-[0.78em] shrink-0"
          :class="
            appearance.surface.badgeStyle === 'plain-text'
              ? 'text-[var(--obs-accent)] font-bold'
              : isLight
                ? 'px-1.5 py-0.5 rounded bg-slate-900/8 text-[var(--obs-muted)] font-semibold'
                : 'px-1.5 py-0.5 rounded bg-white/10 text-[var(--obs-muted)] font-semibold'
          "
        >
          {{ appearance.surface.badgeStyle === 'plain-text' ? `[${countBadgeText}]` : countBadgeText }}
        </span>
      </div>

      <div
        v-if="!isBare"
        class="w-px h-4 bg-current/15 shrink-0"
      />

      <div class="flex-1 min-w-0 overflow-hidden flex items-center">
        <template v-if="isResult">
          <span
            v-if="visibleResults.length === 0"
            class="text-[0.85em] text-[var(--obs-muted)]"
          >
            未产生中奖用户
          </span>
          <Vue3Marquee
            v-else
            :duration="Math.max(8, visibleResults.length * 3)"
            :pause="visibleResults.length <= 4"
          >
            <div
              v-for="(user, index) in visibleResults"
              :key="userKey(user, index)"
              class="inline-flex items-center gap-1.5 mr-4"
            >
              <span class="text-[0.8em] font-bold text-[var(--obs-accent)]">
                #{{ String(index + 1).padStart(2, '0') }}
              </span>
              <img
                v-if="content.showAvatar"
                class="size-5 rounded-full object-cover shrink-0"
                :src="formatLotteryAvatar(user.avatar, 48)"
                referrerpolicy="no-referrer"
                @error="handleImageError"
              />
              <span class="font-semibold text-[0.9em]">{{ user.name }}</span>
              <span
                v-if="content.showFansMedal && user.fans_medal_name && user.fans_medal_level > 0"
                class="text-[0.74em] text-[var(--obs-muted)]"
              >
                [{{ user.fans_medal_name }} {{ user.fans_medal_level }}]
              </span>
            </div>
          </Vue3Marquee>
        </template>

        <template v-else>
          <span
            v-if="content.hideParticipantsWhenWaiting && !isDrawing"
            class="text-[0.85em] text-[var(--obs-muted)] truncate"
          >
            {{ content.triggerHint.trim() || '发送弹幕参与抽奖' }}
          </span>
          <span
            v-else-if="visibleUsers.length === 0 && content.showEmptyState"
            class="text-[0.85em] text-[var(--obs-muted)] truncate"
          >
            {{ content.triggerHint.trim() || '等待观众发送弹幕参与...' }}
          </span>
          <div
            v-else-if="!isDrawing && visibleUsers.length <= 4"
            class="flex items-center gap-3 overflow-hidden"
          >
            <div
              v-for="(user, idx) in visibleUsers"
              :key="userKey(user, idx)"
              class="inline-flex items-center gap-1.5 shrink-0"
            >
              <img
                v-if="content.showAvatar"
                class="size-5 rounded-full object-cover shrink-0"
                :src="formatLotteryAvatar(user.avatar, 48)"
                referrerpolicy="no-referrer"
                @error="handleImageError"
              />
              <span class="text-[0.88em] font-medium truncate max-w-24">{{ user.name }}</span>
            </div>
          </div>
          <Vue3Marquee
            v-else-if="visibleUsers.length > 0"
            :duration="isDrawing ? 6 : 20"
          >
            <div
              v-for="(user, idx) in visibleUsers"
              :key="userKey(user, idx)"
              class="inline-flex items-center gap-1.5 mr-4"
            >
              <img
                v-if="content.showAvatar"
                class="size-5 rounded-full object-cover shrink-0"
                :src="formatLotteryAvatar(user.avatar, 48)"
                referrerpolicy="no-referrer"
                @error="handleImageError"
              />
              <span class="text-[0.88em] font-medium">{{ user.name }}</span>
            </div>
          </Vue3Marquee>
        </template>
      </div>
    </div>

    <!-- 2. 紧凑悬浮挂件模式 (compact) -->
    <div
      v-else-if="mode === 'compact'"
      class="w-full h-full flex flex-col justify-center gap-1.5 overflow-hidden"
    >
      <div
        v-if="content.showHeader"
        class="w-full flex-between gap-2 text-[0.86em]"
      >
        <div class="flex items-center gap-1.5 min-w-0">
          <span
            class="size-2 rounded-full shrink-0"
            :class="
              isDrawing
                ? 'bg-amber-400 animate-ping'
                : isResult
                  ? 'bg-emerald-400'
                  : 'bg-[var(--obs-accent)] animate-pulse'
            "
          />
          <span class="font-bold truncate">{{ headerTitle }}</span>
        </div>
        <span
          v-if="content.showCount"
          class="text-[0.8em] text-[var(--obs-accent)] font-bold shrink-0"
        >
          {{ isResult ? `${resultUsers.length} 人` : isDrawing ? '抽取中' : `${users.length} 人` }}
        </span>
      </div>

      <div class="w-full flex items-center gap-2 min-w-0">
        <template v-if="isResult">
          <template v-if="visibleResults.length > 0">
            <img
              v-if="content.showAvatar"
              class="size-6 rounded-full object-cover shrink-0"
              :src="formatLotteryAvatar(visibleResults[0].avatar, 48)"
              referrerpolicy="no-referrer"
              @error="handleImageError"
            />
            <span class="font-bold truncate flex-1">{{ visibleResults[0].name }}</span>
            <span
              v-if="resultUsers.length > 1"
              class="text-[0.78em] text-[var(--obs-accent)] font-bold shrink-0"
            >
              +{{ resultUsers.length - 1 }}
            </span>
          </template>
          <span
            v-else
            class="text-[0.82em] text-[var(--obs-muted)]"
          >
            无中奖用户
          </span>
        </template>
        <template v-else>
          <span
            v-if="content.hideParticipantsWhenWaiting"
            class="text-[0.82em] text-[var(--obs-muted)] truncate"
          >
            {{ content.triggerHint.trim() || '发送弹幕参与抽奖' }}
          </span>
          <template v-else-if="visibleUsers.length > 0">
            <img
              v-if="content.showAvatar"
              class="size-6 rounded-full object-cover shrink-0"
              :src="formatLotteryAvatar(visibleUsers[visibleUsers.length - 1].avatar, 48)"
              referrerpolicy="no-referrer"
              @error="handleImageError"
            />
            <span class="text-[0.88em] font-semibold truncate">
              {{ visibleUsers[visibleUsers.length - 1].name }}
            </span>
          </template>
          <span
            v-else-if="content.showEmptyState"
            class="text-[0.82em] text-[var(--obs-muted)] truncate"
          >
            {{ content.triggerHint.trim() || '等待参与...' }}
          </span>
        </template>
      </div>
    </div>

    <!-- 3. 标准卡片 & 多列网格模式 (card | grid) -->
    <div
      v-else
      class="w-full h-full flex flex-col min-h-0 gap-2"
    >
      <!-- 顶栏 -->
      <div
        v-if="content.showHeader"
        class="w-full flex-between gap-2 shrink-0"
        :class="!isBare && appearance.surface.mode !== 'minimal' ? 'pb-1.5 border-b border-current/10' : 'pb-0.5'"
      >
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="size-2 rounded-full shrink-0"
            :class="
              isDrawing
                ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24] animate-ping'
                : isResult
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-[var(--obs-accent)] animate-pulse'
            "
          />
          <span class="font-bold text-[1.05em] truncate">{{ headerTitle }}</span>
        </div>

        <span
          v-if="content.showCount"
          class="text-[0.78em] font-bold shrink-0"
          :class="
            appearance.surface.badgeStyle === 'plain-text'
              ? 'text-[var(--obs-accent)]'
              : isLight
                ? 'px-2 py-0.5 rounded-full bg-slate-900/8 text-[var(--obs-fg)]'
                : 'px-2 py-0.5 rounded-full bg-white/10 text-[var(--obs-fg)]'
          "
        >
          {{ appearance.surface.badgeStyle === 'plain-text' ? `[${countBadgeText}]` : countBadgeText }}
        </span>
      </div>

      <!-- 口令提示栏 -->
      <div
        v-if="!isResult && content.triggerHint.trim()"
        class="w-full shrink-0 text-[0.8em] text-[var(--obs-accent)] font-semibold truncate"
        :class="
          isBare
            ? ''
            : 'px-2.5 py-1 rounded-[calc(var(--obs-radius)*0.55)] bg-[var(--obs-accent)]/12 border border-[var(--obs-accent)]/25'
        "
      >
        {{ content.triggerHint.trim() }}
      </div>

      <!-- 主内容区 -->
      <div class="flex-1 min-h-0 w-full flex flex-col">
        <!-- 开奖结果 -->
        <template v-if="isResult">
          <div
            v-if="visibleResults.length === 0"
            class="flex-1 flex-center text-[0.88em] text-[var(--obs-muted)]"
          >
            未产生中奖用户
          </div>

          <!-- 单人中奖特写 -->
          <div
            v-else-if="visibleResults.length === 1"
            class="flex-1 flex-col-center gap-2 py-2"
          >
            <img
              v-if="content.showAvatar"
              class="size-16 rounded-full object-cover ring-2 ring-[var(--obs-accent)]"
              :src="formatLotteryAvatar(visibleResults[0].avatar, 96)"
              referrerpolicy="no-referrer"
              @error="handleImageError"
            />
            <span class="text-[0.74em] font-extrabold uppercase tracking-wider text-[var(--obs-accent)]">
              WINNER
            </span>
            <div class="text-[1.22em] font-extrabold truncate max-w-full">
              {{ visibleResults[0].name }}
            </div>
            <span
              v-if="content.showFansMedal && visibleResults[0].fans_medal_name && visibleResults[0].fans_medal_level > 0"
              class="text-[0.78em] text-[var(--obs-muted)]"
            >
              [{{ visibleResults[0].fans_medal_name }} {{ visibleResults[0].fans_medal_level }}]
            </span>
          </div>

          <!-- 多人中奖滚动列表/网格 -->
          <ObsScrollViewport
            v-else
            :item-count="visibleResults.length"
            :scroll-mode="appearance.layout.scrollMode"
            :speed-multiplier="appearance.layout.scrollSpeed"
          >
            <div
              :class="mode === 'grid' ? 'grid grid-cols-2 gap-1.5' : 'flex flex-col gap-1.5'"
            >
              <div
                v-for="(user, index) in visibleResults"
                :key="userKey(user, index)"
                class="flex items-center gap-2 min-w-0"
                :class="[
                  alignJustifyClass,
                  isBare && appearance.itemCard.borderWidth <= 0 ? 'py-0.5' : 'px-2.5 py-1.5',
                ]"
                :style="
                  !isBare || appearance.itemCard.borderWidth > 0
                    ? {
                        backgroundColor: 'var(--obs-item-bg)',
                        borderStyle: 'solid',
                        borderWidth: 'var(--obs-item-border-width)',
                        borderColor: 'var(--obs-item-border-color)',
                        borderRadius: 'var(--obs-item-radius)',
                      }
                    : undefined
                "
              >
                <span class="text-[0.82em] font-extrabold text-[var(--obs-accent)] shrink-0">
                  {{ isBare ? `#${String(index + 1).padStart(2, '0')}` : String(index + 1).padStart(2, '0') }}
                </span>
                <img
                  v-if="content.showAvatar"
                  class="size-6 rounded-full object-cover shrink-0"
                  :src="formatLotteryAvatar(user.avatar, 48)"
                  referrerpolicy="no-referrer"
                  @error="handleImageError"
                />
                <span class="font-semibold truncate flex-1 min-w-0">{{ user.name }}</span>
                <span
                  v-if="content.showFansMedal && user.fans_medal_name && user.fans_medal_level > 0"
                  class="text-[0.74em] text-[var(--obs-muted)] shrink-0"
                >
                  {{ isBare ? `[${user.fans_medal_name} ${user.fans_medal_level}]` : `${user.fans_medal_name} ${user.fans_medal_level}` }}
                </span>
              </div>
            </div>
          </ObsScrollViewport>
        </template>

        <!-- 等待与抽取阶段 -->
        <template v-else>
          <div
            v-if="content.hideParticipantsWhenWaiting && !isDrawing"
            class="flex-1 flex-col-center gap-1 text-center"
          >
            <div class="text-[1.4em] font-extrabold text-[var(--obs-accent)]">
              {{ users.length }} 人
            </div>
            <div class="text-[0.82em] text-[var(--obs-muted)]">已加入本轮抽奖</div>
          </div>

          <div
            v-else-if="visibleUsers.length === 0"
            class="flex-1 flex-center text-[0.86em] text-[var(--obs-muted)]"
          >
            {{ content.showEmptyState ? '等待观众发送弹幕参与...' : '' }}
          </div>

          <ObsScrollViewport
            v-else
            :item-count="visibleUsers.length"
            :scroll-mode="isDrawing ? 'marquee' : appearance.layout.scrollMode"
            :speed-multiplier="isDrawing ? Math.max(2, appearance.layout.scrollSpeed) : appearance.layout.scrollSpeed"
          >
            <div :class="mode === 'grid' ? 'grid grid-cols-3 gap-1.5' : 'flex flex-col gap-1'">
              <div
                v-for="(user, idx) in visibleUsers"
                :key="userKey(user, idx)"
                class="flex items-center gap-2 min-w-0"
                :class="[
                  isDrawing ? 'animate-pulse' : '',
                  isBare && appearance.itemCard.borderWidth <= 0 ? 'py-0.5' : 'px-2 py-1',
                ]"
                :style="
                  !isBare || appearance.itemCard.borderWidth > 0
                    ? {
                        backgroundColor: 'var(--obs-item-bg)',
                        borderStyle: 'solid',
                        borderWidth: 'var(--obs-item-border-width)',
                        borderColor: 'var(--obs-item-border-color)',
                        borderRadius: 'var(--obs-item-radius)',
                      }
                    : undefined
                "
              >
                <img
                  v-if="content.showAvatar"
                  class="size-5.5 rounded-full object-cover shrink-0"
                  :src="formatLotteryAvatar(user.avatar, 48)"
                  referrerpolicy="no-referrer"
                  @error="handleImageError"
                />
                <span class="text-[0.9em] font-medium truncate flex-1 min-w-0">{{ user.name }}</span>
                <span
                  v-if="content.showFansMedal && user.fans_medal_name && user.fans_medal_level > 0 && mode !== 'grid'"
                  class="text-[0.72em] text-[var(--obs-muted)] shrink-0"
                >
                  {{ isBare ? `[${user.fans_medal_name} ${user.fans_medal_level}]` : `${user.fans_medal_name} ${user.fans_medal_level}` }}
                </span>
              </div>
            </div>
          </ObsScrollViewport>
        </template>
      </div>
    </div>
  </ObsSurfaceShell>
</template>
