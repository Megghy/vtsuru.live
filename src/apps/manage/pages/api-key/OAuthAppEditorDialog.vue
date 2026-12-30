<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import type {
  CreateOAuthAppRequest,
  OAuthAppInfo,
  OAuthClientType,
  OAuthScopeDefinition,
  UpdateOAuthAppRequest,
} from '@/api/oauthApp'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  open: boolean
  editingApp: OAuthAppInfo | null
  availableScopes: OAuthScopeDefinition[]
  saving: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submitCreate: [payload: CreateOAuthAppRequest]
  submitUpdate: [payload: UpdateOAuthAppRequest]
}>()

const name = ref('')
const description = ref('')
const clientType = ref<OAuthClientType>('confidential')
const homepageUrl = ref('')
const logoUrl = ref('')
const redirectUrisText = ref('')
const rateLimitPerMinute = ref(60)
const selectedScopes = ref<string[]>([])

const isEditing = computed(() => Boolean(props.editingApp))

const groupedScopes = computed(() => {
  const groups = new Map<string, OAuthScopeDefinition[]>()
  for (const item of props.availableScopes) {
    const key = item.group || '其他'
    const bucket = groups.get(key)
    if (bucket) {
      bucket.push(item)
    } else {
      groups.set(key, [item])
    }
  }
  return Array.from(groups.entries()).map(([group, items]) => ({ group, items }))
})

function resetForm() {
  if (props.editingApp) {
    name.value = props.editingApp.name
    description.value = props.editingApp.description ?? ''
    clientType.value = props.editingApp.clientType
    homepageUrl.value = props.editingApp.homepageUrl ?? ''
    logoUrl.value = props.editingApp.logoUrl ?? ''
    redirectUrisText.value = props.editingApp.redirectUris.join('\n')
    rateLimitPerMinute.value = props.editingApp.rateLimitPerMinute || 60
    selectedScopes.value = [...props.editingApp.allowedScopes]
    return
  }

  name.value = ''
  description.value = ''
  clientType.value = 'confidential'
  homepageUrl.value = ''
  logoUrl.value = ''
  redirectUrisText.value = ''
  rateLimitPerMinute.value = 60
  const defaults = ['openid', 'profile', 'streamer:guard:read', 'streamer:points:read']
  const availableSet = new Set(props.availableScopes.map((item) => item.scope))
  selectedScopes.value = defaults.filter((scope) => availableSet.has(scope))
  if (selectedScopes.value.length === 0 && props.availableScopes.length > 0) {
    selectedScopes.value = [props.availableScopes[0].scope]
  }
}

watch(
  () => [props.open, props.editingApp] as const,
  ([open]) => {
    if (open) {
      resetForm()
    }
  },
  { immediate: true },
)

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

function selectAllScopes() {
  selectedScopes.value = props.availableScopes.map((item) => item.scope)
}

function selectReadOnlyScopes() {
  selectedScopes.value = props.availableScopes
    .filter((item) => item.category !== 'write')
    .map((item) => item.scope)
}

function categoryBadgeText(category: OAuthScopeDefinition['category']) {
  if (category === 'write') return '写入'
  if (category === 'identity') return '身份'
  return '只读'
}

function categoryBadgeVariant(category: OAuthScopeDefinition['category']) {
  if (category === 'write') return 'outline' as const
  if (category === 'identity') return 'default' as const
  return 'secondary' as const
}

function validateRedirectUri(raw: string): string | null {
  if (raw.includes('*')) return `回调地址不允许包含通配符：${raw}`
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return `回调地址格式无效：${raw}`
  }
  if (raw.includes('#') || parsed.hash) return `回调地址不能包含 # 片段：${raw}`
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]')
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return `回调地址须使用 https://，本地调试可使用 http://localhost 或 127.0.0.1：${raw}`
  }
  return null
}

function validateOptionalHttpUrl(raw: string, label: string): string | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return `${label}必须以 http:// 或 https:// 开头`
    }
    return null
  } catch {
    return `${label}格式无效`
  }
}

