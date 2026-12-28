<script setup lang="ts">
import {
  Copy,
  KeyRound,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Trash2,
} from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  type ApiKeyAuditLogItem,
  type ApiKeyItem,
  type ApiKeyScopeDefinition,
  createApiKey,
  listApiKeyLogs,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
  toggleApiKey,
  updateApiKey,
} from '@/api/apiKey'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { getApiBaseUrl } from '@/shared/config'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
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
import { Checkbox } from '@/shared/ui/checkbox'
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
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet'
import { Textarea } from '@/shared/ui/textarea'
import { copyToClipboard, getUserErrorMessage } from '@/shared/utils'

const REJECT_REASON_LABELS: Record<string, string> = {
  disabled: '密钥已暂停',
  ip_not_allowed: 'IP 不在白名单',
  rate_limited: '超出频率限制',
  scope_denied: '作用域不足',
  policy_denied: '写策略受限',
}

const loading = ref(true)
const saving = ref(false)
const busyKeyId = ref<number | null>(null)
const keys = ref<ApiKeyItem[]>([])
const availableScopes = ref<ApiKeyScopeDefinition[]>([])

// 创建 / 编辑弹窗状态
const editorOpen = ref(false)
const editingKey = ref<ApiKeyItem | null>(null)
const keyName = ref('')
const selectedScopes = ref<string[]>([])
const expiresPreset = ref<'keep' | 'never' | '30' | '90' | '365'>('90')
const rateLimitPerMinute = ref<number>(60)
const allowedIpsText = ref('')
const allowPointDeduct = ref(true)
const enableMaxPointAdjust = ref(false)
const maxPointAdjust = ref<number>(100)

// 新建 / 轮换一次性展示明文弹窗
const secretDialogOpen = ref(false)
const secretPlainText = ref('')
const secretKeyName = ref('')
const secretDialogMode = ref<'create' | 'rotate'>('create')

// 审计日志抽屉
const logsOpen = ref(false)
const logsLoading = ref(false)
const logsFilterKeyId = ref<string>('all')
const logsOnlyFailed = ref(false)
const auditLogs = ref<ApiKeyAuditLogItem[]>([])
const auditTotal = ref(0)
const auditFailedCount = ref(0)

const isEditing = computed(() => editingKey.value !== null)
const hasWritePointScope = computed(() => selectedScopes.value.includes('write:point'))
const scopeMap = computed(() => new Map(availableScopes.value.map((item) => [item.scope, item])))

const groupedScopes = computed(() => {
  const groups = new Map<string, ApiKeyScopeDefinition[]>()
  for (const item of availableScopes.value) {
    const groupName = item.group || '其他'
    const list = groups.get(groupName) ?? []
    list.push(item)
    groups.set(groupName, list)
  }
  return Array.from(groups.entries()).map(([group, items]) => ({ group, items }))
})

const readScopes = computed(() => availableScopes.value.filter((item) => item.category === 'read'))

const openApiSampleCurl = computed(() => {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const token = secretPlainText.value || 'vts_your_api_key'
  return `curl -H "Authorization: Bearer ${token}" "${base}/open/v1/profile"`
})

async function loadKeys() {
  loading.value = true
  try {
    const res = await listApiKeys()
    keys.value = res.keys
    availableScopes.value = res.availableScopes
  } catch (err) {
    toast.error(getUserErrorMessage(err, '加载 API Key 列表失败'))
  } finally {
    loading.value = false
  }
}

async function loadLogs() {
  logsLoading.value = true
  try {
    const keyId = logsFilterKeyId.value === 'all' ? null : Number(logsFilterKeyId.value)
    const res = await listApiKeyLogs({
      keyId,
      onlyFailed: logsOnlyFailed.value,
      limit: 100,
    })
    auditLogs.value = res.items
    auditTotal.value = res.total
    auditFailedCount.value = res.failedCount
  } catch (err) {
    toast.error(getUserErrorMessage(err, '加载调用日志失败'))
  } finally {
    logsLoading.value = false
  }
}

