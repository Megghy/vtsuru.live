<script setup lang="ts">
import { addDays, format, startOfISOWeek } from 'date-fns'
import { Building2, CalendarDays, ExternalLink, Megaphone, Radio, Tv, Users } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { unwrapOk } from '@/api/query'
import { getUserErrorMessage } from '@/shared/utils/userError'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'

import { getPublicOrgPage } from '../api'
import OrgUserAvatar from '../components/OrgUserAvatar.vue'
import type { OrgPublicPageModel, OrgPublicScheduleItem } from '../types'
import { DEFAULT_COVER } from '../utils'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const error = ref<string | null>(null)
const page = ref<OrgPublicPageModel | null>(null)
const selectedGroup = ref<string>('all')

const slugParam = computed(() => String(route.params.slug || '').trim())

const liveStreamers = computed(() => (page.value?.streamers ?? []).filter((s) => s.isLiving))

const filteredStreamers = computed(() => {
  const list = page.value?.streamers ?? []
  if (selectedGroup.value === 'all') return list
  const gid = Number(selectedGroup.value)
  return list.filter((s) => s.groupId === gid)
})

const weekDates = computed(() => {
  const start = startOfISOWeek(new Date())
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
})

const todayKey = format(new Date(), 'yyyy-MM-dd')

const scheduleByDay = computed<OrgPublicScheduleItem[][]>(() => {
  const items = page.value?.scheduleItems ?? []
  const buckets: OrgPublicScheduleItem[][] = Array.from({ length: 7 }, () => [])
  for (const item of items) {
    if (selectedGroup.value !== 'all' && item.groupId !== Number(selectedGroup.value)) continue
    if (item.dayOfWeek >= 0 && item.dayOfWeek < 7) {
      buckets[item.dayOfWeek].push(item)
    }
  }
  for (const b of buckets) {
    b.sort((a, c) => (a.time || '99:99').localeCompare(c.time || '99:99'))
  }
  return buckets
})

function parseTags(raw?: string | null): string[] {
  if (!raw) return []
  return raw
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5)
}

async function load() {
  if (!slugParam.value) {
    error.value = '无效的组织地址'
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    page.value = unwrapOk(await getPublicOrgPage(slugParam.value), '公开页面不存在或未开启对外展示')
    if (typeof document !== 'undefined' && page.value?.name) {
      document.title = `${page.value.name} · VTsuru`
    }
  } catch (err) {
    page.value = null
    error.value = getUserErrorMessage(err, '公开页面不存在或未开启对外展示')
  } finally {
    loading.value = false
  }
}

watch(slugParam, () => void load(), { immediate: true })
</script>

