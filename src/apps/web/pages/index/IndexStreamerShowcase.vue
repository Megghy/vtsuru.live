<script setup lang="ts">
import { useDocumentVisibility, useIntersectionObserver, useResizeObserver } from '@vueuse/core'
import { ArrowUpRight, ChevronLeft, ChevronRight, ExternalLink, Info, Radio, RefreshCw } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { MotionContentSwap } from '@/shared/motion'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { formatBiliLiveReserveTime } from '@/shared/utils/formatBiliLiveReserve'

import type { IndexStreamerModel } from './indexData'
import { clamp, easeOutCubic, lerp, useElementScrollProgress } from './useIndexMotion'

const props = defineProps<{
  streamers: IndexStreamerModel[]
  isLoading: boolean
  isRefreshing: boolean
  hasError: boolean
  isDesktop: boolean
  isReduced: boolean
}>()

const emit = defineEmits<{
  refresh: []
}>()

const router = useRouter()
const sectionEl = useTemplateRef<HTMLElement>('sectionEl')
const roomsScroller = useTemplateRef<HTMLElement>('roomsScroller')
const scrollState = useElementScrollProgress(sectionEl, {
  enterStartRatio: 0.98,
  enterEndRatio: 0.5,
})

const headerStyle = computed(() => {
  if (props.isReduced) return undefined
  const t = scrollState.easedEnter
  return {
    transform: `translate3d(0, ${lerp(36, 0, t).toFixed(1)}px, 0)`,
    opacity: lerp(0.15, 1, t).toFixed(3),
  }
})

/** 滚过主播广场时给外层轨道施加明显的水平牵引视差（不干扰用户手动 scrollLeft） */
const trackParallaxStyle = computed(() => {
  if (props.isReduced || !props.isDesktop) return undefined
  const x = scrollState.center * -54
  return {
    transform: `translate3d(${x.toFixed(1)}px, 0, 0)`,
  }
})

/** 每张大画幅卡片按序号错落滚入并带细微纵深缩放，形成连续滚动节奏 */
function cardScrollStyle(index: number) {
  if (props.isReduced) return undefined
  const delay = Math.min(index, 4) * 0.08
  const localT = easeOutCubic(clamp((scrollState.enter - delay) / Math.max(0.35, 1 - delay), 0, 1))
  const y = lerp(42, 0, localT)
  const scale = lerp(0.93, 1, localT)
  return {
    transform: `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`,
    opacity: lerp(0.18, 1, localT).toFixed(3),
  }
}

const brokenAvatars = ref<Record<string, boolean>>({})
const docVisibility = useDocumentVisibility()
const isInView = ref(true)
const nowMs = ref(Date.now())
let durationTicker: ReturnType<typeof setInterval> | null = null

function getAvatarSrc(room: IndexStreamerModel) {
  if (!room.avatar) return ''
  const src = `${room.avatar}@96w`
  return brokenAvatars.value[src] ? '' : src
}

function markAvatarBroken(room: IndexStreamerModel) {
  if (!room.avatar) return
  brokenAvatars.value[`${room.avatar}@96w`] = true
}

function getAvatarInitial(room: IndexStreamerModel) {
  const label = (room.uname || room.name || '?').trim()
  return label.slice(0, 1).toUpperCase()
}

const canScrollLeft = ref(false)
const canScrollRight = ref(false)

const liveCount = computed(() => props.streamers.filter((r) => r.isStreaming).length)
const reserveCount = computed(() => props.streamers.filter((r) => hasReserve(r)).length)
const showcaseStateKey = computed(() => {
  if (props.isLoading && !props.streamers.length) return 'loading'
  if (props.hasError && !props.streamers.length) return 'error'
  if (!props.streamers.length) return 'empty'
  return 'ready'
})

function formatDurationSeconds(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (hh > 0) return `${hh}:${mm.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`
  return `${mm}:${ss.toString().padStart(2, '0')}`
}

function hasReserve(room: IndexStreamerModel) {
  return !room.isStreaming && !!room.reserveAt
}

function getRoomStatus(room: IndexStreamerModel) {
  if (room.isStreaming) return 'LIVE'
  if (hasReserve(room)) return '预告'
  return 'OFFLINE'
}

function getRoomTitle(room: IndexStreamerModel) {
  if (hasReserve(room) && room.reserveTitle) return room.reserveTitle
  return room.title || '（暂无标题）'
}

