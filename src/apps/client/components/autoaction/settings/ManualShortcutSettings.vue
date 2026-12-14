<script setup lang="ts">
import { Copy, Keyboard } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

const props = defineProps<{
  rule: AutoActionRule
}>()

const router = useRouter()

const rpcSample = computed(() => {
  const key = props.rule.triggerConfig.rpcEventKey?.trim()
  const payload = key ? { eventKey: key } : { ruleId: props.rule.id }
  return JSON.stringify({ action: 'autoAction.trigger', payload })
})

function copyRpcPayload() {
  navigator.clipboard
    .writeText(rpcSample.value)
    .then(() => toast.success('已复制 RPC 调用报文'))
    .catch(() => toast.error('复制失败'))
}

function goShortcuts() {
  void router.push('/client/tools')
}
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.MANUAL_SHORTCUT"
    class="manual-shortcut-settings space-y-3"
  >
    <FormField
      label="本地 RPC 事件标识（可选）"
      description="用于 Stream Deck 或外部脚本通过本地 RPC 批量触发匹配该标识的规则；留空则按规则 ID 触发"
    >
      <Input
        :model-value="rule.triggerConfig.rpcEventKey ?? ''"
        placeholder="例如：show_victory_effect"
        class="font-mono"
        @update:model-value="rule.triggerConfig.rpcEventKey = String($event ?? '')"
      />
    </FormField>

    <div class="rounded-md border bg-muted/20 p-2.5 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-medium text-foreground">本地 RPC 调用示例</span>
        <div class="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            class="gap-1"
            @click="copyRpcPayload"
          >
            <Copy class="size-3.5" />
            复制
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            class="gap-1"
            @click="goShortcuts"
          >
            <Keyboard class="size-3.5" />
            前往绑定全局快捷键
          </Button>
        </div>
      </div>
      <code class="block font-mono text-[11px] text-muted-foreground break-all bg-card border rounded px-2 py-1.5">
        {{ rpcSample }}
      </code>
    </div>
  </div>
</template>
