<script setup lang="ts">
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ExternalLink,
  Globe,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import {
  type OAuthAuthorizeParamsRequest,
  type OAuthAuthorizePreviewResponse,
  previewOAuthAuthorize,
  submitOAuthAuthorizeDecision,
} from '@/api/oauthApp'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/shared/ui/card'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { getUserErrorMessage } from '@/shared/utils'
import { buildBiliAuthRoute } from '@/shared/utils/authRedirect'

const route = useRoute()
const router = useRouter()
const biliAuth = useBiliAuth()

const loading = ref(true)
const submitting = ref(false)
const needsAuth = ref(false)
const errorMessage = ref('')
const preview = ref<OAuthAuthorizePreviewResponse | null>(null)
const previewedParams = ref<OAuthAuthorizeParamsRequest | null>(null)
let initGen = 0

function parseAuthorizeParams(): { params: OAuthAuthorizeParamsRequest | null; error?: string } {
  const keys = [
    'client_id',
    'redirect_uri',
    'response_type',
    'scope',
    'state',
    'nonce',
    'code_challenge',
    'code_challenge_method',
    'prompt',
  ] as const

  const values: Record<string, string | null> = {}
  for (const key of keys) {
    const raw = route.query[key]
    if (Array.isArray(raw)) {
      if (raw.length > 1) {
        return { params: null, error: '来源网站的授权链接参数有误，请返回原网站重试。' }
      }
      values[key] = typeof raw[0] === 'string' ? raw[0] : null
    } else {
      values[key] = typeof raw === 'string' ? raw : null
    }
  }

  const clientId = values.client_id?.trim() ?? ''
  const redirectUri = values.redirect_uri?.trim() ?? ''
  const responseType = values.response_type?.trim() ?? ''
  const scope = values.scope?.trim() ?? ''

  if (!clientId || !redirectUri || !responseType || !scope) {
    return {
      params: null,
      error: '来源网站的授权链接不完整，请返回原网站重新发起登录。',
    }
  }

  // state 与 nonce 为不透明参数，必须保留原值不可 trim。
  return {
    params: {
      clientId,
      redirectUri,
      responseType,
      scope,
      state: values.state,
      nonce: values.nonce,
      codeChallenge: values.code_challenge?.trim() || null,
      codeChallengeMethod: values.code_challenge_method?.trim() || null,
      prompt: values.prompt?.trim() || null,
    },
  }
}

const currentIdentityKey = computed(() => `${biliAuth.usesAccountIdentity}:${biliAuth.biliAuth.id ?? 0}:${biliAuth.biliToken ?? ''}`)

function goToBiliAuth() {
  void router.push(buildBiliAuthRoute(route.fullPath))
}

function switchAccount() {
  void biliAuth.signOut({
    redirectTo: `/bili-auth?redirect=${encodeURIComponent(route.fullPath)}`,
  })
}

async function handleDecision(approved: boolean, targetParams = previewedParams.value, expectedGen = initGen) {
  if (!targetParams || expectedGen !== initGen) return
  submitting.value = true
  try {
    const res = await submitOAuthAuthorizeDecision({
      ...targetParams,
      approved,
    })
    if (expectedGen !== initGen) return
    window.location.assign(res.redirectUrl)
  } catch (err) {
    if (expectedGen === initGen) {
      toast.error(getUserErrorMessage(err, '授权操作失败，请稍后重试'))
      submitting.value = false
    }
  }
}

async function initialize() {
  const gen = ++initGen
  loading.value = true
  submitting.value = false
  errorMessage.value = ''
  needsAuth.value = false
  preview.value = null
  previewedParams.value = null

  const { params, error } = parseAuthorizeParams()
  if (!params) {
    errorMessage.value = error ?? '授权参数无效。'
    loading.value = false
    return
  }

  await biliAuth.sessionReady
  if (gen !== initGen) return
  if (!biliAuth.isAuthed) {
    needsAuth.value = true
    loading.value = false
    return
  }

  if (!biliAuth.biliAuth.id) {
    const ok = await biliAuth.getAuthInfo()
    if (gen !== initGen) return
    if (!ok || !biliAuth.biliAuth.id) {
      needsAuth.value = true
      loading.value = false
      return
    }
  }

  try {
    const data = await previewOAuthAuthorize(params)
    if (gen !== initGen) return
    preview.value = data
    previewedParams.value = Object.freeze({ ...params })
    if (data.canAutoApprove) {
      await handleDecision(true, previewedParams.value, gen)
      return
    }
  } catch (err) {
    if (gen !== initGen) return
    errorMessage.value = getUserErrorMessage(err, '无法加载授权信息，请返回原网站重试。')
  } finally {
    if (gen === initGen) {
      loading.value = false
    }
  }
}

watch(
  [() => route.fullPath, currentIdentityKey],
  () => {
    void initialize()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  initGen++
})
</script>