onMounted(() => {
  void loadKeys()
})

watch([logsFilterKeyId, logsOnlyFailed], () => {
  if (logsOpen.value) void loadLogs()
})

function openCreateModal() {
  editingKey.value = null
  keyName.value = ''
  expiresPreset.value = '90'
  selectedScopes.value = ['read:profile', 'read:live', 'read:song']
  rateLimitPerMinute.value = 60
  allowedIpsText.value = ''
  allowPointDeduct.value = true
  enableMaxPointAdjust.value = false
  maxPointAdjust.value = 100
  editorOpen.value = true
}

function openEditModal(item: ApiKeyItem) {
  editingKey.value = item
  keyName.value = item.name
  expiresPreset.value = 'keep'
  selectedScopes.value = [...item.scopes]
  rateLimitPerMinute.value = item.rateLimitPerMinute || 60
  allowedIpsText.value = (item.allowedIps ?? []).join('\n')
  allowPointDeduct.value = item.allowPointDeduct
  enableMaxPointAdjust.value = item.maxPointAdjust != null
  maxPointAdjust.value = item.maxPointAdjust ?? 100
  editorOpen.value = true
}

function openLogsSheet(keyId?: number) {
  logsFilterKeyId.value = keyId ? String(keyId) : 'all'
  logsOpen.value = true
  void loadLogs()
}

function toggleScope(scope: string, checked: boolean | 'indeterminate') {
  const isChecked = checked === true
  if (isChecked) {
    if (!selectedScopes.value.includes(scope)) {
      selectedScopes.value = [...selectedScopes.value, scope]
    }
  } else {
    selectedScopes.value = selectedScopes.value.filter((item) => item !== scope)
  }
}

function selectAllReadScopes() {
  const set = new Set(selectedScopes.value)
  for (const item of readScopes.value) set.add(item.scope)
  selectedScopes.value = Array.from(set)
}

function clearScopes() {
  selectedScopes.value = []
}

function parseAllowedIps(): string[] {
  return allowedIpsText.value
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

async function handleSave() {
  const trimmedName = keyName.value.trim()
  if (!trimmedName) {
    toast.error('请填写密钥名称')
    return
  }
  if (selectedScopes.value.length === 0) {
    toast.error('请至少选择一项权限作用域')
    return
  }
  const limit = Number(rateLimitPerMinute.value)
  if (!Number.isFinite(limit) || limit < 1 || limit > 6000) {
    toast.error('频率限制须在 1 至 6000 次/分钟之间')
    return
  }
  const pointCap = enableMaxPointAdjust.value ? Number(maxPointAdjust.value) : null
  if (pointCap !== null && (!Number.isFinite(pointCap) || pointCap <= 0)) {
    toast.error('单次积分调整上限须大于 0')
    return
  }

  saving.value = true
  const allowedIps = parseAllowedIps()
  try {
    if (editingKey.value) {
      const updated = await updateApiKey({
        id: editingKey.value.id,
        name: trimmedName,
        scopes: selectedScopes.value,
        allowedIps,
        rateLimitPerMinute: Math.round(limit),
        maxPointAdjust: pointCap,
        allowPointDeduct: allowPointDeduct.value,
        expiresInDays: expiresPreset.value === 'keep' || expiresPreset.value === 'never' ? null : Number(expiresPreset.value),
        clearExpiration: expiresPreset.value === 'never',
      })
      keys.value = keys.value.map((k) => (k.id === updated.id ? updated : k))
      editorOpen.value = false
      toast.success('已更新 API Key 配置')
    } else {
      const expiresInDays = expiresPreset.value === 'never' || expiresPreset.value === 'keep' ? null : Number(expiresPreset.value)
      const res = await createApiKey({
        name: trimmedName,
        scopes: selectedScopes.value,
        expiresInDays,
        allowedIps,
        rateLimitPerMinute: Math.round(limit),
        maxPointAdjust: pointCap,
        allowPointDeduct: allowPointDeduct.value,
      })
      keys.value = [res.key, ...keys.value]
      secretPlainText.value = res.plainTextKey
      secretKeyName.value = res.key.name
      secretDialogMode.value = 'create'
      editorOpen.value = false
      secretDialogOpen.value = true
      toast.success('已创建 API Key')
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, editingKey.value ? '更新 API Key 失败' : '创建 API Key 失败'))
  } finally {
    saving.value = false
  }
}

