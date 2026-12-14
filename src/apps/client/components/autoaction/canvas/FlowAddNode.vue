<script setup lang="ts">
import { Handle, Position } from '@xyflow/vue'

import {
  createActionStep,
  createConditionStep,
  createRandomStep,
  createRepeatStep,
  createSetVarStep,
  createStopStep,
  createWaitStep,
} from '@/apps/client/store/autoAction/migration'
import { getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { ActionType } from '@/apps/client/store/autoAction/types'

import StepPickerPopover from '../StepPickerPopover.vue'
import type { AddNodeData } from './flowGraphBuilder'

const props = defineProps<{
  data: AddNodeData
  sourcePosition?: Position
  targetPosition?: Position
}>()

const emit = defineEmits<{
  (e: 'added', stepId: string): void
}>()

function handleAddAction(actionType: ActionType) {
  const step = createActionStep(actionType, props.data.triggerType)
  props.data.targetList.push(step)
  emit('added', step.id)
}

function handleAddControl(kind: 'condition' | 'wait' | 'random' | 'repeat' | 'set_var' | 'stop') {
  const defaultField = getVariablesForTrigger(props.data.triggerType)[0]?.path ?? 'user.guardLevel'
  const step =
    kind === 'condition'
      ? createConditionStep(defaultField)
      : kind === 'wait'
        ? createWaitStep(3)
        : kind === 'random'
          ? createRandomStep()
          : kind === 'repeat'
            ? createRepeatStep(3, 0)
            : kind === 'set_var'
              ? createSetVarStep()
              : createStopStep()
  props.data.targetList.push(step)
  emit('added', step.id)
}
</script>

<template>
  <div
    class="nodrag nopan flex items-center justify-center"
    @click.stop
  >
    <Handle
      type="target"
      :position="targetPosition ?? Position.Top"
      class="!size-1.5 !bg-muted-foreground/40 !border-none"
    />
    <StepPickerPopover
      :trigger-type="data.triggerType"
      :depth="data.depth"
      :label="data.label"
      variant="outline"
      size="xs"
      @add-action="handleAddAction"
      @add-control="handleAddControl"
    />
    <Handle
      type="source"
      :position="sourcePosition ?? Position.Bottom"
      class="!opacity-0 !pointer-events-none"
    />
  </div>
</template>
