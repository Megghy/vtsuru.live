<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tag } from '@/shared/ui/tag'

const props = defineProps<{
  rule: AutoActionRule
}>()

if (!props.rule.triggerConfig.filterMode) {
  props.rule.triggerConfig.filterMode = 'none'
}

const enterFilterModeOptions = [
  { label: '不过滤（全部观众）', value: 'none' },
  { label: '仅大航海（舰长 / 提督 / 总督）', value: 'guard' },
  { label: '仅佩戴粉丝勋章的用户', value: 'medal' },
  { label: '用户黑名单（名单内忽略）', value: 'blacklist' },
  { label: '用户白名单（仅名单内触发）', value: 'whitelist' },
]

const tempUsername = ref('')

function addUsername() {
  const name = tempUsername.value.trim()
  if (!name) return

  props.rule.triggerConfig.enterUserNames ??= []
  if (!props.rule.triggerConfig.enterUserNames.includes(name)) {
    props.rule.triggerConfig.enterUserNames.push(name)
    tempUsername.value = ''
  } else {
    toast.warning('该用户名已在名单中')
  }
}

function removeUsername(index: number) {
  props.rule.triggerConfig.enterUserNames?.splice(index, 1)
}
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.ENTER"
    class="enter-trigger-settings space-y-3"
  >
    <FormField
      v-model="rule.triggerConfig.filterMode"
      type="select"
      label="入场过滤模式"
      :options="enterFilterModeOptions"
    />

    <div
      v-if="rule.triggerConfig.filterMode === 'blacklist' || rule.triggerConfig.filterMode === 'whitelist'"
      class="space-y-2 p-3 rounded-md border bg-muted/20"
    >
      <div class="flex items-center gap-2">
        <Input
          v-model="tempUsername"
          placeholder="输入 B 站用户昵称后回车添加..."
          class="flex-1"
          @keyup.enter="addUsername"
        />
        <Button
          type="button"
          @click="addUsername"
        >
          添加
        </Button>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 p-2 rounded border bg-card min-h-[36px]">
        <template v-if="rule.triggerConfig.enterUserNames && rule.triggerConfig.enterUserNames.length > 0">
          <Tag
            v-for="(uname, index) in rule.triggerConfig.enterUserNames"
            :key="uname"
            closable
            @close="removeUsername(index)"
          >
            {{ uname }}
          </Tag>
        </template>
        <span
          v-else
          class="text-xs italic text-muted-foreground"
        >
          {{ rule.triggerConfig.filterMode === 'whitelist' ? '名单为空（当前不会触发）' : '名单为空' }}
        </span>
      </div>
    </div>

    <SettingRow
      v-if="rule.triggerConfig.filterMode === 'medal'"
      v-model="rule.triggerConfig.enterMedalMinLevel"
      type="number"
      variant="compact"
      title="最低粉丝勋章等级"
      :min="0"
      :max="40"
    />
  </div>
</template>
