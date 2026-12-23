<script setup lang="ts">
import {
  AlertCircle,
  CircleCheck as CheckmarkCircle24Filled,
  Info as Info24Filled,
  Monitor,
  TriangleAlert as Warning24Filled,
  Zap as FlashCheckmark16Filled,
} from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { EventFetcherType } from '@/api/generated/model'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { isSafeUserErrorMessage } from '@/shared/utils/userError'

const accountInfo = useAccount()
const router = useRouter()
const state = computed(() => accountInfo.value?.eventFetcherState)

const eventFetcherVersionName = computed(() => {
  const current = state.value
  if (current?.type === EventFetcherType.OBS) {
    return 'OBS/网页端'
  } else if (current?.type === EventFetcherType.Application) {
    return '控制台应用'
  } else if (current?.type === EventFetcherType.Server) {
    return '旧连接方式'
  } else if (current?.type === EventFetcherType.Tauri) {
    return '桌面客户端'
  } else {
    return current?.version ?? '未知'
  }
})

const status = computed<'success' | 'warning' | 'offline' | 'not-bound'>(() => {
  if (!accountInfo.value?.isBiliVerified) {
    return 'not-bound'
  }
  const current = state.value
  if (current?.online === true) {
    if (!current.status || Object.keys(current.status).length === 0) {
      return 'success'
    }
    return 'warning'
  }
  return 'offline'
})

const statusIcon = computed(() => {
  switch (status.value) {
    case 'success':
      return CheckmarkCircle24Filled
    case 'warning':
      return Warning24Filled
    case 'not-bound':
      return AlertCircle
    default:
      return Monitor
  }
})

const statusText = computed(() => {
  if (status.value === 'not-bound') {
    return '请先绑定 B 站身份码'
  }
  if (status.value === 'success') {
    return accountInfo.value?.isServerFetcherOnline ? '托管监听运行中' : '客户端已连接'
  }
  if (status.value === 'warning') {
    const rawValues = state.value?.status ? Object.values(state.value.status) : []
    if (rawValues.length === 0) return '客户端版本过期'
    const safeMessages = rawValues
      .map((val) => (typeof val === 'string' ? val.trim() : ''))
      .filter((val) => isSafeUserErrorMessage(val))
    return safeMessages.length > 0 ? safeMessages.join('；') : '客户端状态异常'
  }
  return '未启动（网页与 OBS 源已可用，客户端为可选增强）'
})

const todayReceive = computed(() => state.value?.todayReceive ?? 0)

function goBindBili() {
  void router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })
}
</script>

<template>
  <div
    class="relative rounded-[10px] border border-border bg-card p-3 sm:px-3.5 sm:py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 transition-colors duration-200"
    :class="{
      'border-amber-500/30 bg-amber-500/5': status === 'not-bound' || status === 'warning',
    }"
  >
    <div class="flex-1 min-w-0 flex items-center gap-2.5">
      <component
        :is="statusIcon"
        class="size-5 shrink-0"
        :class="{
          'text-emerald-500': status === 'success',
          'text-amber-500': status === 'warning' || status === 'not-bound',
          'text-muted-foreground': status === 'offline',
        }"
      />
      <div class="flex-1 min-w-0 flex flex-col gap-0.5">
        <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground leading-tight">
          <span>桌面客户端 · 后台采集</span>
          <SimpleTooltip
            content="持续在后台记录 SC、上舰与弹幕事件（防止浏览器休眠断连），并提供推流码开播与自动操作。"
            content-class="max-w-xs"
          >
            <span class="inline-flex text-muted-foreground cursor-help">
              <component
                :is="Info24Filled"
                class="size-3.5"
              />
            </span>
          </SimpleTooltip>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground leading-snug">
          <span>{{ statusText }}</span>
          <SimpleTooltip
            v-if="status === 'success' && !accountInfo?.isServerFetcherOnline"
            content="当前采集客户端类型"
          >
            <Badge
              variant="secondary"
              size="xs"
              class="cursor-help gap-1"
            >
              <component
                :is="FlashCheckmark16Filled"
                class="size-3"
              />
              {{ eventFetcherVersionName }}
            </Badge>
          </SimpleTooltip>
        </div>
      </div>
    </div>

    <div
      v-if="status === 'success'"
      class="flex flex-col items-start sm:items-end gap-0.5 shrink-0 pl-7 sm:px-2"
    >
      <div class="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">今日接收</div>
      <div class="text-lg font-bold text-emerald-500 leading-none tabular-nums">{{ todayReceive }}</div>
    </div>

    <div class="flex gap-1.5 shrink-0 pl-7 sm:pl-0">
      <Button
        v-if="status === 'not-bound'"
        variant="outline"
        size="xs"
        @click="goBindBili"
      >
        前往绑定
      </Button>
      <template v-else-if="status === 'offline'">
        <Button
          variant="ghost"
          size="xs"
          @click="router.push({ name: 'docs-article', params: { slug: ['getting-started', 'client-guide'] } })"
        >
          指南
        </Button>
        <Button
          variant="outline"
          size="xs"
          @click="router.push({ name: 'client-download' })"
        >
          下载客户端
        </Button>
      </template>
    </div>
  </div>
</template>