function handleSubmit() {
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    toast.warning('请填写应用名称')
    return
  }

  const trimmedHomepage = homepageUrl.value.trim()
  const trimmedLogo = logoUrl.value.trim()
  const homepageErr = validateOptionalHttpUrl(trimmedHomepage, '站点主页 URL')
  if (homepageErr) {
    toast.warning(homepageErr)
    return
  }
  const logoErr = validateOptionalHttpUrl(trimmedLogo, '应用图标 URL')
  if (logoErr) {
    toast.warning(logoErr)
    return
  }

  const redirectUris = Array.from(
    new Set(
      redirectUrisText.value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  )

  if (redirectUris.length === 0) {
    toast.warning('请至少填写一个回调地址（Redirect URI）')
    return
  }
  if (redirectUris.length > 10) {
    toast.warning('回调地址最多配置 10 条')
    return
  }
  for (const uri of redirectUris) {
    const err = validateRedirectUri(uri)
    if (err) {
      toast.warning(err)
      return
    }
  }

  if (selectedScopes.value.length === 0) {
    toast.warning('请至少选择一个允许申请的权限范围')
    return
  }

  const common = {
    name: trimmedName,
    description: description.value.trim() || null,
    homepageUrl: trimmedHomepage || null,
    logoUrl: trimmedLogo || null,
    redirectUris,
    allowedScopes: [...selectedScopes.value],
    rateLimitPerMinute: Math.min(6000, Math.max(1, Math.round(rateLimitPerMinute.value || 60))),
  }

  if (props.editingApp) {
    emit('submitUpdate', {
      id: props.editingApp.id,
      ...common,
    })
  } else {
    emit('submitCreate', {
      clientType: clientType.value,
      ...common,
    })
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col">
      <DialogHeader>
        <DialogTitle>{{ isEditing ? '编辑 OAuth 应用' : '创建 OAuth 应用' }}</DialogTitle>
      </DialogHeader>

      <div class="flex-1 overflow-y-auto pr-1 space-y-4 py-2">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="应用名称"
            required
          >
            <Input
              v-model="name"
              placeholder="例如：我的舰长专属站"
              maxlength="64"
            />
          </FormField>

          <FormField
            label="客户端类型"
            :description="isEditing ? '创建后不可修改' : clientType === 'public' ? '适用于纯前端或单页应用，强制使用 PKCE (S256)' : '适用于带后端的应用，使用 Client Secret 鉴权'"
          >
            <ToggleGroup
              :model-value="clientType"
              type="single"
              class="w-full grid grid-cols-2"
              :disabled="isEditing"
              @update:model-value="(val) => { if (val === 'confidential' || val === 'public') clientType = val }"
            >
              <ToggleGroupItem value="confidential">
                服务端应用
              </ToggleGroupItem>
              <ToggleGroupItem value="public">
                纯前端 / SPA
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </div>

        <FormField label="应用简介">
          <Input
            v-model="description"
            placeholder="展示在观众授权页的一句话介绍"
            maxlength="256"
          />
        </FormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="站点主页 URL">
            <Input
              v-model="homepageUrl"
              placeholder="https://example.com"
              maxlength="512"
            />
          </FormField>
          <FormField label="应用图标 URL">
            <Input
              v-model="logoUrl"
              placeholder="https://example.com/logo.png"
              maxlength="512"
            />
          </FormField>
        </div>

        <FormField
          label="回调地址（Redirect URI）"
          required
          description="每行一个完整地址，最多 10 条；除本地 localhost / 127.0.0.1 外须使用 https://。"
        >
          <Textarea
            v-model="redirectUrisText"
            rows="3"
            class="font-mono text-xs"
            placeholder="https://example.com/api/auth/callback/vtsuru&#10;http://localhost:3000/callback"
          />
        </FormField>

        <FormField
          label="频率限制（次 / 分钟）"
          description="单应用调用 OAuth 资源接口的每分钟上限（1–6000）。"
        >
          <NumberField
            v-model="rateLimitPerMinute"
            :min="1"
            :max="6000"
            :step="10"
          />
        </FormField>

        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-foreground">
              允许申请的权限范围（{{ selectedScopes.length }} / {{ availableScopes.length }}）
            </span>
            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                @click="selectReadOnlyScopes"
              >
                仅只读与身份
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                @click="selectAllScopes"
              >
                全选
              </Button>
            </div>
          </div>

          <div
            v-for="section in groupedScopes"
            :key="section.group"
            class="rounded-lg border border-border p-3 space-y-2"
          >
            <div class="text-xs font-semibold text-muted-foreground">
              {{ section.group }}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                v-for="item in section.items"
                :key="item.scope"
                class="flex items-start gap-2 rounded-md border border-border/60 p-2 cursor-pointer hover:bg-muted/40 min-w-0"
              >
                <Checkbox
                  :model-value="selectedScopes.includes(item.scope)"
                  class="mt-0.5 shrink-0"
                  @update:model-value="(val) => toggleScope(item.scope, val)"
                />
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-xs font-medium text-foreground">{{ item.label }}</span>
                    <Badge
                      :variant="categoryBadgeVariant(item.category)"
                      size="xs"
                    >
                      {{ categoryBadgeText(item.category) }}
                    </Badge>
                  </div>
                  <code class="block text-[11px] font-mono text-muted-foreground truncate">{{ item.scope }}</code>
                  <p class="text-[11px] text-muted-foreground leading-snug">
                    {{ item.description }}
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          :disabled="saving"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          type="button"
          variant="brand"
          :disabled="saving"
          @click="handleSubmit"
        >
          {{ saving ? '保存中...' : isEditing ? '保存修改' : '创建应用' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
