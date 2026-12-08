<script setup lang="ts">
import { RefreshCw as SyncCircleSharp, Trash2 as Delete24Filled } from 'lucide-vue-next'
import { computed } from 'vue'

import { Button } from '@/shared/ui/button'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    canOperate: boolean
    canManage: boolean
    isDeleted?: boolean
    isAdmin?: boolean
    deleteConfirm?: string
    hardDeleteConfirm?: string
    restoreConfirm?: string
  }>(),
  {
    isDeleted: false,
    isAdmin: false,
    deleteConfirm: '确定删除吗',
    hardDeleteConfirm: '确定完全删除吗? 这将无法恢复',
    restoreConfirm: '要恢复吗?',
  },
)

const emit = defineEmits<{
  delete: []
  restore: []
}>()

const hardDelete = computed(() => props.isDeleted || props.isAdmin)
</script>

<template>
  <div class="flex items-center gap-1">
    <Popconfirm
      v-if="canManage"
      :title="hardDelete ? hardDeleteConfirm : deleteConfirm"
      positive-text="确认删除"
      negative-text="取消"
      @positive-click="emit('delete')"
    >
      <template #trigger>
        <span class="inline-flex">
          <SimpleTooltip :content="`${hardDelete ? '完全' : ''}删除`">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              :class="{ 'text-destructive': hardDelete }"
              :disabled="!canOperate"
              :aria-label="`${hardDelete ? '完全' : ''}删除`"
            >
              <Delete24Filled class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </span>
      </template>
      {{ hardDelete ? hardDeleteConfirm : deleteConfirm }}
    </Popconfirm>

    <Popconfirm
      v-if="isDeleted && isAdmin"
      :title="restoreConfirm"
      positive-text="确认恢复"
      negative-text="取消"
      @positive-click="emit('restore')"
    >
      <template #trigger>
        <span class="inline-flex">
          <SimpleTooltip content="恢复">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground"
              :disabled="!canOperate"
              aria-label="恢复"
            >
              <SyncCircleSharp class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </span>
      </template>
      {{ restoreConfirm }}
    </Popconfirm>
  </div>
</template>
