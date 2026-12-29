<script setup lang="ts">
import { PlugZap, Radio, RefreshCw, Unplug } from 'lucide-vue-next'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  type EventTypeOptionDto,
  kickWsSession,
  type WsSessionInfo,
} from '@/api/webhookEndpoint'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { getUserErrorMessage } from '@/shared/utils'

import RealtimeFilterSummaryBadges from './RealtimeFilterSummaryBadges.vue'

const props = defineProps<{
  sessions: WsSessionInfo[]
  maxSessions: number
  loading: boolean
  error?: string | null
  eventTypeOptions?: EventTypeOptionDto[]
}>()

const emit = defineEmits<{
  refresh: []
  kicked: [sessionId: string]
}>()

const kickingId = ref<string | null>(null)

function formatTime(ts?: number | null) {
  if (!ts) return '—'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

async function handleKick(session: WsSessionInfo) {
  kickingId.value = session.sessionId
  try {
    await kickWsSession(session.sessionId)
    emit('kicked', session.sessionId)
    toast.success(`已断开 ${session.apiKeyName} 的连接`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '断开连接失败'))
  } finally {
    kickingId.value = null
  }
}
</script>

<template>
  <Card v-reveal="'section'">
    <CardHeader class="flex-row items-center justify-between gap-2 space-y-0">
      <div class="flex items-center gap-2">
        <Radio class="size-4 text-primary" />
        <CardTitle>在线 WebSocket 连接</CardTitle>
        <Badge
          variant="secondary"
          size="xs"
          class="tabular-nums"
        >
          {{ props.sessions.length }} / {{ props.maxSessions }}
        </Badge>
      </div>
      <Button
        variant="outline"
        size="xs"
        :disabled="props.loading"
        @click="emit('refresh')"
      >
        <RefreshCw
          class="size-3.5 mr-1"
          :class="{ 'animate-spin': props.loading }"
        />
        刷新
      </Button>
    </CardHeader>

    <CardContent>
      <MotionContentSwap
        :swap-key="props.loading && props.sessions.length === 0 ? 'loading' : 'ready'"
        variant="fade"
      >
        <PageSkeleton
          v-if="props.loading && props.sessions.length === 0"
          variant="rows"
          :count="2"
        />

        <div
          v-else-if="props.error"
          class="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive flex-between gap-2"
        >
          <span>{{ props.error }}</span>
          <Button
            variant="outline"
            size="xs"
            @click="emit('refresh')"
          >
            重试
          </Button>
        </div>

        <Empty
          v-else-if="props.sessions.length === 0"
          description="当前无在线外部 WebSocket 连接"
        />

        <div
          v-else
          class="space-y-2.5"
        >
          <div
            v-for="session in props.sessions"
            :key="session.sessionId"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/20"
          >
            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <PlugZap class="size-3.5 text-emerald-500 shrink-0" />
                <span class="text-xs font-semibold text-foreground truncate">{{ session.apiKeyName }}</span>
                <Badge
                  variant="outline"
                  size="xs"
                  class="font-mono uppercase"
                >
                  {{ session.format }}
                </Badge>
                <code class="text-[11px] font-mono text-muted-foreground">
                  {{ session.clientIp }}
                </code>
              </div>

              <RealtimeFilterSummaryBadges
                :filter="session.filter"
                :event-type-options="props.eventTypeOptions"
              />

              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                <span>接入时间：{{ formatTime(session.connectedAt) }}</span>
                <span>已推送：{{ session.sentFrames }} 帧</span>
                <span :class="{ 'text-destructive font-medium': session.droppedFrames > 0 }">
                  丢帧：{{ session.droppedFrames }}
                </span>
                <span>最新序号：#{{ session.lastSeq }}</span>
              </div>
            </div>

            <div class="shrink-0">
              <Popconfirm
                title="断开该 WebSocket 连接？"
                description="客户端若启用自动重连且密钥仍有效，可能会重新建立连接。"
                positive-text="断开"
                align="end"
                @confirm="handleKick(session)"
              >
                <Button
                  variant="outline"
                  size="xs"
                  class="text-destructive hover:bg-destructive/10"
                  :disabled="kickingId === session.sessionId"
                >
                  <Unplug class="size-3.5 mr-1" />
                  断开
                </Button>
              </Popconfirm>
            </div>
          </div>
        </div>
      </MotionContentSwap>
    </CardContent>
  </Card>
</template>
