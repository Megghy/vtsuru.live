<script setup lang="ts">
import {
  Activity,
  AlertTriangle,
  Copy,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ScrollText,
  Trash2,
  Webhook,
} from 'lucide-vue-next'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  createWebhookEndpoint,
  type CreateWebhookEndpointRequest,
  deleteWebhookEndpoint,
  type EventTypeOptionDto,
  pingWebhookEndpoint,
  rotateWebhookSecret,
  toggleWebhookEndpoint,
  updateWebhookEndpoint,
  type WebhookEndpointInfo,
  type WebhookGracePeriodHours,
  type WebhookPingResponse,
} from '@/api/webhookEndpoint'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { copyToClipboard, getUserErrorMessage } from '@/shared/utils'

import RealtimeFilterSummaryBadges from './RealtimeFilterSummaryBadges.vue'
import WebhookDeliverySheet from './WebhookDeliverySheet.vue'
import WebhookEndpointEditorDialog from './WebhookEndpointEditorDialog.vue'

const props = defineProps<{
  endpoints: WebhookEndpointInfo[]
  maxEndpoints: number
  availableEventTypes: EventTypeOptionDto[]
  egressAvailable: boolean
  loading: boolean
}>()

const emit = defineEmits<{
  refresh: []
  'update:endpoints': [list: WebhookEndpointInfo[]]
}>()

const editorOpen = ref(false)
const editingEndpoint = ref<WebhookEndpointInfo | null>(null)
const saving = ref(false)
const busyId = ref<number | null>(null)
const pingingId = ref<number | null>(null)
const lastPingByEndpoint = ref<Record<number, WebhookPingResponse>>({})

// 一次性展示 whsec_ 明文密钥
const secretDialogOpen = ref(false)
const secretPlainText = ref('')
const secretEndpointName = ref('')
const secretMode = ref<'create' | 'rotate'>('create')

// 宽限期密钥轮换弹窗
const rotateDialogOpen = ref(false)
const rotatingTarget = ref<WebhookEndpointInfo | null>(null)
const gracePeriodHours = ref<WebhookGracePeriodHours>(24)
const rotating = ref(false)

// 投递记录抽屉
const deliveriesOpen = ref(false)
const deliveriesEndpointId = ref<number | null>(null)

function openCreateDialog() {
  if (props.endpoints.length >= props.maxEndpoints) {
    toast.error(`最多可创建 ${props.maxEndpoints} 个 Webhook 端点`)
    return
  }
  editingEndpoint.value = null
  editorOpen.value = true
}

function openEditDialog(item: WebhookEndpointInfo) {
  editingEndpoint.value = item
  editorOpen.value = true
}

function openDeliveries(id?: number) {
  deliveriesEndpointId.value = id ?? props.endpoints[0]?.id ?? null
  deliveriesOpen.value = true
}

function openRotateDialog(item: WebhookEndpointInfo) {
  rotatingTarget.value = item
  gracePeriodHours.value = 24
  rotateDialogOpen.value = true
}

defineExpose({
  openCreateDialog,
  openDeliveries,
})

const DISABLED_REASON_LABELS: Record<string, string> = {
  ssrf_blocked: '目标地址受安全策略限制，已自动停用',
  endpoint_gone: '接收端返回 410，已自动停用',
  circuit_breaker: '连续投递失败过多，已自动停用',
}

function formatDisabledReason(reason: string): string {
  return DISABLED_REASON_LABELS[reason] ?? '已停用'
}

function formatTime(ts?: number | null) {
  if (!ts) return '从未'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

function circuitBadge(item: WebhookEndpointInfo): {
  label: string
  variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'
} {
  if (!item.isEnabled || item.circuitState === 'disabled') {
    return { label: '已停用', variant: 'secondary' }
  }
  if (item.circuitState === 'open') {
    const cd = item.cooldownRemainingSec > 0 ? ` (${item.cooldownRemainingSec}s)` : ''
    return { label: `暂停冷却${cd}`, variant: 'destructive' }
  }
  if (item.circuitState === 'half_open') {
    return { label: '恢复探测', variant: 'warning' }
  }
  return { label: '运行中', variant: 'success' }
}

async function handleSaveEndpoint(payload: CreateWebhookEndpointRequest) {
  saving.value = true
  try {
    if (editingEndpoint.value) {
      const updated = await updateWebhookEndpoint({
        id: editingEndpoint.value.id,
        ...payload,
      })
      emit(
        'update:endpoints',
        props.endpoints.map((ep) => (ep.id === updated.id ? updated : ep)),
      )
      editorOpen.value = false
      toast.success('已更新 Webhook 端点')
    } else {
      const res = await createWebhookEndpoint(payload)
      emit('update:endpoints', [res.endpoint, ...props.endpoints])
      editorOpen.value = false
      secretPlainText.value = res.plainTextSecret
      secretEndpointName.value = res.endpoint.name
      secretMode.value = 'create'
      secretDialogOpen.value = true
      toast.success('已创建 Webhook 端点')
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, editingEndpoint.value ? '更新端点失败' : '创建端点失败'))
  } finally {
    saving.value = false
  }
}

