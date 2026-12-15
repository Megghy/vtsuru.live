<script setup lang="ts">
import { Copy, KeyRound, Plus, ShieldAlert, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  type ApiKeyItem,
  type ApiKeyScopeDefinition,
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from '@/api/apiKey'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { getApiBaseUrl } from '@/shared/config'
import { copyToClipboard } from '@/shared/utils'

const DEFAULT_API_KEY_SCOPES: ApiKeyScopeDefinition[] = [
  { scope: 'read:profile', label: '读取资料', description: '读取本人账号与主播资料', category: 'read' },
  { scope: 'read:live', label: '读取直播', description: '读取本人直播场次与点播队列', category: 'read' },
  { scope: 'read:song', label: '读取歌单', description: '读取本人歌单', category: 'read' },
  { scope: 'read:schedule', label: '读取日程', description: '读取本人直播日程', category: 'read' },
  { scope: 'read:qa', label: '读取提问', description: '读取本人收到的提问', category: 'read' },
  { scope: 'read:point', label: '读取积分', description: '读取本人管理的积分账户', category: 'read' },
  { scope: 'read:fan', label: '读取粉丝档案', description: '读取本人管理的粉丝档案列表', category: 'read' },
  { scope: 'write:song', label: '管理歌单', description: '添加、更新或删除本人歌单歌曲', category: 'write' },
  { scope: 'write:schedule', label: '管理日程', description: '更新本人直播日程', category: 'write' },
  { scope: 'write:qa', label: '回复提问', description: '回复本人收到的提问', category: 'write' },
  { scope: 'write:point', label: '调整积分', description: '增加或扣除粉丝积分', category: 'write' },
  { scope: 'write:fan', label: '管理粉丝档案', description: '保存本人管理的粉丝档案', category: 'write' },
  { scope: 'write:live_request', label: '添加点播', description: '向本人点播队列添加歌曲', category: 'write' },
]

const loading = ref(true)
const creating = ref(false)
const revokingId = ref<number | null>(null)
const keys = ref<ApiKeyItem[]>([])
const availableScopes = ref<ApiKeyScopeDefinition[]>(DEFAULT_API_KEY_SCOPES)

const createModalOpen = ref(false)
const keyName = ref('')
const selectedScopes = ref<string[]>([])
const expiresPreset = ref<'never' | '30' | '90' | '365'>('90')

const createdSecretOpen = ref(false)
const createdPlainTextKey = ref('')
const createdKeyName = ref('')

const readScopes = computed(() => availableScopes.value.filter((item) => item.category === 'read'))
const writeScopes = computed(() => availableScopes.value.filter((item) => item.category === 'write'))
const scopeLabelMap = computed(() => new Map(availableScopes.value.map((item) => [item.scope, item.label])))

const openApiSampleCurl = computed(() => {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const token = createdPlainTextKey.value || 'vts_your_api_key'
  return `curl -H "Authorization: Bearer ${token}" "${base}/open/v1/profile"`
})

async function loadKeys() {
  loading.value = true
  try {
    const res = await listApiKeys()
    keys.value = res.keys
    if (res.availableScopes.length > 0) {
      availableScopes.value = res.availableScopes
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '加载 API Key 列表失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadKeys()
})

function openCreateModal() {
  keyName.value = ''
  expiresPreset.value = '90'
  selectedScopes.value = readScopes.value.slice(0, 3).map((item) => item.scope)
  createModalOpen.value = true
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

async function handleCreate() {
  const trimmedName = keyName.value.trim()
  if (!trimmedName) {
    toast.error('请填写密钥名称')
    return
  }
  if (selectedScopes.value.length === 0) {
    toast.error('请至少选择一项权限作用域')
    return
  }
  creating.value = true
  try {
    const expiresInDays = expiresPreset.value === 'never' ? null : Number(expiresPreset.value)
    const res = await createApiKey({
      name: trimmedName,
      scopes: selectedScopes.value,
      expiresInDays,
    })
    keys.value = [res.key, ...keys.value]
    createdPlainTextKey.value = res.plainTextKey
    createdKeyName.value = res.key.name
    createModalOpen.value = false
    createdSecretOpen.value = true
    toast.success('已创建 API Key')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '创建 API Key 失败')
  } finally {
    creating.value = false
  }
}

async function handleRevoke(item: ApiKeyItem) {
  revokingId.value = item.id
  try {
    await revokeApiKey(item.id)
    item.isRevoked = true
    item.revokedAt = Date.now()
    toast.success(`已吊销 ${item.name}`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '吊销 API Key 失败')
  } finally {
    revokingId.value = null
  }
}

function formatTime(ts?: number | null) {
  if (!ts) return '从未'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

function keyStatus(item: ApiKeyItem) {
  if (item.isRevoked) return { label: '已吊销', variant: 'destructive' as const }
  if (item.expiresAt && item.expiresAt < Date.now()) return { label: '已过期', variant: 'secondary' as const }
  return { label: '有效', variant: 'default' as const }
}
</script>

<template>
  <div class="space-y-4">
    <ManagePageHeader
      title="API 密钥管理"
      description="创建按作用域隔离的个人 API Key，供外部脚本、Agent 或自动化工具调用开放接口。"
    >
      <Button
        variant="brand"
        @click="openCreateModal"
      >
        <Plus class="size-3.5 mr-1.5" />
        创建 API Key
      </Button>
    </ManagePageHeader>

    <Alert>
      <ShieldAlert class="size-4" />
      <AlertTitle>作用域隔离与安全提示</AlertTitle>
      <AlertDescription class="text-xs leading-relaxed">
        通过 <code class="font-mono">Authorization: Bearer vts_...</code> 或
        <code class="font-mono">X-Access-Token</code> 请求开放接口
        <code class="font-mono">/api/open/v1/*</code>。API Key
        仅能在所选权限范围内访问已标注接口，无法用于后台账号变更或未授权写入；完整密钥仅在创建时显示一次。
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
            class="space-y-2.5"
          >
            <div
              v-for="item in keys"
              :key="item.id"
              v-reveal="'row'"
              class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/20"
            >
            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm font-medium text-foreground truncate">{{ item.name }}</span>
                <code class="px-1.5 py-0.5 rounded bg-muted text-xs font-mono text-muted-foreground">
                  {{ item.keyPrefix }}...
                </code>
                <Badge
                  :variant="keyStatus(item).variant"
                  size="sm"
                >
                  {{ keyStatus(item).label }}
                </Badge>
              </div>
              <div class="flex flex-wrap gap-1">
                <Badge
                  v-for="scope in item.scopes"
                  :key="scope"
                  :variant="scope.startsWith('write:') ? 'outline' : 'secondary'"
                  size="sm"
                >
                  {{ scopeLabelMap.get(scope) || scope }}
                </Badge>
              </div>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                <span>创建于：{{ formatTime(item.createdAt) }}</span>
                <span>最近使用：{{ formatTime(item.lastUsedAt) }}</span>
                <span>过期时间：{{ item.expiresAt ? formatTime(item.expiresAt) : '永久有效' }}</span>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <AlertDialog v-if="!item.isRevoked">
                <AlertDialogTrigger as-child>
                  <Button
                    variant="destructive"
                    :disabled="revokingId === item.id"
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
            </div>
          </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 创建 API Key 弹窗 -->
    <Dialog v-model:open="createModalOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>创建 API Key</DialogTitle>
          <DialogDescription class="text-xs">
            按最小权限原则勾选读写作用域，密钥明文仅在创建成功时展示一次。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-1">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="名称"
              required
            >
              <Input
                v-model="keyName"
                maxlength="40"
                placeholder="例如 OpenClaw 助手 / 场记脚本"
              />
            </FormField>

            <FormField label="有效期">
              <Select v-model="expiresPreset">
                <SelectTrigger>
                  <SelectValue placeholder="选择有效期" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 天</SelectItem>
                  <SelectItem value="90">90 天（推荐）</SelectItem>
                  <SelectItem value="365">365 天</SelectItem>
                  <SelectItem value="never">永久有效</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div class="space-y-2">
            <div class="flex-between">
              <span class="text-xs font-medium text-foreground">权限作用域（{{ selectedScopes.length }}）</span>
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

            <div class="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              <div
                v-if="readScopes.length"
                class="space-y-1.5"
              >
                <div class="text-[11px] font-medium text-muted-foreground uppercase">只读权限</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <label
                    v-for="item in readScopes"
                    :key="item.scope"
                    class="flex items-start gap-2 p-2 rounded border border-border/80 bg-muted/20 cursor-pointer hover:bg-muted/40"
                  >
                    <Checkbox
                      :model-value="selectedScopes.includes(item.scope)"
                      @update:model-value="(val) => toggleScope(item.scope, val)"
                    />
                    <div class="min-w-0">
                      <div class="text-xs font-medium text-foreground">{{ item.label }}</div>
                      <div class="text-[11px] text-muted-foreground font-mono truncate">{{ item.scope }}</div>
                    </div>
                  </label>
                </div>
              </div>

              <div
                v-if="writeScopes.length"
                class="space-y-1.5"
              >
                <div class="text-[11px] font-medium text-muted-foreground uppercase">写入权限（谨慎授予）</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <label
                    v-for="item in writeScopes"
                    :key="item.scope"
                    class="flex items-start gap-2 p-2 rounded border border-border/80 bg-muted/20 cursor-pointer hover:bg-muted/40"
                  >
                    <Checkbox
                      :model-value="selectedScopes.includes(item.scope)"
                      @update:model-value="(val) => toggleScope(item.scope, val)"
                    />
                    <div class="min-w-0">
                      <div class="text-xs font-medium text-foreground">{{ item.label }}</div>
                      <div class="text-[11px] text-muted-foreground font-mono truncate">{{ item.scope }}</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="createModalOpen = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :disabled="creating"
            @click="handleCreate"
          >
            确认创建
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 新建密钥一次性展示弹窗 -->
    <Dialog v-model:open="createdSecretOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>保存你的 API Key「{{ createdKeyName }}」</DialogTitle>
          <DialogDescription class="text-xs">
            出于安全原因，关闭窗口后将无法再次查看完整明文密钥。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-1">
          <div class="flex items-center gap-2">
            <Input
              :model-value="createdPlainTextKey"
              readonly
              class="font-mono"
            />
            <Button
              variant="outline"
              @click="copyToClipboard(createdPlainTextKey, '已复制 API Key')"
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
            @click="createdSecretOpen = false"
          >
            我已妥善保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
