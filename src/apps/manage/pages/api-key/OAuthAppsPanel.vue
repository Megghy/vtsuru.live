<script setup lang="ts">
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Globe,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  createOAuthApp,
  type CreateOAuthAppRequest,
  deleteOAuthApp,
  type OAuthAppInfo,
  type OAuthScopeDefinition,
  rotateOAuthAppSecret,
  toggleOAuthApp,
  updateOAuthApp,
  type UpdateOAuthAppRequest,
} from '@/api/oauthApp'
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
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, getUserErrorMessage } from '@/shared/utils'

import OAuthAppEditorDialog from './OAuthAppEditorDialog.vue'

const props = defineProps<{
  apps: OAuthAppInfo[]
  maxApps: number
  isBiliVerified: boolean
  availableScopes: OAuthScopeDefinition[]
  issuer: string
  authorizePageUrl: string
  discoveryUrl: string
  loading: boolean
  loadError?: string | null
}>()

const emit = defineEmits<{
  refresh: []
}>()

const editorOpen = ref(false)
const editingApp = ref<OAuthAppInfo | null>(null)
const saving = ref(false)
const busyAppId = ref<number | null>(null)

const secretDialogOpen = ref(false)
const secretMode = ref<'create' | 'rotate'>('create')
const secretAppName = ref('')
const secretClientId = ref('')
const secretPlainText = ref('')

const scopeLabelMap = computed(() => {
  const map = new Map<string, OAuthScopeDefinition>()
  for (const item of props.availableScopes) {
    map.set(item.scope, item)
  }
  return map
})

const isActionLocked = computed(() => busyAppId.value !== null || saving.value || secretDialogOpen.value)

function showIssuedSecret(mode: 'create' | 'rotate', app: OAuthAppInfo, plainTextSecret: string) {
  secretMode.value = mode
  secretAppName.value = app.name
  secretClientId.value = app.clientId
  secretPlainText.value = plainTextSecret
  secretDialogOpen.value = true
}

function handleSecretDialogOpenChange(open: boolean) {
  secretDialogOpen.value = open
  if (!open) {
    secretPlainText.value = ''
    secretClientId.value = ''
    secretAppName.value = ''
  }
}

function openCreateDialog() {
  if (props.loading || props.loadError) {
    toast.warning('OAuth 应用列表尚未加载成功，请重试后再创建')
    return
  }
  if (!props.isBiliVerified) {
    toast.warning('请先完成 B 站主播认证后再创建 OAuth 应用')
    return
  }
  if (props.apps.length >= props.maxApps) {
    toast.warning(`最多创建 ${props.maxApps} 个 OAuth 应用`)
    return
  }
  if (isActionLocked.value) return
  editingApp.value = null
  editorOpen.value = true
}

function openEditDialog(app: OAuthAppInfo) {
  editingApp.value = app
  editorOpen.value = true
}

defineExpose({ openCreateDialog })

async function handleCreate(payload: CreateOAuthAppRequest) {
  if (isActionLocked.value) return
  saving.value = true
  try {
    const res = await createOAuthApp(payload)
    editorOpen.value = false
    emit('refresh')
    if (res.plainTextSecret) {
      showIssuedSecret('create', res.app, res.plainTextSecret)
    } else {
      toast.success(`已创建 OAuth 应用「${res.app.name}」`)
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '创建 OAuth 应用失败'))
  } finally {
    saving.value = false
  }
}

async function handleUpdate(payload: UpdateOAuthAppRequest) {
  if (isActionLocked.value) return
  saving.value = true
  try {
    await updateOAuthApp(payload)
    editorOpen.value = false
    toast.success('已保存应用配置')
    emit('refresh')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '更新 OAuth 应用失败'))
  } finally {
    saving.value = false
  }
}

async function handleToggle(app: OAuthAppInfo) {
  if (isActionLocked.value) return
  busyAppId.value = app.id
  try {
    await toggleOAuthApp(app.id, !app.isEnabled)
    toast.success(app.isEnabled ? `已暂停 ${app.name}` : `已启用 ${app.name}`)
    emit('refresh')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换应用状态失败'))
  } finally {
    if (busyAppId.value === app.id) {
      busyAppId.value = null
    }
  }
}

async function handleRotateSecret(app: OAuthAppInfo) {
  if (isActionLocked.value) return
  busyAppId.value = app.id
  try {
    const res = await rotateOAuthAppSecret(app.id)
    if (res.plainTextSecret) {
      showIssuedSecret('rotate', res.app, res.plainTextSecret)
    }
    emit('refresh')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '轮换 Client Secret 失败'))
  } finally {
    if (busyAppId.value === app.id) {
      busyAppId.value = null
    }
  }
}

async function handleDelete(app: OAuthAppInfo) {
  if (isActionLocked.value) return
  busyAppId.value = app.id
  try {
    await deleteOAuthApp(app.id)
    toast.success(`已删除应用「${app.name}」并吊销其所有令牌`)
    emit('refresh')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '删除 OAuth 应用失败'))
  } finally {
    if (busyAppId.value === app.id) {
      busyAppId.value = null
    }
  }
}

