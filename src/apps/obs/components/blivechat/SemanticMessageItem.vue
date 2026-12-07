<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { FILE_BASE_URL } from '@/shared/config'
import type { DanmujiStyle } from '@/shared/danmujiStyle'

import * as constants from './constants'
import * as models from './models'
import * as utils from './utils'

const props = defineProps<{
  message: any
  appearance: DanmujiStyle
  showGiftName: boolean
  contentParts: any[]
  displayContent: string
  displayAuthorName: string
  giftContent: string
  giftNameAndNum: string
}>()

const MESSAGE_TYPE_TEXT = constants.MESSAGE_TYPE_TEXT
const MESSAGE_TYPE_GIFT = constants.MESSAGE_TYPE_GIFT
const MESSAGE_TYPE_MEMBER = constants.MESSAGE_TYPE_MEMBER
const MESSAGE_TYPE_SUPER_CHAT = constants.MESSAGE_TYPE_SUPER_CHAT
const CONTENT_TYPE_TEXT = constants.CONTENT_TYPE_TEXT
const CONTENT_TYPE_IMAGE = constants.CONTENT_TYPE_IMAGE

const isBare = computed(() => props.appearance.preset === 'bare-stroke' || props.appearance.preset === 'bare-soft')
const isLight = computed(() => props.appearance.preset === 'glass-light')

const avatarSrc = ref(props.message.avatarUrl || models.DEFAULT_AVATAR_URL)
watch(
  () => props.message.avatarUrl,
  (url) => {
    avatarSrc.value = url || models.DEFAULT_AVATAR_URL
  },
)

function onAvatarError() {
  if (avatarSrc.value !== models.DEFAULT_AVATAR_URL) {
    avatarSrc.value = models.DEFAULT_AVATAR_URL
  }
}

const timeText = computed(() => (props.message.time ? utils.getTimeTextHourMin(props.message.time) : ''))
const guardText = computed(() => constants.getShowGuardLevelText(props.message.privilegeType))
const medalVisible = computed(
  () => props.appearance.showMedal !== false && Boolean(props.message.medalName) && Number(props.message.medalLevel) > 0,
)

const authorColor = computed(() => {
  if (props.message.isSystem) return '#f59e0b'
  if (props.message.authorType === constants.AUTHOR_TYPE_OWNER) return '#38bdf8'
  if (props.message.privilegeType === 1) return '#fb7185'
  if (props.message.privilegeType === 2) return '#c084fc'
  if (props.message.privilegeType === 3) return '#60a5fa'
  return isLight.value ? '#334155' : '#cbd5e1'
})

const scAccent = computed(() => {
  const price = Number(props.message.price || 0)
  if (price >= 1000) return '#ef4444'
  if (price >= 500) return '#f97316'
  if (price >= 100) return '#eab308'
  if (price >= 50) return '#22c55e'
  return '#38bdf8'
})
</script>

