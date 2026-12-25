<script setup lang="ts">
import { computed } from 'vue'

import { DEFAULT_PNGTUBER_STATE, type PngtuberState } from '@/domains/pngtuber/types'
import { deriveSimpleCloseThreshold, isDefaultLikeCloseThreshold } from '@/domains/pngtuber/uiMode'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { FormField } from '@/shared/ui/form-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'

const props = withDefaults(defineProps<{ state: PngtuberState; disabled: boolean; advanced?: boolean }>(), {
  advanced: true,
})
const emit = defineEmits<{ change: [patch: Partial<PngtuberState>] }>()

function onInputModeChange(val: unknown) {
  if (val === 'microphone' || val === 'controller' || val === 'client' || val === 'obs') {
    emit('change', { inputMode: val })
  }
}

const allFields = [
  { key: 'threshold', label: '开口阈值', min: 1, max: 100, step: 1 },
  { key: 'closeThreshold', label: '闭口阈值', min: 0, max: 100, step: 1 },
  { key: 'shoutThreshold', label: '大声 / 尖叫阈值', min: 1, max: 100, step: 1 },
  { key: 'gain', label: '麦克风增益', min: 0.5, max: 3, step: 0.1 },
  { key: 'attackDelay', label: '开口延时（ms）', min: 0, max: 1000, step: 10 },
  { key: 'releaseDelay', label: '闭口延时（ms）', min: 0, max: 2000, step: 10 },
] as const

const visibleFields = computed(() => (props.advanced ? allFields : [allFields[0]]))

function onFieldChange(key: (typeof allFields)[number]['key'], value: number | null) {
  if (value === null) return
  if (!props.advanced && key === 'threshold') {
    const patch: Partial<PngtuberState> = { threshold: value }
    if (isDefaultLikeCloseThreshold(props.state.threshold, props.state.closeThreshold)) {
      patch.closeThreshold = deriveSimpleCloseThreshold(value)
    }
    const prevExpectedShout = Math.max(DEFAULT_PNGTUBER_STATE.shoutThreshold, props.state.threshold)
    if (props.state.shoutThreshold === prevExpectedShout) {
      patch.shoutThreshold = Math.max(DEFAULT_PNGTUBER_STATE.shoutThreshold, value)
    }
    emit('change', patch)
    return
  }
  emit('change', { [key]: value })
}
</script>

<template>
  <div class="space-y-3">
    <FormField label="输入来源">
      <Select
        :model-value="state.inputMode"
        :disabled="disabled"
        @update:model-value="onInputModeChange"
      >
        <SelectTrigger class="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="microphone">麦克风（各展示端独立采集）</SelectItem>
          <SelectItem value="controller">控制页麦克风（同步音量）</SelectItem>
          <SelectItem value="client">客户端麦克风</SelectItem>
          <SelectItem value="obs">OBS 音量（客户端连接）</SelectItem>
        </SelectContent>
      </Select>
    </FormField>

    <Alert size="sm" class="bg-muted/40 border-muted">
      <AlertDescription class="text-muted-foreground m-0 leading-relaxed">
        {{
          state.inputMode === 'microphone'
            ? advanced
              ? '本页麦克风仅供本地预览。OBS 浏览器源独立采集，请在 OBS 诊断页面选择当前设备。'
              : '本页麦克风仅供本地预览。OBS 浏览器源独立采集，如需指定 OBS 设备可切换高级模式打开「OBS 诊断」。'
            : state.inputMode === 'controller'
              ? '保持本页打开并启动麦克风，音量将同步到同频道展示端。'
              : state.inputMode === 'client'
                ? '需要启动 VTsuru 客户端，并在客户端开启该频道的麦克风输入。'
                : '需要启动 VTsuru 客户端并连接 OBS，由客户端提供 OBS 音量。'
        }}
      </AlertDescription>
    </Alert>

    <div :class="advanced ? 'fields' : ''">
      <FormField
        v-for="f in visibleFields"
        :key="f.key"
        type="number"
        :label="f.label"
        :min="f.min"
        :max="f.max"
        :step="f.step"
        :disabled="disabled"
        :model-value="state[f.key]"
        @change="onFieldChange(f.key, $event)"
      />
    </div>

    <SettingRow
      type="switch"
      variant="card"
      title="噪声抑制"
      :disabled="disabled"
      :model-value="state.noiseSuppression"
      @change="emit('change', { noiseSuppression: $event })"
    />
  </div>
</template>

<style scoped>
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
</style>
