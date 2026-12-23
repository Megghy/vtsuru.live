<script setup lang="ts">
import {
  ArrowUpRight,
  CheckCircle2,
  Clapperboard,
  Code2,
  Download,
  FileText,
  LayoutGrid,
  Maximize2,
  Monitor,
  Radio,
  Sparkles,
} from 'lucide-vue-next'
import { computed, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'

import { getReadyComponentsCount } from '@/apps/obs-store/registry'
import { useObsStoreNavigation } from '@/apps/obs-store/useObsStoreNavigation'
import { BLOCK_TYPES } from '@/domains/user-page/block/schemaTypes'
import { Button } from '@/shared/ui/button'
import { ImagePreview } from '@/shared/ui/image-preview'

import { CLIENT_CAPABILITIES, CLIENT_PREVIEWS, EXTERNAL_LINKS, INDEX_SCREENSHOTS } from './indexData'
import { lerp, useElementScrollProgress, useMultiElementScrollProgress } from './useIndexMotion'

const props = defineProps<{
  isDesktop: boolean
  isReduced: boolean
}>()

const router = useRouter()
const { openObsStore } = useObsStoreNavigation()
const readyObsCount = computed(() => getReadyComponentsCount())

// ---- 标题与三组展区共享单一 rAF 滚动进度追踪 ----
type RowIndex = 0 | 1 | 2
const headingEl = useTemplateRef<HTMLElement>('headingEl')
const headingScroll = useElementScrollProgress(headingEl, {
  enterStartRatio: 0.96,
  enterEndRatio: 0.58,
})

const { setEl: setRowEl, states: rowStates } = useMultiElementScrollProgress(3, {
  enterStartRatio: 0.98,
  enterEndRatio: 0.45,
})

function headingStyle() {
  if (props.isReduced) return undefined
  const t = headingScroll.easedEnter
  const y = lerp(24, 0, t)
  return {
    transform: `translate3d(0, ${y.toFixed(1)}px, 0)`,
    opacity: lerp(0.15, 1, t).toFixed(3),
  }
}

function copyStyle(index: RowIndex, side: 'left' | 'right') {
  if (props.isReduced) return undefined
  const st = rowStates.value[index]
  const t = st.easedEnter
  const dir = side === 'left' ? -1 : 1
  const x = props.isDesktop ? lerp(dir * 34, 0, t) : 0
  const y = lerp(22, 0, t) + st.center * (props.isDesktop ? -10 : -4)
  return {
    transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`,
    opacity: lerp(0.18, 1, t).toFixed(3),
  }
}

function stageStyle(index: RowIndex, side: 'left' | 'right') {
  if (props.isReduced) return undefined
  const st = rowStates.value[index]
  const t = st.easedEnter
  const dir = side === 'left' ? -1 : 1
  const x = props.isDesktop ? lerp(dir * 38, 0, t) : 0
  const y = st.center * (props.isDesktop ? 32 : 14)
  const scale = lerp(props.isDesktop ? 0.92 : 0.96, 1, t)
  const rx = props.isDesktop ? lerp(9.5, 0, t) : lerp(4, 0, t)
  const ry = props.isDesktop ? lerp(-dir * 6.5, 0, t) : 0
  return {
    transform: `perspective(1350px) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`,
    opacity: lerp(0.25, 1, t).toFixed(3),
  }
}

// ---- 展区 1：OBS 场景编辑器真实实景视角切换 ----
type ObsStageView = 'editor' | 'broadcast'
const obsStageView = ref<ObsStageView>('editor')

// ---- 展区 3：客户端 3 张真实实拍切换 ----
type ClientTabId = 'fetcher' | 'auto' | 'vts'
const clientTab = ref<ClientTabId>('fetcher')
const activeClientPreview = computed(
  () => CLIENT_PREVIEWS.find((item) => item.id === clientTab.value) ?? CLIENT_PREVIEWS[0],
)
</script>

<template>
  <section
    id="flagship"
    class="relative py-16 sm:py-24"
  >
    <div class="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
      <div
        ref="headingEl"
        class="max-w-2xl will-change-transform"
        :style="headingStyle()"
      >
        <h2 class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          三大核心模块，覆盖直播内外
        </h2>
        <p class="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
          涵盖直播画面编排、个人主页搭建与本地桌面端支持，以下均为真实界面实景。
        </p>
      </div>

      <div class="mt-14 space-y-20 lg:space-y-28">
        <!-- ==================== 展区 1：OBS 场景编辑器（左文右实景舞台） ==================== -->
        <div
          :ref="(el) => setRowEl(0, el)"
          class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
        >
          <div
            class="lg:col-span-5 flex flex-col items-start will-change-transform"
            :style="copyStyle(0, 'left')"
          >
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                <Clapperboard class="size-4" />
                OBS 场景编辑器
              </span>
              <span class="rounded-full bg-brand/12 px-2 py-0.5 text-[10px] font-semibold text-brand">
                单源多场景
              </span>
            </div>

            <h3 class="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              浏览器里编排多场景，OBS 只贴一个源
            </h3>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
              在浏览器中自由拖拽图层、分组嵌套并设置圆角与异形遮罩。可将弹幕机、歌单、点播、投票与 {{ readyObsCount }} 款独立挂件直接嵌入画布，配合客户端或 OBS WebSocket 随场景自动切换。
            </p>

            <ul class="mt-5 space-y-2 text-xs sm:text-sm text-muted-foreground">
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-brand shrink-0" />
                <span>全局常驻层 + 多场景淡入/滑动/缩放转场</span>
              </li>
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-brand shrink-0" />
                <span>共享或独立实例配置，Alt+点击穿透选中底层图层</span>
              </li>
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-brand shrink-0" />
                <span>一键写入本地 OBS 浏览器源，无需反复复制链接</span>
              </li>
            </ul>

            <div class="mt-6 flex flex-wrap items-center gap-2.5">
              <Button
                class="gap-1"
                @click="router.push({ name: 'manage-obsSceneEditor' })"
              >
                打开场景编辑器
                <ArrowUpRight class="size-3.5" />
              </Button>
              <Button
                variant="outline"
                @click="openObsStore()"
              >
                逛逛 OBS 组件库
              </Button>
            </div>
          </div>

          <div class="lg:col-span-7 relative">
            <div
              class="will-change-transform overflow-hidden rounded-2xl border border-border bg-card/94 shadow-xl backdrop-blur-md"
              :style="stageStyle(0, 'right')"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                <div
                  class="inline-flex items-center gap-1 rounded-lg bg-background/80 p-0.5 ring-1 ring-border/75"
                  role="group"
                  aria-label="切换 OBS 场景编辑器展示视角"
                >
                  <button
                    type="button"
                    :aria-pressed="obsStageView === 'editor'"
                    class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                    :class="
                      obsStageView === 'editor'
                        ? 'bg-brand text-brand-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    @click="obsStageView = 'editor'"
                  >
                    编辑器全貌
                  </button>
                  <button
                    type="button"
                    :aria-pressed="obsStageView === 'broadcast'"
                    class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                    :class="
                      obsStageView === 'broadcast'
                        ? 'bg-brand text-brand-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    @click="obsStageView = 'broadcast'"
                  >
                    聚焦播出画面
                  </button>
                </div>

                <span class="text-[11px] text-muted-foreground">真实界面实拍</span>
              </div>

              <div
                class="relative aspect-[1180/720] w-full overflow-hidden transition-colors duration-200"
                :class="obsStageView === 'broadcast' ? 'bg-[#0B0E15]' : 'bg-inset'"
              >
                <ImagePreview
                  :src="INDEX_SCREENSHOTS.obsSceneEditor"
                  alt="VTsuru OBS 单源多场景编辑器完整界面"
                  :transform="false"
                  wrapper-class="absolute inset-0"
                >
                  <template #default="{ open }">
                    <button
                      type="button"
                      :aria-label="obsStageView === 'editor' ? '放大查看 OBS 场景编辑器完整界面' : '放大查看 OBS 场景编辑器原图'"
                      class="group relative block size-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                      @click="open()"
                    >
                      <img
                        :src="INDEX_SCREENSHOTS.obsSceneEditor"
                        alt="VTsuru OBS 单源多场景编辑器完整界面"
                        loading="lazy"
                        class="size-full object-contain bg-white transition-opacity duration-200"
                        :class="obsStageView === 'editor' ? 'opacity-100' : 'opacity-0'"
                      />

                      <div
                        class="absolute inset-0 flex items-center justify-center p-4 sm:p-6 transition-opacity duration-200"
                        :class="obsStageView === 'broadcast' ? 'opacity-100' : 'opacity-0 pointer-events-none'"
                        :aria-hidden="obsStageView !== 'broadcast'"
                      >
                        <div class="relative aspect-video w-full max-w-[680px] overflow-hidden rounded-lg ring-1 ring-white/15 shadow-2xl">
                          <img
                            :src="INDEX_SCREENSHOTS.obsSceneEditor"
                            alt="杂谈直播间单源播出画面预览"
                            loading="lazy"
                            class="obs-broadcast-crop absolute max-w-none"
                          />
                        </div>
                      </div>

                      <span class="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md bg-zinc-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm opacity-90 transition-opacity group-hover:opacity-100">
                        <Maximize2 class="size-3.5" />
                        放大原图
                      </span>
                    </button>
                  </template>
                </ImagePreview>
              </div>

              <!-- 底部状态条（置于画幅底栏内，不悬浮遮挡内容） -->
              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-card/85 px-4 py-2.5 text-[11px]">
                <span class="text-muted-foreground">多子场景、全局常驻层与本地 OBS 一键同步</span>
                <span class="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  <span class="size-1.5 rounded-full bg-emerald-500" />
                  OBS WebSocket 双向联动
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- ==================== 展区 2：可视化主页装修（左实景舞台右文，交替节奏） ==================== -->
        <div
          :ref="(el) => setRowEl(1, el)"
          class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
        >
          <div class="lg:col-span-7 lg:order-1 order-2 relative">
            <div
              class="will-change-transform overflow-hidden rounded-2xl border border-border bg-card/94 shadow-xl backdrop-blur-md"
              :style="stageStyle(1, 'left')"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                <span class="text-xs font-semibold text-foreground">可视化主页编辑器实景</span>
                <span class="text-[11px] text-muted-foreground">{{ BLOCK_TYPES.length }} 种积木 · Bento 网格</span>
              </div>

              <div class="relative overflow-hidden bg-inset">
                <ImagePreview
                  :src="INDEX_SCREENSHOTS.userPageBuilder"
                  alt="VTsuru 可视化主页编辑器完整界面"
                >
                  <template #default="{ open }">
                    <button
                      type="button"
                      aria-label="放大查看可视化主页编辑器界面"
                      class="group relative block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      @click="open()"
                    >
                      <img
                        :src="INDEX_SCREENSHOTS.userPageBuilder"
                        alt="VTsuru 可视化主页编辑器完整界面"
                        loading="lazy"
                        class="aspect-[16/10] w-full object-cover object-top"
                      />
                      <span class="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md bg-zinc-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm opacity-90 transition-opacity group-hover:opacity-100">
                        <Maximize2 class="size-3.5" />
                        放大看编辑器原图
                      </span>
                    </button>
                  </template>
                </ImagePreview>
              </div>

              <!-- 底部能力标签条（取代原遮挡按钮的浮动粉色胶囊） -->
              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-card/85 px-4 py-2.5 text-[11px]">
                <span class="text-muted-foreground">OC 设定集 · 约稿价目 · 歌单日程 · 声按钮语音板</span>
                <span class="inline-flex items-center gap-1.5 font-semibold text-pink-600 dark:text-pink-400">
                  <Sparkles class="size-3.5" />
                  Google Fonts · 定时显隐 · JSON 模板
                </span>
              </div>
            </div>
          </div>

          <div
            class="lg:col-span-5 lg:order-2 order-1 flex flex-col items-start will-change-transform"
            :style="copyStyle(1, 'right')"
          >
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-500">
                <LayoutGrid class="size-4" />
                可视化个人主页装修
              </span>
              <span class="rounded-full bg-pink-500/12 px-2 py-0.5 text-[10px] font-semibold text-pink-600 dark:text-pink-400">
                {{ BLOCK_TYPES.length }} 种积木区块
              </span>
            </div>

            <h3 class="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              高自由度的 Bento 风格个人主页
            </h3>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
              支持多子页面、Bento 跨列网格、开播/定时自动显隐与完整字体库。除常规链接与相册外，内置 OC 设定集、约稿价目表、声按钮语音板，并支持自定义 Vue 代码区块。
            </p>

            <ul class="mt-5 space-y-2 text-xs sm:text-sm text-muted-foreground">
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-pink-500 shrink-0" />
                <span>内置 OC 三视图色卡、约稿排单价目与可试听语音板</span>
              </li>
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-pink-500 shrink-0" />
                <span>直连直播状态、10 套日程表、6 套歌单、弹幕投票与排队</span>
              </li>
              <li
                v-reveal="'row'"
                class="flex items-center gap-2"
              >
                <CheckCircle2 class="size-4 text-pink-500 shrink-0" />
                <span>支持 JSON 导入导出、个人模板保存与新标签草稿预览</span>
              </li>
            </ul>

            <div class="mt-6 flex flex-wrap items-center gap-2.5">
              <Button
                class="gap-1"
                @click="router.push({ name: 'manage-userPageBuilder' })"
              >
                打开主页编辑器
                <ArrowUpRight class="size-3.5" />
              </Button>
              <Button
                variant="outline"
                @click="router.push('/@Megghy')"
              >
                查看示例主页
              </Button>
            </div>
          </div>
        </div>

        <!-- ==================== 展区 3：VTsuru 桌面客户端全生态（左文右真实实拍舞台） ==================== -->
        <div
          :ref="(el) => setRowEl(2, el)"
          class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
        >
          <div
            class="lg:col-span-5 flex flex-col items-start will-change-transform"
            :style="copyStyle(2, 'left')"
          >
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Monitor class="size-4" />
                VTsuru 桌面客户端
              </span>
              <span class="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                Tauri 本地轻量运行
              </span>
            </div>

            <h3 class="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              开播推流、自动回复、VTS 联动与本地字幕
            </h3>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
              补齐浏览器端无法直接执行的本地能力：开关播 OBS 推流、模板与 JS 脚本自动化、弹幕签到、透明桌面浮窗、VTube Studio 热键触发以及本地实时语音转写字幕。
            </p>

            <div class="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
              <div
                v-for="cap in CLIENT_CAPABILITIES"
                :key="cap.id"
                v-reveal="'card'"
                class="flex items-start gap-2 rounded-lg border border-border/80 bg-card/90 p-2.5 backdrop-blur-sm"
              >
                <component
                  :is="cap.icon"
                  class="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                />
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-foreground">{{ cap.title }}</div>
                  <p class="mt-0.5 text-[11px] leading-snug text-muted-foreground line-clamp-2">{{ cap.desc }}</p>
                </div>
              </div>
            </div>

            <div class="mt-6 flex flex-wrap items-center gap-2.5">
              <Button
                class="gap-1.5"
                @click="router.push({ name: 'client-download' })"
              >
                <Download class="size-3.5" />
                下载桌面客户端
              </Button>
              <Button
                variant="outline"
                class="gap-1.5"
                @click="router.push({ name: 'docs-article', params: { slug: ['getting-started', 'client-guide'] } })"
              >
                <FileText class="size-3.5" />
                使用说明
              </Button>
              <Button
                variant="outline"
                class="gap-1.5"
                as-child
              >
                <a
                  :href="EXTERNAL_LINKS.clientRepo"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Code2 class="size-3.5" />
                  客户端代码
                </a>
              </Button>
              <Button
                variant="outline"
                class="gap-1.5"
                as-child
              >
                <a
                  :href="EXTERNAL_LINKS.clientWebLogic"
                  target="_blank"
                  rel="noreferrer"
                >
                  前端源码
                </a>
              </Button>
            </div>
          </div>

          <div class="lg:col-span-7 relative">
            <div
              class="will-change-transform overflow-hidden rounded-2xl border border-border bg-card/94 shadow-xl backdrop-blur-md"
              :style="stageStyle(2, 'right')"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-4 py-2.5">
                <div
                  class="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="切换客户端实拍界面"
                >
                  <button
                    v-for="tab in CLIENT_PREVIEWS"
                    :key="tab.id"
                    type="button"
                    :aria-pressed="clientTab === tab.id"
                    class="rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer"
                    :class="
                      clientTab === tab.id
                        ? 'border-amber-500/60 bg-amber-500/12 font-semibold text-amber-700 dark:text-amber-300'
                        : 'border-border bg-background/80 text-muted-foreground hover:text-foreground'
                    "
                    @click="clientTab = tab.id"
                  >
                    {{ tab.label }}
                  </button>
                </div>
                <span class="text-[11px] text-muted-foreground">客户端实拍 · 点击放大</span>
              </div>

              <div class="relative overflow-hidden bg-inset">
                <ImagePreview
                  :src="activeClientPreview.src"
                  :alt="`VTsuru 桌面客户端 - ${activeClientPreview.label}`"
                >
                  <template #default="{ open }">
                    <button
                      type="button"
                      :aria-label="`放大查看 VTsuru 客户端 - ${activeClientPreview.label}`"
                      class="group relative block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      @click="open()"
                    >
                      <img
                        :src="activeClientPreview.src"
                        :alt="`VTsuru 桌面客户端 - ${activeClientPreview.label}`"
                        loading="lazy"
                        class="aspect-[16/10] w-full object-cover object-top"
                      />
                      <span class="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md bg-zinc-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm opacity-90 transition-opacity group-hover:opacity-100">
                        <Maximize2 class="size-3.5" />
                        放大原图
                      </span>
                    </button>
                  </template>
                </ImagePreview>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-card/85 px-4 py-2.5 text-[11px]">
                <span class="text-muted-foreground">{{ activeClientPreview.summary }}</span>
                <span class="inline-flex shrink-0 items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                  <Radio class="size-3.5" />
                  本地 RPC · EventFetcher · VTS 联动
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 精确裁剪 obs-scene-editor.png (1180×720) 内部 624×351 直播画布区域 */
.obs-broadcast-crop {
  width: calc(1180 / 624 * 100%);
  left: calc(-258 / 624 * 100%);
  top: calc(-255.5 / 351 * 100%);
}
</style>
