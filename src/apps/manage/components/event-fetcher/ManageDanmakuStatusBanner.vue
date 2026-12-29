<script setup lang="ts">
import { AlertTriangle, ShieldAlert } from 'lucide-vue-next'
import { computed, getCurrentInstance, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { BiliAuthCodeStatusType } from '@/api/generated/model'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useWebAutoRecorder } from '@/domains/danmaku/useWebAutoRecorder'
import { isTauri } from '@/shared/config'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Separator } from '@/shared/ui/separator'
import { Switch } from '@/shared/ui/switch'
import { Tag } from '@/shared/ui/tag'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const accountInfo = useAccount()
const router = useRouter()
const client = useDanmakuClient()
const autoRecorder = useWebAutoRecorder()
const inTauri = isTauri()
const consumerId = `manage-banner-${getCurrentInstance()?.uid ?? Math.random().toString(36).slice(2)}`

const authCodeLabel = computed(() => {
  switch (accountInfo.value?.biliAuthCodeStatus) {
    case BiliAuthCodeStatusType.Active:
      return '身份码有效'
    case BiliAuthCodeStatusType.Inactive:
      return '身份码需更新'
    case BiliAuthCodeStatusType.Notfound:
      return '身份码未绑定'
    default:
      return '身份码状态未知'
  }
})

const authCodeType = computed(() => {
  switch (accountInfo.value?.biliAuthCodeStatus) {
    case BiliAuthCodeStatusType.Active:
      return 'success' as const
    case BiliAuthCodeStatusType.Inactive:
      return 'error' as const
    default:
      return 'warning' as const
  }
})

const needsBind = computed(() => !accountInfo.value?.isBiliVerified)
const needsCodeUpdate = computed(
  () => accountInfo.value?.isBiliVerified && accountInfo.value?.biliAuthCodeStatus !== BiliAuthCodeStatusType.Active,
)

const recorderTagType = computed(() => {
  switch (autoRecorder.status) {
    case 'recording':
      return 'success' as const
    case 'standby':
    case 'follower':
      return 'info' as const
    case 'error':
      return 'error' as const
    case 'connecting':
      return 'warning' as const
    default:
      return 'default' as const
  }
})

onMounted(() => {
  if (!inTauri) {
    autoRecorder.acquireConsumer(consumerId)
  }
  void client.ensureOpenlive().catch(() => undefined)
})

onUnmounted(() => {
  if (!inTauri) {
    autoRecorder.releaseConsumer(consumerId)
  }
})

function goPanel() {
  void router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })
}
</script>

<template>
  <div class="mb-2.5">
    <Alert size="sm" v-if="needsBind" variant="warning" class="flex-between">
      <div class="flex items-center gap-2 text-xs">
        <AlertTriangle class="size-4 shrink-0" />
        <AlertDescription class="m-0">弹幕相关功能需要先绑定B站主播账号。</AlertDescription>
      </div>
      <Button size="xs" variant="outline" class="border-amber-500/30 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300" @click="goPanel">
        前往面板绑定
      </Button>
    </Alert>

    <Alert size="sm" v-else-if="needsCodeUpdate" variant="destructive" class="flex-between">
      <div class="flex items-center gap-2 text-xs">
        <ShieldAlert class="size-4 shrink-0" />
        <AlertDescription class="m-0">
          身份码状态异常（{{ authCodeLabel }}），实时弹幕可能无法正常工作。
        </AlertDescription>
      </div>
      <Button size="xs" variant="outline" class="border-destructive/30 hover:bg-destructive/20" @click="goPanel">
        更新身份码
      </Button>
    </Alert>

    <div
      v-else
      class="flex items-center gap-2 flex-wrap py-2 px-3 rounded-lg border border-border bg-muted/40 text-xs text-muted-foreground"
    >
      <Tag
        size="small"
        :type="authCodeType"
        :bordered="false"
      >
        {{ authCodeLabel }}
      </Tag>
      <Tag
        size="small"
        :type="client.connected ? 'success' : 'warning'"
        :bordered="false"
      >
        {{ client.connectionStatus }}
      </Tag>
      <span
        v-if="client.reconnectCount > 0"
        class="text-[11px]"
      >
        重连 {{ client.reconnectCount }} 次
      </span>
      <span
        v-if="!inTauri"
        class="text-[11px] text-muted-foreground/80"
      >
        后台标签页可能被浏览器休眠导致断连，建议保持页面前台或使用桌面客户端（<Button
          variant="link"
          size="xs"
          class="h-auto p-0 text-[11px] text-brand align-baseline"
          @click="router.push({ name: 'client-download' })"
        >下载桌面客户端</Button>）。
      </span>

      <template v-if="!inTauri">
        <Separator
          orientation="vertical"
          class="h-3.5 hidden sm:block ml-auto"
        />
        <div class="flex items-center gap-2 ml-auto sm:ml-0">
          <SimpleTooltip :content="autoRecorder.statusDetail">
            <Tag
              size="small"
              :type="recorderTagType"
              :bordered="false"
            >
              {{ autoRecorder.statusText }}
            </Tag>
          </SimpleTooltip>
          <SimpleTooltip :content="autoRecorder.enabled ? '关闭网页自动记录弹幕' : '开启网页自动记录弹幕'">
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] text-muted-foreground">自动记录</span>
              <Switch
                :model-value="autoRecorder.enabled"
                aria-label="自动记录直播弹幕"
                @update:model-value="autoRecorder.setEnabled(Boolean($event))"
              />
            </div>
          </SimpleTooltip>
        </div>
      </template>
    </div>
  </div>
</template>