<template>
  <!-- 1. 普通弹幕 -->
  <div
    v-if="message.type === MESSAGE_TYPE_TEXT"
    class="vd-item vd-item-text flex items-start gap-2.5 leading-snug break-words"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="shrink-0 rounded-full object-cover mt-0.5"
      style="width: 1.45em; height: 1.45em"
      @error="onAvatarError"
    />

    <div class="min-w-0 flex-1">
      <div class="inline">
        <span
          v-if="appearance.showTimestamp && timeText"
          class="opacity-60 text-[0.76em] mr-1.5 tabular-nums"
        >
          {{ timeText }}
        </span>

        <span
          v-if="appearance.showGuardIcon && message.privilegeType > 0"
          class="inline-flex items-center mr-1 align-text-bottom"
        >
          <img
            v-if="!isBare"
            :src="`${FILE_BASE_URL}/blivechat/icons/guard-level-${message.privilegeType}.png`"
            :alt="guardText"
            class="inline-block"
            style="width: 1em; height: 1em"
          />
          <span
            v-else
            class="text-[0.78em] font-semibold"
            :style="{ color: authorColor }"
          >
            [{{ guardText }}]
          </span>
        </span>

        <span
          v-if="medalVisible"
          class="inline-flex items-center mr-1.5 text-[0.74em] font-medium align-middle"
          :class="isBare ? 'opacity-85' : 'px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/25'"
          :style="isBare ? { color: '#7dd3fc' } : isLight ? { backgroundColor: 'rgba(2, 132, 199, 0.12)', color: '#0369a1', borderColor: 'rgba(2, 132, 199, 0.25)' } : undefined"
        >
          <template v-if="isBare">[{{ message.medalName }} {{ message.medalLevel }}]</template>
          <template v-else>{{ message.medalName }} · {{ message.medalLevel }}</template>
        </span>

        <span
          class="vd-author font-semibold mr-1.5"
          :style="{ color: authorColor }"
        >
          {{ message.authorName }}:
        </span>

        <span class="vd-message">
          <template
            v-for="(part, idx) in contentParts"
            :key="idx"
          >
            <span v-if="part.type === CONTENT_TYPE_TEXT">{{ part.text }}</span>
            <img
              v-else-if="part.type === CONTENT_TYPE_IMAGE"
              :src="part.url"
              :alt="part.text"
              referrerpolicy="no-referrer"
              class="inline-block align-middle mx-0.5 object-contain"
              :style="{ height: part.height >= 100 ? '2.8em' : '1.35em' }"
            />
          </template>
          <span
            v-if="message.repeated > 1"
            class="inline-block ml-1.5 text-[0.76em] font-bold tabular-nums opacity-90"
            :class="isBare ? '' : 'px-1.5 rounded-full bg-white/15'"
          >
            ×{{ message.repeated > 99 ? '99+' : message.repeated }}
          </span>
        </span>
      </div>
    </div>
  </div>

  <!-- 2. 礼物事件 -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_GIFT"
    class="vd-item vd-item-gift flex items-center gap-2.5 leading-snug"
    :style="!isBare ? { borderLeft: `3px solid ${scAccent}` } : undefined"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="shrink-0 rounded-full object-cover"
      style="width: 1.55em; height: 1.55em"
      @error="onAvatarError"
    />
    <div class="min-w-0 flex-1 flex items-baseline justify-between gap-2 flex-wrap">
      <div class="min-w-0">
        <span
          class="text-[0.78em] font-semibold mr-1.5"
          :style="{ color: '#fbbf24' }"
        >
          [礼物]
        </span>
        <span class="font-semibold mr-1.5">{{ displayAuthorName }}</span>
        <span class="opacity-95">{{ message.price <= 0 ? giftNameAndNum : giftContent }}</span>
      </div>
      <span
        v-if="message.price > 0"
        class="font-bold tabular-nums shrink-0"
        style="color: #fbbf24"
      >
        ¥{{ utils.formatCurrency(message.price) }}
      </span>
    </div>
  </div>

  <!-- 3. 大航海 / 上舰 -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_MEMBER"
    class="vd-item vd-item-guard flex items-center gap-2.5 leading-snug"
    :style="!isBare ? { borderLeft: '3px solid #38bdf8' } : undefined"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="shrink-0 rounded-full object-cover"
      style="width: 1.65em; height: 1.65em"
      @error="onAvatarError"
    />
    <div class="min-w-0 flex-1">
      <span
        class="text-[0.82em] font-semibold mr-1.5"
        style="color: #38bdf8"
      >
        [{{ guardText || '大航海' }}]
      </span>
      <span class="font-semibold mr-1.5">{{ displayAuthorName }}</span>
      <span class="opacity-90">{{ message.title }}</span>
    </div>
  </div>

  <!-- 4. 醒目留言 (SuperChat) -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_SUPER_CHAT"
    class="vd-item vd-item-sc flex flex-col gap-1 leading-snug"
    :style="
      !isBare
        ? {
            background: isLight ? `${scAccent}22` : `${scAccent}38`,
            borderLeft: `4px solid ${scAccent}`,
          }
        : undefined
    "
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <img
          v-if="appearance.showAvatar && message.avatarUrl"
          :src="avatarSrc"
          alt=""
          referrerpolicy="no-referrer"
          class="shrink-0 rounded-full object-cover"
          style="width: 1.55em; height: 1.55em"
          @error="onAvatarError"
        />
        <span
          class="text-[0.8em] font-bold shrink-0"
          :style="{ color: scAccent }"
        >
          SC
        </span>
        <span class="font-semibold truncate">{{ displayAuthorName }}</span>
      </div>
      <span
        class="font-bold tabular-nums shrink-0"
        :style="{ color: scAccent }"
      >
        CN¥{{ utils.formatCurrency(message.price) }}
      </span>
    </div>
    <div
      v-if="displayContent"
      class="break-words pl-0.5"
    >
      {{ displayContent }}
    </div>
  </div>
</template>
