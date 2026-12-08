<script setup lang="ts">
import {
  ArrowLeftRight,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { createBiliAuthUrl, parseBiliAuthCredential } from '@/apps/account/components/biliAuthCredential'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { CURRENT_HOST } from '@/shared/config'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { copyToClipboard, toast } from '@/shared/utils'

const auth = useBiliAuth()
const account = useAccount()
const router = useRouter()
const adding = ref(false)
const working = ref(false)
const credentialInput = ref('')
const refreshedLink = ref('')

const accountCount = computed(() => auth.biliTokens.length)
const maskedLoginUrl = computed(() => createBiliAuthUrl(CURRENT_HOST, '************'))
const usesAccountIdentity = computed(() => Boolean(auth.usesAccountIdentity || account.value?.id))

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function goToBiliAuth() {
  adding.value = false
  void router.push({ name: 'bili-auth', query: { redirect: '/manage/user/settings' } })
}

function switchSiteBiliAccount() {
  void auth.signOut({
    redirectTo: `/bili-auth?redirect=${encodeURIComponent('/manage/user/settings')}`,
  })
}

async function switchAccount(token: string) {
  if (token === auth.biliToken) return

  working.value = true
  try {
    await auth.setCurrentAuth(token)
    if (!auth.biliAuth.id || auth.biliToken !== token) throw new Error('账号认证已失效')
    toast.success(`已切换至 ${auth.biliAuth.name}`)
  } catch (error) {
    toast.error(`切换失败：${errorText(error)}`)
  } finally {
    working.value = false
  }
}

async function removeAccount(token: string) {
  if (token !== auth.biliToken) {
    auth.biliTokens = auth.biliTokens.filter((item) => item.token !== token)
    toast.success('账号已移除')
    return
  }

  const next = auth.biliTokens.find((item) => item.token !== token)
  await auth.logout()
  if (next) await auth.setCurrentAuth(next.token)
  toast.success(next ? `已切换至 ${next.name ?? `UID ${next.uId}`}` : '已退出认证账号')
}

async function addAccount() {
  let token: string
  try {
    token = parseBiliAuthCredential(credentialInput.value)
  } catch (error) {
    toast.warning(errorText(error))
    return
  }

  working.value = true
  try {
    await auth.setCurrentAuth(token)
    if (!auth.biliAuth.id || auth.biliToken !== token) throw new Error('认证信息无效或已过期')
    credentialInput.value = ''
    adding.value = false
    toast.success(`已添加 ${auth.biliAuth.name}`)
  } catch (error) {
    toast.error(`添加失败：${errorText(error)}`)
  } finally {
    working.value = false
  }
}

async function copyLoginUrl() {
  try {
    await copyToClipboard(createBiliAuthUrl(CURRENT_HOST, auth.biliToken))
    toast.success('快捷登录链接已复制')
  } catch (error) {
    toast.error(`复制失败：${errorText(error)}`)
  }
}

async function rotateLoginUrl() {
  working.value = true
  try {
    if (!(await auth.rotateSession())) {
      throw new Error('无法刷新登录链接')
    }
    refreshedLink.value = createBiliAuthUrl(CURRENT_HOST, auth.biliToken)
  } catch (error) {
    toast.error(`刷新失败：${errorText(error)}`)
  } finally {
    working.value = false
  }
}

function reset() {
  adding.value = false
  credentialInput.value = ''
}

defineExpose({ reset })
</script>

<template>
  <section class="point-settings__panel">
    <div class="point-settings__panel-header">
      <div class="point-settings__panel-title">
        <span class="point-settings__panel-icon">
          <User class="size-4" />
        </span>
        <div>
          <h2>认证账号</h2>
          <span>
            <template v-if="usesAccountIdentity">
              {{ account.biliUserAuthInfo ? '站内账号已绑定 Bilibili 身份' : '站内账号尚未绑定 Bilibili 身份' }}
            </template>
            <template v-else>
              {{ accountCount > 0 ? `已保存 ${accountCount} 个快捷认证账号` : '尚未登录认证账号' }}
            </template>
          </span>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Popconfirm
          v-if="usesAccountIdentity && account.biliUserAuthInfo"
          title="切换或添加其他 B 站账号？"
          description="当前使用站内账号登录，切换其他 B 站账号会先退出当前登录，再前往弹幕认证页。"
          positive-text="继续切换"
          negative-text="取消"
          align="end"
          side="bottom"
          @positive-click="switchSiteBiliAccount"
        >
          <template #trigger>
            <Button
              variant="outline"
              class="gap-1.5"
            >
              <ArrowLeftRight class="size-3.5" />
              切换 / 添加账号
            </Button>
          </template>
        </Popconfirm>

        <Button
          v-else-if="usesAccountIdentity"
          variant="brand"
          class="gap-1.5"
          @click="goToBiliAuth"
        >
          <Plus class="size-3.5" />
          绑定 Bilibili 账号
        </Button>

        <Button
          v-else
          variant="brand"
          class="gap-1.5"
          @click="adding = true"
        >
          <Plus class="size-3.5" />
          添加认证账号
        </Button>
      </div>
    </div>

    <div class="p-4 space-y-4">
      <div
        v-if="working || auth.isLoading"
        class="py-10 flex justify-center"
      >
        <Spin />
      </div>

      <template v-else>
        <div
          v-if="usesAccountIdentity"
          class="p-3.5 rounded-lg border text-xs space-y-2.5"
          :class="
            account.biliUserAuthInfo
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-amber-500/30 bg-amber-500/5'
          "
        >
          <template v-if="account.biliUserAuthInfo">
            <div class="flex items-center justify-between gap-3 flex-wrap">
              <div class="flex items-center gap-3 min-w-0">
                <Avatar class="size-9 shrink-0">
                  <AvatarImage :src="auth.biliAuth.avatar" />
                  <AvatarFallback>{{ account.biliUserAuthInfo.name?.slice(0, 1) ?? 'B' }}</AvatarFallback>
                </Avatar>
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <strong class="text-sm font-semibold text-foreground truncate">
                      {{ account.biliUserAuthInfo.name || 'Bilibili 用户' }}
                    </strong>
                    <Badge
                      variant="success"
                      size="sm"
                    >
                      当前已登录
                    </Badge>
                  </div>
                  <div class="text-[11px] font-mono text-muted-foreground">
                    UID {{ account.biliUserAuthInfo.userId }}
                  </div>
                </div>
              </div>
            </div>
            <div class="text-muted-foreground text-[11px] leading-relaxed">
              支持 B 站弹幕一键登录；设置密码后也可使用 B 站 UID 加密码登录。如需更换其他 B 站账号，可点击右上角「切换 / 添加账号」。
            </div>
          </template>
          <template v-else>
            <div class="font-semibold text-amber-600 dark:text-amber-400">尚未绑定 Bilibili 观众身份</div>
            <div class="text-muted-foreground text-[11px] leading-relaxed">
              绑定后可在用户中心查看各频道积分、订单、视频投稿与点播排队记录。
            </div>
          </template>
        </div>

        <Empty
          v-else-if="accountCount === 0"
          description="暂无认证账号"
          class="py-6"
        />

        <div
          v-else
          class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <article
            v-for="item in auth.biliTokens"
            :key="item.token"
            class="p-3 rounded-lg border flex items-center gap-3 min-w-0 transition-colors"
            :class="
              item.token === auth.biliToken
                ? 'border-primary/45 bg-primary/5'
                : 'border-border bg-background hover:bg-muted/30'
            "
          >
            <Avatar class="size-9 shrink-0">
              <AvatarImage :src="item.token === auth.biliToken ? auth.biliAuth.avatar : undefined" />
              <AvatarFallback>{{ item.name?.slice(0, 1) ?? 'B' }}</AvatarFallback>
            </Avatar>
            <div class="flex-1 min-w-0">
              <strong class="text-xs font-semibold text-foreground block truncate">
                {{ item.name || 'Bilibili 用户' }}
              </strong>
              <span class="text-[11px] font-mono text-muted-foreground block truncate">UID {{ item.uId }}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Badge
                v-if="item.token === auth.biliToken"
                variant="default"
                size="sm"
              >
                当前
              </Badge>
              <Button
                v-else
                size="xs"
                variant="outline"
                @click="switchAccount(item.token)"
              >
                切换
              </Button>
              <Popconfirm
                :title="item.token === auth.biliToken ? '退出并移除当前账号？' : '移除这个账号？'"
                positive-text="确认"
                negative-text="取消"
                align="end"
                @positive-click="removeAccount(item.token)"
              >
                <template #trigger>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="text-destructive hover:bg-destructive/10"
                    aria-label="移除账号"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </template>
                {{ item.token === auth.biliToken ? '退出并移除当前账号？' : '移除这个账号？' }}
              </Popconfirm>
            </div>
          </article>
        </div>
      </template>

      <div
        v-if="!usesAccountIdentity"
        class="p-3 rounded-lg border border-border/80 bg-muted/20 space-y-2 text-xs"
      >
        <div class="flex items-center gap-1.5">
          <KeyRound class="size-3.5 text-muted-foreground" />
          <strong class="text-foreground">快捷登录链接</strong>
          <Badge
            variant="secondary"
            size="xs"
          >
            已遮盖
          </Badge>
        </div>
        <div class="flex items-center gap-2 max-[600px]:flex-col max-[600px]:items-stretch">
          <code
            class="flex-1 min-w-0 px-2.5 py-1.5 bg-background rounded border border-border font-mono text-[11px] text-muted-foreground truncate"
          >
            {{ maskedLoginUrl }}
          </code>
          <div class="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              class="gap-1.5"
              :disabled="!auth.biliToken"
              @click="copyLoginUrl"
            >
              <Copy class="size-3.5" />
              复制
            </Button>
            <Popconfirm
              title="刷新登录链接？"
              positive-text="刷新"
              negative-text="取消"
              align="end"
              @positive-click="rotateLoginUrl"
            >
              <template #trigger>
                <Button
                  variant="outline"
                  class="gap-1.5"
                  :disabled="!auth.biliAuth.id"
                >
                  <RefreshCw class="size-3.5" />
                  刷新
                </Button>
              </template>
              刷新后当前登录链接会立即失效，确定继续吗？
            </Popconfirm>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 添加账号弹窗 -->
  <Dialog v-model:open="adding">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-base">添加认证账号</DialogTitle>
        <DialogDescription class="text-xs">
          可以通过 B 站弹幕一键认证登录，或粘贴已保存的快捷登录链接与 Token。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 py-2 text-xs">
        <div class="p-3 rounded-lg border border-border bg-muted/30 space-y-2">
          <div class="font-medium text-foreground">B 站弹幕一键认证</div>
          <p class="text-[11px] text-muted-foreground leading-relaxed">
            向指定直播间发送一次性认证弹幕即可完成登录，认证成功后将自动返回账户设置。
          </p>
          <Button
            variant="outline"
            class="w-full gap-1.5"
            @click="goToBiliAuth"
          >
            <ExternalLink class="size-3.5" />
            前往弹幕一键认证
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <Separator class="flex-1" />
          <span class="text-[11px] text-muted-foreground shrink-0">或粘贴快捷凭据</span>
          <Separator class="flex-1" />
        </div>

        <Input
          v-model="credentialInput"
          type="password"
          placeholder="粘贴登录链接、#auth=... 或认证 Token"
          class="font-mono"
          @keyup.enter="addAccount"
        />
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="adding = false"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :disabled="working"
          @click="addAccount"
        >
          添加并切换
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 刷新后的新链接提示弹窗 -->
  <Dialog
    :open="Boolean(refreshedLink)"
    @update:open="!$event && (refreshedLink = '')"
  >
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-base">新的快捷登录链接</DialogTitle>
      </DialogHeader>
      <div class="space-y-2 py-2 text-xs">
        <p class="text-muted-foreground">请保存好新的登录链接，原链接已失效：</p>
        <Input
          :model-value="refreshedLink"
          readonly
          class="font-mono"
        />
      </div>
      <DialogFooter>
        <Button
          class="flex items-center gap-1"
          @click="(copyToClipboard(refreshedLink), toast.success('已复制新链接'), (refreshedLink = ''))"
        >
          <Copy class="size-3.5" />
          复制并关闭
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
