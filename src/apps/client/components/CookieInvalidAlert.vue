<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

import { useBiliCookie } from '../store/useBiliCookie'

const props = withDefaults(
  defineProps<{
    variant?: 'home' | 'fetcher'
  }>(),
  {
    variant: 'home',
  },
)
const biliCookie = useBiliCookie()
const router = useRouter()

const alertConfig = computed(() =>
  props.variant === 'home'
    ? {
        title: '需重新登录 B站账号',
        message: '检测到 B站登录凭据已失效，部分客户端功能将受限。',
      }
    : {
        title: '事件采集需要有效的 B站登录凭据',
        message: '请尽快同步或重新扫码登录，以保证直播间事件稳定采集。',
      },
)

const goToFetcher = () => {
  router.push({ name: 'client-fetcher' })
}

const goToSettings = () => {
  router.push({ name: 'client-settings' })
}
</script>

<template>
  <Alert
    v-if="biliCookie.hasBiliCookie && !biliCookie.isCookieValid"
    variant="destructive"
    class="w-full box-border"
  >
    <AlertTitle>{{ alertConfig.title }}</AlertTitle>
    <AlertDescription class="text-[13px] leading-relaxed text-foreground mt-1">
      <p>{{ alertConfig.message }}</p>
      <p>如果已经部署 CookieCloud，请尝试重新同步；否则请重新扫码登录。</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <Button @click="goToFetcher"> 前往事件采集 </Button>
        <Button
          variant="outline"
          @click="goToSettings"
        >
          账号设置
        </Button>
      </div>
    </AlertDescription>
  </Alert>
</template>