<template>
  <div class="min-h-screen bg-background flex items-center justify-center p-4">
    <Card class="w-full max-w-md shadow-sm">
      <!-- 加载中 -->
      <template v-if="loading">
        <CardContent class="py-12 flex flex-col items-center justify-center gap-3 text-center">
          <Spin />
          <p class="text-sm text-muted-foreground">
            正在验证授权请求...
          </p>
        </CardContent>
      </template>

      <!-- 参数或校验错误 -->
      <template v-else-if="errorMessage">
        <CardHeader class="text-center pb-2">
          <div class="mx-auto size-11 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mb-2">
            <AlertTriangle class="size-5" />
          </div>
          <CardTitle class="text-lg">
            授权请求无效
          </CardTitle>
        </CardHeader>
        <CardContent class="text-center space-y-3">
          <p class="text-sm text-muted-foreground">
            {{ errorMessage }}
          </p>
        </CardContent>
        <CardFooter class="justify-center">
          <Button
            variant="outline"
            @click="router.push('/')"
          >
            返回 VTsuru 首页
          </Button>
        </CardFooter>
      </template>

      <!-- 未完成 B 站认证 -->
      <template v-else-if="needsAuth">
        <CardHeader class="text-center pb-2">
          <div class="mx-auto size-11 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2">
            <LogIn class="size-5" />
          </div>
          <CardTitle class="text-lg">
            请先完成 B 站观众认证
          </CardTitle>
        </CardHeader>
        <CardContent class="text-center space-y-3">
          <p class="text-sm text-muted-foreground">
            完成 B 站账号认证后，将自动返回此页面继续授权。
          </p>
        </CardContent>
        <CardFooter class="flex flex-col gap-2">
          <Button
            variant="brand"
            class="w-full"
            @click="goToBiliAuth"
          >
            前往 B 站认证
            <ArrowRight class="size-4 ml-1.5" />
          </Button>
          <Button
            variant="ghost"
            class="w-full"
            @click="router.push('/')"
          >
            取消并返回首页
          </Button>
        </CardFooter>
      </template>

      <!-- 授权确认 -->
      <template v-else-if="preview">
        <CardHeader class="space-y-3 pb-3">
          <div class="flex items-center justify-center gap-3">
            <Avatar class="size-11 border border-border">
              <AvatarImage
                v-if="preview.app.logoUrl"
                :src="preview.app.logoUrl"
                :alt="preview.app.name"
              />
              <AvatarFallback>
                <Globe class="size-5 text-muted-foreground" />
              </AvatarFallback>
            </Avatar>
            <ArrowRight class="size-4 text-muted-foreground" />
            <Avatar class="size-11 border border-border">
              <AvatarImage
                v-if="preview.viewer.avatar"
                :src="preview.viewer.avatar"
                :alt="preview.viewer.name ?? ''"
              />
              <AvatarFallback>
                <User class="size-5 text-muted-foreground" />
              </AvatarFallback>
            </Avatar>
          </div>

          <div class="text-center space-y-1">
            <CardTitle class="text-lg">
              授权「{{ preview.app.name }}」
            </CardTitle>
            <p class="text-xs text-muted-foreground">
              由主播 <span class="font-medium text-foreground">{{ preview.streamer.name }}</span> 创建
              <template v-if="preview.app.redirectOrigin">
                · 授权后将返回 <code class="font-mono text-foreground">{{ preview.app.redirectOrigin }}</code>
              </template>
            </p>
            <p
              v-if="preview.app.description"
              class="text-xs text-muted-foreground pt-0.5"
            >
              {{ preview.app.description }}
            </p>
          </div>
        </CardHeader>

        <CardContent class="space-y-4">
          <div class="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
            <div class="min-w-0 truncate">
              <span class="text-muted-foreground">当前身份：</span>
              <span class="font-medium text-foreground">{{ preview.viewer.name || `UID ${preview.viewer.uid}` }}</span>
              <span class="text-muted-foreground ml-1 tabular-nums">(UID {{ preview.viewer.uid }})</span>
            </div>
            <Button
              variant="ghost"
              size="xs"
              class="shrink-0"
              @click="switchAccount"
            >
              切换账号
            </Button>
          </div>

          <div class="space-y-2">
            <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <ShieldCheck class="size-3.5 text-primary" />
              将向该网站开放以下权限
            </div>

            <div class="rounded-lg border border-border divide-y divide-border/70">
              <div
                v-for="item in preview.requestedScopes"
                :key="item.scope"
                class="flex items-start gap-2.5 px-3 py-2.5"
              >
                <Check class="size-3.5 text-primary mt-0.5 shrink-0" />
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-xs font-medium text-foreground">{{ item.label }}</span>
                    <Badge
                      v-if="item.category === 'write'"
                      variant="outline"
                      size="xs"
                    >
                      可执行操作
                    </Badge>
                  </div>
                  <p class="text-[11px] text-muted-foreground leading-snug">
                    {{ item.description }}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Separator />

          <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>仅限当前主播相关数据，可随时在账户设置中撤销。</span>
            <a
              v-if="preview.app.homepageUrl"
              :href="preview.app.homepageUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-primary hover:underline shrink-0"
            >
              官网
              <ExternalLink class="size-3" />
            </a>
          </div>
        </CardContent>

        <CardFooter class="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            :disabled="submitting"
            @click="handleDecision(false)"
          >
            拒绝
          </Button>
          <Button
            variant="brand"
            :disabled="submitting"
            @click="handleDecision(true)"
          >
            {{ submitting ? '提交中...' : '允许授权' }}
          </Button>
        </CardFooter>
      </template>
    </Card>
  </div>
</template>
