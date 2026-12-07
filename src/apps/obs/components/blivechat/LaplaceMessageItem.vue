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
const guardLevel = computed(() => Number(props.message.privilegeType || 0))
const guardLabel = computed(() => constants.getShowGuardLevelText(guardLevel.value))
const medalVisible = computed(
  () => props.appearance.showMedal !== false && Boolean(props.message.medalName) && Number(props.message.medalLevel) > 0,
)

const usernameColorVar = computed(() => {
  if (props.message.authorType === constants.AUTHOR_TYPE_OWNER) return 'var(--event-username-text-3, #38bdf8)'
  if (guardLevel.value === 1) return 'var(--event-username-text-1, #fb7185)'
  if (guardLevel.value === 2) return 'var(--event-username-text-2, #c084fc)'
  if (guardLevel.value === 3) return 'var(--event-username-text-3, #60a5fa)'
  return 'var(--event-username-text-0, #cbd5e1)'
})
</script>

<template>
  <!-- 1. LAPLACE 普通弹幕 (.event.event--message[data-type="chat"]) -->
  <div
    v-if="message.type === MESSAGE_TYPE_TEXT"
    class="event event--message event-message can-motion flex items-start gap-2 leading-snug break-words"
    data-type="chat"
    :data-guard="guardLevel"
    :data-owner="message.authorType === 3 ? 'true' : undefined"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="event-avatar avatar shrink-0 rounded-full object-cover mt-0.5"
      style="width: 1.45em; height: 1.45em"
      @error="onAvatarError"
    />

    <div class="event-body min-w-0 flex-1">
      <div class="event-header inline">
        <span
          v-if="appearance.showTimestamp && timeText"
          class="event-timestamp opacity-60 text-[0.75em] mr-1.5 tabular-nums"
        >
          {{ timeText }}
        </span>

        <span
          v-if="appearance.showGuardIcon && guardLevel > 0"
          class="event-guard event-badge inline-flex items-center mr-1 align-text-bottom"
        >
          <img
            :src="`${FILE_BASE_URL}/blivechat/icons/guard-level-${guardLevel}.png`"
            :alt="guardLabel"
            style="width: 1em; height: 1em"
          />
        </span>

        <span
          v-if="medalVisible"
          class="event-medal fans-medal inline-flex items-center gap-0.5 mr-1.5 px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[0.72em] font-medium align-middle"
        >
          <span class="fans-medal-name">{{ message.medalName }}</span>
          <span class="fans-medal-level opacity-90">{{ message.medalLevel }}</span>
        </span>

        <span
          class="event-username username font-semibold mr-1.5"
          :style="{ color: usernameColorVar }"
        >
          {{ message.authorName }}
        </span>
      </div>

      <span class="event-content event-message message-content">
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
            class="event-emoji emoji inline-block align-middle mx-0.5 object-contain"
            :style="{ height: part.height >= 100 ? '2.8em' : '1.35em' }"
          />
        </template>
        <span
          v-if="message.repeated > 1"
          class="event-repeat inline-block ml-1.5 px-1.5 rounded-full bg-white/15 text-[0.75em] font-bold tabular-nums"
        >
          ×{{ message.repeated > 99 ? '99+' : message.repeated }}
        </span>
      </span>
    </div>
  </div>

  <!-- 2. LAPLACE 礼物事件 (.event.event--gift[data-type="gift"]) -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_GIFT"
    class="event event--gift flex items-center gap-2.5 leading-snug"
    data-type="gift"
    :data-price="message.price"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="event-avatar avatar shrink-0 rounded-full object-cover"
      style="width: 1.55em; height: 1.55em"
      @error="onAvatarError"
    />
    <div class="event-body min-w-0 flex-1 flex items-baseline justify-between gap-2 flex-wrap">
      <div class="min-w-0">
        <span class="event-username username font-semibold mr-1.5">{{ displayAuthorName }}</span>
        <span class="event-gift-name opacity-95">{{ message.price <= 0 ? giftNameAndNum : giftContent }}</span>
      </div>
      <span
        v-if="message.price > 0"
        class="event-gift-price font-bold tabular-nums text-amber-300 shrink-0"
      >
        ¥{{ utils.formatCurrency(message.price) }}
      </span>
    </div>
  </div>

  <!-- 3. LAPLACE 大航海 (.event.event--guard.event--toast[data-type="guard"]) -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_MEMBER"
    class="event event--guard event--toast guard-item toast-item flex items-center gap-2.5 leading-snug"
    data-type="guard"
    :data-guard="guardLevel || 3"
  >
    <img
      v-if="appearance.showAvatar && message.avatarUrl"
      :src="avatarSrc"
      alt=""
      referrerpolicy="no-referrer"
      class="event-avatar avatar shrink-0 rounded-full object-cover"
      style="width: 1.65em; height: 1.65em"
      @error="onAvatarError"
    />
    <div class="event-body min-w-0 flex-1">
      <span class="event-username username font-semibold mr-1.5">{{ displayAuthorName }}</span>
      <span class="event-guard-title opacity-95">{{ message.title }}</span>
    </div>
  </div>

  <!-- 4. LAPLACE 醒目留言 (.event.event--super-chat.super-chat[data-type="super-chat"]) -->
  <div
    v-else-if="message.type === MESSAGE_TYPE_SUPER_CHAT"
    class="event event--super-chat event--superchat super-chat sc-item super-chat-card flex flex-col gap-1 leading-snug"
    data-type="super-chat"
    :data-price="message.price"
  >
    <div class="super-chat-header flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <img
          v-if="appearance.showAvatar && message.avatarUrl"
          :src="avatarSrc"
          alt=""
          referrerpolicy="no-referrer"
          class="event-avatar avatar shrink-0 rounded-full object-cover"
          style="width: 1.55em; height: 1.55em"
          @error="onAvatarError"
        />
        <span class="event-username username font-semibold truncate">{{ displayAuthorName }}</span>
      </div>
      <span class="super-chat-price font-bold tabular-nums shrink-0">
        CN¥{{ utils.formatCurrency(message.price) }}
      </span>
    </div>
    <div
      v-if="displayContent"
      class="super-chat-body event-message message-content break-words"
    >
      {{ displayContent }}
    </div>
  </div>
</template>