<template>
  <div class="min-h-screen bg-background text-foreground">
    <!-- 加载与异常态 -->
    <MotionContentSwap
      :swap-key="loading ? 'loading' : error || !page ? 'error' : 'ready'"
      variant="fade"
    >
      <div
        v-if="loading"
        class="max-w-6xl mx-auto px-4 sm:px-6 py-8"
      >
        <PageSkeleton
          variant="detail"
          :count="4"
        />
      </div>

      <div
        v-else-if="error || !page"
        class="max-w-lg mx-auto px-4 py-20"
      >
        <Alert variant="destructive">
          <AlertTitle>无法打开该公开页</AlertTitle>
          <AlertDescription class="space-y-3 mt-1">
            <p class="m-0">{{ error || '页面不存在' }}</p>
            <Button
              size="xs"
              variant="outline"
              @click="router.push('/')"
            >
              返回首页
            </Button>
          </AlertDescription>
        </Alert>
      </div>

      <div
        v-else
        class="pb-16"
      >
        <!-- 顶部横幅与社团名片 -->
        <section
          v-reveal="'section'"
          class="relative border-b border-border/70 bg-card overflow-hidden"
        >
        <div
          v-if="page.bannerUrl"
          class="h-40 sm:h-56 w-full relative overflow-hidden bg-muted"
        >
          <img
            :src="page.bannerUrl"
            :alt="page.name"
            referrerpolicy="no-referrer"
            class="w-full h-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-card via-card/30 to-transparent" />
        </div>
        <div
          v-else
          class="h-24 sm:h-32 w-full bg-gradient-to-r from-primary/15 via-primary/5 to-transparent border-b border-border/40"
        />

        <div class="max-w-6xl mx-auto px-4 sm:px-6 pb-6">
          <div
            class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 min-w-0"
            :class="page.bannerUrl ? '-mt-10 sm:-mt-12 relative z-10' : '-mt-8 relative z-10'"
          >
            <div class="flex items-end gap-4 min-w-0">
              <div class="size-20 sm:size-24 rounded-2xl border-4 border-card bg-card shadow-sm overflow-hidden flex-center shrink-0">
                <img
                  v-if="page.avatarUrl"
                  :src="page.avatarUrl"
                  :alt="page.name"
                  referrerpolicy="no-referrer"
                  class="w-full h-full object-cover"
                />
                <Building2
                  v-else
                  class="size-9 text-primary"
                />
              </div>

              <div class="min-w-0 pb-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-foreground m-0 break-words">
                    {{ page.name }}
                  </h1>
                  <Badge
                    v-if="liveStreamers.length > 0"
                    variant="outline"
                    size="xs"
                    class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 gap-1"
                  >
                    <Radio class="size-3 animate-pulse" />
                    {{ liveStreamers.length }} 人直播中
                  </Badge>
                </div>
                <p
                  v-if="page.publicTagline || page.description"
                  class="text-sm text-muted-foreground m-0 max-w-2xl leading-relaxed"
                >
                  {{ page.publicTagline || page.description }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3 text-xs text-muted-foreground font-mono tabular-nums shrink-0 pb-1">
              <span class="inline-flex items-center gap-1">
                <Users class="size-3.5" />
                {{ page.streamers.length }} 位成员
              </span>
              <span
                v-if="page.groups.length > 0"
                class="inline-flex items-center gap-1"
              >
                · {{ page.groups.length }} 个分组
              </span>
            </div>
          </div>

          <p
            v-if="page.publicTagline && page.description"
            class="mt-4 text-xs text-muted-foreground max-w-3xl leading-relaxed mb-0"
          >
            {{ page.description }}
          </p>

          <!-- 公开公告 -->
          <div
            v-if="page.publicNotice"
            class="mt-4 p-3 rounded-lg border border-primary/25 bg-primary/5 flex items-start gap-2.5 text-xs"
          >
            <Megaphone class="size-4 text-primary shrink-0 mt-0.5" />
            <div class="whitespace-pre-wrap text-foreground/90 leading-relaxed min-w-0 break-words">
              {{ page.publicNotice }}
            </div>
          </div>
        </div>
      </section>

      <main class="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-8">
        <!-- 正在直播高亮带 -->
        <section
          v-if="page.showPublicLiveStatus && liveStreamers.length > 0"
          v-reveal="'section'"
          class="space-y-3"
        >
          <div class="flex items-center gap-2">
            <Radio class="size-4 text-emerald-500 animate-pulse" />
            <h2 class="text-base font-semibold m-0">正在直播</h2>
            <span class="text-xs text-muted-foreground font-mono">({{ liveStreamers.length }})</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card
              v-for="s in liveStreamers"
              :key="s.id"
              v-reveal="'card'"
              class="overflow-hidden hover:border-emerald-500/50 transition-colors"
            >
              <div class="relative aspect-video bg-muted overflow-hidden">
                <img
                  :src="s.liveCoverUrl || DEFAULT_COVER"
                  :alt="s.liveTitle || s.name"
                  referrerpolicy="no-referrer"
                  class="w-full h-full object-cover"
                />
                <div class="absolute top-2 left-2 flex items-center gap-1.5">
                  <Badge
                    variant="default"
                    size="xs"
                    class="bg-emerald-600 text-white border-0 gap-1"
                  >
                    <Radio class="size-2.5 animate-pulse" />
                    LIVE
                  </Badge>
                  <Badge
                    v-if="s.liveArea"
                    variant="secondary"
                    size="xs"
                  >
                    {{ s.liveArea }}
                  </Badge>
                </div>
              </div>

              <CardContent class="p-3.5 space-y-2.5">
                <div class="flex items-start gap-2.5 min-w-0">
                  <OrgUserAvatar
                    :face-url="s.faceUrl"
                    :size="36"
                  />
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <div class="text-sm font-semibold text-foreground line-clamp-1">
                      {{ s.liveTitle || '直播中' }}
                    </div>
                    <div class="text-xs text-muted-foreground truncate">
                      {{ s.name }}
                      <span v-if="s.groupName">· {{ s.groupName }}</span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <Button
                    v-if="s.biliRoomId"
                    size="xs"
                    class="flex-1 gap-1"
                    as="a"
                    :href="`https://live.bilibili.com/${s.biliRoomId}`"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Tv class="size-3.5" />
                    前往直播间
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    as="a"
                    :href="`/@${s.id}`"
                  >
                    主页
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <!-- 成员阵容 -->
        <section
          v-reveal="'section'"
          class="space-y-3"
        >
          <div class="flex-between gap-3 flex-wrap">
            <div class="flex items-center gap-2">
              <Users class="size-4 text-primary" />
              <h2 class="text-base font-semibold m-0">成员阵容</h2>
              <span class="text-xs text-muted-foreground font-mono">({{ filteredStreamers.length }})</span>
            </div>

            <div
              v-if="page.groups.length > 0"
              class="flex items-center gap-1.5 flex-wrap"
            >
              <Button
                size="xs"
                :variant="selectedGroup === 'all' ? 'default' : 'outline'"
                @click="selectedGroup = 'all'"
              >
                全部
              </Button>
              <Button
                v-for="g in page.groups"
                :key="g.id"
                size="xs"
                :variant="selectedGroup === String(g.id) ? 'default' : 'outline'"
                class="gap-1.5"
                @click="selectedGroup = String(g.id)"
              >
                <span
                  class="size-2 rounded-full"
                  :style="{ backgroundColor: g.color || '#6366f1' }"
                />
                {{ g.name }}
              </Button>
            </div>
          </div>

          <Empty
            v-if="filteredStreamers.length === 0"
            description="暂无展示成员"
            class="py-8"
          />

          <div
            v-else
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3"
          >
            <Card
              v-for="s in filteredStreamers"
              :key="s.id"
              v-reveal="'card'"
              class="p-3.5 flex flex-col justify-between gap-3 hover:border-primary/40 transition-colors min-w-0"
            >
              <div class="flex items-start gap-3 min-w-0">
                <div class="relative shrink-0">
                  <OrgUserAvatar
                    :face-url="s.faceUrl"
                    :size="44"
                  />
                  <span
                    v-if="s.isLiving"
                    class="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-card"
                  />
                </div>

                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-semibold text-sm text-foreground truncate">{{ s.name }}</span>
                    <Badge
                      v-if="s.groupName"
                      variant="outline"
                      size="xs"
                      class="gap-1"
                    >
                      <span
                        class="size-1.5 rounded-full"
                        :style="{ backgroundColor: s.groupColor || '#6366f1' }"
                      />
                      {{ s.groupName }}
                    </Badge>
                  </div>

                  <div
                    v-if="parseTags(s.tags).length > 0"
                    class="flex items-center gap-1 flex-wrap"
                  >
                    <Badge
                      v-for="tag in parseTags(s.tags)"
                      :key="tag"
                      variant="secondary"
                      size="xs"
                      class="font-normal"
                    >
                      {{ tag }}
                    </Badge>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 pt-2 border-t border-border/50">
                <Button
                  size="xs"
                  variant="outline"
                  class="flex-1"
                  as="a"
                  :href="`/@${s.id}`"
                >
                  站内主页
                </Button>
                <Button
                  v-if="s.biliRoomId"
                  size="xs"
                  :variant="s.isLiving ? 'default' : 'secondary'"
                  class="flex-1 gap-1"
                  as="a"
                  :href="`https://live.bilibili.com/${s.biliRoomId}`"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  直播间
                  <ExternalLink class="size-3" />
                </Button>
              </div>
            </Card>
          </div>
        </section>

        <!-- 本周联合日程 -->
        <section
          v-if="page.showPublicSchedule"
          v-reveal="'section'"
          class="space-y-3"
        >
          <div class="flex-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <CalendarDays class="size-4 text-primary" />
              <h2 class="text-base font-semibold m-0">本周联合日程</h2>
              <span class="text-xs text-muted-foreground font-mono">
                {{ page.scheduleYear }} 第 {{ page.scheduleWeek }} 周
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 text-xs">
            <Card
              v-for="(date, idx) in weekDates"
              :key="idx"
              v-reveal="'card'"
              class="flex flex-col min-w-0"
              :class="format(date, 'yyyy-MM-dd') === todayKey ? 'border-primary/60 bg-primary/5' : ''"
            >
              <div class="px-3 py-2 border-b border-border/60 flex-between">
                <span class="font-semibold">{{ WEEKDAY_LABELS[idx] }}</span>
                <span class="text-[11px] text-muted-foreground font-mono">{{ format(date, 'MM/dd') }}</span>
              </div>

              <CardContent class="p-2 space-y-2 flex-1">
                <div
                  v-if="scheduleByDay[idx].length === 0"
                  class="py-6 text-center text-[11px] text-muted-foreground/60"
                >
                  暂无安排
                </div>

                <div
                  v-for="(it, i) in scheduleByDay[idx]"
                  :key="`${it.streamerId}-${i}`"
                  class="p-2 rounded-md border border-border/70 bg-card space-y-1"
                >
                  <div class="flex-between gap-1">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <OrgUserAvatar
                        :face-url="it.streamerFaceUrl"
                        :size="18"
                      />
                      <span class="font-medium truncate text-[11px]">{{ it.streamerName }}</span>
                    </div>
                    <span
                      v-if="it.time"
                      class="font-mono text-[11px] text-primary shrink-0"
                    >
                      {{ it.time }}
                    </span>
                  </div>
                  <div class="text-foreground leading-snug break-words">
                    {{ it.title || '（未填标题）' }}
                  </div>
                  <Badge
                    v-if="it.tag"
                    variant="outline"
                    size="xs"
                    :style="it.tagColor ? { borderColor: it.tagColor, color: it.tagColor } : undefined"
                  >
                    {{ it.tag }}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    </div>
    </MotionContentSwap>
  </div>
</template>
