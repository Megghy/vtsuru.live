<script setup lang="ts">
import {
  ArrowUpRight,
  Calendar,
  CalendarClock,
  Clock,
  Film,
  History,
  MessageSquare,
  Music,
  Play,
  Radio,
  Sparkles,
  Tv,
  Users,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'
import { formatBiliLiveReserveTime } from '@/shared/utils/formatBiliLiveReserve'
import { isSafeHttpUrl } from '@/shared/utils/songMedia'

import type { IndexAutoSectionKey } from './indexAutoSections'
import type { IndexAutoFeedState } from './useIndexAutoFeed'

export type IndexTemplateVariant = 'default' | 'prism' | 'hud' | 'stage' | 'zine' | 'acid' | 'brutal'

const props = withDefaults(
  defineProps<{
    variant?: IndexTemplateVariant
    userInfo?: ResponseUserInfo
    autoFeed: IndexAutoFeedState
    hiddenSections?: ReadonlySet<IndexAutoSectionKey>
    manualVideoIds?: string[]
    sectionOffset?: number
  }>(),
  {
    variant: 'default',
    hiddenSections: () => new Set<IndexAutoSectionKey>(),
    manualVideoIds: () => [],
    sectionOffset: 0,
  },
)

const route = useRoute()
const router = useRouter()

const liveCoverFailed = ref(false)

const streamer = computed(() => props.userInfo?.streamerInfo)
const isStreaming = computed(() => streamer.value?.isStreaming === true)
const roomId = computed(() => streamer.value?.roomId || props.userInfo?.biliRoomId || 0)
const liveRoomUrl = computed(() => (roomId.value ? `https://live.bilibili.com/${roomId.value}` : ''))
const biliSpaceUrl = computed(() =>
  props.userInfo?.biliId ? `https://space.bilibili.com/${props.userInfo.biliId}` : '',
)
const liveCoverUrl = computed(() => {
  if (isStreaming.value) {
    return streamer.value?.frameUrl || streamer.value?.coverUrl || ''
  }
  return streamer.value?.coverUrl || streamer.value?.frameUrl || ''
})
const liveAreaLabel = computed(() =>
  [streamer.value?.parentArea, streamer.value?.area].filter(Boolean).join(' / '),
)
const liveReserve = computed(() => props.userInfo?.liveReserve)

watch(liveCoverUrl, () => {
  liveCoverFailed.value = false
})

const showLiveCard = computed(() => !props.hiddenSections.has('liveStatus') && props.autoFeed.hasLiveRoom.value)
const recentLives = computed(() =>
  props.hiddenSections.has('recentLives') ? [] : (props.autoFeed.channelProfile.value?.recentLives ?? []),
)
const showLiveSection = computed(() => showLiveCard.value || recentLives.value.length > 0)

const guardSummaryText = computed(() => {
  const channel = props.autoFeed.channelProfile.value
  if (!channel?.guardsCount) return ''
  const parts: string[] = []
  if (channel.governorCount) parts.push(`总督 ${channel.governorCount}`)
  if (channel.admiralCount) parts.push(`提督 ${channel.admiralCount}`)
  if (channel.captainCount) parts.push(`舰长 ${channel.captainCount}`)
  return parts.length ? parts.join(' · ') : `在舰 ${channel.guardsCount}`
})

const manualVideoSet = computed(
  () => new Set(props.manualVideoIds.map((id) => id.trim().toLowerCase()).filter(Boolean)),
)

const spaceVideos = computed(() =>
  props.hiddenSections.has('spaceVideos')
    ? []
    : props.autoFeed.spaceVideos.value.filter((item) => !manualVideoSet.value.has(item.bvid.toLowerCase())),
)

const spaceDynamics = computed(() =>
  props.hiddenSections.has('spaceDynamics') ? [] : props.autoFeed.spaceDynamics.value.slice(0, 4),
)

const scheduleItems = computed(() => props.autoFeed.scheduleItems.value.slice(0, 7))
const songPreview = computed(() => props.autoFeed.songPreview.value)
const songTotal = computed(() => props.autoFeed.songTotal.value)
const publicQAs = computed(() => props.autoFeed.publicQAs.value)
const activeVideoCollects = computed(() => props.autoFeed.activeVideoCollects.value)

const expandedFeatureKeys = computed(() => {
  const keys = new Set<string>()
  if (scheduleItems.value.length > 0) keys.add('schedule')
  if (songPreview.value.length > 0) keys.add('songList')
  if (publicQAs.value.length > 0) keys.add('questionBox')
  if (activeVideoCollects.value.length > 0) keys.add('videoCollect')
  return keys
})

const compactFeatureLinks = computed(() =>
  props.autoFeed.enabledFeatures.value.filter((feature) => !expandedFeatureKeys.value.has(feature.key)),
)

const showFeaturesSection = computed(
  () => !props.hiddenSections.has('features') && (expandedFeatureKeys.value.size > 0 || compactFeatureLinks.value.length > 0),
)

const sectionNumbers = computed(() => {
  let cursor = props.sectionOffset
  const next = () => String(++cursor).padStart(2, '0')
  return {
    live: showLiveSection.value ? next() : '',
    features: showFeaturesSection.value ? next() : '',
    videos: spaceVideos.value.length > 0 ? next() : '',
    dynamics: spaceDynamics.value.length > 0 ? next() : '',
  }
})

function formatCount(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(1).replace(/\.0$/, '')}万`
  return value.toLocaleString()
}

function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '<1m'
  const rounded = Math.round(minutes)
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hours <= 0) return `${mins}m`
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

function formatLiveTime(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return ''
  const date = new Date(timestampMs)
  const now = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  if (date.getFullYear() === now.getFullYear()) {
    return `${month}-${day} ${hour}:${minute}`
  }
  return `${date.getFullYear()}-${month}-${day}`
}

function formatRelativeSeconds(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return ''
  const ms = unixSeconds * 1000
  const diffMin = Math.floor((Date.now() - ms) / 60_000)
  if (diffMin >= 0 && diffMin < 60) return `${Math.max(1, diffMin)} 分钟前`
  if (diffMin >= 60 && diffMin < 1440) return `${Math.floor(diffMin / 60)} 小时前`
  if (diffMin >= 1440 && diffMin < 1440 * 7) return `${Math.floor(diffMin / 1440)} 天前`
  const date = new Date(ms)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year === new Date().getFullYear() ? `${month}-${day}` : `${year}-${month}-${day}`
}

function dynamicTypeLabel(type: string): string {
  if (type.includes('AV') || type.includes('VIDEO')) return '视频'
  if (type.includes('DRAW')) return '图文'
  if (type.includes('FORWARD')) return '转发'
  if (type.includes('LIVE')) return '直播'
  return '动态'
}

function navigateToFeature(routeName: string) {
  const targetId = String(route.params.id ?? props.userInfo?.pageAlias ?? props.userInfo?.name ?? props.userInfo?.id ?? '')
  if (!targetId) return
  void router.push({ name: routeName, params: { id: targetId } })
}

function safeHref(url?: string | null): string | undefined {
  return isSafeHttpUrl(url)
}
</script>

<template>
  <div
    class="ias-root"
    :data-variant="variant"
  >
    <!-- 1. 直播间状态 & 近期开播 -->
    <section
      v-if="showLiveSection"
      class="ias-section"
    >
      <div class="ias-heading">
        <div class="ias-heading__left">
          <span class="ias-heading__index tabular-nums">{{ sectionNumbers.live }}</span>
          <h2 class="ias-heading__title">直播间动态</h2>
        </div>
        <span class="ias-heading__meta">
          {{ isStreaming ? 'ON AIR' : 'CHANNEL STATUS' }}
        </span>
      </div>

      <div
        class="ias-live-grid"
        :class="{ 'ias-live-grid--single': !recentLives.length || !showLiveCard }"
      >
        <article
          v-if="showLiveCard"
          class="ias-card ias-live-card"
        >
          <a
            :href="safeHref(liveRoomUrl)"
            target="_blank"
            rel="noopener noreferrer"
            class="ias-live-card__media"
          >
            <img
              v-if="liveCoverUrl && !liveCoverFailed"
              :src="liveCoverUrl"
              :alt="streamer?.title || streamer?.name || '直播间封面'"
              referrerpolicy="no-referrer"
              loading="lazy"
              class="ias-live-card__img"
              @error="liveCoverFailed = true"
            />
            <div
              v-else
              class="ias-live-card__placeholder"
            >
              <Tv class="size-8" />
            </div>

            <span
              class="ias-badge ias-badge--overlay"
              :class="isStreaming ? 'ias-badge--live' : liveReserve ? 'ias-badge--reserve' : ''"
            >
              <span
                v-if="isStreaming"
                class="ias-live-dot"
              />
              <Radio
                v-if="isStreaming"
                class="size-3"
              />
              <Calendar
                v-else-if="liveReserve"
                class="size-3"
              />
              <span>{{ isStreaming ? '正在直播' : liveReserve ? '有直播预告' : '暂未开播' }}</span>
            </span>

            <span
              v-if="liveAreaLabel"
              class="ias-badge ias-badge--overlay ias-badge--area"
            >
              {{ liveAreaLabel }}
            </span>
          </a>

          <div class="ias-live-card__body">
            <div class="ias-live-card__top">
              <h3 class="ias-live-card__title">
                {{ streamer?.title || `${streamer?.name || userInfo?.name || '主播'} 的直播间` }}
              </h3>
              <a
                v-if="liveRoomUrl"
                :href="safeHref(liveRoomUrl)"
                target="_blank"
                rel="noopener noreferrer"
                class="ias-inline-action"
              >
                <span>{{ isStreaming ? '立即观看' : '进入直播间' }}</span>
                <ArrowUpRight class="size-3.5" />
              </a>
            </div>

            <div class="ias-live-card__meta">
              <span
                v-if="isStreaming && streamer?.lastStreamAt"
                class="ias-meta-chip"
              >
                <Clock class="size-3.5" />
                <span>{{ formatLiveTime(streamer.lastStreamAt) }} 开播</span>
              </span>
              <span
                v-else-if="streamer?.lastStreamAt"
                class="ias-meta-chip"
              >
                <History class="size-3.5" />
                <span>上次开播 {{ formatLiveTime(streamer.lastStreamAt) }}</span>
              </span>
              <span
                v-if="roomId"
                class="ias-meta-chip tabular-nums"
              >
                <Tv class="size-3.5" />
                <span>房间 {{ roomId }}</span>
              </span>
              <span
                v-if="guardSummaryText"
                class="ias-meta-chip tabular-nums"
              >
                <Users class="size-3.5" />
                <span>{{ guardSummaryText }}</span>
              </span>
            </div>

            <a
              v-if="!isStreaming && liveReserve"
              :href="safeHref(liveRoomUrl)"
              target="_blank"
              rel="noopener noreferrer"
              class="ias-reserve-strip"
            >
              <Calendar class="size-3.5 shrink-0" />
              <span class="ias-reserve-strip__time tabular-nums">
                {{ formatBiliLiveReserveTime(liveReserve.planStart) }}
              </span>
              <span class="ias-reserve-strip__title">{{ liveReserve.title }}</span>
              <span
                v-if="liveReserve.total > 0"
                class="ias-reserve-strip__count tabular-nums"
              >
                {{ formatCount(liveReserve.total) }} 人预约
              </span>
            </a>
          </div>
        </article>

        <article
          v-if="recentLives.length"
          class="ias-card ias-history-card"
        >
          <div class="ias-card__head">
            <div class="ias-card__title">
              <History class="size-4" />
              <span>近期开播记录</span>
            </div>
            <span class="ias-card__sub tabular-nums">近 {{ recentLives.length }} 场</span>
          </div>

          <ul class="ias-history-list">
            <li
              v-for="item in recentLives"
              :key="item.id"
              class="ias-history-row"
              :class="{ 'ias-history-row--live': item.isLive }"
            >
              <span class="ias-history-row__dot" />
              <div class="ias-history-row__main">
                <div class="ias-history-row__title">{{ item.title || '未命名直播' }}</div>
                <div class="ias-history-row__sub">
                  <span class="tabular-nums">{{ formatLiveTime(item.startAt) }}</span>
                  <span v-if="item.area || item.parentArea">
                    {{ [item.parentArea, item.area].filter(Boolean).join(' / ') }}
                  </span>
                </div>
              </div>
              <span
                class="ias-history-row__dur tabular-nums"
                :class="{ 'ias-history-row__dur--live': item.isLive }"
              >
                {{ item.isLive ? '直播中' : formatDurationMinutes(item.durationMinutes) }}
              </span>
            </li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 2. 站内已开启功能预览 -->
    <section
      v-if="showFeaturesSection"
      class="ias-section"
    >
      <div class="ias-heading">
        <div class="ias-heading__left">
          <span class="ias-heading__index tabular-nums">{{ sectionNumbers.features }}</span>
          <h2 class="ias-heading__title">频道互动</h2>
        </div>
        <span class="ias-heading__meta">
          MODULES / {{ String(autoFeed.enabledFeatures.value.length).padStart(2, '0') }}
        </span>
      </div>

      <div
        v-if="expandedFeatureKeys.size > 0"
        class="ias-feature-grid"
        :class="{ 'ias-feature-grid--single': expandedFeatureKeys.size === 1 }"
      >
        <!-- 本周直播日程 -->
        <article
          v-if="scheduleItems.length"
          class="ias-card ias-module-card"
        >
          <div class="ias-card__head">
            <div class="ias-card__title">
              <CalendarClock class="size-4" />
              <span>本周直播日程</span>
            </div>
            <button
              type="button"
              class="ias-inline-action"
              @click="navigateToFeature('user-schedule')"
            >
              <span>完整日程</span>
              <ArrowUpRight class="size-3.5" />
            </button>
          </div>
          <ul class="ias-schedule-list">
            <li
              v-for="item in scheduleItems"
              :key="item.key"
              class="ias-schedule-row"
              :class="{ 'ias-schedule-row--today': item.isToday }"
            >
              <span class="ias-schedule-row__day">
                {{ item.dayLabel }}
                <em v-if="item.isToday">今</em>
              </span>
              <span
                v-if="item.time"
                class="ias-schedule-row__time tabular-nums"
              >
                {{ item.time }}
              </span>
              <span class="ias-schedule-row__title">{{ item.title }}</span>
              <span
                v-if="item.tag"
                class="ias-chip"
              >
                {{ item.tag }}
              </span>
            </li>
          </ul>
        </article>

        <!-- 歌单预览 -->
        <article
          v-if="songPreview.length"
          class="ias-card ias-module-card"
        >
          <div class="ias-card__head">
            <div class="ias-card__title">
              <Music class="size-4" />
              <span>歌单预览</span>
              <span class="ias-card__sub tabular-nums">{{ songTotal }} 首</span>
            </div>
            <button
              type="button"
              class="ias-inline-action"
              @click="navigateToFeature('user-songList')"
            >
              <span>查看歌单</span>
              <ArrowUpRight class="size-3.5" />
            </button>
          </div>
          <div class="ias-song-list">
            <button
              v-for="song in songPreview"
              :key="song.key || song.id"
              type="button"
              class="ias-song-pill"
              @click="navigateToFeature('user-songList')"
            >
              <span class="ias-song-pill__name">{{ song.name }}</span>
              <span
                v-if="song.author?.length"
                class="ias-song-pill__author"
              >
                {{ song.author.join(' / ') }}
              </span>
            </button>
          </div>
        </article>

        <!-- 提问箱公开回复 -->
        <article
          v-if="publicQAs.length"
          class="ias-card ias-module-card"
        >
          <div class="ias-card__head">
            <div class="ias-card__title">
              <MessageSquare class="size-4" />
              <span>提问箱精选</span>
            </div>
            <button
              type="button"
              class="ias-inline-action"
              @click="navigateToFeature('user-questionBox')"
            >
              <span>去提问</span>
              <ArrowUpRight class="size-3.5" />
            </button>
          </div>
          <div class="ias-qa-list">
            <button
              v-for="qa in publicQAs"
              :key="qa.id"
              type="button"
              class="ias-qa-item"
              @click="navigateToFeature('user-questionBox')"
            >
              <div class="ias-qa-item__q">Q: {{ qa.question.message }}</div>
              <div
                v-if="qa.answer?.message"
                class="ias-qa-item__a"
              >
                {{ qa.answer.message }}
              </div>
            </button>
          </div>
        </article>

        <!-- 视频征集活动 -->
        <article
          v-if="activeVideoCollects.length"
          class="ias-card ias-module-card"
        >
          <div class="ias-card__head">
            <div class="ias-card__title">
              <Film class="size-4" />
              <span>视频征集</span>
            </div>
            <button
              type="button"
              class="ias-inline-action"
              @click="navigateToFeature('user-video-collect')"
            >
              <span>参与投稿</span>
              <ArrowUpRight class="size-3.5" />
            </button>
          </div>
          <div class="ias-collect-list">
            <button
              v-for="collect in activeVideoCollects"
              :key="collect.id"
              type="button"
              class="ias-collect-item"
              @click="navigateToFeature('user-video-collect')"
            >
              <span class="ias-collect-item__name">{{ collect.name }}</span>
              <span
                v-if="collect.endAt"
                class="ias-collect-item__time tabular-nums"
              >
                截止 {{ formatLiveTime(collect.endAt) }}
              </span>
            </button>
          </div>
        </article>
      </div>

      <!-- 其余已启用功能的紧凑直达入口 -->
      <div
        v-if="compactFeatureLinks.length"
        class="ias-feature-pills"
      >
        <button
          v-for="feature in compactFeatureLinks"
          :key="feature.key"
          type="button"
          class="ias-card ias-feature-pill"
          @click="navigateToFeature(feature.routeName)"
        >
          <component
            :is="feature.icon"
            class="size-4 shrink-0 ias-feature-pill__icon"
          />
          <span class="ias-feature-pill__label">{{ feature.label }}</span>
          <ArrowUpRight class="size-3.5 shrink-0 ias-feature-pill__arrow" />
        </button>
      </div>
    </section>

    <!-- 3. B 站最新投稿 -->
    <section
      v-if="spaceVideos.length"
      class="ias-section"
    >
      <div class="ias-heading">
        <div class="ias-heading__left">
          <span class="ias-heading__index tabular-nums">{{ sectionNumbers.videos }}</span>
          <h2 class="ias-heading__title">最新投稿</h2>
        </div>
        <a
          v-if="biliSpaceUrl"
          :href="safeHref(`${biliSpaceUrl}/video`)"
          target="_blank"
          rel="noopener noreferrer"
          class="ias-inline-action"
        >
          <span>全部投稿</span>
          <ArrowUpRight class="size-3.5" />
        </a>
      </div>

      <div class="ias-video-grid">
        <a
          v-for="video in spaceVideos"
          :key="video.bvid"
          :href="`https://www.bilibili.com/video/${video.bvid}`"
          target="_blank"
          rel="noopener noreferrer"
          class="ias-card ias-video-card"
        >
          <div class="ias-video-card__media">
            <img
              v-if="video.pic"
              :src="video.pic"
              :alt="video.title"
              referrerpolicy="no-referrer"
              loading="lazy"
              class="ias-video-card__img"
            />
            <span
              v-if="video.duration"
              class="ias-badge ias-badge--overlay ias-video-card__dur tabular-nums"
            >
              {{ video.duration }}
            </span>
          </div>
          <div class="ias-video-card__body">
            <h3 class="ias-video-card__title">{{ video.title }}</h3>
            <div class="ias-video-card__meta tabular-nums">
              <span class="ias-meta-inline">
                <Play class="size-3" />
                {{ formatCount(video.play) }}
              </span>
              <span v-if="video.pubdate">{{ formatRelativeSeconds(video.pubdate) }}</span>
            </div>
          </div>
        </a>
      </div>
    </section>

    <!-- 4. B 站近期动态 -->
    <section
      v-if="spaceDynamics.length"
      class="ias-section"
    >
      <div class="ias-heading">
        <div class="ias-heading__left">
          <span class="ias-heading__index tabular-nums">{{ sectionNumbers.dynamics }}</span>
          <h2 class="ias-heading__title">近期动态</h2>
        </div>
        <a
          v-if="biliSpaceUrl"
          :href="safeHref(`${biliSpaceUrl}/dynamic`)"
          target="_blank"
          rel="noopener noreferrer"
          class="ias-inline-action"
        >
          <span>全部动态</span>
          <ArrowUpRight class="size-3.5" />
        </a>
      </div>

      <div
        class="ias-dynamic-grid"
        :class="{ 'ias-dynamic-grid--single': spaceDynamics.length === 1 }"
      >
        <a
          v-for="item in spaceDynamics"
          :key="item.id"
          :href="safeHref(item.jumpUrl) || safeHref(`${biliSpaceUrl}/dynamic`)"
          target="_blank"
          rel="noopener noreferrer"
          class="ias-card ias-dynamic-card"
        >
          <div class="ias-dynamic-card__head">
            <span class="ias-chip">
              <Sparkles class="size-3" />
              {{ dynamicTypeLabel(item.type) }}
            </span>
            <span class="ias-dynamic-card__time tabular-nums">
              {{ formatRelativeSeconds(item.pubTs) }}
            </span>
          </div>

          <p
            v-if="item.text"
            class="ias-dynamic-card__text"
          >
            {{ item.text }}
          </p>

          <div
            v-if="item.images.length"
            class="ias-dynamic-card__images"
            :class="{ 'ias-dynamic-card__images--one': item.images.length === 1 }"
          >
            <img
              v-for="img in item.images.slice(0, 3)"
              :key="img"
              :src="img"
              alt=""
              referrerpolicy="no-referrer"
              loading="lazy"
              class="ias-dynamic-card__img"
            />
          </div>

          <div
            v-else-if="item.videoBvid"
            class="ias-dynamic-card__video"
          >
            <img
              v-if="item.videoCover"
              :src="item.videoCover"
              :alt="item.videoTitle || item.videoBvid"
              referrerpolicy="no-referrer"
              loading="lazy"
              class="ias-dynamic-card__video-cover"
            />
            <div class="min-w-0 flex-1">
              <div class="ias-dynamic-card__video-title">{{ item.videoTitle || item.videoBvid }}</div>
              <span class="ias-meta-inline text-muted-foreground">
                <Play class="size-3" />
                投稿视频
              </span>
            </div>
          </div>
        </a>
      </div>
    </section>
  </div>
</template>

<style scoped>
@import './indexAutoShowcase.css';
</style>