async function handleToggle(item: WebhookEndpointInfo) {
  busyId.value = item.id
  try {
    const updated = await toggleWebhookEndpoint(item.id, !item.isEnabled)
    emit(
      'update:endpoints',
      props.endpoints.map((ep) => (ep.id === updated.id ? updated : ep)),
    )
    toast.success(updated.isEnabled ? `已启用 ${updated.name}` : `已暂停 ${updated.name}`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换端点状态失败'))
  } finally {
    busyId.value = null
  }
}

async function handleConfirmRotate() {
  if (!rotatingTarget.value) return
  rotating.value = true
  try {
    const res = await rotateWebhookSecret(rotatingTarget.value.id, gracePeriodHours.value)
    emit(
      'update:endpoints',
      props.endpoints.map((ep) => (ep.id === res.endpoint.id ? res.endpoint : ep)),
    )
    rotateDialogOpen.value = false
    secretPlainText.value = res.plainTextSecret
    secretEndpointName.value = res.endpoint.name
    secretMode.value = 'rotate'
    secretDialogOpen.value = true
    toast.success(`已轮换「${res.endpoint.name}」签名密钥`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '轮换签名密钥失败'))
  } finally {
    rotating.value = false
  }
}

async function handleDelete(item: WebhookEndpointInfo) {
  busyId.value = item.id
  try {
    await deleteWebhookEndpoint(item.id)
    emit(
      'update:endpoints',
      props.endpoints.filter((ep) => ep.id !== item.id),
    )
    toast.success(`已删除「${item.name}」`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '删除端点失败'))
  } finally {
    busyId.value = null
  }
}

async function handlePing(item: WebhookEndpointInfo) {
  pingingId.value = item.id
  try {
    const res = await pingWebhookEndpoint(item.id)
    lastPingByEndpoint.value = { ...lastPingByEndpoint.value, [item.id]: res }
    if (res.ok) {
      toast.success(`连通测试通过 (HTTP ${res.statusCode ?? 200} · ${res.durationMs} ms)`)
    } else {
      toast.error(`连通测试失败：${res.errorMessage || (res.statusCode ? `HTTP ${res.statusCode}` : '无响应')}`)
    }
    emit('refresh')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '连通测试失败'))
  } finally {
    pingingId.value = null
  }
}
</script>

