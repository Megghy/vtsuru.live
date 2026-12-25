<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { computed } from 'vue'

import type { PngtuberState } from '@/domains/pngtuber/types'
import { useAudioReactive } from '@/domains/pngtuber/useAudioReactive'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { formatUserError } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    state: PngtuberState
    muted: boolean
    disabled?: boolean
    obs?: boolean
    controls?: boolean
    autoStart?: boolean
    advanced?: boolean
  }>(),
  { controls: true, advanced: true },
)
const emit = defineEmits<{
  change: [patch: Partial<PngtuberState>]
  sample: [volume: number, speaking: boolean]
  error: [message: string]
}>()

// OBS has its own storage key; browser-specific device IDs never enter bridge state.
const deviceId = useLocalStorage(props.obs ? 'pngtuber:obs:microphone' : 'pngtuber:manager:microphone', 'default')
const audio = useAudioReactive({
  threshold: () => props.state.threshold,
  closeThreshold: () => props.state.closeThreshold,
  attackDelay: () => props.state.attackDelay,
  gain: () => props.state.gain,
  releaseDelay: () => props.state.releaseDelay,
  noiseSuppression: () => props.state.noiseSuppression,
  muted: () => props.muted,
  deviceId,
  autoStart: props.autoStart,
  onVolume: (volume, speaking) => emit('sample', volume, speaking),
})
const {
  isListening,
  isStarting,
  isCalibrating,
  smoothedVolume,
  isSpeaking,
  deviceList,
  errorMessage,
  permissionState,
} = audio

// This component also runs in OBS, where a message provider is not guaranteed.
async function calibrate() {
  try {
    emit('change', await audio.calibrateNoise())
  } catch (error) {
    emit('error', formatUserError('噪声校准失败', error))
  }
}

const currentDeviceLabel = computed(() => {
  return deviceList.value.find((d) => d.deviceId === deviceId.value)?.label || deviceId.value
})

defineExpose({
  isListening,
  isStarting,
  errorMessage,
  startListening: () => audio.startListening(),
  stopListening: () => audio.stopListening(),
})
</script>

<template>
  <div
    v-if="controls"
    class="space-y-3"
  >
    <Alert size="sm" variant="warning" v-if="errorMessage">
      <AlertDescription class="m-0">
        {{ errorMessage }}
      </AlertDescription>
    </Alert>

    <div
      v-if="obs"
      class="text-xs text-muted-foreground leading-relaxed"
    >
      这里选择的是当前 OBS 浏览器源的输入设备。网页管理页的设备选择不会同步到
      OBS。若无法采集，请使用控制页或客户端输入。
    </div>

    <FormField :label="obs ? '当前 OBS 麦克风' : '本机麦克风（仅本地保存）'">
      <Select v-model="deviceId">
        <SelectTrigger class="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">系统默认麦克风</SelectItem>
          <SelectItem
            v-for="d in deviceList.filter((item) => Boolean(item.deviceId) && item.deviceId !== 'default')"
            :key="d.deviceId"
            :value="d.deviceId"
          >
            {{ d.label }}
          </SelectItem>
        </SelectContent>
      </Select>
    </FormField>

    <div class="text-xs text-muted-foreground">
      设备：{{ currentDeviceLabel }} · 权限：{{ permissionState }} ·
      {{ isListening ? '采集中' : '未采集' }}
    </div>

    <div class="flex items-center gap-2 flex-wrap">
      <Button
        variant="outline"
        :disabled="isStarting"
        @click="isListening ? audio.stopListening() : audio.startListening()"
      >
        {{ isListening ? '停止麦克风' : '启动 / 重试麦克风' }}
      </Button>
      <Button
        variant="outline"
        @click="audio.refreshDevices()"
      >
        刷新设备
      </Button>
      <Button
        v-if="!obs && advanced"
        variant="outline"
        @click="audio.simulateSpeaking(true)"
      >
        模拟说话 1.5s
      </Button>
      <Button
        v-if="!obs"
        variant="outline"
        :disabled="disabled || !isListening || isCalibrating"
        @click="calibrate"
      >
        噪声校准
      </Button>
    </div>

    <div
      v-if="isCalibrating"
      class="text-xs text-amber-500"
    >
      请保持安静，正在采样环境噪声（3 秒）…
    </div>

    <div class="space-y-1">
      <Progress :model-value="Math.round(smoothedVolume)" :class="isSpeaking ? '[&>div]:bg-emerald-500' : ''"
      />
    </div>
  </div>
</template>