async function copyText(text: string, label: string) {
  try {
    await copyToClipboard(text)
    toast.success(`已复制${label}`)
  } catch {
    toast.error(`复制${label}失败`)
  }
}

function appStatus(app: OAuthAppInfo) {
  if (app.isSuspended) return { label: '已被封禁', variant: 'destructive' as const }
  if (!app.isEnabled) return { label: '已暂停', variant: 'outline' as const }
  return { label: '运行中', variant: 'default' as const }
}

function formatTime(ts?: number | null) {
  if (!ts) return '—'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <div class="space-y-4">
    <!-- OIDC / OAuth 接入端点信息条 -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
      <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div class="min-w-0 space-y-0.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[11px] font-semibold text-muted-foreground">OIDC Discovery</span>
            <code class="text-[11px] font-mono text-muted-foreground">RS256 · PKCE S256</code>
          </div>
          <code class="block text-xs font-mono text-foreground truncate">{{ discoveryUrl }}</code>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <SimpleTooltip content="打开 OIDC Discovery">
            <Button
              variant="ghost"
              size="icon-xs"
              as="a"
              :href="discoveryUrl"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="打开 OIDC Discovery"
            >
              <ExternalLink class="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="复制 Discovery 地址">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="复制 Discovery 地址"
              @click="copyText(discoveryUrl, ' Discovery 地址')"
            >
              <Copy class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div class="min-w-0 space-y-0.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[11px] font-semibold text-muted-foreground">观众授权页</span>
            <code class="text-[11px] font-mono text-muted-foreground">Authorization Code</code>
          </div>
          <code class="block text-xs font-mono text-foreground truncate">{{ authorizePageUrl }}</code>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <SimpleTooltip content="复制授权页地址">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="复制授权页地址"
              @click="copyText(authorizePageUrl, '授权页地址')"
            >
              <Copy class="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    </div>

    <Alert
      v-if="!loading && !loadError && !isBiliVerified"
      variant="warning"
    >
      <AlertTriangle class="size-4" />
      <AlertDescription>
        需先完成 B 站主播账号认证后，才能创建面向观众的 OAuth 应用。
      </AlertDescription>
    </Alert>

    <MotionContentSwap :swap-key="loading ? 'loading' : loadError ? 'error' : 'ready'">
      <PageSkeleton
        v-if="loading"
        :rows="3"
      />

      <Empty
        v-else-if="loadError"
        :icon="AlertTriangle"
        title="加载 OAuth 应用失败"
        :description="loadError"
      >
        <Button
          variant="outline"
          @click="emit('refresh')"
        >
          重新加载
        </Button>
      </Empty>

      <Empty
        v-else-if="apps.length === 0"
        :icon="ShieldCheck"
        title="尚未创建 OAuth 应用"
        description="创建后，外部网站可接入 VTsuru 观众登录，并在授权范围内读取本直播间数据。"
      >
        <Button
          v-if="isBiliVerified"
          variant="brand"
          @click="openCreateDialog"
        >
          创建第一个 OAuth 应用
        </Button>
      </Empty>

      <div
        v-else
        class="space-y-3"
      >
        <Card
          v-for="app in apps"
          :key="app.id"
          class="overflow-hidden"
        >
          <CardHeader class="pb-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <CardTitle class="text-base truncate">
                    {{ app.name }}
                  </CardTitle>
                  <Badge
                    :variant="appStatus(app).variant"
                    size="xs"
                  >
                    {{ appStatus(app).label }}
                  </Badge>
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {{ app.clientType === 'public' ? '纯前端 / PKCE' : '服务端应用' }}
                  </Badge>
                </div>
                <p
                  v-if="app.description"
                  class="text-xs text-muted-foreground"
                >
                  {{ app.description }}
                </p>
                <p
                  v-if="app.isSuspended && app.suspendedReason"
                  class="text-xs text-destructive"
                >
                  封禁原因：{{ app.suspendedReason }}
                </p>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <SimpleTooltip content="编辑应用">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    :disabled="isActionLocked"
                    aria-label="编辑应用"
                    @click="openEditDialog(app)"
                  >
                    <Pencil class="size-3.5" />
                  </Button>
                </SimpleTooltip>

                <SimpleTooltip :content="app.isEnabled ? '暂停应用' : '启用应用'">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    :disabled="isActionLocked || app.isSuspended"
                    :aria-label="app.isEnabled ? '暂停应用' : '启用应用'"
                    @click="handleToggle(app)"
                  >
                    <Pause
                      v-if="app.isEnabled"
                      class="size-3.5"
                    />
                    <Play
                      v-else
                      class="size-3.5"
                    />
                  </Button>
                </SimpleTooltip>

                <AlertDialog v-if="app.clientType === 'confidential'">
                  <AlertDialogTrigger as-child>
                    <span class="inline-flex">
                      <SimpleTooltip content="轮换 Client Secret">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          :disabled="isActionLocked"
                          aria-label="轮换 Client Secret"
                        >
                          <RefreshCw class="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </span>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>轮换 Client Secret</AlertDialogTitle>
                      <AlertDialogDescription>
                        轮换后旧密钥立即失效，需同步更新服务端配置。
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction @click="handleRotateSecret(app)">
                        确认轮换
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

                <AlertDialog>
                  <AlertDialogTrigger as-child>
                    <span class="inline-flex">
                      <SimpleTooltip content="删除应用">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          class="text-destructive hover:text-destructive"
                          :disabled="isActionLocked"
                          aria-label="删除应用"
                        >
                          <Trash2 class="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </span>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>删除 OAuth 应用「{{ app.name }}」</AlertDialogTitle>
                      <AlertDialogDescription>
                        删除后将立即吊销该应用下所有观众的授权与令牌，此操作不可恢复。
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction
                        class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        @click="handleDelete(app)"
                      >
                        确认删除
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </CardHeader>

          <CardContent class="space-y-3 text-xs">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div class="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
                <div class="min-w-0">
                  <span class="text-[11px] text-muted-foreground mr-2">Client ID</span>
                  <code class="font-mono text-foreground break-all">{{ app.clientId }}</code>
                </div>
                <SimpleTooltip content="复制 Client ID">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="shrink-0"
                    aria-label="复制 Client ID"
                    @click="copyText(app.clientId, ' Client ID')"
                  >
                    <Copy class="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </div>

              <div class="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
                <div class="min-w-0 truncate">
                  <span class="text-[11px] text-muted-foreground mr-2">Client Secret</span>
                  <code
                    v-if="app.clientType === 'confidential'"
                    class="font-mono text-muted-foreground"
                  >
                    {{ app.clientSecretPrefix ?? 'vts_sec_' }}••••••••
                  </code>
                  <span
                    v-else
                    class="text-muted-foreground"
                  >
                    无需密钥（PKCE S256）
                  </span>
                </div>
                <span class="text-[11px] text-muted-foreground tabular-nums shrink-0 flex items-center gap-1">
                  <Users class="size-3.5" />
                  {{ app.activeGrantCount }} 人已授权
                </span>
              </div>
            </div>

            <div class="space-y-1">
              <div class="text-[11px] font-medium text-muted-foreground">
                回调地址
              </div>
              <div class="flex flex-wrap gap-1.5">
                <code
                  v-for="uri in app.redirectUris"
                  :key="uri"
                  class="rounded bg-muted px-2 py-0.5 text-[11px] font-mono text-foreground break-all"
                >
                  {{ uri }}
                </code>
              </div>
            </div>

            <div class="space-y-1">
              <div class="text-[11px] font-medium text-muted-foreground">
                允许权限（{{ app.allowedScopes.length }}）
              </div>
              <div class="flex flex-wrap gap-1">
                <Badge
                  v-for="scope in app.allowedScopes"
                  :key="scope"
                  :variant="scopeLabelMap.get(scope)?.category === 'write' ? 'outline' : 'secondary'"
                  size="xs"
                >
                  {{ scopeLabelMap.get(scope)?.label ?? scope }}
                </Badge>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[11px] text-muted-foreground flex-wrap">
              <div class="flex items-center gap-3 flex-wrap">
                <span class="tabular-nums">限流：{{ app.rateLimitPerMinute }} 次/分</span>
                <span>创建于 {{ formatTime(app.createdAt) }}</span>
              </div>
              <a
                v-if="app.homepageUrl"
                :href="app.homepageUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <Globe class="size-3.5" />
                访问站点
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </MotionContentSwap>

    <OAuthAppEditorDialog
      v-model:open="editorOpen"
      :editing-app="editingApp"
      :available-scopes="availableScopes"
      :saving="saving"
      @submit-create="handleCreate"
      @submit-update="handleUpdate"
    />

    <!-- 一次性明文 Secret 弹窗 -->
    <Dialog
      :open="secretDialogOpen"
      @update:open="handleSecretDialogOpenChange"
    >
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {{ secretMode === 'create' ? 'OAuth 应用已创建' : 'Client Secret 已轮换' }}
          </DialogTitle>
          <DialogDescription>
            Client Secret 仅显示一次，请立即保存到服务端配置，切勿写入前端代码。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <div class="space-y-1">
            <div class="text-xs font-medium text-muted-foreground">
              应用名称
            </div>
            <div class="text-sm font-medium text-foreground">
              {{ secretAppName }}
            </div>
          </div>

          <div class="space-y-1">
            <div class="text-xs font-medium text-muted-foreground">
              Client ID
            </div>
            <div class="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2">
              <code class="flex-1 text-xs font-mono break-all text-foreground">{{ secretClientId }}</code>
              <Button
                variant="outline"
                size="xs"
                @click="copyText(secretClientId, ' Client ID')"
              >
                复制
              </Button>
            </div>
          </div>

          <div class="space-y-1">
            <div class="text-xs font-medium text-muted-foreground">
              Client Secret（仅显示一次）
            </div>
            <div class="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2">
              <code class="flex-1 text-xs font-mono break-all text-foreground">{{ secretPlainText }}</code>
              <Button
                variant="brand"
                size="xs"
                @click="copyText(secretPlainText, ' Client Secret')"
              >
                复制
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="brand"
            @click="handleSecretDialogOpenChange(false)"
          >
            我已妥善保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
