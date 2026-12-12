<script setup lang="ts">
import { ExternalLink, RotateCcw } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Spin } from '@/shared/ui/spin'
import { toast } from '@/shared/utils'

import type { ProposalEditItem } from '../api/assistant'
import type { ActionStatus } from '../schemas/assistant'
import { type AssistantAction, useAssistantStore } from '../store/useAssistantStore'
import AssistantActionRenderer from './AssistantActionRenderer.vue'

const props = defineProps<{ action: AssistantAction }>()
const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'reject'): void
  (e: 'rollback'): void
  (e: 'save', items: ProposalEditItem[]): void
  (e: 'schedule', scheduledTime: number): void
  (e: 'cancel-schedule'): void
}>()

const router = useRouter()
const store = useAssistantStore()

const STATUS_META: Record<
  ActionStatus,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  draft: { label: '待确认', variant: 'secondary' },
  requires_confirmation: { label: '需确认', variant: 'outline' },
  scheduled: { label: '已定时', variant: 'secondary' },
  running: { label: '执行中', variant: 'secondary' },
  completed: { label: '已完成', variant: 'default' },
  failed: { label: '失败', variant: 'destructive' },
  rejected: { label: '已取消', variant: 'outline' },
  rolled_back: { label: '已回滚', variant: 'outline' },
}

const RISK_META: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' }> = {
  low: { label: '低风险', variant: 'secondary' },
  medium: { label: '中风险', variant: 'secondary' },
  high: { label: '高风险', variant: 'destructive' },
}

const proposal = computed(() => props.action.proposal)
const editing = ref(false)
const editDraft = ref<ProposalEditItem[]>([])
const isPending = computed(() => proposal.value.status === 'draft' || proposal.value.status === 'requires_confirmation')
const isRunning = computed(() => proposal.value.status === 'running')
const isHighRisk = computed(() => proposal.value.risk === 'high')
const isScheduled = computed(() => proposal.value.status === 'scheduled')
const isCompleted = computed(() => proposal.value.status === 'completed')
const isAutoActionDraft = computed(() => proposal.value.kind === 'client.auto_action.draft')
const canEdit = computed(() => proposal.value.preview.some((it) => it.fields?.length))
const canRollback = computed(() => isCompleted.value && !!proposal.value.canRollback)
const hasTargetRoute = computed(() => !!proposal.value.targetRoute)

const confirmLabel = computed(() => {
  if (proposal.value.status === 'failed') return '重试'
  if (isAutoActionDraft.value) return '导入本地规则'
  return '确认执行'
})

const schedulePicker = ref(false)
const scheduleDateTimeStr = ref('')

function openSchedulePicker() {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  scheduleDateTimeStr.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  schedulePicker.value = true
}

function confirmSchedule() {
  const ts = new Date(scheduleDateTimeStr.value).getTime()
  if (!ts || isNaN(ts) || ts <= Date.now()) {
    toast.warning('请选择一个将来的时间')
    return
  }
  emit('schedule', ts)
  schedulePicker.value = false
}

