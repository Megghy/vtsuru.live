<script setup lang="ts">
import { computed } from 'vue'

import type { PngtuberState } from '@/domains/pngtuber/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = withDefaults(defineProps<{ state: PngtuberState; disabled: boolean; advanced?: boolean }>(), {
  advanced: true,
})
const emit = defineEmits<{ change: [patch: Partial<PngtuberState>] }>()

function onSelectChange(key: 'speakingAnimation' | 'idleAnimation' | 'intensity' | 'motionMode', value: unknown) {
  if (typeof value !== 'string' || !value) return
  if (key === 'speakingAnimation') emit('change', { speakingAnimation: value as PngtuberState['speakingAnimation'] })
  else if (key === 'idleAnimation') emit('change', { idleAnimation: value as PngtuberState['idleAnimation'] })
  else if (key === 'intensity') emit('change', { intensity: value as PngtuberState['intensity'] })
  else emit('change', { motionMode: value as PngtuberState['motionMode'] })
}

const allSelects = [
  {
    key: 'speakingAnimation',
    label: '说话动效',
    advancedOnly: false,
    options: [
      ['bounce', '弹跳'],
      ['jelly', '果冻'],
      ['shake', '晃动'],
      ['pulse', '脉冲'],
      ['float', '悬浮'],
      ['none', '无'],
    ],
  },
  {
    key: 'idleAnimation',
    label: '待机动效',
    advancedOnly: false,
    options: [
      ['breathe', '呼吸'],
      ['sway', '微晃'],
      ['float', '漂浮'],
      ['none', '静止'],
    ],
  },
  {
    key: 'intensity',
    label: '动效强度',
    advancedOnly: false,
    options: [
      ['subtle', '轻微'],
      ['normal', '标准'],
      ['energetic', '强烈'],
    ],
  },
  {
    key: 'motionMode',
    label: '动效触发',
    advancedOnly: true,
    options: [
      ['loop', '循环'],
      ['onset', '开口触发'],
      ['volume', '跟随音量'],
    ],
  },
] as const

const allNumbers = [
  { key: 'scale', label: '立绘缩放', min: 0.1, max: 3, step: 0.05, advancedOnly: false },
  { key: 'transitionMs', label: '切图过渡（ms）', min: 0, max: 1000, step: 10, advancedOnly: true },
  { key: 'canvasWidth', label: '画布宽度', min: 100, max: 3840, step: 10, advancedOnly: true },
  { key: 'canvasHeight', label: '画布高度', min: 100, max: 3840, step: 10, advancedOnly: true },
  { key: 'padding', label: '画布留白', min: 0, max: 300, step: 1, advancedOnly: true },
  { key: 'blinkMin', label: '眨眼最短间隔（ms）', min: 500, max: 60000, step: 100, advancedOnly: true },
  { key: 'blinkMax', label: '眨眼最长间隔（ms）', min: 500, max: 60000, step: 100, advancedOnly: true },
  { key: 'blinkDuration', label: '闭眼时长（ms）', min: 50, max: 2000, step: 10, advancedOnly: true },
] as const

const allSwitches = [
  ['flipH', '水平镜像', false],
  ['idleDim', '静止时微暗', false],
  ['shadow', '地面投影', false],
  ['showGlow', '说话光晕', false],
  ['blinkEnabled', '自动眨眼', true],
  ['pixelated', '像素画渲染', true],
] as const

const selects = computed(() => (props.advanced ? allSelects : allSelects.filter((f) => !f.advancedOnly)))
const numbers = computed(() => (props.advanced ? allNumbers : allNumbers.filter((f) => !f.advancedOnly)))
const switches = computed(() => (props.advanced ? allSwitches : allSwitches.filter(([, , adv]) => !adv)))
</script>

<template>
  <Card>
    <CardHeader class="pb-3">
      <CardTitle>{{ advanced ? '动效、眨眼与画布' : '动效与外观' }}</CardTitle>
    </CardHeader>
    <CardContent class="space-y-3">
      <div class="fields">
        <template
          v-for="f in selects"
          :key="f.key"
        >
          <FormField
            v-if="f.options.length <= 3"
            :label="f.label"
          >
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-3"
              :disabled="disabled"
              :model-value="state[f.key]"
              @update:model-value="onSelectChange(f.key, $event)"
            >
              <ToggleGroupItem
                v-for="[value, label] in f.options"
                :key="value"
                :value="value"
              >
                {{ label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <FormField
            v-else
            type="select"
            :label="f.label"
            :disabled="disabled"
            :options="f.options.map(([value, label]) => ({ value, label }))"
            :model-value="state[f.key]"
            @change="onSelectChange(f.key, $event)"
          />
        </template>

        <FormField
          v-for="f in numbers"
          :key="f.key"
          type="number"
          :label="f.label"
          :disabled="disabled"
          :min="f.min"
          :max="f.max"
          :step="f.step"
          :model-value="state[f.key]"
          @change="(value) => value !== null && emit('change', { [f.key]: value })"
        />
      </div>

      <div class="fields">
        <SettingRow
          v-for="[key, label] in switches"
          :key="key"
          type="switch"
          variant="card"
          :title="label"
          :disabled="disabled"
          :model-value="state[key]"
          @change="emit('change', { [key]: $event })"
        />
      </div>

      <FormField
        v-if="state.showGlow"
        label="光晕颜色"
      >
        <ColorPicker
          :model-value="state.glowColor"
          :disabled="disabled"
          @update:model-value="emit('change', { glowColor: $event })"
        />
      </FormField>
    </CardContent>
  </Card>
</template>

<style scoped>
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 640px) {
  .fields {
    grid-template-columns: 1fr;
  }
}
</style>
