<script setup lang="ts">
import { ArrowUpRight, BookOpen, Home, LifeBuoy, MessageSquareText } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import FeedbackManage from '@/shared/components/FeedbackManage.vue'
import ThemeToggleButton from '@/shared/components/ThemeToggleButton.vue'
import { Button } from '@/shared/ui/button'

import '@/apps/web/styles/web-page.css'

const router = useRouter()
</script>

<template>
  <div class="min-h-screen bg-background text-foreground flex flex-col">
    <header class="sticky top-0 z-40 h-13 border-b border-border bg-background/88 backdrop-blur-md">
      <div class="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
        <RouterLink
          :to="{ name: 'index' }"
          class="inline-flex items-center gap-2 rounded-md px-1 py-0.5 hover:opacity-90 shrink-0"
        >
          <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-soft ring-1 ring-brand/25">
            <vtb class="size-4" />
          </span>
          <span class="text-sm font-bold tracking-tight text-foreground whitespace-nowrap">VTSURU</span>
          <span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <MessageSquareText class="size-3 shrink-0 text-brand" />
            <span>工单与反馈</span>
          </span>
        </RouterLink>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="xs"
            class="hidden sm:inline-flex gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'support' })"
          >
            <LifeBuoy class="size-3.5" />
            <span>技术支持</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="hidden sm:inline-flex gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'docs-index' })"
          >
            <BookOpen class="size-3.5" />
            <span>文档</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="hidden sm:inline-flex gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'index' })"
          >
            <Home class="size-3.5" />
            <span>首页</span>
          </Button>
          <ThemeToggleButton variant="ghost" />
          <Button
            size="xs"
            class="gap-1"
            @click="router.push({ name: isLoggedIn ? 'manage-feedback' : 'login', query: isLoggedIn ? undefined : { redirect: '/manage/feedback' } })"
          >
            <span>{{ isLoggedIn ? '工作台' : '登录' }}</span>
            <ArrowUpRight class="size-3.5" />
          </Button>
        </div>
      </div>
    </header>

    <main class="flex-1 w-full">
      <div
        v-reveal="'section'"
        class="web-page web-page--xl"
      >
        <FeedbackManage />
      </div>
    </main>
  </div>
</template>
