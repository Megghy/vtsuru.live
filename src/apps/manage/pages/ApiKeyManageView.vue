<script setup lang="ts">
import {
  Copy,
  ExternalLink,
  KeyRound,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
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
import {
  listOAuthApps,
  type OAuthAppInfo,
  type OAuthScopeDefinition,
} from '@/api/oauthApp'
import {
  type EventTypeOptionDto,
  FALLBACK_EVENT_TYPE_OPTIONS,
  listWebhookEndpoints,
  listWsSessions,
  type WebhookEndpointInfo,
  type WsSessionInfo,
} from '@/api/webhookEndpoint'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { getApiBaseUrl } from '@/shared/config'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, getUserErrorMessage } from '@/shared/utils'

import OAuthAppsPanel from './api-key/OAuthAppsPanel.vue'
import WebhookEndpointPanel from './api-key/WebhookEndpointPanel.vue'
import WsSessionsCard from './api-key/WsSessionsCard.vue'

const STREAM_EVENTS_SCOPE = 'stream:events'

const FALLBACK_STREAM_SCOPE_DEF: ApiKeyScopeDefinition = {
  scope: STREAM_EVENTS_SCOPE,
  label: '实时弹幕事件流',
  description: '通过原生 WebSocket (/api/open/v1/events/ws) 实时订阅弹幕、礼物、SC、上舰与开下播事件',
  category: 'stream',
  group: '直播与互动',
}

const REJECT_REASON_LABELS: Record<string, string> = {
  disabled: '密钥已暂停',
  ip_not_allowed: 'IP 不在白名单',
  rate_limited: '超出频率限制',
  scope_denied: '权限不足',
  policy_denied: '策略限制',
  unauthorized: '凭据无效或已过期',
  api_key_required: '需使用 API Key',
  email_unverified: '邮箱未验证',
  invalid_query: '连接参数无效',
  quota_exceeded: '连接数已达上限',
}

const activeTab = useRouteQueryParam('tab', 'api-keys', { transform: String })
const webhookPanelRef = ref<InstanceType<typeof WebhookEndpointPanel> | null>(null)
const oauthPanelRef = ref<InstanceType<typeof OAuthAppsPanel> | null>(null)

// OAuth 应用状态
const oauthLoading = ref(true)
const oauthLoadError = ref<string | null>(null)
const oauthApps = ref<OAuthAppInfo[]>([])
const maxOAuthApps = ref(5)
const oauthIsBiliVerified = ref(false)
const oauthAvailableScopes = ref<OAuthScopeDefinition[]>([])
const oauthIssuer = ref('')
const oauthAuthorizePageUrl = ref('')
const oauthDiscoveryUrl = ref('')
let oauthLoadGen = 0

// API Key 状态
const keysLoading = ref(true)
const saving = ref(false)
const busyKeyId = ref<number | null>(null)
const keys = ref<ApiKeyItem[]>([])
const availableScopes = ref<ApiKeyScopeDefinition[]>([])

// WebSocket 在线连接状态
const wsLoading = ref(true)
const wsLoadError = ref<string | null>(null)
const wsSessions = ref<WsSessionInfo[]>([])
const maxWsSessions = ref(10)
let wsLoadGen = 0

// Webhook 端点状态
const webhooksLoading = ref(true)
const webhookEndpoints = ref<WebhookEndpointInfo[]>([])
const maxWebhookEndpoints = ref(5)
const availableEventTypes = ref<EventTypeOptionDto[]>(FALLBACK_EVENT_TYPE_OPTIONS)
const egressAvailable = ref(true)
let webhooksLoadGen = 0

// 创建 / 编辑 API Key 弹窗状态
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
const secretKeyScopes = ref<string[]>([])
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

const mergedScopes = computed(() => {
  const list = [...availableScopes.value]
  if (!list.some((item) => item.scope === STREAM_EVENTS_SCOPE)) {
    list.push(FALLBACK_STREAM_SCOPE_DEF)
  }
  return list
})

