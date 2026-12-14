<script setup lang="ts">
import { computed } from 'vue'

import type { ActionStep } from '@/apps/client/store/autoAction/types'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'

const props = defineProps<{
  step: ActionStep
}>()

const durationMode = computed({
  get: () => {
    const h = props.step.config.banHours ?? 1
    if (h === -1) return 'permanent'
    if (h === 0) return 'session'
    return 'hours'
  },
  set: (v: string) => {
    if (v === 'permanent') props.step.config.banHours = -1
    else if (v === 'session') props.step.config.banHours = 0
    else props.step.config.banHours = Math.max(1, props.step.config.banHours ?? 1)
  },
})

const customHours = computed({
  get: () => Math.max(1, props.step.config.banHours ?? 1),
  set: (v: number | undefined) => {
    props.step.config.banHours = Math.min(720, Math.max(1, Math.round(Number(v ?? 1))))
  },
})

const skipGuard = computed({
  get: () => props.step.config.banSkipGuard ?? true,
  set: (v: boolean) => {
    props.step.config.banSkipGuard = v
  },
})
</script>

<template>
  <div class="space-y-2.5">
    <SettingRow
      variant="compact"
      title="禁言时长"
      hint="使用主播主号执行，需具备主播或房管权限"
    >
      <div class="flex items-center gap-2">
        <Select v-model="durationMode">
          <SelectTrigger class="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="session">本场直播</SelectItem>
            <SelectItem value="hours">自定义小时</SelectItem>
            <SelectItem value="permanent">永久禁言</SelectItem>
          </SelectContent>
        </Select>
        <NumberField
          v-if="durationMode === 'hours'"
          v-model="customHours"
          :min="1"
          :max="720"
          :step="1"
          class="w-24"
        />
      </div>
    </SettingRow>

    <SettingRow
      type="switch"
      variant="compact"
      title="自动跳过大航海用户"
      hint="开启后舰长 / 提督 / 总督触发本步骤时不会被禁言"
      v-model="skipGuard"
    />
  </div>
</template>
