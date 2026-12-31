<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { ACCOUNT, isLoggedIn } from '@/api/account'
import { getDirectory } from '@/api/following'
import type { DirectoryEntry } from '@/api/generated/model'
import FollowButton from '@/domains/auth/FollowButton.vue'
import {
  buildVStockHomeUrl,
  buildVStockStockUrl,
  fetchVStockQuotes,
  formatVStockChangePct,
  formatVStockPrice,
  type VStockPublicQuote,
} from '@/shared/api/vstock'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { getUserErrorMessage } from '@/shared/utils'

const route = useRoute()
const tab = ref(route.query.tab === 'following' ? 'following' : 'live')
const search = ref('')
const entries = ref<DirectoryEntry[]>([])
const vstockQuotes = ref<Record<number, VStockPublicQuote>>({})
const vstockHomeUrl = buildVStockHomeUrl('live_directory')
const loading = ref(false)
const error = ref('')
const revision = ref(0)
const now = ref(Date.now())
const freshStatus = (entry: DirectoryEntry) => (now.value / 1000 - entry.updatedAt > 120 ? 'unknown' : entry.status)
const visible = computed(() =>
  entries.value.filter(
    (entry) =>
      (tab.value === 'following' || freshStatus(entry) === 'live') &&
      `${entry.name} ${entry.title} ${entry.area}`.toLowerCase().includes(search.value.toLowerCase()),
  ),
)
watch(
  [tab, () => ACCOUNT.value.id, revision],
  async (_, __, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    loading.value = true
    error.value = ''
    try {
      entries.value = await getDirectory(tab.value !== 'live', tab.value !== 'following', controller.signal)
    } catch (cause) {
      if (controller.signal.aborted) return
      error.value = getUserErrorMessage(cause, '加载直播列表失败，请稍后重试')
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  },
  { immediate: true },
)
watch(
  entries,
  async (list, _, onCleanup) => {
    const roomIds = list.map((item) => item.roomId).filter((id) => Number.isSafeInteger(id) && id > 0)
    if (!roomIds.length) {
      vstockQuotes.value = {}
      return
    }
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    const quotes = await fetchVStockQuotes(roomIds, controller.signal)
    if (!controller.signal.aborted) {
      vstockQuotes.value = quotes
    }
  },
  { immediate: true },
)
watch(
  () => route.query.tab,
  (value) => {
    if (value === 'following' || value === 'following-live' || value === 'live') tab.value = String(value)
  },
)
watch(isLoggedIn, (loggedIn) => {
  if (!loggedIn) tab.value = 'live'
})
useIntervalFn(() => {
  now.value = Date.now()
}, 1000)
useIntervalFn(() => {
  if (!loading.value) revision.value++
}, 30_000)
function changed(entry: DirectoryEntry, following: boolean) {
  entry.isFollowing = following
  if (!following && tab.value !== 'live') entries.value = entries.value.filter((item) => item.id !== entry.id)
}

function formatTime(sec: number) {
  try {
    const d = new Date(sec * 1000)
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return ''
  }
}
</script>

<template>
  <main class="live-directory max-w-6xl mx-auto px-4 py-8 space-y-6">
    <header
      v-reveal="'section'"
      class="directory-header flex-between gap-4"
    >
      <div>
        <h1 class="text-2xl font-bold tracking-tight">直播与关注</h1>
        <p class="text-sm text-muted-foreground mt-1">查看正在开播的主播与个人关注列表。</p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <a
          :href="vstockHomeUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex h-control-default items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <TrendingUp class="size-3.5 text-primary" />
          <span>VStock 盘面</span>
          <ArrowUpRight class="size-3.5 text-muted-foreground" />
        </a>
        <Button
          variant="outline"
          :disabled="loading"
          @click="revision++"
        >
          {{ loading ? '刷新中...' : '刷新' }}
        </Button>
      </div>
    </header>

    <Tabs
      v-model="tab"
      class="w-full"
    >
      <TabsList class="grid w-full max-w-xs grid-cols-3">
        <TabsTrigger value="live">全部直播</TabsTrigger>
        <TabsTrigger
          v-if="isLoggedIn"
          value="following-live"
          >关注的直播</TabsTrigger
        >
        <TabsTrigger
          v-if="isLoggedIn"
          value="following"
          >全部关注</TabsTrigger
        >
      </TabsList>
    </Tabs>

    <div class="max-w-md">
      <Input
        v-model="search"
        placeholder="搜索主播、标题或分区..."
        size="default"
      />
    </div>

    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription>{{ error }}</AlertDescription>
    </Alert>

    <MotionContentSwap
      :swap-key="loading && !entries.length ? 'loading' : !visible.length ? 'empty' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading && !entries.length"
        variant="cards"
        :count="8"
        :columns="4"
      />

      <Empty
        v-else-if="!visible.length"
        :description="tab === 'following' ? '还没有关注的主播，可从主播主页或组织页添加' : '暂无正在直播的主播'"
        class="py-16 text-xs"
      />

      <div
        v-else
        class="directory-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
      >
        <article
          v-for="entry in visible"
          :key="entry.id"
          v-reveal="'card'"
          class="streamer-card group flex flex-col rounded-xl border border-border/80 bg-card overflow-hidden shadow-xs hover:border-primary/40 hover:shadow-md transition"
        >
          <a
            v-if="entry.roomId"
            :href="`https://live.bilibili.com/${entry.roomId}`"
            target="_blank"
            rel="noopener noreferrer"
            class="streamer-cover relative aspect-video bg-muted/40 overflow-hidden block"
          >
            <img
              v-if="entry.cover"
              :src="entry.cover"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            />
            <div class="absolute top-2 left-2">
              <Badge size="xs" class="h-5 font-medium" :class="[ freshStatus(entry) === 'live' ? 'bg-emerald-500 text-white hover:bg-emerald-500' : 'bg-black/60 text-white/90 backdrop-blur-xs', ]">
                {{
                  freshStatus(entry) === 'live' ? '直播中' : freshStatus(entry) === 'offline' ? '未开播' : '状态待更新'
                }}
              </Badge>
            </div>
          </a>
          <div class="streamer-body p-3.5 flex flex-col flex-1 gap-2">
            <h2
              class="text-sm font-semibold line-clamp-1 group-hover:text-primary transition"
              :title="entry.title || entry.name"
            >
              {{ entry.title || entry.name }}
            </h2>
            <div class="streamer-person flex-between gap-2 mt-auto pt-1">
              <RouterLink
                :to="`/@${entry.id}`"
                class="flex items-center gap-2 min-w-0 hover:text-primary transition"
              >
                <Avatar class="size-7 border border-border/50">
                  <AvatarImage :src="entry.avatar" />
                  <AvatarFallback>{{ entry.name?.slice(0, 1) }}</AvatarFallback>
                </Avatar>
                <span class="text-xs font-medium truncate">{{ entry.name }}</span>
              </RouterLink>
              <FollowButton
                :user-id="entry.id"
                :following="entry.isFollowing"
                @changed="changed(entry, $event)"
              />
            </div>
            <div class="streamer-meta text-[11px] text-muted-foreground flex items-center justify-between gap-2 pt-1 border-t border-border/50">
              <p class="flex items-center gap-1.5 min-w-0">
                <span class="truncate">{{ entry.area }}</span>
                <template v-if="entry.updatedAt">
                  <span>·</span>
                  <span class="font-mono shrink-0">{{ formatTime(entry.updatedAt) }} 更新</span>
                </template>
                <template v-else>
                  <span>·</span>
                  <span class="shrink-0">状态待更新</span>
                </template>
              </p>
              <a
                v-if="vstockQuotes[entry.roomId]"
                :href="buildVStockStockUrl(entry.roomId, 'live_directory')"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] leading-none transition-colors hover:border-primary/50 hover:bg-muted"
              >
                <component
                  :is="vstockQuotes[entry.roomId]!.changePct < 0 ? TrendingDown : TrendingUp"
                  class="size-3"
                  :class="
                    vstockQuotes[entry.roomId]!.changePct > 0
                      ? 'text-rose-500'
                      : vstockQuotes[entry.roomId]!.changePct < 0
                        ? 'text-emerald-500'
                        : 'text-muted-foreground'
                  "
                />
                <span class="font-semibold text-foreground">{{ formatVStockPrice(vstockQuotes[entry.roomId]!.currentPrice) }}</span>
                <span
                  :class="
                    vstockQuotes[entry.roomId]!.changePct > 0
                      ? 'text-rose-500'
                      : vstockQuotes[entry.roomId]!.changePct < 0
                        ? 'text-emerald-500'
                        : 'text-muted-foreground'
                  "
                >
                  {{ formatVStockChangePct(vstockQuotes[entry.roomId]!.changePct) }}
                </span>
              </a>
            </div>
          </div>
        </article>
      </div>
    </MotionContentSwap>
  </main>
</template>
