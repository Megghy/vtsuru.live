<script setup lang="ts">
import { ArrowUp, ArrowUpRight, Coins, ExternalLink, LifeBuoy, Sparkles } from 'lucide-vue-next'
import { computed, useTemplateRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import { useObsStoreNavigation } from '@/apps/obs-store/useObsStoreNavigation'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { Button } from '@/shared/ui/button'

import { EXTERNAL_LINKS } from './indexData'
import { lerp, useElementScrollProgress } from './useIndexMotion'

const props = defineProps<{
  isReduced: boolean
}>()

const emit = defineEmits<{
  openAudience: []
}>()

const router = useRouter()
const { resolveObsStoreRoute } = useObsStoreNavigation()
const obsStoreRoute = computed(() => resolveObsStoreRoute())
const ctaCardEl = useTemplateRef<HTMLElement>('ctaCardEl')
const wordmarkEl = useTemplateRef<HTMLElement>('wordmarkEl')
const ctaScroll = useElementScrollProgress(ctaCardEl, {
  enterStartRatio: 1.0,
  enterEndRatio: 0.62,
})
const wordmarkScroll = useElementScrollProgress(wordmarkEl, {
  enterStartRatio: 1.02,
  enterEndRatio: 0.72,
})

// 收尾宣言带随滚入微微撑正展开
const ctaCardStyle = computed(() => {
  if (props.isReduced) return undefined
  const t = ctaScroll.easedEnter
  const scale = lerp(0.93, 1, t)
  const y = lerp(34, 0, t)
  const rx = lerp(7, 0, t)
  return {
    transform: `perspective(1200px) translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${rx.toFixed(2)}deg)`,
    opacity: lerp(0.24, 1, t).toFixed(3),
  }
})

// 全幅巨型 Wordmark 随滚入从底边遮罩升起并微幅展开
const wordmarkStyle = computed(() => {
  if (props.isReduced) return undefined
  const t = wordmarkScroll.easedEnter
  const yPct = lerp(42, 0, t)
  const scale = lerp(0.96, 1, t)
  return {
    transform: `translate3d(0, ${yPct.toFixed(1)}%, 0) scale(${scale.toFixed(3)})`,
    opacity: lerp(0.15, 1, t).toFixed(3),
  }
})

// 内部柔和暖光带随滚动横扫
const sheenStyle = computed(() => {
  if (props.isReduced) return undefined
  const x = lerp(-45, 55, ctaScroll.pass)
  return {
    transform: `translate3d(${x.toFixed(1)}%, 0, 0) skewX(-18deg)`,
  }
})

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: props.isReduced ? 'auto' : 'smooth' })
}
</script>