function getRoomSubline(room: IndexStreamerModel) {
  const area = [room.parentArea, room.area].filter(Boolean).join(' · ')
  if (room.isStreaming && room.liveStartedAt) {
    const duration = formatDurationSeconds(nowMs.value / 1000 - room.liveStartedAt)
    return area ? `${area} · ${duration}` : duration
  }
  if (hasReserve(room)) {
    const when = formatBiliLiveReserveTime(room.reserveAt!)
    return area ? `${area} · ${when}` : when
  }
  return area
}

function syncDurationTicker() {
  const shouldTick =
    isInView.value &&
    docVisibility.value === 'visible' &&
    props.streamers.some((item) => item.isStreaming && item.liveStartedAt > 0)
  if (!shouldTick) {
    if (durationTicker) {
      clearInterval(durationTicker)
      durationTicker = null
    }
    return
  }
  nowMs.value = Date.now()
  if (!durationTicker) {
    durationTicker = setInterval(() => {
      nowMs.value = Date.now()
    }, 1000)
  }
}

function hasRealCover(room: IndexStreamerModel) {
  return Boolean(room.cover)
}

function getRoomCoverSrc(room: IndexStreamerModel) {
  return room.cover || room.avatar || ''
}

function updateScrollState() {
  const scroller = roomsScroller.value
  if (!scroller) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = scroller.scrollLeft > 2
  canScrollRight.value = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2
}

function scrollRooms(direction: -1 | 1) {
  const scroller = roomsScroller.value
  if (!scroller) return
  scroller.scrollBy({
    left: direction * Math.max(300, scroller.clientWidth * 0.78),
    behavior: props.isReduced ? 'auto' : 'smooth',
  })
}

useIntersectionObserver(sectionEl, ([entry]) => {
  isInView.value = entry?.isIntersecting ?? true
})

useResizeObserver(roomsScroller, updateScrollState)

watch([isInView, docVisibility, liveCount], syncDurationTicker)

watch(
  () => props.streamers,
  async () => {
    await nextTick()
    roomsScroller.value?.scrollTo({ left: 0, behavior: props.isReduced ? 'auto' : 'smooth' })
    updateScrollState()
    syncDurationTicker()
  },
)

onMounted(syncDurationTicker)

onBeforeUnmount(() => {
  if (durationTicker) clearInterval(durationTicker)
})
</script>