const scopeMap = computed(() => new Map(mergedScopes.value.map((item) => [item.scope, item])))

const groupedScopes = computed(() => {
  const groups = new Map<string, ApiKeyScopeDefinition[]>()
  for (const item of mergedScopes.value) {
    const groupName = item.group || '其他'
    const list = groups.get(groupName) ?? []
    list.push(item)
    groups.set(groupName, list)
  }
  return Array.from(groups.entries()).map(([group, items]) => ({ group, items }))
})

const readScopes = computed(() => mergedScopes.value.filter((item) => item.category === 'read'))

const httpOpenBaseUrl = computed(() => `${getApiBaseUrl().replace(/\/+$/, '')}/open/v1`)
const openApiSpecUrl = computed(() => {
  const apiBase = getApiBaseUrl().replace(/\/+$/, '')
  const origin = apiBase.replace(/\/api$/i, '')
  return `${origin}/swagger/open-v1/swagger.json`
})
const wsEndpointUrl = computed(() => {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const wsBase = base.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:')
  return `${wsBase}/open/v1/events/ws`
})

const openApiSampleCurl = computed(() => {
  const token = secretPlainText.value || 'vts_your_api_key'
  return `curl -H "Authorization: Bearer ${token}" "${httpOpenBaseUrl.value}/events?limit=20"`
})

const openWsSampleCmd = computed(() => {
  const token = secretPlainText.value || 'vts_your_api_key'
  return `wscat -c "${wsEndpointUrl.value}?format=json" -H "Authorization: Bearer ${token}"`
})

async function loadKeys() {
  keysLoading.value = true
  try {
    const res = await listApiKeys()
    keys.value = res.keys
    availableScopes.value = res.availableScopes
  } catch (err) {
    toast.error(getUserErrorMessage(err, '加载 API Key 列表失败'))
  } finally {
    keysLoading.value = false
  }
}

async function loadWsSessions(notifyOnError = false) {
  const gen = ++wsLoadGen
  wsLoading.value = true
  try {
    const res = await listWsSessions()
    if (gen !== wsLoadGen) return
    wsSessions.value = res.sessions
    maxWsSessions.value = res.maxSessions
    wsLoadError.value = null
  } catch (err) {
    if (gen !== wsLoadGen) return
    const msg = getUserErrorMessage(err, '加载在线 WebSocket 连接失败')
    wsLoadError.value = msg
    wsSessions.value = []
    if (notifyOnError) {
      toast.error(msg)
    }
  } finally {
    if (gen === wsLoadGen) {
      wsLoading.value = false
    }
  }
}

async function loadWebhooks() {
  const gen = ++webhooksLoadGen
  webhooksLoading.value = true
  try {
    const res = await listWebhookEndpoints()
    if (gen !== webhooksLoadGen) return
    webhookEndpoints.value = res.endpoints
    maxWebhookEndpoints.value = res.maxEndpoints
    maxWsSessions.value = res.maxWsSessions || maxWsSessions.value
    if (res.availableEventTypes?.length) {
      availableEventTypes.value = res.availableEventTypes
    }
    egressAvailable.value = res.egressAvailable
  } catch (err) {
    if (gen !== webhooksLoadGen) return
    if (activeTab.value === 'webhooks') {
      toast.error(getUserErrorMessage(err, '加载 Webhook 端点失败'))
    }
  } finally {
    if (gen === webhooksLoadGen) {
      webhooksLoading.value = false
    }
  }
}

function handleWebhookEndpointsUpdate(nextList: WebhookEndpointInfo[]) {
  webhooksLoadGen++
  webhookEndpoints.value = nextList
}