<template>
  <footer class="border-t border-border/75 bg-background/88 backdrop-blur-md">
    <div class="mx-auto w-full max-w-[1320px] px-4 pt-16 pb-10 sm:px-6 lg:px-8">
      <!-- 温暖宽幅收尾宣言块 -->
      <div
        ref="ctaCardEl"
        class="relative overflow-hidden rounded-3xl border border-border/85 bg-gradient-to-br from-brand/12 via-card/95 to-pink-500/12 p-7 sm:p-10 lg:p-12 will-change-transform"
        :style="ctaCardStyle"
      >
        <div
          class="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-brand/10 to-transparent will-change-transform"
          :style="sheenStyle"
          aria-hidden="true"
        />

        <div class="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div class="max-w-2xl">
            <h2 class="text-2xl font-black tracking-[-0.03em] text-foreground leading-[1.14] sm:text-4xl">
              开始配置你的直播间与个人主页
            </h2>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              可以只接入单个 OBS 组件与直播日程，也可以完整搭建包含 OC 设定、约稿价目与歌单的个人主页。
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              size="lg"
              class="gap-1.5"
              @click="router.push({ name: 'manage-index' })"
            >
              <Sparkles class="size-4" />
              {{ isLoggedIn ? '进入主播后台' : '立即开始使用' }}
              <ArrowUpRight class="size-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              class="gap-1.5"
              @click="emit('openAudience')"
            >
              <Coins class="size-4 text-pink-500" />
              观众查积分
            </Button>
          </div>
        </div>

        <div class="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
          <span class="inline-flex items-center gap-1.5">
            <LifeBuoy class="size-3.5 text-brand shrink-0" />
            <span>个人势或小 V 在配置 OBS、搭建主页或使用直播工具时遇到问题，可免费协助排查。</span>
          </span>
          <RouterLink
            :to="{ name: 'support' }"
            class="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-brand shrink-0"
          >
            <span>查看免费技术支持说明</span>
            <ArrowUpRight class="size-3.5" />
          </RouterLink>
        </div>
      </div>

      <!-- 结构化链接栏 -->
      <div
        v-reveal="'section'"
        class="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-10"
      >
        <div class="flex flex-col justify-between gap-6 lg:col-span-5 lg:pr-10">
          <div class="space-y-3.5">
            <div class="flex items-center gap-3">
              <span class="flex size-10 items-center justify-center rounded-xl bg-brand/12 ring-1 ring-brand/25 shrink-0">
                <vtb class="size-5" />
              </span>
              <div>
                <div class="text-sm font-bold tracking-tight text-foreground">VTSURU.LIVE</div>
                <div class="text-xs text-muted-foreground">
                  BY
                  <a
                    :href="EXTERNAL_LINKS.authorBili"
                    target="_blank"
                    rel="noreferrer"
                    class="font-semibold text-foreground transition-colors hover:text-brand"
                  >
                    Megghy
                  </a>
                </div>
              </div>
            </div>
            <p class="max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              OBS 互动挂件、歌单点歌、直播日程与自定义个人主页，按需取用，开箱即用。
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <a
              :href="COMMUNITY_INFO.qqGroupJoinUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card/80 px-3 py-1.5 font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <span>交流群 {{ COMMUNITY_INFO.qqGroupNumber }}</span>
              <ExternalLink class="size-3 opacity-60" />
            </a>
            <a
              :href="EXTERNAL_LINKS.clientRepo"
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card/80 px-3 py-1.5 font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <span>GitHub</span>
              <ExternalLink class="size-3 opacity-60" />
            </a>
          </div>
        </div>

        <nav
          aria-label="页脚链接"
          class="grid grid-cols-2 gap-x-8 gap-y-8 text-[13px] sm:grid-cols-3 lg:col-span-7 lg:gap-x-10"
        >
          <div class="flex flex-col gap-2.5">
            <div class="mb-1 text-xs font-semibold tracking-wide text-foreground">功能与工具</div>
            <RouterLink
              :to="{ name: 'docs-index' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              使用文档
            </RouterLink>
            <RouterLink
              :to="{ name: 'live-directory' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              直播与关注
            </RouterLink>
            <RouterLink
              :to="obsStoreRoute"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              OBS 组件库
            </RouterLink>
            <RouterLink
              :to="{ name: 'client-download' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              下载客户端
            </RouterLink>
          </div>

          <div class="flex flex-col gap-2.5">
            <div class="mb-1 text-xs font-semibold tracking-wide text-foreground">示例与相关站点</div>
            <RouterLink
              to="/@Megghy"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              示例主页
            </RouterLink>
            <a
              :href="EXTERNAL_LINKS.vstock"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>VStock 虚拟股市</span>
              <ExternalLink class="size-3 opacity-60" />
            </a>
            <a
              :href="EXTERNAL_LINKS.huanxing"
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>幻星平台</span>
              <ExternalLink class="size-3 opacity-60" />
            </a>
          </div>

          <div class="flex flex-col gap-2.5 col-span-2 sm:col-span-1">
            <div class="mb-1 text-xs font-semibold tracking-wide text-foreground">服务与关于</div>
            <RouterLink
              :to="{ name: isLoggedIn ? 'manage-feedback' : 'feedback' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              工单与反馈
            </RouterLink>
            <RouterLink
              :to="{ name: 'support' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              技术支持
            </RouterLink>
            <RouterLink
              :to="{ name: 'about' }"
              class="text-muted-foreground transition-colors hover:text-foreground"
            >
              关于
            </RouterLink>
          </div>
        </nav>
      </div>

      <!-- 全幅巨型 Wordmark 收尾 + 温暖脚注与回顶按钮 -->
      <div class="mt-10 border-t border-foreground/15 pt-8">
        <div
          ref="wordmarkEl"
          class="footer-wordmark-wrap select-none overflow-hidden"
          aria-hidden="true"
        >
          <div
            class="footer-wordmark font-black tracking-[-0.048em] leading-[0.88] text-foreground origin-bottom will-change-transform"
            :style="wordmarkStyle"
          >
            VTSURU.LIVE
          </div>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>面向 B 站主播与虚拟主播的直播工具与主页平台</span>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground shadow-xs transition-colors duration-200 hover:border-foreground/30 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            @click="scrollToTop"
          >
            <span>回到顶部</span>
            <ArrowUp class="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.footer-wordmark-wrap {
  container-type: inline-size;
  width: 100%;
}

.footer-wordmark {
  font-size: calc(100cqi / 6.08);
  white-space: nowrap;
}
</style>