<template>
  <section
    id="streamers"
    ref="sectionEl"
    class="overflow-x-clip border-y border-border/75 bg-card/45 dark:bg-card/30 backdrop-blur-[2px] py-16 sm:py-24"
  >
    <div class="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
      <!-- 编辑部大比例章节头部 -->
      <div
        class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between will-change-transform"
        :style="headerStyle"
      >
        <div class="max-w-3xl">
          <div class="flex flex-wrap items-center gap-3">
            <span class="inline-block w-10 h-px bg-foreground/45" />
            <span class="text-xs font-semibold tracking-wider text-muted-foreground">
              On Air Now
            </span>
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="展示规则说明"
                >
                  <Info class="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent class="max-w-xs">
                随机展示不分先后，仅收录粉丝数大于 500 且开启公开展示的主播，实时同步其直播间与预告状态。
              </TooltipContent>
            </Tooltip>
            <span
              v-if="reserveCount > 0"
              class="inline-flex items-center rounded-full bg-pink-500/12 px-2.5 py-0.5 text-xs font-semibold text-pink-600 dark:text-pink-400 tabular-nums"
            >
              {{ reserveCount }} 场直播预告
            </span>
          </div>

          <h2 class="mt-3 text-3xl font-black tracking-[-0.03em] text-foreground leading-[1.12] sm:text-4xl lg:text-[44px] tabular-nums">
            <template v-if="liveCount > 0">
              {{ liveCount }} 位主播正在开播
            </template>
            <template v-else>
              正在使用本站的主播们
            </template>
          </h2>

          <p class="mt-3 text-sm text-muted-foreground sm:text-base">
            点击卡片访问对方搭建的公开主页，或点右上角直达 B 站直播间。
          </p>
        </div>

        <div class="flex items-center gap-1.5 self-start lg:self-auto">
          <Button
            variant="outline"
            class="gap-1.5"
            @click="router.push({ name: 'live-directory' })"
          >
            <Radio class="size-3.5 text-pink-500" />
            直播与关注
          </Button>

          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="outline"
                size="icon-sm"
                class="rounded-full"
                aria-label="向左滚动"
                :disabled="!canScrollLeft"
                @click="scrollRooms(-1)"
              >
                <ChevronLeft class="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>向左滚动</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="outline"
                size="icon-sm"
                class="rounded-full"
                aria-label="向右滚动"
                :disabled="!canScrollRight"
                @click="scrollRooms(1)"
              >
                <ChevronRight class="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>向右滚动</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="outline"
                size="icon-sm"
                class="rounded-full"
                aria-label="刷新主播列表"
                :disabled="isRefreshing"
                @click="emit('refresh')"
              >
                <RefreshCw
                  class="size-3.5"
                  :class="{ 'animate-spin': isRefreshing }"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>刷新主播列表</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <MotionContentSwap
        :swap-key="showcaseStateKey"
        variant="fade"
      >
        <!-- 大画幅加载骨架屏 -->
        <div
          v-if="showcaseStateKey === 'loading'"
          class="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div
            v-for="idx in 4"
            :key="idx"
            class="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <Skeleton class="aspect-[16/9] w-full rounded-none" />
            <div class="p-4 flex items-center gap-3">
              <Skeleton class="size-10 rounded-full shrink-0" />
              <div class="space-y-2 flex-1 min-w-0">
                <Skeleton class="h-4 w-3/4" />
                <Skeleton class="h-3 w-1/2" />
              </div>
            </div>
          </div>
        </div>

        <!-- 加载失败提示 -->
        <div
          v-else-if="showcaseStateKey === 'error'"
          class="mt-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card/80 py-12 text-center"
        >
          <p class="text-sm text-muted-foreground">暂时无法拉取主播实时列表，请稍后重试。</p>
          <Button
            variant="outline"
            @click="emit('refresh')"
          >
            重新加载
          </Button>
        </div>

        <!-- 成功返回空列表 -->
        <div
          v-else-if="showcaseStateKey === 'empty'"
          class="mt-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card/80 py-12 text-center"
        >
          <p class="text-sm text-muted-foreground">当前暂无公开展示中的主播，可前往直播目录查看全部开播动态。</p>
          <Button
            variant="outline"
            as-child
          >
            <RouterLink :to="{ name: 'live-directory' }">浏览全部直播</RouterLink>
          </Button>
        </div>

        <!-- 大画幅主播卡片横向滚栏 -->
        <div v-else>
          <!-- 刷新失败内联提示（保留旧列表） -->
          <div
            v-if="hasError && streamers.length"
            role="status"
            class="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
          >
            <span>列表刷新失败，当前展示上次同步的直播状态。</span>
            <button
              type="button"
              class="font-semibold underline underline-offset-4 hover:opacity-80 cursor-pointer"
              @click="emit('refresh')"
            >
              重试
            </button>
          </div>

          <div class="mt-8">
        <div
          class="will-change-transform"
          :style="trackParallaxStyle"
        >
          <div
            ref="roomsScroller"
            class="rooms-scroller no-scrollbar flex gap-4 overflow-x-auto py-2 px-0.5"
            :class="{
              'mask-left': canScrollLeft && !canScrollRight,
              'mask-right': !canScrollLeft && canScrollRight,
              'mask-both': canScrollLeft && canScrollRight,
            }"
            @scroll="updateScrollState"
          >
            <div
              v-for="(room, idx) in streamers"
              :key="room.roomId"
              class="shrink-0 will-change-transform"
              :style="cardScrollStyle(idx)"
            >
              <article
                v-reveal="{ preset: 'card', disabled: idx >= 5 }"
                class="streamer-card group relative flex h-full w-[288px] sm:w-[312px] flex-col overflow-hidden rounded-2xl border bg-card/95 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                :class="
                  room.isStreaming
                    ? 'border-pink-400/55 hover:border-pink-400 shadow-sm shadow-pink-500/10'
                    : hasReserve(room)
                      ? 'border-amber-400/50 hover:border-amber-400 shadow-sm shadow-amber-500/10'
                      : 'border-border/90 hover:border-brand/60'
                "
              >
                <!-- 主链接：覆盖封面与资料区，不与右上角外链嵌套 -->
                <RouterLink
                  :to="`/@${room.name}`"
                  class="flex flex-1 flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <!-- 16:9 清晰直播封面画幅 -->
                  <div class="relative aspect-[16/9] w-full overflow-hidden bg-muted">
                    <img
                      v-if="getRoomCoverSrc(room)"
                      class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                      :class="hasRealCover(room) ? '' : 'scale-110 blur-[6px] brightness-[0.82]'"
                      :src="getRoomCoverSrc(room)"
                      referrerpolicy="no-referrer"
                      loading="lazy"
                      :alt="`${room.uname || room.name} 直播封面`"
                    />
                    <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />

                    <!-- 左上角状态标签 -->
                    <div class="absolute top-3 left-3 flex items-center gap-1.5">
                      <span
                        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md"
                        :class="
                          room.isStreaming
                            ? 'bg-pink-500/90 text-white shadow-sm'
                            : hasReserve(room)
                              ? 'bg-amber-500/90 text-white shadow-sm'
                              : 'bg-black/55 text-white/85'
                        "
                      >
                        <span
                          v-if="room.isStreaming"
                          class="size-1.5 rounded-full bg-white"
                          :class="{ 'animate-pulse': !isReduced }"
                        />
                        {{ getRoomStatus(room) }}
                      </span>
                    </div>

                    <!-- 封面底部分区/时长 -->
                    <div
                      v-if="getRoomSubline(room)"
                      class="absolute right-3 bottom-2.5 left-3 truncate text-[11px] font-medium text-white/90 tabular-nums"
                    >
                      {{ getRoomSubline(room) }}
                    </div>
                  </div>

                  <!-- 下半区：主播头像、昵称与标题 -->
                  <div class="relative flex flex-1 items-start gap-3 p-4">
                    <img
                      v-if="getAvatarSrc(room)"
                      class="size-11 shrink-0 rounded-full object-cover ring-2"
                      :class="
                        room.isStreaming
                          ? 'ring-pink-400'
                          : hasReserve(room)
                            ? 'ring-amber-400'
                            : 'ring-border'
                      "
                      :src="getAvatarSrc(room)"
                      referrerpolicy="no-referrer"
                      loading="lazy"
                      :alt="`${room.uname || room.name} 头像`"
                      @error="markAvatarBroken(room)"
                    />
                    <span
                      v-else
                      class="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand/20 via-pink-500/15 to-amber-500/20 text-sm font-bold text-foreground ring-2"
                      :class="
                        room.isStreaming
                          ? 'ring-pink-400'
                          : hasReserve(room)
                            ? 'ring-amber-400'
                            : 'ring-border'
                      "
                      aria-hidden="true"
                    >
                      {{ getAvatarInitial(room) }}
                    </span>

                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <div class="truncate text-sm font-bold text-foreground">
                          {{ room.uname || room.name }}
                        </div>
                        <ArrowUpRight class="size-4 shrink-0 text-muted-foreground/50 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                      </div>
                      <p class="mt-1 line-clamp-1 text-xs leading-relaxed text-muted-foreground">
                        {{ getRoomTitle(room) }}
                      </p>
                    </div>

                    <!-- 悬停底部温暖光条 -->
                    <span
                      class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-brand via-pink-400 to-amber-400 transition-transform duration-300 group-hover:scale-x-100"
                      aria-hidden="true"
                    />
                  </div>
                </RouterLink>

                <!-- 独立并列外链：直达 B 站直播间 -->
                <Tooltip>
                  <TooltipTrigger as-child>
                    <a
                      class="absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-full bg-black/45 text-white/90 backdrop-blur-md transition-colors hover:bg-brand hover:text-brand-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      :href="`https://live.bilibili.com/${room.roomId}`"
                      target="_blank"
                      rel="noreferrer"
                      :aria-label="`打开 ${room.uname || room.name} 的${hasReserve(room) ? '直播间预告' : ' B 站直播间'}`"
                    >
                      <ExternalLink class="size-3.5" />
                    </a>
                  </TooltipTrigger>
                  <TooltipContent>{{ hasReserve(room) ? '打开直播间预告' : '打开 B 站直播间' }}</TooltipContent>
                </Tooltip>
              </article>
            </div>
          </div>
        </div>

        <div class="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info class="size-3.5 shrink-0" />
          <span>
            不想展示在首页？可前往
            <RouterLink
              :to="{ name: 'manage-userPageBuilder', query: { mode: 'legacy' } }"
              class="text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
            >
              主页设置（允许展示在主页）
            </RouterLink>
            随时关闭。
          </span>
        </div>
        </div>
        </div>
      </MotionContentSwap>
    </div>
  </section>
</template>

<style scoped>
.rooms-scroller.mask-left {
  mask-image: linear-gradient(to right, transparent 0, #000 32px, #000 100%);
}

.rooms-scroller.mask-right {
  mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 32px), transparent 100%);
}

.rooms-scroller.mask-both {
  mask-image: linear-gradient(to right, transparent 0, #000 32px, #000 calc(100% - 32px), transparent 100%);
}
</style>