async function loadOAuthApps() {
  const gen = ++oauthLoadGen
  oauthLoading.value = true
  oauthLoadError.value = null
  try {
    const res = await listOAuthApps()
    if (gen !== oauthLoadGen) return
    oauthApps.value = res.apps
    maxOAuthApps.value = res.maxApps
    oauthIsBiliVerified.value = res.isBiliVerified
    oauthAvailableScopes.value = res.availableScopes
    oauthIssuer.value = res.issuer
    oauthAuthorizePageUrl.value = res.authorizePageUrl
    oauthDiscoveryUrl.value = res.discoveryUrl
  } catch (err) {
    if (gen !== oauthLoadGen) return
    const msg = getUserErrorMessage(err, '加载 OAuth 应用列表失败')
    oauthLoadError.value = msg
    if (activeTab.value === 'oauth-apps') {
      toast.error(msg)
    }
  } finally {
    if (gen === oauthLoadGen) {
      oauthLoading.value = false
    }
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
  void Promise.all([loadKeys(), loadWsSessions(), loadWebhooks(), loadOAuthApps()])
})

watch([logsFilterKeyId, logsOnlyFailed], () => {
  if (logsOpen.value) void loadLogs()
})

function openCreateKeyModal() {
  editingKey.value = null
  keyName.value = ''
  expiresPreset.value = '90'
  selectedScopes.value = ['read:profile', 'read:live', STREAM_EVENTS_SCOPE]
  rateLimitPerMinute.value = 60
  allowedIpsText.value = ''
  allowPointDeduct.value = true
  enableMaxPointAdjust.value = false
  maxPointAdjust.value = 100
  editorOpen.value = true
}

