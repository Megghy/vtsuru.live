<script setup lang="ts">
import { Eye, LogOut, UserPlus } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import { exitDemoMode, isDemoAccount, leaveDemoToRegister } from '@/api/account'
import { Button } from '@/shared/ui/button'

const router = useRouter()

function goRegister() {
  leaveDemoToRegister((to) => void router.push(to))
}

function handleExit() {
  exitDemoMode()
}
</script>

<template>
  <div
    v-if="isDemoAccount"
    class="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-brand/10 text-foreground"
    role="status"
  >
    <div class="min-w-0 flex items-center gap-2 text-xs">
      <Eye class="size-3.5 shrink-0 text-brand" />
      <span class="truncate">
        <strong class="font-semibold">体验模式</strong>
        <span class="text-muted-foreground ml-1.5">已开放全部后台模块浏览，修改不会保存</span>
      </span>
    </div>

    <div class="shrink-0 flex items-center gap-1.5">
      <Button
        variant="brand"
        size="xs"
        class="gap-1"
        @click="goRegister"
      >
        <UserPlus class="size-3.5" />
        <span>免费注册</span>
      </Button>
      <Button
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground"
        @click="handleExit"
      >
        <LogOut class="size-3.5" />
        <span class="max-[520px]:hidden">退出体验</span>
      </Button>
    </div>
  </div>
</template>
