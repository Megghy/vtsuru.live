<script setup lang="ts">
import {
  ArrowRight,
  Clapperboard,
  Coins,
  ExternalLink,
  Eye,
  Layers,
  LayoutGrid,
  Mic,
  Music2,
  Sparkles,
  Tv,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { enterDemoMode, isLoggedIn } from '@/api/account'
import { BLOCK_TYPES } from '@/domains/user-page/block/schemaTypes'
import { getReadyComponentsCount } from '@/apps/obs-store/registry'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { EXTERNAL_LINKS } from './indexData'
import { useAnimatedNumber } from './useIndexMotion'

const props = defineProps<{
  userCount: number
  liveCount: number
  isLoading: boolean
  exitProgress: number
  isDesktop: boolean
  isReduced: boolean
}>()

const readyObsCount = computed(() => getReadyComponentsCount())

// 随滚动离开首屏时的多层景深变换与顶置字标微位移
const heroWatermarkTopStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.exitProgress
  const x = -p * (props.isDesktop ? 96 : 36)
  const y = p * (props.isDesktop ? 32 : 14)
  const scale = 1 + p * 0.04
  return {
    transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`,
  }
})

const heroCopyStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.exitProgress
  const y = -p * (props.isDesktop ? 52 : 22)
  const opacity = 1 - p * 0.42
  return {
    transform: `translate3d(0, ${y.toFixed(1)}px, 0)`,
    opacity: opacity.toFixed(3),
  }
})

const heroStageStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.exitProgress
  const scale = 1 - p * (props.isDesktop ? 0.065 : 0.03)
  const y = p * (props.isDesktop ? 48 : 20)
  const scrollTiltX = props.isDesktop ? p * 9 : 0
  const scrollTiltY = props.isDesktop ? -p * 5 : 0
  const rx = tiltX.value + scrollTiltX
  const ry = tiltY.value + scrollTiltY
  return {
    transform: `perspective(1200px) translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`,
  }
})

const emit = defineEmits<{
  openAudience: []
}>()

const router = useRouter()
const animatedUsers = useAnimatedNumber(computed(() => props.userCount))
const enteringDemo = ref(false)

async function openDemoManage() {
  if (enteringDemo.value) return
  enteringDemo.value = true
  try {
    const res = await enterDemoMode()
    if (!res.ok) {
      toast.error(getUserErrorMessage(res.message, '暂时无法进入体验模式'))
      return
    }
    void router.push({ name: 'manage-index' })
  } finally {
    enteringDemo.value = false
  }
}

type HeroSceneId = 'chat' | 'sing' | 'game'

interface HeroScenePreset {
  id: HeroSceneId
  label: string
  badge: string
  title: string
  widgetTitle: string
  widgetValue: string
  widgetProgress: number
  danmaku: { user: string; role?: 'guard' | 'sc'; text: string }[]
}

const heroScenes: readonly HeroScenePreset[] = [
  {
    id: 'chat',
    label: '杂谈',
    badge: 'OBS 场景 · 杂谈间',
    title: '今晚来聊新衣服和下周歌回安排~',
    widgetTitle: '弹幕投票',
    widgetValue: '新歌试唱 64%',
    widgetProgress: 64,
    danmaku: [
      { user: '星屑砂糖', role: 'guard', text: '今天这个主页的 OC 色卡太好看了！' },
      { user: '晴空小雨', text: '投一票新歌试唱，想听抒情曲！' },
      { user: '夜航船长', role: 'sc', text: 'SC ￥30：祝开播顺利，已去约稿页填单啦' },
    ],
  },
  {
    id: 'sing',
    label: '歌回',
    badge: 'OBS 场景 · 歌回舞台',
    title: '正在演唱：星茶会 · 点歌队列 4 首',
    widgetTitle: '点歌进度',
    widgetValue: '02:14 / 04:08',
    widgetProgress: 54,
    danmaku: [
      { user: '风铃草', role: 'guard', text: '点歌 富士山下，终于抢到麦位了！' },
      { user: '柠檬气泡', text: 'OBS 歌词和歌单卡片同步好方便' },
      { user: '白昼梦', role: 'sc', text: 'SC ￥50：这首高音太稳了，再来一首！' },
    ],
  },
  {
    id: 'game',
    label: '游戏',
    badge: 'OBS 场景 · 耐久挑战',
    title: '无伤通关耐久 · 死亡计数 #14',
    widgetTitle: '耐久目标',
    widgetValue: '82 / 100 舰',
    widgetProgress: 82,
    danmaku: [
      { user: '手柄达人', text: '左下角手柄投屏能看到操作细节哈哈' },
      { user: '可可豆', role: 'guard', text: '刚用积分换了签名语音包！' },
      { user: '小橘猫', text: '加钟了加钟了，今晚不睡啦' },
    ],
  },
]

const activeSceneId = ref<HeroSceneId>('chat')
const activeScene = computed(() => heroScenes.find((s) => s.id === activeSceneId.value) ?? heroScenes[0])

// 轻度鼠标微倾角（仅桌面指针有效）
const tiltX = ref(0)
const tiltY = ref(0)

function handleStageMove(event: PointerEvent) {
  if (props.isReduced || event.pointerType !== 'mouse') return
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const nx = (event.clientX - rect.left) / rect.width - 0.5
  const ny = (event.clientY - rect.top) / rect.height - 0.5
  tiltY.value = nx * 5
  tiltX.value = -ny * 4
}

function resetStageTilt() {
  tiltX.value = 0
  tiltY.value = 0
}

// 实时运行计时器，赋予舞台鲜活感
const elapsedSeconds = ref(5058)
let timerId = 0

onMounted(() => {
  if (props.isReduced) return
  timerId = window.setInterval(() => {
    elapsedSeconds.value += 1
  }, 1000)
})

onBeforeUnmount(() => {
  if (timerId) window.clearInterval(timerId)
})

const formattedElapsed = computed(() => {
  const s = elapsedSeconds.value
  const hh = String(Math.floor(s / 3600)).padStart(2, '0')
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
})
</script>

<template>
  <section class="relative overflow-x-clip pt-10 pb-20 sm:pt-14 sm:pb-24 lg:pt-18 lg:pb-28">
    <!-- 顶部克制的单行品牌水印（带底边渐隐，不穿透下方正文与按钮区） -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 select-none overflow-hidden"
      aria-hidden="true"
    >
      <div
        class="hero-watermark-wrap"
        :class="{ 'hero-enter-watermark': !isReduced }"
      >
        <div
          class="hero-watermark font-black tracking-[0.03em] leading-[0.88] text-foreground/[0.032] dark:text-foreground/[0.042] will-change-transform"
          :style="heroWatermarkTopStyle"
        >
          VTSURU
        </div>
      </div>
    </div>

    <div class="relative z-10 mx-auto grid w-full max-w-[1320px] grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
      <!-- 左侧核心叙事与主次明确的双角色入口 -->
      <div
        class="lg:col-span-6 flex flex-col items-start will-change-transform"
        :style="heroCopyStyle"
      >
        <div
          class="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
          :class="{ 'hero-enter hero-enter--1': !isReduced }"
        >
          <span class="relative flex size-2">
            <span
              class="absolute inline-flex size-full rounded-full bg-pink-400 opacity-75"
              :class="{ 'animate-ping': !isReduced }"
            />
            <span class="relative inline-flex size-2 rounded-full bg-pink-500" />
          </span>
          <span class="tabular-nums">
            <template v-if="liveCount > 0 || userCount > 0">
              <template v-if="liveCount > 0">
                当前展示中有 <strong class="font-semibold text-foreground">{{ liveCount }}</strong> 位主播开播中
              </template>
              <template v-if="liveCount > 0 && userCount > 0"> · </template>
              <template v-if="userCount > 0">
                已服务 <strong class="font-semibold text-foreground">{{ animatedUsers.toLocaleString() }}</strong> 位创作者
              </template>
            </template>
            <template v-else-if="isLoading">
              正在同步实时开播与平台数据…
            </template>
            <template v-else>
              B 站主播与虚拟主播直播工作台
            </template>
          </span>
        </div>

        <h1
          class="mt-5 text-[2.5rem] font-black tracking-[-0.035em] text-foreground leading-[1.08] sm:text-5xl lg:text-[54px] xl:text-[60px]"
          :class="{ 'hero-enter hero-enter--title': !isReduced }"
        >
          直播互动、OBS 场景<br />
          与个人主页工作台
        </h1>

        <p
          class="mt-5 max-w-[54ch] text-sm leading-relaxed text-muted-foreground sm:text-base sm:leading-[1.75]"
          :class="{ 'hero-enter hero-enter--2': !isReduced }"
        >
          面向 B 站主播与虚拟主播的直播辅助平台：整合弹幕互动、单源 OBS 场景编排、积木式个人主页与桌面客户端，打开浏览器即可使用。
        </p>

        <!-- 主次分明的双角色入口：主播为首屏唯一高对比主操作，观众退为次级描边操作 -->
        <div
          class="mt-8 flex w-full max-w-[520px] flex-col gap-3 sm:flex-row sm:items-stretch"
          :class="{ 'hero-enter hero-enter--3': !isReduced }"
        >
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="group relative flex flex-1 items-center justify-between gap-3 rounded-xl bg-brand px-5 py-3.5 text-left text-brand-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background cursor-pointer"
                @click="router.push({ name: 'manage-index' })"
              >
                <span class="flex items-center gap-3 min-w-0">
                  <Sparkles class="size-4.5 shrink-0" />
                  <span class="min-w-0">
                    <span class="block text-sm font-bold leading-tight">我是主播</span>
                    <span class="mt-0.5 block text-[11px] opacity-80 truncate">
                      {{ isLoggedIn ? '进入主播后台管理直播与主页' : '进入主播后台开始配置' }}
                    </span>
                  </span>
                </span>
                <ArrowRight class="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">进入主播后台，管理直播互动、OBS 场景与个人主页</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="group relative flex items-center justify-between gap-3 rounded-xl border border-border/90 bg-card/75 px-4 py-3.5 text-left backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-w-[196px] cursor-pointer"
                @click="emit('openAudience')"
              >
                <span class="flex items-center gap-2.5 min-w-0">
                  <Coins class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                  <span class="min-w-0">
                    <span class="block text-sm font-semibold text-foreground leading-tight">我是观众</span>
                    <span class="mt-0.5 block text-[11px] text-muted-foreground truncate">B 站认证查积分</span>
                  </span>
                </span>
                <ArrowRight class="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">使用 B 站认证查看积分余额与兑换订单，无需注册</TooltipContent>
          </Tooltip>
        </div>

        <!-- 克制的次级快捷入口 -->
        <div
          class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
          :class="{ 'hero-enter hero-enter--4': !isReduced }"
        >
          <button
            v-if="!isLoggedIn"
            type="button"
            class="inline-flex items-center gap-1.5 font-medium text-foreground/85 transition-colors hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer disabled:opacity-60"
            :disabled="enteringDemo"
            @click="openDemoManage"
          >
            <Eye class="size-3.5 text-brand" />
            {{ enteringDemo ? '正在进入体验...' : '免注册体验后台' }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
            @click="router.push('/@Megghy')"
          >
            <LayoutGrid class="size-3.5 opacity-75" />
            示例主页
          </button>
          <a
            :href="EXTERNAL_LINKS.huanxing"
            target="_blank"
            rel="noreferrer"
            class="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            <Tv class="size-3.5 opacity-75" />
            幻星平台
            <ExternalLink class="size-3 opacity-55" />
          </a>
        </div>

        <!-- 能力规模托底指标（收低字重与体量，不与标题抢焦） -->
        <dl
          class="mt-9 grid w-full max-w-[480px] grid-cols-3 gap-6 border-t border-border/70 pt-5"
          :class="{ 'hero-enter hero-enter--5': !isReduced }"
        >
          <div>
            <dd class="text-xl font-bold tracking-tight text-foreground sm:text-2xl leading-none tabular-nums">
              {{ BLOCK_TYPES.length }}
            </dd>
            <dt class="mt-1.5 text-xs text-muted-foreground">种主页积木</dt>
          </div>
          <div>
            <dd class="text-xl font-bold tracking-tight text-foreground sm:text-2xl leading-none tabular-nums">
              {{ readyObsCount }}
            </dd>
            <dt class="mt-1.5 text-xs text-muted-foreground">款 OBS 组件</dt>
          </div>
          <div>
            <dd class="text-xl font-bold tracking-tight text-foreground sm:text-2xl leading-none tabular-nums">
              16
            </dd>
            <dt class="mt-1.5 text-xs text-muted-foreground">套日程与歌单模板</dt>
          </div>
        </dl>
      </div>

      <!-- 右侧：干净的单体 Live Studio 场景预览舞台 -->
      <div
        class="lg:col-span-6 relative mx-auto w-full max-w-[580px] lg:max-w-none"
        :class="{ 'hero-enter-stage': !isReduced }"
        @pointermove="handleStageMove"
        @pointerleave="resetStageTilt"
      >
        <div
          class="relative z-10 overflow-hidden rounded-2xl border border-border/90 bg-card/95 shadow-xl backdrop-blur-md transition-transform duration-150 ease-out will-change-transform"
          :style="heroStageStyle"
        >
          <!-- 导播台顶栏：内置 ON AIR 直播态 + 场景切换器 -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/45 px-4 py-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="inline-flex items-center gap-1.5 rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-semibold text-rose-500 ring-1 ring-rose-500/20">
                <span class="size-1.5 rounded-full bg-rose-500" />
                ON AIR
              </span>
              <span class="font-mono text-[11px] text-muted-foreground tabular-nums">{{ formattedElapsed }}</span>
              <span class="hidden sm:inline text-border">/</span>
              <span class="hidden sm:inline text-[11px] font-medium text-muted-foreground truncate">{{ activeScene.badge }}</span>
            </div>

            <div
              class="inline-flex items-center gap-0.5 rounded-lg bg-background/80 p-0.5 ring-1 ring-border/70"
              role="tablist"
              aria-label="预览直播场景"
            >
              <button
                v-for="scene in heroScenes"
                :key="scene.id"
                type="button"
                role="tab"
                :aria-selected="activeSceneId === scene.id"
                class="rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 cursor-pointer"
                :class="
                  activeSceneId === scene.id
                    ? 'bg-brand text-brand-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                "
                @click="activeSceneId = scene.id"
              >
                {{ scene.label }}
              </button>
            </div>
          </div>

          <!-- 舞台内部画布 -->
          <div class="p-4 sm:p-5">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <!-- 吉祥物形象卡 + 动态挂件条 -->
              <div class="sm:col-span-5 flex flex-col justify-between rounded-xl border border-border/75 bg-gradient-to-b from-brand/10 via-card/60 to-inset/75 p-3.5">
                <div class="flex items-center">
                  <span class="inline-flex items-center gap-1 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-medium text-brand ring-1 ring-brand/25">
                    <Clapperboard class="size-3" />
                    单源同步中
                  </span>
                </div>

                <div class="my-4 flex flex-col items-center">
                  <div class="relative flex size-24 items-center justify-center rounded-2xl bg-background/85 p-3 shadow-xs ring-1 ring-border/70">
                    <vtb
                      class="size-full"
                      :class="{ 'hero-mascot-float': !isReduced }"
                    />
                  </div>
                  <div class="mt-2.5 text-center">
                    <div class="text-xs font-semibold text-foreground">VTsuru Studio</div>
                    <div class="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                      {{ activeScene.title }}
                    </div>
                  </div>
                </div>

                <!-- 动态挂件条 -->
                <div class="rounded-lg border border-border/70 bg-background/85 p-2.5">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="text-muted-foreground truncate">{{ activeScene.widgetTitle }}</span>
                    <span class="font-semibold text-foreground tabular-nums shrink-0 ml-1">{{ activeScene.widgetValue }}</span>
                  </div>
                  <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      class="h-full rounded-full bg-brand transition-all duration-300"
                      :style="{ width: `${activeScene.widgetProgress}%` }"
                    />
                  </div>
                </div>
              </div>

              <!-- 右侧实时弹幕与模块能力条 -->
              <div class="sm:col-span-7 flex flex-col justify-between gap-3">
                <div class="rounded-xl border border-border/70 bg-inset/65 p-3">
                  <div class="mb-2.5 flex items-center justify-between">
                    <span class="text-[11px] font-semibold text-foreground">实时互动流</span>
                    <span class="text-[10px] text-muted-foreground">OBS 弹幕机 · 中控台同步</span>
                  </div>

                  <div class="space-y-2">
                    <div
                      v-for="(item, idx) in activeScene.danmaku"
                      :key="`${activeScene.id}-${idx}`"
                      class="rounded-lg border px-2.5 py-2 text-xs transition-colors"
                      :class="[
                        { 'hero-danmaku-enter': !isReduced },
                        item.role === 'sc'
                          ? 'border-amber-400/35 bg-amber-500/[0.06]'
                          : item.role === 'guard'
                            ? 'border-brand/25 bg-brand/[0.05]'
                            : 'border-border/70 bg-card/85',
                      ]"
                      :style="!isReduced ? { '--danmaku-delay': `${idx * 45}ms` } : undefined"
                    >
                      <div class="flex items-center gap-1.5">
                        <span
                          class="text-[11px] font-semibold"
                          :class="
                            item.role === 'sc'
                              ? 'text-amber-600 dark:text-amber-400'
                              : item.role === 'guard'
                                ? 'text-brand'
                                : 'text-foreground'
                          "
                        >
                          {{ item.user }}
                        </span>
                        <span
                          v-if="item.role === 'guard'"
                          class="rounded bg-brand/15 px-1 py-0.2 text-[10px] font-medium text-brand"
                        >
                          舰长
                        </span>
                        <span
                          v-else-if="item.role === 'sc'"
                          class="rounded bg-amber-500/18 px-1 py-0.2 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                        >
                          SC
                        </span>
                      </div>
                      <p class="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {{ item.text }}
                      </p>
                    </div>
                  </div>
                </div>

                <!-- 底部模块指示条（收敛为统一中性样式） -->
                <div class="flex flex-wrap items-center gap-1.5">
                  <div class="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/75 px-2.5 py-1.5 text-[11px] text-muted-foreground whitespace-nowrap">
                    <Layers class="size-3.5 shrink-0" />
                    <span>图层编排</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/75 px-2.5 py-1.5 text-[11px] text-muted-foreground whitespace-nowrap">
                    <Mic class="size-3.5 shrink-0" />
                    <span>MiMo TTS</span>
                  </div>
                  <div class="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card/75 px-2.5 py-1.5 text-[11px] text-muted-foreground whitespace-nowrap">
                    <Music2 class="size-3.5 shrink-0" />
                    <span>歌单点歌</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero-watermark-wrap {
  container-type: inline-size;
  width: 100%;
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.85) 0%, transparent 90%);
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.85) 0%, transparent 90%);
}

.hero-watermark {
  font-size: calc(100cqi / 4.85);
  white-space: nowrap;
}

@keyframes hero-mascot-bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-4px);
  }
}

.hero-mascot-float {
  animation: hero-mascot-bob 4.8s ease-in-out infinite;
}

/* 非阻塞式首屏错峰开场入场（纯合成层属性，全程可交互） */
@keyframes hero-fade-up {
  from {
    opacity: 0;
    transform: translate3d(0, 14px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes hero-title-reveal {
  from {
    opacity: 0;
    transform: translate3d(0, 16px, 0);
    filter: blur(4px);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    filter: blur(0);
  }
}

@keyframes hero-stage-reveal {
  from {
    opacity: 0;
    transform: translate3d(0, 20px, 0) scale(0.975);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes hero-watermark-reveal {
  from {
    opacity: 0;
    transform: translate3d(0, -10px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes hero-danmaku-in {
  from {
    opacity: 0;
    transform: translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.hero-enter-watermark {
  animation: hero-watermark-reveal 560ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.hero-enter {
  animation: hero-fade-up 440ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.hero-enter--1 {
  animation-delay: 20ms;
}

.hero-enter--title {
  animation: hero-title-reveal 500ms cubic-bezier(0.22, 1, 0.36, 1) 70ms both;
}

.hero-enter--2 {
  animation-delay: 140ms;
}

.hero-enter--3 {
  animation-delay: 210ms;
}

.hero-enter--4 {
  animation-delay: 270ms;
}

.hero-enter--5 {
  animation-delay: 320ms;
}

.hero-enter-stage {
  animation: hero-stage-reveal 560ms cubic-bezier(0.22, 1, 0.36, 1) 170ms both;
}

.hero-danmaku-enter {
  animation: hero-danmaku-in 240ms cubic-bezier(0.22, 1, 0.36, 1) var(--danmaku-delay, 0ms) both;
}

@media (prefers-reduced-motion: reduce) {
  .hero-mascot-float,
  .hero-enter-watermark,
  .hero-enter,
  .hero-enter--title,
  .hero-enter-stage,
  .hero-danmaku-enter {
    animation: none;
  }
}
</style>