<template>
  <div class="space-y-4">
    <Alert
      v-if="!props.loading && !props.egressAvailable"
      variant="destructive"
    >
      <AlertTriangle class="size-4" />
      <AlertDescription class="text-xs">
        Webhook 投递通道暂不可用，外部推送已暂停。
      </AlertDescription>
    </Alert>

    <Card v-reveal="'section'">
      <CardHeader class="flex-row items-center justify-between gap-2 space-y-0">
        <div class="flex items-center gap-2">
          <Webhook class="size-4 text-primary" />
          <CardTitle>Webhook 推送端点</CardTitle>
          <Badge
            variant="secondary"
            size="xs"
            class="tabular-nums"
          >
            {{ props.endpoints.length }} / {{ props.maxEndpoints }}
          </Badge>
        </div>

        <Button
          variant="outline"
          size="xs"
          :disabled="props.loading"
          @click="emit('refresh')"
        >
          <RefreshCw
            class="size-3.5 mr-1"
            :class="{ 'animate-spin': props.loading }"
          />
          刷新
        </Button>
      </CardHeader>

      <CardContent>
        <MotionContentSwap
          :swap-key="props.loading && props.endpoints.length === 0 ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="props.loading && props.endpoints.length === 0"
            variant="rows"
            :count="3"
          />

          <Empty
            v-else-if="props.endpoints.length === 0"
            description="暂未配置 Webhook 接收端点"
          />

          <div
            v-else
            class="space-y-3"
          >
            <div
              v-for="item in props.endpoints"
              :key="item.id"
              v-reveal="'row'"
              class="flex flex-col gap-3 p-3.5 rounded-lg border border-border bg-muted/20"
            >
              <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div class="space-y-2 min-w-0 flex-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-medium text-foreground truncate">{{ item.name }}</span>
                    <Badge :variant="circuitBadge(item).variant">
                      {{ circuitBadge(item).label }}
                    </Badge>
                    <Badge
                      variant="outline"
                      class="tabular-nums"
                    >
                      {{
                        item.deliveryMode === 'batch'
                          ? `批量 · ${item.batchWindowMs}ms / 最多 ${item.maxBatchSize} 条`
                          : '单条即时'
                      }}
                    </Badge>
                    <code class="px-1.5 py-0.5 rounded bg-muted text-xs font-mono text-muted-foreground">
                      {{ item.secretPrefix }}...
                    </code>
                    <Badge
                      v-if="item.hasGraceSecret && item.prevSecretExpiresAt"
                      variant="warning"
                      size="xs"
                      class="tabular-nums"
                    >
                      旧密钥过渡至 {{ formatTime(item.prevSecretExpiresAt) }}
                    </Badge>
                  </div>

                  <div class="text-xs font-mono text-muted-foreground break-all">
                    {{ item.url }}
                  </div>

                  <RealtimeFilterSummaryBadges
                    :filter="item.filter"
                    :event-type-options="props.availableEventTypes"
                  />

                  <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                    <span>已投递：{{ item.totalDeliveredEvents }} 条</span>
                    <span>失败批次：{{ item.totalFailedBatches }}</span>
                    <span v-if="item.consecutiveFailures > 0" class="text-amber-600 dark:text-amber-400">
                      连续失败：{{ item.consecutiveFailures }}
                    </span>
                    <span v-if="item.queueDepth > 0">队列待发：{{ item.queueDepth }}</span>
                    <span v-if="item.droppedEvents > 0" class="text-destructive">
                      队列丢弃：{{ item.droppedEvents }}
                    </span>
                    <span>
                      最近投递：{{ formatTime(item.lastDeliveryAt) }}
                      <template v-if="item.lastStatusCode != null">
                        (HTTP {{ item.lastStatusCode }})
                      </template>
                    </span>
                  </div>

                  <div
                    v-if="item.disabledReason"
                    class="text-[11px] text-destructive break-all"
                  >
                    停用原因：{{ formatDisabledReason(item.disabledReason) }}
                  </div>
                  <div
                    v-else-if="item.lastErrorMessage"
                    class="text-[11px] text-destructive break-all"
                  >
                    最近异常：{{ item.lastErrorMessage }}
                  </div>

                  <div
                    v-if="lastPingByEndpoint[item.id]"
                    class="flex items-center gap-2 flex-wrap text-[11px] font-mono px-2 py-1 rounded bg-muted/60"
                  >
                    <Badge
                      :variant="lastPingByEndpoint[item.id].ok ? 'success' : 'destructive'"
                      size="xs"
                    >
                      {{ lastPingByEndpoint[item.id].ok ? '连通正常' : '连通失败' }}
                    </Badge>
                    <span v-if="lastPingByEndpoint[item.id].statusCode != null">
                      HTTP {{ lastPingByEndpoint[item.id].statusCode }}
                    </span>
                    <span>{{ lastPingByEndpoint[item.id].durationMs }} ms</span>
                    <span
                      v-if="lastPingByEndpoint[item.id].errorMessage"
                      class="text-destructive break-all"
                    >
                      {{ lastPingByEndpoint[item.id].errorMessage }}
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                  <Button
                    variant="outline"
                    :disabled="pingingId === item.id || busyId === item.id"
                    @click="handlePing(item)"
                  >
                    <Activity
                      class="size-3.5 mr-1"
                      :class="{ 'animate-pulse': pingingId === item.id }"
                    />
                    测试连通
                  </Button>

                  <Button
                    variant="outline"
                    @click="openDeliveries(item.id)"
                  >
                    <ScrollText class="size-3.5 mr-1" />
                    记录
                  </Button>

                  <Button
                    variant="outline"
                    :disabled="busyId === item.id"
                    @click="handleToggle(item)"
                  >
                    <Pause
                      v-if="item.isEnabled"
                      class="size-3.5 mr-1"
                    />
                    <Play
                      v-else
                      class="size-3.5 mr-1"
                    />
                    {{ item.isEnabled ? '暂停' : '启用' }}
                  </Button>

                  <Button
                    variant="outline"
                    :disabled="busyId === item.id"
                    @click="openEditDialog(item)"
                  >
                    <Pencil class="size-3.5 mr-1" />
                    编辑
                  </Button>

                  <Button
                    variant="outline"
                    :disabled="busyId === item.id"
                    @click="openRotateDialog(item)"
                  >
                    <RefreshCw class="size-3.5 mr-1" />
                    轮换密钥
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger as-child>
                      <Button
                        variant="destructive"
                        :disabled="busyId === item.id"
                      >
                        <Trash2 class="size-3.5 mr-1" />
                        删除
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent class="sm:max-w-md">
                      <AlertDialogHeader>
                        <AlertDialogTitle>删除端点「{{ item.name }}」？</AlertDialogTitle>
                        <AlertDialogDescription class="text-xs">
                          删除后将立即停止向该地址推送事件并清理队列。
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction
                          class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          @click="handleDelete(item)"
                        >
                          确认删除
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <WebhookEndpointEditorDialog
      v-model:open="editorOpen"
      :editing-endpoint="editingEndpoint"
      :available-event-types="props.availableEventTypes"
      :saving="saving"
      @submit="handleSaveEndpoint"
    />

    <!-- 密钥宽限期轮换弹窗 -->
    <Dialog v-model:open="rotateDialogOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>轮换签名密钥「{{ rotatingTarget?.name }}」</DialogTitle>
          <DialogDescription class="text-xs">
            过渡期内请求头 <code class="font-mono">X-VTsuru-Signature</code> 会同时附带新旧两个 <code class="font-mono">v1</code> 签名，便于接收端平滑切换。
          </DialogDescription>
        </DialogHeader>

        <FormField
          label="旧密钥过渡期"
          class="py-1"
        >
          <ToggleGroup
            :model-value="String(gracePeriodHours)"
            type="single"
            class="w-full grid grid-cols-3"
            @update:model-value="(val) => { if (val === '0' || val === '1' || val === '24') gracePeriodHours = Number(val) as WebhookGracePeriodHours }"
          >
            <ToggleGroupItem value="0">立即失效 (0h)</ToggleGroupItem>
            <ToggleGroupItem value="1">1 小时</ToggleGroupItem>
            <ToggleGroupItem value="24">24 小时</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <DialogFooter>
          <Button
            variant="outline"
            @click="rotateDialogOpen = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :disabled="rotating"
            @click="handleConfirmRotate"
          >
            生成新密钥
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 一次性 whsec_ 明文签名密钥展示弹窗 -->
    <Dialog v-model:open="secretDialogOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {{ secretMode === 'rotate' ? `已生成新签名密钥「${secretEndpointName}」` : `保存签名密钥「${secretEndpointName}」` }}
          </DialogTitle>
          <DialogDescription class="text-xs">
            完整 <code class="font-mono">whsec_</code> 签名密钥仅展示一次，关闭后无法再次查看。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-1">
          <div class="flex items-center gap-2">
            <Input
              :model-value="secretPlainText"
              readonly
              class="font-mono"
            />
            <Button
              variant="outline"
              @click="copyToClipboard(secretPlainText, '已复制签名密钥')"
            >
              <Copy class="size-3.5 mr-1" />
              复制
            </Button>
          </div>

          <div class="p-2.5 rounded bg-muted text-[11px] font-mono text-muted-foreground space-y-1 break-all">
            <div>X-VTsuru-Timestamp: &lt;unix_seconds&gt;</div>
            <div>X-VTsuru-Signature: v1=&lt;hex(hmac_sha256(secret, "{timestamp}.{raw_body}"))&gt;</div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="brand"
            @click="secretDialogOpen = false"
          >
            我已妥善保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <WebhookDeliverySheet
      v-model:open="deliveriesOpen"
      v-model:selected-endpoint-id="deliveriesEndpointId"
      :endpoints="props.endpoints"
    />
  </div>
</template>
