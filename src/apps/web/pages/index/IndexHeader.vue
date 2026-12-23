<script setup lang="ts">
import { ArrowUpRight, BookOpen, Download, Layers, Radio } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import { ACCOUNT, isLoggedIn } from '@/api/account'
import { WORKSPACE_LABELS, useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import { useObsStoreNavigation } from '@/apps/obs-store/useObsStoreNavigation'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import ThemeToggleButton from '@/shared/components/ThemeToggleButton.vue'
import { Button } from '@/shared/ui/button'

import type { IndexSectionId } from './useIndexMotion'

defineProps<{
  isScrolled: boolean
  scrollProgress: number
  activeSectionId: IndexSectionId
  liveCount: number
}>()

const router = useRouter()
const { openObsStore } = useObsStoreNavigation()
const { lastWorkspace, enterLastWorkspace } = useManageWorkspace()

const navAnchors = [
  { id: 'streamers', href: '#streamers', label: '正在开播' },
  { id: 'flagship', href: '#flagship', label: '核心能力' },
  { id: 'obs-widgets', href: '#obs-widgets', label: 'OBS 挂件' },
  { id: 'features', href: '#features', label: '全站功能' },
] as const

function scrollToTop() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}
</script>

<template>
  <header
    class="sticky top-0 z-40 transition-all duration-300"
    :class="
      isScrolled
        ? 'bg-background/82 backdrop-blur-lg border-b border-border/80 shadow-xs'
        : 'bg-transparent border-b border-transparent'
    "
  >
    <div
      class="mx-auto flex w-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 transition-[height] duration-300"
      :class="isScrolled ? 'h-13' : 'h-15'"
    >
      <button
        type="button"
        class="group inline-flex shrink-0 items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1 py-0.5 cursor-pointer"
        aria-label="返回顶部"
        @click="scrollToTop"
      >
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/12 ring-1 ring-brand/25 transition-transform duration-200 group-hover:scale-105"
          :class="isScrolled ? 'scale-95' : 'scale-100'"
        >
          <vtb class="size-5" />
        </span>
        <span class="flex flex-col leading-none whitespace-nowrap">
          <span class="text-sm font-bold tracking-tight text-foreground">VTSURU.LIVE</span>
          <span class="hidden xl:block text-[10px] text-muted-foreground mt-0.5">主播工具与互动工作台</span>
        </span>
      </button>

      <nav
        aria-label="页面导航"
        class="hidden xl:flex shrink-0 items-center gap-1 rounded-full p-1 transition-colors duration-200"
        :class="isScrolled ? 'bg-muted/55 ring-1 ring-border/70' : ''"
      >
        <a
          v-for="item in navAnchors"
          :key="item.href"
          :href="item.href"
          class="whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-all duration-200"
          :class="
            activeSectionId === item.id
              ? 'bg-card text-brand shadow-xs ring-1 ring-border/70 font-semibold'
              : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
          "
        >
          {{ item.label }}
        </a>
      </nav>

      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Button
          variant="ghost"
          class="hidden md:inline-flex whitespace-nowrap gap-1.5 text-muted-foreground hover:text-foreground"
          @click="openObsStore()"
        >
          <Layers class="size-3.5" />
          <span>OBS 组件</span>
        </Button>

        <Button
          variant="ghost"
          class="hidden md:inline-flex whitespace-nowrap gap-1.5 text-muted-foreground hover:text-foreground"
          @click="router.push({ name: 'client-download' })"
        >
          <Download class="size-3.5" />
          <span>客户端</span>
        </Button>

        <Button
          variant="ghost"
          class="hidden lg:inline-flex whitespace-nowrap gap-1.5 text-muted-foreground hover:text-foreground"
          @click="router.push({ name: 'docs-index' })"
        >
          <BookOpen class="size-3.5" />
          <span>文档</span>
        </Button>

        <Button
          variant="ghost"
          class="hidden sm:inline-flex whitespace-nowrap gap-1.5 text-muted-foreground hover:text-foreground"
          @click="router.push({ name: 'live-directory' })"
        >
          <Radio class="size-3.5" />
          <span>直播与关注</span>
        </Button>

        <ThemeToggleButton variant="ghost" />

        <Button
          :variant="isScrolled ? 'default' : 'outline'"
          class="gap-1 whitespace-nowrap"
          @click="isLoggedIn ? enterLastWorkspace() : router.push({ name: 'manage-index' })"
        >
          <span
            v-if="isLoggedIn"
            class="inline-flex items-center gap-1"
          >
            <span>进入{{ WORKSPACE_LABELS[lastWorkspace] }}</span>
            <span
              v-if="ACCOUNT.name"
              class="hidden md:inline max-w-[96px] truncate opacity-80 font-normal"
            >
              · {{ ACCOUNT.name }}
            </span>
          </span>
          <span v-else>进入主播后台</span>
          <ArrowUpRight class="size-3.5" />
        </Button>
      </div>
    </div>

    <!-- 顶部极细滚动进度条（现代浏览器走纯 CSS Scroll-Driven 合成线程，旧浏览器回退 JS 进度变量） -->
    <div
      class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
      aria-hidden="true"
    >
      <div
        class="header-scroll-bar h-full origin-left bg-gradient-to-r from-brand via-sky-400 to-pink-400/90 transition-opacity duration-200"
        :style="{
          '--scroll-progress': String(scrollProgress),
          opacity: isScrolled ? 0.9 : 0,
        }"
      />
    </div>
  </header>
</template>

<style scoped>
.header-scroll-bar {
  transform: scaleX(var(--scroll-progress, 0));
}

@keyframes header-scroll-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

@supports (animation-timeline: scroll()) {
  .header-scroll-bar {
    animation: header-scroll-progress linear both;
    animation-timeline: scroll(root block);
  }
}
</style>
