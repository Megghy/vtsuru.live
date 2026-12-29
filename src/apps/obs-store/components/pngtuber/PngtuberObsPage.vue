<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { firstQueryValue } from '@/shared/obs/obsUrl'
import { normalizePngtuberState } from '@/domains/pngtuber/normalize'
import { DEFAULT_PNGTUBER_STATE } from '@/domains/pngtuber/types'
import type { PngtuberState } from '@/domains/pngtuber/types'
import { usePngtuberRuntime } from '@/domains/pngtuber/usePngtuberRuntime'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { getUserErrorMessage } from '@/shared/utils'

import PngtuberCollabPage from './PngtuberCollabPage.vue'
import PngtuberDisplay from './PngtuberDisplay.vue'
import PngtuberMicrophone from './PngtuberMicrophone.vue'

const route = useRoute()
const isCollabRoom = computed(() => Boolean(route.query.room))
const channel = computed(() => resolveObsSyncChannel(route.query.channel))
const debug = computed(() => 'debug' in route.query && firstQueryValue(route.query.debug) !== '0')
const bridge = useObsBridge<PngtuberState>({
  componentId: 'pngtuber',
  channelId: channel,
  defaultState: {} as PngtuberState,
  role: 'viewer',
})
const normalized = computed(() => {
  try {
    return { state: normalizePngtuberState(bridge.state.value), error: '' }
  } catch (error) {
    return { state: structuredClone(DEFAULT_PNGTUBER_STATE), error: getUserErrorMessage(error, '加载失败，请稍后重试') }
  }
})
const state = computed(() => normalized.value.state)
const live = usePngtuberRuntime(bridge.userId, channel)
const { runtime, connected, error: runtimeError } = live
const { isReady, errorMessage, userId } = bridge
const localVolume = ref(0)
const localSpeaking = ref(false)
const assetError = ref('')
const micError = ref('')
const micRef = ref<InstanceType<typeof PngtuberMicrophone> | null>(null)
const microphone = computed(() => state.value.inputMode === 'microphone')
const diagnosticError = computed(() => {
  const raw = normalized.value.error || errorMessage.value || runtimeError.value || assetError.value || micError.value
  return raw ? getUserErrorMessage(raw, '连接异常，请稍后重试') : ''
})

let micRetryTimer: ReturnType<typeof setTimeout> | undefined
let interactionListening = false

function removeInteractionRetry() {
  if (micRetryTimer !== undefined) {
    clearTimeout(micRetryTimer)
    micRetryTimer = undefined
  }
  if (interactionListening) {
    interactionListening = false
    window.removeEventListener('pointerdown', retryMicAfterGesture)
    window.removeEventListener('keydown', retryMicAfterGesture)
  }
}

function retryMicAfterGesture() {
  const mic = micRef.value
  if (!mic || !microphone.value || mic.isListening) {
    removeInteractionRetry()
    return
  }
  console.info('[PNGTuber OBS] 尝试恢复麦克风采集')
  void mic.startListening().then((ok) => {
    if (ok) {
      micError.value = ''
      removeInteractionRetry()
    }
  })
}

function scheduleMicRetry(reason: string) {
  micError.value = reason
  console.warn('[PNGTuber OBS] 麦克风自动启动失败，将等待用户交互或延迟重试:', reason)
  if (!interactionListening) {
    interactionListening = true
    window.addEventListener('pointerdown', retryMicAfterGesture, { once: true })
    window.addEventListener('keydown', retryMicAfterGesture, { once: true })
  }
  if (micRetryTimer === undefined) {
    micRetryTimer = setTimeout(() => {
      micRetryTimer = undefined
      retryMicAfterGesture()
    }, 2500)
  }
}

watch(
  () => micRef.value?.errorMessage,
  (err) => {
    if (microphone.value && err) {
      scheduleMicRetry(err)
    } else if (!err) {
      micError.value = ''
    }
  },
)

watch(
  () => micRef.value?.isListening,
  (listening) => {
    if (listening) {
      micError.value = ''
      removeInteractionRetry()
    }
  },
)

watch(microphone, (active) => {
  if (!active) removeInteractionRetry()
})

onBeforeUnmount(removeInteractionRetry)

function sample(volume: number, speaking: boolean) {
  localVolume.value = volume
  localSpeaking.value = speaking
}
function retry() {
  window.location.reload()
}
</script>

<template>
  <PngtuberCollabPage v-if="isCollabRoom" />
  <template v-else>
    <PngtuberDisplay
      :state="state"
      :is-speaking="microphone ? localSpeaking : runtime.isSpeaking"
      :volume="microphone ? localVolume : runtime.volume"
      :expression-id="runtime.expressionId"
      :muted="runtime.muted"
      :away="runtime.away"
      @asset-error="assetError = $event"
    />
  <div :class="{ diagnostics: debug }">
    <Card v-if="debug">
      <CardHeader class="pb-3">
        <CardTitle>PNGTuber · OBS 诊断</CardTitle>
      </CardHeader>
      <CardContent class="space-y-2 text-xs">
        <div>用户 {{ userId || '未指定' }} · 频道 {{ channel }} · 输入 {{ state.inputMode }}</div>
        <div>
          配置 {{ isReady ? '就绪' : '加载中' }} · 运行时 {{ connected ? '已连接' : '未连接' }} · 来源
          {{ runtime.source || '无' }}
        </div>
        <div>
          表情 {{ runtime.expressionId || state.defaultExpressionId }} · 音量
          {{ Math.round(microphone ? localVolume : runtime.volume) }} ·
          {{ runtime.muted ? '静音' : runtime.away ? '暂离' : '正常' }}
        </div>
        <Alert size="sm" variant="warning" v-if="diagnosticError">
          <AlertDescription class="m-0">
            {{ diagnosticError }}
          </AlertDescription>
        </Alert>
        <Alert size="sm" variant="warning" v-if="!userId">
          <AlertDescription class="m-0"> 缺少用户信息，请从管理页重新复制 OBS 源链接。 </AlertDescription>
        </Alert>
        <Alert size="sm" variant="info" v-if="state.inputMode === 'client' || state.inputMode === 'obs'">
          <AlertDescription class="m-0">
            需要启动 VTsuru 桌面客户端并启用同频道输入。OBS 模式还需在桌面客户端中连接 OBS。
          </AlertDescription>
        </Alert>
        <Alert size="sm" variant="info" v-if="state.inputMode === 'controller'">
          <AlertDescription class="m-0"> 请保持同频道管理页打开并启动麦克风。 </AlertDescription>
        </Alert>
        <Button
          variant="outline"
          @click="retry"
        >
          重新加载 / 重试连接
        </Button>
        <div class="text-[11px] text-muted-foreground">
          通过 OBS「交互」窗口选择设备；完成后恢复正常地址即可显示透明画面。
        </div>
      </CardContent>
    </Card>
    <div
      v-if="isReady && microphone && !normalized.error"
      :class="{ 'microphone-panel': debug }"
    >
      <PngtuberMicrophone
        ref="micRef"
        :key="`${userId}:${channel}`"
        :state="state"
        :muted="runtime.muted || runtime.away"
        :controls="debug"
        obs
        auto-start
        @sample="sample"
        @error="scheduleMicRetry"
      />
    </div>
    </div>
  </template>
</template>

<style scoped>
.diagnostics {
  position: fixed;
  z-index: 10;
  inset: 12px auto auto 12px;
  width: min(440px, calc(100vw - 24px));
  max-height: calc(100vh - 24px);
  overflow: auto;
  color: var(--foreground);
  background: var(--popover);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.microphone-panel {
  padding: 12px;
}
</style>