const scheduledText = computed(() => {
  if (!proposal.value.scheduledTime) return ''
  return new Date(proposal.value.scheduledTime).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

function startEdit() {
  editDraft.value = proposal.value.preview
    .map((it, index) => ({ it, index }))
    .filter(({ it }) => it.fields?.length)
    .map(({ it, index }) => ({
      index,
      values: Object.fromEntries(it.fields!.map((f) => [f.key, f.value])),
    }))
  editing.value = true
}

function cancelEdit() {
  editing.value = false
}

function saveEdit() {
  emit('save', editDraft.value)
  editing.value = false
}

function goTargetRoute() {
  const routePath = proposal.value.targetRoute
  if (!routePath) return
  store.close()
  void router.push(routePath)
}

const showFooter = computed(
  () =>
    editing.value ||
    isScheduled.value ||
    isPending.value ||
    proposal.value.status === 'failed' ||
    canRollback.value ||
    (isCompleted.value && hasTargetRoute.value),
)
</script>

<template>
  <Card class="w-full mt-1 shadow-xs border-border/80 overflow-hidden">
    <CardHeader class="px-3.5 py-2.5 flex flex-row items-center justify-between space-y-0 border-b border-border/60 bg-muted/30">
      <div class="flex items-center gap-2 min-w-0">
        <strong class="text-xs font-semibold truncate text-foreground">{{ proposal.title }}</strong>
        <Badge
          :variant="RISK_META[proposal.risk]?.variant || 'secondary'"
          size="xs"
        >
          {{ RISK_META[proposal.risk]?.label }}
        </Badge>
      </div>

      <Badge
        :variant="STATUS_META[proposal.status]?.variant || 'secondary'"
        size="xs"
      >
        {{ STATUS_META[proposal.status]?.label || proposal.status }}
      </Badge>
    </CardHeader>

    <CardContent class="p-3.5 text-xs space-y-2.5">
      <p
        v-if="proposal.summary"
        class="text-muted-foreground text-xs leading-relaxed"
      >
        {{ proposal.summary }}
      </p>

      <div class="relative">
        <div
          v-if="isRunning"
          class="absolute inset-0 bg-background/55 backdrop-blur-[1px] flex-center z-10 rounded-md"
        >
          <Spin />
        </div>
        <AssistantActionRenderer
          v-model:draft="editDraft"
          :proposal="proposal"
          :editable="editing"
        />
      </div>

      <Alert
        v-if="proposal.status === 'failed' && proposal.error"
        size="sm"
        variant="destructive"
      >
        <AlertDescription>{{ proposal.error }}</AlertDescription>
      </Alert>
      <Alert
        v-else-if="isScheduled"
        size="sm"
        class="border-primary/30 bg-primary/5 text-foreground"
      >
        <AlertDescription>已设定 {{ scheduledText }} 自动执行</AlertDescription>
      </Alert>
      <Alert
        v-else-if="proposal.status === 'requires_confirmation' && isHighRisk && !editing"
        size="sm"
        variant="warning"
      >
        <AlertDescription>高风险操作，请核对预览后确认执行</AlertDescription>
      </Alert>
    </CardContent>

    <CardFooter
      v-if="showFooter"
      class="px-3.5 py-2 border-t border-border/60 bg-muted/15 flex items-center justify-between gap-2"
    >
      <div>
        <Button
          v-if="hasTargetRoute && !editing"
          variant="ghost"
          size="xs"
          class="gap-1 text-muted-foreground hover:text-foreground"
          @click="goTargetRoute"
        >
          <ExternalLink class="size-3.5" />
          前往查看
        </Button>
      </div>

      <div class="flex items-center gap-1.5">
        <template v-if="editing">
          <Button
            size="xs"
            variant="outline"
            @click="cancelEdit"
          >
            放弃
          </Button>
          <Button
            size="xs"
            @click="saveEdit"
          >
            保存修改
          </Button>
        </template>

        <template v-else-if="isScheduled">
          <Button
            size="xs"
            variant="outline"
            @click="emit('cancel-schedule')"
          >
            取消定时
          </Button>
          <Button
            size="xs"
            @click="emit('confirm')"
          >
            立即执行
          </Button>
        </template>

        <template v-else-if="isCompleted && canRollback">
          <Popconfirm
            title="撤销本次操作"
            description="将尝试把关联数据回滚到本次执行前的状态。"
            positive-text="确认回滚"
            negative-text="取消"
            @positive-click="emit('rollback')"
          >
            <template #trigger>
              <Button
                variant="outline"
                size="xs"
                class="gap-1"
              >
                <RotateCcw class="size-3.5" />
                撤销回滚
              </Button>
            </template>
          </Popconfirm>
        </template>

        <template v-else-if="isPending || proposal.status === 'failed'">
          <Button
            v-if="canEdit"
            size="xs"
            variant="outline"
            @click="startEdit"
          >
            修改
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="emit('reject')"
          >
            取消
          </Button>

          <Popover
            v-if="!isAutoActionDraft"
            :open="schedulePicker"
            @update:open="schedulePicker = $event"
          >
            <PopoverTrigger as-child>
              <Button
                size="xs"
                variant="outline"
                @click="openSchedulePicker"
              >
                定时
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-64 space-y-2.5">
              <span class="text-muted-foreground block text-[11px]">选择自动执行时间</span>
              <Input
                v-model="scheduleDateTimeStr"
                size="xs"
                type="datetime-local"
                class="font-mono"
              />
              <div class="flex justify-end gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  @click="schedulePicker = false"
                >
                  取消
                </Button>
                <Button
                  size="xs"
                  @click="confirmSchedule"
                >
                  确定
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <Popconfirm
            v-if="isHighRisk"
            title="执行高风险操作"
            description="请再次确认上方预览内容无误后再继续。"
            positive-text="确认执行"
            negative-text="取消"
            @positive-click="emit('confirm')"
          >
            <template #trigger>
              <Button
                size="xs"
                variant="destructive"
              >
                {{ confirmLabel }}
              </Button>
            </template>
          </Popconfirm>

          <Button
            v-else
            size="xs"
            @click="emit('confirm')"
          >
            {{ confirmLabel }}
          </Button>
        </template>
      </div>
    </CardFooter>
  </Card>
</template>