function openEditKeyModal(item: ApiKeyItem) {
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

function toggleScope(scope: string, checked: boolean) {
  if (checked) {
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

async function handleSaveKey() {
  const trimmedName = keyName.value.trim()
  if (!trimmedName) {
    toast.error('请填写密钥名称')
    return
  }
  if (selectedScopes.value.length === 0) {
    toast.error('请至少选择一项权限')
    return
  }
  const limit = Number(rateLimitPerMinute.value)
  if (!Number.isFinite(limit) || limit < 1 || limit > 6000) {
    toast.error('频率上限须在 1 至 6000 次/分钟之间')
    return
  }
  const pointCap = enableMaxPointAdjust.value ? Number(maxPointAdjust.value) : null
  if (pointCap !== null && (!Number.isFinite(pointCap) || pointCap <= 0)) {
    toast.error('单次调整上限须大于 0')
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
        expiresInDays:
          expiresPreset.value === 'keep' || expiresPreset.value === 'never' ? null : Number(expiresPreset.value),
        clearExpiration: expiresPreset.value === 'never',
      })
      keys.value = keys.value.map((k) => (k.id === updated.id ? updated : k))
      editorOpen.value = false
      toast.success('已更新 API Key 配置')
    } else {
      const expiresInDays =
        expiresPreset.value === 'never' || expiresPreset.value === 'keep' ? null : Number(expiresPreset.value)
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
      secretKeyScopes.value = res.key.scopes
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

async function handleToggleKey(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    const updated = await toggleApiKey(item.id, !item.isEnabled)
    keys.value = keys.value.map((k) => (k.id === updated.id ? updated : k))
    toast.success(updated.isEnabled ? `已恢复 ${updated.name}` : `已暂停 ${updated.name}`)
    if (!updated.isEnabled) {
      void loadWsSessions()
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换状态失败'))
  } finally {
    busyKeyId.value = null
  }
}

async function handleRotateKey(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    const res = await rotateApiKey(item.id)
    keys.value = keys.value.map((k) => (k.id === res.key.id ? res.key : k))
    secretPlainText.value = res.plainTextKey
    secretKeyName.value = res.key.name
    secretKeyScopes.value = res.key.scopes
    secretDialogMode.value = 'rotate'
    secretDialogOpen.value = true
    toast.success(`已轮换 ${res.key.name}`)
    void loadWsSessions()
  } catch (err) {
    toast.error(getUserErrorMessage(err, '轮换 API Key 失败'))
  } finally {
    busyKeyId.value = null
  }
}

async function handleRevokeKey(item: ApiKeyItem) {
  busyKeyId.value = item.id
  try {
    await revokeApiKey(item.id)
    item.isRevoked = true
    item.isEnabled = false
    item.revokedAt = Math.floor(Date.now() / 1000)
    toast.success(`已吊销 ${item.name}`)
    void loadWsSessions()
  } catch (err) {
    toast.error(getUserErrorMessage(err, '吊销 API Key 失败'))
  } finally {
    busyKeyId.value = null
  }
}

function handleWsKicked(sessionId: string) {
  wsLoadGen++
  wsSessions.value = wsSessions.value.filter((s) => s.sessionId !== sessionId)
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
  if (scope === STREAM_EVENTS_SCOPE || category === 'stream' || scope.startsWith('stream:')) {
    return 'default' as const
  }
  if (category === 'delete' || scope.startsWith('delete:')) return 'destructive' as const
  if (category === 'write' || scope.startsWith('write:')) return 'outline' as const
  return 'secondary' as const
}

function categoryBadgeText(category: ApiKeyScopeDefinition['category'], scope: string) {
  if (scope === STREAM_EVENTS_SCOPE || category === 'stream' || scope.startsWith('stream:')) return '推流'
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
    <ManagePageHeader title="API 与实时推送">
      <template #action>
        <div
          v-if="activeTab === 'oauth-apps'"
          class="flex items-center gap-2"
        >
          <Button
            variant="brand"
            :disabled="oauthLoading || Boolean(oauthLoadError) || !oauthIsBiliVerified || oauthApps.length >= maxOAuthApps"
            @click="oauthPanelRef?.openCreateDialog()"
          >
            <Plus class="size-3.5 mr-1.5" />
            创建 OAuth 应用
          </Button>
        </div>
        <div
          v-else-if="activeTab === 'webhooks'"
          class="flex items-center gap-2"
        >
          <Button
            variant="outline"
            :disabled="webhookEndpoints.length === 0"
            @click="webhookPanelRef?.openDeliveries()"
          >
            <ScrollText class="size-3.5 mr-1.5" />
            投递记录
          </Button>
          <Button
            variant="brand"
            :disabled="webhookEndpoints.length >= maxWebhookEndpoints"
            @click="webhookPanelRef?.openCreateDialog()"
          >
            <Plus class="size-3.5 mr-1.5" />
            新建端点
          </Button>
        </div>
        <div
          v-else
          class="flex items-center gap-2"
        >
          <Button
            variant="outline"
            @click="openLogsSheet()"
          >
            <ScrollText class="size-3.5 mr-1.5" />
            调用日志
          </Button>
          <Button
            variant="brand"
            @click="openCreateKeyModal"
          >
            <Plus class="size-3.5 mr-1.5" />
            创建 API Key
          </Button>
        </div>
      </template>
    </ManagePageHeader>

    <Tabs
      v-model="activeTab"
      class="w-full space-y-4"
    >
      <TabsList>
        <TabsTrigger value="api-keys">
          API 密钥与 WebSocket
          <Badge
            v-if="wsSessions.length > 0"
            variant="success"
            size="xs"
            class="ml-1.5 tabular-nums"
          >
            {{ wsSessions.length }} 在线
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="webhooks">
          Webhook 推送
          <Badge
            variant="secondary"
            size="xs"
            class="ml-1.5 tabular-nums"
          >
            {{ webhookEndpoints.length }} / {{ maxWebhookEndpoints }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="oauth-apps">
          OAuth 应用
          <Badge
            variant="secondary"
            size="xs"
            class="ml-1.5 tabular-nums"
          >
            {{ oauthApps.length }} / {{ maxOAuthApps }}
          </Badge>
        </TabsTrigger>
      </TabsList>

      <!-- Tab 1: API Key & 原生 WebSocket -->
      <TabsContent
        value="api-keys"
        class="space-y-4"
      >
        <!-- 简明接入端点条 -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[11px] font-semibold text-muted-foreground">HTTP 开放接口</span>
                <code class="text-[11px] font-mono text-muted-foreground">Bearer / X-API-Key</code>
              </div>
              <code class="block text-xs font-mono text-foreground truncate">{{ httpOpenBaseUrl }}/*</code>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <SimpleTooltip content="打开 OpenAPI 描述文件">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="打开 OpenAPI 描述文件"
                  as-child
                >
                  <a
                    :href="openApiSpecUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink class="size-3.5" />
                  </a>
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="复制接口前缀">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="复制接口前缀"
                  @click="copyToClipboard(httpOpenBaseUrl, '已复制接口地址')"
                >
                  <Copy class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-semibold text-muted-foreground">WebSocket 实时事件流</span>
                <Badge
                  variant="secondary"
                  size="xs"
                  class="font-mono"
                >
                  stream:events
                </Badge>
              </div>
              <code class="block text-xs font-mono text-foreground truncate">{{ wsEndpointUrl }}</code>
            </div>
            <SimpleTooltip content="复制 WebSocket 地址">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="复制 WebSocket 地址"
                @click="copyToClipboard(wsEndpointUrl, '已复制 WebSocket 地址')"
              >
                <Copy class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        <WsSessionsCard
          :sessions="wsSessions"
          :max-sessions="maxWsSessions"
          :loading="wsLoading"
          :error="wsLoadError"
          :event-type-options="availableEventTypes"
          @refresh="loadWsSessions(true)"
          @kicked="handleWsKicked"
        />

        <Card v-reveal="'section'">
          <CardHeader class="flex-row items-center justify-between gap-2 space-y-0">
            <div class="flex items-center gap-2">
              <KeyRound class="size-4 text-primary" />
              <CardTitle>API 密钥</CardTitle>
              <Badge
                variant="secondary"
                size="xs"
                class="tabular-nums"
              >
                {{ keys.length }}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <MotionContentSwap
              :swap-key="keysLoading && keys.length === 0 ? 'loading' : 'ready'"
              variant="fade"
            >
              <PageSkeleton
                v-if="keysLoading && keys.length === 0"
                variant="rows"
                :count="3"
              />

              <Empty
                v-else-if="keys.length === 0"
                description="暂未创建 API Key"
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
                        <span>频率上限：{{ item.rateLimitPerMinute }} 次/分钟</span>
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
                          @click="handleToggleKey(item)"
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
                          @click="openEditKeyModal(item)"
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
                                将生成新的明文密钥，旧密钥立即失效并断开关联 WebSocket 连接，权限范围与策略配置保持不变。
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>取消</AlertDialogCancel>
                              <AlertDialogAction @click="handleRotateKey(item)">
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
                                吊销后使用该密钥的外部连接与脚本将立即失去访问权限，且无法恢复。
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>取消</AlertDialogCancel>
                              <AlertDialogAction
                                class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                @click="handleRevokeKey(item)"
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
      </TabsContent>

      <!-- Tab 2: Webhook 实时推送 -->
      <TabsContent value="webhooks">
        <WebhookEndpointPanel
          ref="webhookPanelRef"
          :endpoints="webhookEndpoints"
          :max-endpoints="maxWebhookEndpoints"
          :available-event-types="availableEventTypes"
          :egress-available="egressAvailable"
          :loading="webhooksLoading"
          @update:endpoints="handleWebhookEndpointsUpdate"
          @refresh="loadWebhooks"
        />
      </TabsContent>

      <!-- Tab 3: OAuth 2.0 / OIDC 应用 -->
      <TabsContent value="oauth-apps">
        <OAuthAppsPanel
          ref="oauthPanelRef"
          :apps="oauthApps"
          :max-apps="maxOAuthApps"
          :is-bili-verified="oauthIsBiliVerified"
          :available-scopes="oauthAvailableScopes"
          :issuer="oauthIssuer"
          :authorize-page-url="oauthAuthorizePageUrl"
          :discovery-url="oauthDiscoveryUrl"
          :loading="oauthLoading"
          :load-error="oauthLoadError"
          @refresh="loadOAuthApps"
        />
      </TabsContent>
    </Tabs>

    <!-- 创建 / 编辑 API Key 弹窗 -->
    <Dialog v-model:open="editorOpen">
      <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{{ isEditing ? `编辑 API Key「${editingKey?.name}」` : '创建 API Key' }}</DialogTitle>
        </DialogHeader>

        <div class="space-y-4 py-1 overflow-y-auto scrollbar-thin pr-1 flex-1 min-h-0">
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
              <span class="text-xs font-semibold text-foreground">权限范围（已选 {{ selectedScopes.length }}）</span>
              <div class="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="xs"
                  @click="selectAllReadScopes"
                >
                  全选只读
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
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
                      :checked="selectedScopes.includes(scopeDef.scope)"
                      @update:checked="(val) => toggleScope(scopeDef.scope, val)"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                        <span class="text-xs font-medium text-foreground truncate">{{ scopeDef.label }}</span>
                        <Badge
                          :variant="scopeBadgeVariant(scopeDef.scope)"
                          size="xs"
                        >
                          {{ categoryBadgeText(scopeDef.category, scopeDef.scope) }}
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
                description="1 至 6000 次/分钟"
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
                description="每行一条，留空不限制"
              >
                <Textarea
                  v-model="allowedIpsText"
                  rows="3"
                  placeholder="203.0.113.10 或 10.0.0.0/24"
                  class="font-mono"
                />
              </FormField>
            </div>

            <div
              v-if="hasWritePointScope"
              class="space-y-2.5 p-3 rounded-lg border border-border/80 bg-muted/15"
            >
              <div class="text-xs font-medium text-foreground">积分调整限制</div>
              <SettingRow
                v-model="allowPointDeduct"
                type="switch"
                variant="compact"
                title="允许扣减观众积分"
              />
              <SettingRow
                v-model="enableMaxPointAdjust"
                type="switch"
                variant="compact"
                title="限制单次调整上限"
              />
              <FormField
                v-if="enableMaxPointAdjust"
                label="单次调整上限"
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
            @click="handleSaveKey"
          >
            {{ isEditing ? '保存配置' : '确认创建' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 新建 / 轮换 API Key 一次性展示弹窗 -->
    <Dialog v-model:open="secretDialogOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {{ secretDialogMode === 'rotate' ? `已轮换 API Key「${secretKeyName}」` : `保存 API Key「${secretKeyName}」` }}
          </DialogTitle>
          <DialogDescription class="text-xs">
            关闭窗口后将无法再次查看完整明文密钥。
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

          <div class="space-y-1.5">
            <div class="text-xs text-muted-foreground">HTTP 调用</div>
            <div class="p-2 rounded bg-muted text-[11px] font-mono break-all select-all">
              {{ openApiSampleCurl }}
            </div>
          </div>

          <div
            v-if="secretKeyScopes.includes(STREAM_EVENTS_SCOPE)"
            class="space-y-1.5"
          >
            <div class="text-xs text-muted-foreground">WebSocket 实时流连接</div>
            <div class="p-2 rounded bg-muted text-[11px] font-mono break-all select-all">
              {{ openWsSampleCmd }}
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

    <!-- API 调用审计日志抽屉 -->
    <Sheet v-model:open="logsOpen">
      <SheetContent
        side="right"
        class="w-full sm:max-w-xl flex flex-col"
      >
        <SheetHeader>
          <SheetTitle>API 调用日志</SheetTitle>
          <SheetDescription class="text-xs">
            最近 30 天开放接口与 WebSocket 连接记录（共 {{ auditTotal }} 次，失败 {{ auditFailedCount }} 次）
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

          <label class="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer px-2 select-none">
            <Checkbox
              :checked="logsOnlyFailed"
              @update:checked="logsOnlyFailed = $event"
            />
            仅看失败
          </label>

          <Button
            variant="outline"
            class="ml-auto"
            :disabled="logsLoading"
            @click="loadLogs"
          >
            <RefreshCw
              class="size-3.5 mr-1"
              :class="{ 'animate-spin': logsLoading }"
            />
            刷新
          </Button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-2 pr-1">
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