async function handleToggle(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    const updated = await toggleApiKey(item.id, !item.isEnabled)
    keys.value = keys.value.map((k) => (k.id === updated.id ? updated : k))
    toast.success(updated.isEnabled ? `已恢复 ${updated.name}` : `已暂停 ${updated.name}`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换状态失败'))
  } finally {
    busyKeyId.value = null
  }
}

async function handleRotate(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    const res = await rotateApiKey(item.id)
    keys.value = keys.value.map((k) => (k.id === res.key.id ? res.key : k))
    secretPlainText.value = res.plainTextKey
    secretKeyName.value = res.key.name
    secretDialogMode.value = 'rotate'
    secretDialogOpen.value = true
    toast.success(`已轮换 ${res.key.name}`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '轮换 API Key 失败'))
  } finally {
    busyKeyId.value = null
  }
}

async function handleRevoke(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    await revokeApiKey(item.id)
    item.isRevoked = true
    item.isEnabled = false
    item.revokedAt = Math.floor(Date.now() / 1000)
    toast.success(`已吊销 ${item.name}`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '吊销 API Key 失败'))
  } finally {
    busyKeyId.value = null
  }
}

function formatTime(ts?: number | null) {
  if (!ts) return '从未'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

function keyStatus(item: ApiKeyItem) {
  if (item.isRevoked) return { label: '已吊销', variant: 'destructive' as const }
  if (item.expiresAt && item.expiresAt * (item.expiresAt < 1e12 ? 1000 : 1) < Date.now()) {
    return { label: '已过期', variant: 'secondary' as const }
  }
  if (!item.isEnabled) return { label: '已暂停', variant: 'outline' as const }
  return { label: '有效', variant: 'default' as const }
}

function scopeBadgeVariant(scope: string) {
  const category = scopeMap.value.get(scope)?.category
  if (category === 'delete' || scope.startsWith('delete:')) return 'destructive' as const
  if (category === 'write' || scope.startsWith('write:')) return 'outline' as const
  return 'secondary' as const
}

function categoryBadgeText(category: ApiKeyScopeDefinition['category']) {
  if (category === 'delete') return '删除'
  if (category === 'write') return '写入'
  return '只读'
}

function statusBadgeVariant(code: number) {
  if (code >= 500) return 'destructive' as const
  if (code >= 400) return 'outline' as const
  return 'secondary' as const
}
</script>

<template>
  <div class="space-y-4">
    <ManagePageHeader
      title="API 密钥管理"
      description="创建并管控个人 API Key，按作用域、来源 IP、频率与写策略安全调用 /api/open/v1/* 开放接口。"
    >
      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          @click="openLogsSheet()"
        >
          <ScrollText class="size-3.5 mr-1.5" />
          调用日志
        </Button>
        <Button
          variant="brand"
          @click="openCreateModal"
        >
          <Plus class="size-3.5 mr-1.5" />
          创建 API Key
        </Button>
      </div>
    </ManagePageHeader>

    <Alert>
      <ShieldAlert class="size-4" />
      <AlertTitle>访问边界与密钥安全</AlertTitle>
      <AlertDescription class="text-xs leading-relaxed">
        通过 <code class="font-mono">Authorization: Bearer vts_...</code> 或
        <code class="font-mono">X-Access-Token</code> 调用 <code class="font-mono">/api/open/v1/*</code>。
        密钥支持随时暂停、在线修改策略与凭据轮换；明文仅在创建或轮换时展示一次。
      </AlertDescription>
    </Alert>

    <Card v-reveal="'section'">
      <CardHeader class="flex-row items-center justify-between gap-2 space-y-0">
        <div class="flex items-center gap-2">
          <KeyRound class="size-4 text-primary" />
          <CardTitle>已创建密钥（{{ keys.length }}）</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <MotionContentSwap
          :swap-key="loading && keys.length === 0 ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="loading && keys.length === 0"
            variant="rows"
            :count="3"
          />

          <Empty
            v-else-if="keys.length === 0"
            description="暂未创建 API Key，点击上方按钮即可新建"
          />

          <div
            v-else
            class="space-y-3"
          >
            <div
              v-for="item in keys"
              :key="item.id"
              v-reveal="'row'"
              class="flex flex-col gap-3 p-3.5 rounded-lg border border-border bg-muted/20"
            >
              <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div class="space-y-2 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-medium text-foreground truncate">{{ item.name }}</span>
                    <code class="px-1.5 py-0.5 rounded bg-muted text-xs font-mono text-muted-foreground">
                      {{ item.keyPrefix }}...
                    </code>
                    <Badge :variant="keyStatus(item).variant">
                      {{ keyStatus(item).label }}
                    </Badge>
                  </div>

                  <div class="flex flex-wrap gap-1">
                    <Badge
                      v-for="scope in item.scopes"
                      :key="scope"
                      :variant="scopeBadgeVariant(scope)"
                    >
                      {{ scopeMap.get(scope)?.label || scope }}
                    </Badge>
                  </div>

                  <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                    <span>限流：{{ item.rateLimitPerMinute }} 次/分</span>
                    <span>
                      IP 白名单：{{ item.allowedIps.length > 0 ? `${item.allowedIps.length} 条` : '不限' }}
                    </span>
                    <span v-if="item.scopes.includes('write:point')">
                      积分策略：{{ item.allowPointDeduct ? '允许扣分' : '禁止扣分' }}{{ item.maxPointAdjust != null ? ` / 单次上限 ${item.maxPointAdjust}` : '' }}
                    </span>
                    <span>累计调用：{{ item.totalRequests }}</span>
                    <span v-if="item.lastUsedIp">最近 IP：{{ item.lastUsedIp }}</span>
                    <span>最近使用：{{ formatTime(item.lastUsedAt) }}</span>
                    <span>过期：{{ item.expiresAt ? formatTime(item.expiresAt) : '永久有效' }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                  <Button
                    variant="outline"
                    @click="openLogsSheet(item.id)"
                  >
                    <ScrollText class="size-3.5 mr-1" />
                    日志
                  </Button>

                  <template v-if="!item.isRevoked">
                    <Button
                      variant="outline"
                      :disabled="busyKeyId === item.id"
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
                      {{ item.isEnabled ? '暂停' : '恢复' }}
                    </Button>

                    <Button
                      variant="outline"
                      :disabled="busyKeyId === item.id"
                      @click="openEditModal(item)"
                    >
                      <Pencil class="size-3.5 mr-1" />
                      编辑
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger as-child>
                        <Button
                          variant="outline"
                          :disabled="busyKeyId === item.id"
                        >
                          <RefreshCw class="size-3.5 mr-1" />
                          轮换
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent class="sm:max-w-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>轮换 API Key「{{ item.name }}」？</AlertDialogTitle>
                          <AlertDialogDescription class="text-xs">
                            将生成新的明文密钥，旧密钥立即失效；原有权限作用域、IP 白名单与限流配置会完整保留。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction @click="handleRotate(item)">
                            确认轮换
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>

                    <AlertDialog>
                      <AlertDialogTrigger as-child>
                        <Button
                          variant="destructive"
                          :disabled="busyKeyId === item.id"
                        >
                          <Trash2 class="size-3.5 mr-1" />
                          吊销
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent class="sm:max-w-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>吊销 API Key「{{ item.name }}」？</AlertDialogTitle>
                          <AlertDialogDescription class="text-xs">
                            吊销后使用该密钥的外部脚本或应用将立即失去访问权限，且无法恢复。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction
                            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            @click="handleRevoke(item)"
                          >
                            确认吊销
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 创建 / 编辑 API Key 弹窗 -->
    <Dialog v-model:open="editorOpen">
      <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{{ isEditing ? `编辑 API Key「${editingKey?.name}」` : '创建 API Key' }}</DialogTitle>
          <DialogDescription class="text-xs">
            {{ isEditing ? '修改权限作用域与管控策略后即时生效，无需更换现有密钥。' : '按最小权限原则勾选作用域并配置安全限制，明文仅创建时展示一次。' }}
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-1 overflow-y-auto pr-1 flex-1 min-h-0">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="名称"
              required
            >
              <Input
                v-model="keyName"
                maxlength="64"
                placeholder="例如 直播助手 / OBS 场控脚本"
              />
            </FormField>

            <FormField label="有效期">
              <Select v-model="expiresPreset">
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择有效期" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-if="isEditing"
                    value="keep"
                  >
                    保持原过期时间
                  </SelectItem>
                  <SelectItem value="30">30 天</SelectItem>
                  <SelectItem value="90">90 天（推荐）</SelectItem>
                  <SelectItem value="365">365 天</SelectItem>
                  <SelectItem value="never">永久有效</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div class="space-y-2.5">
            <div class="flex-between">
              <span class="text-xs font-semibold text-foreground">权限作用域（已选 {{ selectedScopes.length }}）</span>
              <div class="flex items-center gap-2">
                <Button
                  variant="ghost"
                  @click="selectAllReadScopes"
                >
                  全选只读
                </Button>
                <Button
                  variant="ghost"
                  @click="clearScopes"
                >
                  清空
                </Button>
              </div>
            </div>

            <div class="space-y-3">
              <div
                v-for="group in groupedScopes"
                :key="group.group"
                class="space-y-1.5"
              >
                <div class="text-[11px] font-medium text-muted-foreground">{{ group.group }}</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <label
                    v-for="scopeDef in group.items"
                    :key="scopeDef.scope"
                    class="flex items-start gap-2 p-2 rounded border border-border/80 bg-muted/20 cursor-pointer hover:bg-muted/40"
                  >
                    <Checkbox
                      :model-value="selectedScopes.includes(scopeDef.scope)"
                      @update:model-value="(val) => toggleScope(scopeDef.scope, val)"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                        <span class="text-xs font-medium text-foreground truncate">{{ scopeDef.label }}</span>
                        <Badge :variant="scopeBadgeVariant(scopeDef.scope)">
                          {{ categoryBadgeText(scopeDef.category) }}
                        </Badge>
                      </div>
                      <div class="text-[11px] text-muted-foreground font-mono truncate">{{ scopeDef.scope }}</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <Separator />

          <div class="space-y-3">
            <div class="text-xs font-semibold text-foreground">访问与策略控制</div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="每分钟请求上限"
                description="范围 1 至 6000 次/分钟，超限返回 429"
              >
                <NumberField
                  v-model="rateLimitPerMinute"
                  :min="1"
                  :max="6000"
                  :step="10"
                />
              </FormField>

              <FormField
                label="IP / CIDR 白名单"
                description="每行一条（如 203.0.113.10 或 10.0.0.0/24），留空表示不限制"
              >
                <Textarea
                  v-model="allowedIpsText"
                  rows="3"
                  placeholder="留空不限制来源 IP"
                  class="font-mono"
                />
              </FormField>
            </div>

            <div
              v-if="hasWritePointScope"
              class="space-y-2.5 p-3 rounded-lg border border-border/80 bg-muted/15"
            >
              <div class="text-xs font-medium text-foreground">积分调整写策略（write:point）</div>
              <SettingRow
                v-model="allowPointDeduct"
                type="switch"
                variant="compact"
                title="允许扣减观众积分"
                description="关闭后，该密钥仅允许发放正数积分，禁止扣减"
              />
              <SettingRow
                v-model="enableMaxPointAdjust"
                type="switch"
                variant="compact"
                title="限制单次积分调整上限"
                description="开启后单次调用变动绝对值超过上限将被拦截"
              />
              <FormField
                v-if="enableMaxPointAdjust"
                label="单次最大变动绝对值"
              >
                <NumberField
                  v-model="maxPointAdjust"
                  :min="1"
                  :max="1000000000"
                  :step="10"
                />
              </FormField>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="editorOpen = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :disabled="saving"
            @click="handleSave"
          >
            {{ isEditing ? '保存配置' : '确认创建' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 新建 / 轮换密钥一次性展示弹窗 -->
    <Dialog v-model:open="secretDialogOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {{ secretDialogMode === 'rotate' ? `已轮换 API Key「${secretKeyName}」` : `保存你的 API Key「${secretKeyName}」` }}
          </DialogTitle>
          <DialogDescription class="text-xs">
            出于安全原因，关闭窗口后将无法再次查看完整明文密钥。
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
              @click="copyToClipboard(secretPlainText, '已复制 API Key')"
            >
              <Copy class="size-3.5 mr-1" />
              复制
            </Button>
          </div>

          <div class="space-y-1">
            <div class="text-xs text-muted-foreground">调用示例</div>
            <div class="p-2.5 rounded bg-muted text-[11px] font-mono break-all select-all">
              {{ openApiSampleCurl }}
            </div>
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

    <!-- 审计日志抽屉 -->
    <Sheet v-model:open="logsOpen">
      <SheetContent
        side="right"
        class="w-full sm:max-w-xl flex flex-col"
      >
        <SheetHeader>
          <SheetTitle>API 调用审计日志</SheetTitle>
          <SheetDescription class="text-xs">
            记录最近 30 天内的开放接口调用与拦截明细（总计 {{ auditTotal }} 次，失败 {{ auditFailedCount }} 次）。
          </SheetDescription>
        </SheetHeader>

        <div class="flex items-center gap-2 py-2 flex-wrap">
          <div class="w-44">
            <Select v-model="logsFilterKeyId">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="按密钥筛选" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部密钥</SelectItem>
                <SelectItem
                  v-for="k in keys"
                  :key="k.id"
                  :value="String(k.id)"
                >
                  {{ k.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <label class="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer px-2">
            <Checkbox
              :model-value="logsOnlyFailed"
              @update:model-value="(v) => { logsOnlyFailed = v === true }"
            />
            仅看失败
          </label>

          <Button
            variant="outline"
            class="ml-auto"
            :disabled="logsLoading"
            @click="loadLogs"
          >
            <RefreshCw class="size-3.5 mr-1" />
            刷新
          </Button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          <PageSkeleton
            v-if="logsLoading && auditLogs.length === 0"
            variant="rows"
            :count="5"
          />

          <Empty
            v-else-if="auditLogs.length === 0"
            description="暂无匹配的调用记录"
          />

          <div
            v-for="log in auditLogs"
            :key="log.id"
            class="p-2.5 rounded-lg border border-border/80 bg-muted/20 space-y-1.5"
          >
            <div class="flex items-center gap-1.5 flex-wrap">
              <Badge :variant="statusBadgeVariant(log.statusCode)">
                {{ log.statusCode }}
              </Badge>
              <code class="text-[11px] font-mono font-semibold text-foreground">{{ log.method }}</code>
              <code class="text-[11px] font-mono text-foreground break-all flex-1">{{ log.path }}</code>
            </div>

            <div class="flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px] text-muted-foreground tabular-nums">
              <span>{{ log.apiKeyName }}</span>
              <span>IP：{{ log.clientIp }}</span>
              <span>{{ log.durationMs }} ms</span>
              <span>{{ formatTime(log.createdAt) }}</span>
              <Badge
                v-if="log.rejectReason"
                variant="destructive"
              >
                {{ REJECT_REASON_LABELS[log.rejectReason] || log.rejectReason }}
              </Badge>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  </div>
</template>
