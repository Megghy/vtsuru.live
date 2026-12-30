<script setup lang="ts">
import { ExternalLink, Globe, ShieldCheck, Unlink } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { listViewerOAuthGrants, revokeViewerOAuthGrant, type ViewerOAuthGrantItem } from '@/api/oauthApp'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Spin } from '@/shared/ui/spin'
import { getUserErrorMessage } from '@/shared/utils'

const auth = useBiliAuth()
const loading = ref(false)
const revokingId = ref<number | null>(null)
const grants = ref<ViewerOAuthGrantItem[]>([])
let loadGen = 0

async function loadGrants() {
  const gen = ++loadGen
  grants.value = []
  if (!auth.isAuthed) {
    loading.value = false
    return
  }
  loading.value = true
  try {
    const list = await listViewerOAuthGrants()
    if (gen !== loadGen) return
    grants.value = list
  } catch (err) {
    if (gen !== loadGen) return
    toast.error(getUserErrorMessage(err, '获取已授权应用失败'))
  } finally {
    if (gen === loadGen) {
      loading.value = false
    }
  }
}

async function handleRevoke(item: ViewerOAuthGrantItem) {
  const gen = loadGen
  revokingId.value = item.grantId
  try {
    await revokeViewerOAuthGrant(item.grantId)
    if (gen !== loadGen) return
    grants.value = grants.value.filter((g) => g.grantId !== item.grantId)
    toast.success(`已撤销「${item.appName}」的授权`)
  } catch (err) {
    if (gen === loadGen) {
      toast.error(getUserErrorMessage(err, '撤销授权失败'))
    }
  } finally {
    if (revokingId.value === item.grantId) {
      revokingId.value = null
    }
  }
}

function formatTime(ts?: number | null) {
  if (!ts) return '尚未使用'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

watch(
  () => [auth.isAuthed, auth.usesAccountIdentity, auth.biliAuth.id, auth.biliToken] as const,
  () => {
    void loadGrants()
  },
  { immediate: true },
)

defineExpose({ reset: loadGrants })
</script>

<template>
  <Card v-if="auth.isAuthed">
    <CardHeader class="pb-3">
      <div class="flex items-center justify-between gap-2">
        <CardTitle class="text-base flex items-center gap-2">
          <ShieldCheck class="size-4 text-primary" />
          已授权的外部应用
        </CardTitle>
        <Badge
          variant="secondary"
          size="xs"
          class="tabular-nums"
        >
          {{ grants.length }}
        </Badge>
      </div>
    </CardHeader>

    <CardContent>
      <div
        v-if="loading"
        class="py-6 flex justify-center"
      >
        <Spin />
      </div>

      <Empty
        v-else-if="grants.length === 0"
        :icon="Globe"
        title="暂无已授权的外部网站"
        description="使用 VTsuru 登录外部网站后，授权记录会显示在这里。"
      />

      <div
        v-else
        class="divide-y divide-border"
      >
        <div
          v-for="item in grants"
          :key="item.grantId"
          class="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
        >
          <div class="flex items-start gap-3 min-w-0 flex-1">
            <Avatar class="size-9 border border-border shrink-0 mt-0.5">
              <AvatarImage
                v-if="item.appLogoUrl"
                :src="item.appLogoUrl"
                :alt="item.appName"
              />
              <AvatarFallback>
                <Globe class="size-4 text-muted-foreground" />
              </AvatarFallback>
            </Avatar>

            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm font-medium text-foreground truncate">{{ item.appName }}</span>
                <span class="text-xs text-muted-foreground">{{ item.streamerName }} 的应用</span>
                <a
                  v-if="item.appHomepageUrl"
                  :href="item.appHomepageUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-0.5 text-xs text-primary hover:underline"
                >
                  站点
                  <ExternalLink class="size-3" />
                </a>
              </div>

              <div class="flex flex-wrap gap-1">
                <Badge
                  v-for="scope in item.scopes"
                  :key="scope.scope"
                  :variant="scope.category === 'write' ? 'outline' : 'secondary'"
                  size="xs"
                >
                  {{ scope.label }}
                </Badge>
              </div>

              <div class="text-[11px] text-muted-foreground">
                授权时间：{{ formatTime(item.createdAt) }} · 最近使用：{{ formatTime(item.lastUsedAt) }}
              </div>
            </div>
          </div>

          <Popconfirm
            title="撤销该应用授权？"
            description="撤销后该外部网站持有的访问令牌将立即失效。"
            positive-text="确认撤销"
            negative-text="取消"
            align="end"
            @positive-click="handleRevoke(item)"
          >
            <template #trigger>
              <Button
                variant="outline"
                size="xs"
                class="shrink-0 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                :disabled="revokingId === item.grantId"
              >
                <Unlink class="size-3.5 mr-1" />
                撤销
              </Button>
            </template>
          </Popconfirm>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
