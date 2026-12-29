<script setup lang="ts">
import {
  CircleHelp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Image,
  Link2,
  LogOut,
  MoreHorizontal,
  Palette,
  Pencil,
  Share2,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  getAccountPageAlias,
  GetSelfAccount,
  logoutAccount,
  UpdatePageAlias,
  useAccount,
} from '@/api/account'
import {
  postApiAccountBindBili,
  postApiAccountChangeBili,
  postApiAccountChangeName,
  postApiAccountResetBili,
  postApiAccountResetToken,
} from '@/api/generated/account/account'
import { BiliAuthCodeStatusType } from '@/api/generated/model'
import AccountSecurityPanel from '@/apps/account/components/AccountSecurityPanel.vue'
import DashboardOnboardingStrip from '@/apps/manage/components/dashboard/DashboardOnboardingStrip.vue'
import DashboardQuickAccess from '@/apps/manage/components/dashboard/DashboardQuickAccess.vue'
import PublicLinksDialog from '@/apps/manage/components/dashboard/PublicLinksDialog.vue'
import EventFetcherStatusCard from '@/apps/manage/components/event-fetcher/EventFetcherStatusCard.vue'
import BlackListPane from '@/apps/manage/pages/settings/BlackListPane.vue'
import SettingPaymentView from '@/apps/manage/pages/settings/SettingPaymentView.vue'
import SettingsManageView from '@/apps/manage/pages/settings/SettingsManageView.vue'
import CaptchaWidget from '@/domains/auth/CaptchaWidget.vue'
import { buildUserPublicPath, buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import UpdateNoteContainer from '@/shared/components/UpdateNoteContainer.vue'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import { refreshCaptcha, requestWithCaptchaRetry } from '@/shared/captcha'
import { availableAPIs, currentAPIKey, isDev, setSelectedAPIKey } from '@/shared/config'
import { checkUpdateNote } from '@/shared/services/UpdateNote'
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
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'

const token = ref('')
const turnstile = ref()

const accountInfo = useAccount()
const message = useMessage()
const route = useRoute()
const router = useRouter()

const selectedTab = useRouteQueryParam('tab', 'info', { transform: String })

watch(
  () => [selectedTab.value, route.query.setting, route.query.template, route.query.sub] as const,
  ([tab, setting, tpl, sub]) => {
    if (tab === 'setting' && setting === 'index') {
      void router.replace({ name: 'manage-userPageBuilder', query: { mode: 'legacy' } })
      return
    }
    if (tab === 'setting' && sub === 'blacklist') {
      void router.replace({ query: { ...route.query, tab: 'blacklist', sub: undefined }, hash: route.hash })
      return
    }
    if (tab === 'template') {
      const targetName = tpl === 'schedule' ? 'manage-schedule' : 'manage-songList'
      void router.replace({ name: targetName, query: { openTemplate: '1' } })
    }
  },
  { immediate: true },
)

const blacklistCount = computed(
  () => Object.keys(accountInfo.value?.biliBlackList ?? {}).length + (accountInfo.value?.blackList?.length ?? 0),
)

const bindBiliCodeModalVisible = ref(false)
const resetNameModalVisible = ref(false)
const pageAliasModalVisible = ref(false)
const publicLinksModalVisible = ref(false)
const logoutDialogVisible = ref(false)
const showToken = ref(false)

watch(
  () => route.query.action,
  (action) => {
    if (action === 'bind-bili') {
      selectedTab.value = 'info'
      bindBiliCodeModalVisible.value = true
      const nextQuery = { ...route.query }
      delete nextQuery.action
      void router.replace({ query: nextQuery, hash: route.hash })
    }
  },
  { immediate: true },
)

const newName = ref('')
const newPageAlias = ref('')
const biliCode = ref('')
const isLoading = ref(false)

const formattedCreateAt = computed(() => {
  const ts = accountInfo.value?.createAt
  if (!ts) return ''
  const date = new Date(typeof ts === 'number' && ts < 1e12 ? ts * 1000 : ts)
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
})

function goToDecorate(action?: 'theme') {
  if (action) {
    void router.push({ name: 'manage-userPageBuilder', query: { action } })
  } else {
    void router.push({ name: 'manage-userPageBuilder' })
  }
}

const pageAlias = computed(() => getAccountPageAlias(accountInfo.value))
const publicPagePath = computed(() => buildUserPublicPath(accountInfo.value))
const publicPageUrl = computed(() => buildUserPublicUrl(accountInfo.value))
const streamerProfile = computed(() => {
  const info = accountInfo.value
  if (!info?.isBiliVerified) return null
  const streamer = info.streamerInfo
  const uid = streamer?.uId || info.biliId || 0
  const roomId = streamer?.roomId || info.biliRoomId || 0
  const name = streamer?.name?.trim() || (uid ? `UID ${uid}` : '已认证主播')
  const faceUrl = streamer?.faceUrl || info.faceUrl || ''
  return {
    name,
    uid,
    roomId,
    faceUrl,
    isStreaming: Boolean(streamer?.isStreaming),
  }
})

function copyPublicPage() {
  if (!publicPageUrl.value) return
  return copyToClipboard(publicPageUrl.value, '已复制主页链接')
}

function isNewlyRegisteredAccount() {
  const ts = accountInfo.value?.createAt
  if (!ts) return false
  const ms = typeof ts === 'number' && ts < 1e12 ? ts * 1000 : new Date(ts).getTime()
  return Number.isFinite(ms) && Date.now() - ms < 24 * 60 * 60 * 1000
}

const apiOptions = availableAPIs.map((api) => ({
  label: api.name,
  value: api.key,
}))

async function handleAPIChange(value: any) {
  const selected = availableAPIs.find((api) => api.key === value)
  message.info(`正在切换到${selected?.name}...`)
  await setSelectedAPIKey(value as 'main' | 'failover')
  location.reload()
}

async function refreshAccountState() {
  await GetSelfAccount()
}

function resetBili() {
  isLoading.value = true
  postApiAccountResetBili()
    .then(async (data) => {
      if (data.code === 200) {
        message.success('已解绑B站主播账号')
        await refreshAccountState()
      } else {
        message.error(getUserErrorMessage(data.message, '解绑失败'))
      }
    })
    .catch((err) => {
      message.error(formatUserError('解除失败', err))
    })
    .finally(() => {
      isLoading.value = false
    })
}

const trimmedNewName = computed(() => newName.value.trim())
const isNameUnchanged = computed(() => trimmedNewName.value === (accountInfo.value?.name ?? '').trim())

function openPageAliasModal() {
  newPageAlias.value = pageAlias.value
  pageAliasModalVisible.value = true
}

function openResetNameModal() {
  newName.value = accountInfo.value?.name ?? ''
  resetNameModalVisible.value = true
}

async function savePageAlias() {
  if (isLoading.value) return
  const trimmed = newPageAlias.value.trim().toLowerCase()
  if (trimmed && !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(trimmed)) {
    message.error('短链别名需为 2-32 位小写字母、数字、连字符或下划线，且以字母或数字开头')
    return
  }
  isLoading.value = true
  try {
    const resp = await UpdatePageAlias(trimmed || null)
    if (resp.code === 200) {
      message.success(trimmed ? '已保存个人主页短链别名' : '已清除短链别名')
      pageAliasModalVisible.value = false
    } else {
      message.error(getUserErrorMessage(resp.message, '保存失败'))
    }
  } catch (err) {
    message.error(formatUserError('保存失败', err))
  } finally {
    isLoading.value = false
  }
}

function resetName() {
  if (isLoading.value) return
  const trimmed = trimmedNewName.value
  if (!trimmed) {
    message.error('用户名不能为空')
    return
  }
  if (isNameUnchanged.value) {
    return
  }
  isLoading.value = true
  postApiAccountChangeName({ name: trimmed })
    .then(async (data) => {
      if (data.code === 200) {
        message.success('已修改用户名')
        resetNameModalVisible.value = false
        newName.value = ''
        await refreshAccountState()
      } else {
        message.error(getUserErrorMessage(data.message, '修改失败'))
      }
    })
    .catch((err) => {
      message.error(formatUserError('修改失败', err))
    })
    .finally(() => {
      isLoading.value = false
    })
}

async function resetToken() {
  isLoading.value = true
  try {
    const data = await postApiAccountResetToken()
    if (data.code === 200) {
      message.success('已重新生成 Token')
      accountInfo.value.token = data.data
    } else {
      message.error(getUserErrorMessage(data.message, '重置失败'))
    }
  } catch (err) {
    message.error(formatUserError('重置失败', err))
  } finally {
    isLoading.value = false
  }
}

async function submitBiliCode(path: 'bind-bili' | 'change-bili', successText: string) {
  if (!biliCode.value) {
    message.error('身份码不能为空')
    return
  }
  isLoading.value = true
  try {
    const data = await requestWithCaptchaRetry<{ code: number; message?: string }>({
      getToken: () => token.value,
      refresh: () => refreshCaptcha(turnstile.value),
      request: (captchaToken) => {
        const headers = { Turnstile: captchaToken }
        return path === 'bind-bili'
          ? (postApiAccountBindBili({ code: biliCode.value }, { headers }) as any)
          : (postApiAccountChangeBili({ code: biliCode.value }, { headers }) as any)
      },
    })
    if (data.code === 200) {
      message.success(successText)
      bindBiliCodeModalVisible.value = false
      biliCode.value = ''
      await refreshAccountState()
      return
    }
    message.error(getUserErrorMessage(data.message, '操作失败，请稍后重试'))
  } catch (err) {
    console.error(err)
    message.error(getUserErrorMessage(err, '操作失败，请稍后重试'))
  } finally {
    turnstile.value?.reset()
    isLoading.value = false
  }
}

function BindBili() {
  return submitBiliCode(
    'bind-bili',
    '已绑定身份码。若在B站刷新，请同步更新',
  )
}

function ChangeBili() {
  return submitBiliCode('change-bili', '已更新身份码')
}

onMounted(() => {
  if (!isNewlyRegisteredAccount()) {
    checkUpdateNote()
  }
})

onUnmounted(() => {
  turnstile.value?.remove()
})
</script>

<template>
  <div class="flex flex-col gap-3 w-full max-w-4xl mx-auto">
    <!-- 身份码失效告警 -->
    <Alert
      v-if="accountInfo?.biliAuthCodeStatus === BiliAuthCodeStatusType.Inactive"
      variant="destructive"
      class="border-destructive/40 bg-destructive/10"
    >
      <div class="flex-between gap-3 flex-wrap">
        <div>
          <AlertTitle> 身份码已失效 </AlertTitle>
          <AlertDescription> 身份码已失效，无法获取直播间数据。 </AlertDescription>
        </div>
        <Button
          size="xs"
          variant="destructive"
          @click="bindBiliCodeModalVisible = true"
        >
          更新身份码
        </Button>
      </div>
    </Alert>

    <!-- 顶层 Tabs -->
    <MotionContentSwap
      :swap-key="!accountInfo ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="!accountInfo"
        variant="cards"
        :columns="2"
        :count="4"
      />

      <Tabs
        v-else
        v-model="selectedTab"
        class="w-full"
      >
      <div class="flex items-center justify-between flex-wrap gap-2">
        <TabsList class="max-w-full flex-wrap justify-start">
          <TabsTrigger value="info">总览与账号</TabsTrigger>
          <TabsTrigger value="setting">功能与通知</TabsTrigger>
          <TabsTrigger value="blacklist">
            互动黑名单
            <Badge
              variant="secondary"
              size="sm"
              >{{ blacklistCount }}</Badge
            >
          </TabsTrigger>
          <TabsTrigger value="security">账号安全</TabsTrigger>
          <TabsTrigger
            v-if="isDev"
            value="billing"
            >增值 (dev)</TabsTrigger
          >
        </TabsList>
        <Badge :variant="accountInfo.isBiliVerified ? 'success' : 'secondary'">
          {{ accountInfo.isBiliVerified ? `B站已绑定 · 房间 ${accountInfo.biliRoomId || '—'}` : '未绑定B站身份码' }}
        </Badge>
      </div>

      <!-- 个人信息 Tab -->
      <TabsContent
        value="info"
        class="mt-3 space-y-3"
      >
        <!-- 新主播开播准备清单（完成 3 步或手动收起后隐藏） -->
        <div v-reveal="'section'">
          <DashboardOnboardingStrip
            :account-info="accountInfo"
            @bind-bili="bindBiliCodeModalVisible = true"
            @open-settings="selectedTab = 'setting'"
            @open-links="publicLinksModalVisible = true"
          />
        </div>

        <!-- 快捷入口（收藏优先，自动按最近访问与常用推荐补齐，含主页装修） -->
        <div v-reveal="'section'">
          <DashboardQuickAccess
            :account-info="accountInfo"
            @require-bili-auth="bindBiliCodeModalVisible = true"
          />
        </div>

        <Card v-reveal="'section'">
          <CardContent class="p-4 space-y-4">
            <!-- 头部概览 -->
            <div class="space-y-3">
              <div class="flex items-start justify-between gap-3 flex-wrap">
                <div class="flex flex-col gap-1 min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-xl font-bold tracking-tight text-foreground">{{ accountInfo?.name }}</span>
                    <SimpleTooltip content="修改用户名">
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        class="text-muted-foreground hover:text-foreground"
                        aria-label="修改用户名"
                        @click="openResetNameModal"
                      >
                        <Pencil class="size-3.5" />
                      </Button>
                    </SimpleTooltip>
                    <code class="px-1.5 py-0.5 rounded bg-muted text-xs text-muted-foreground font-mono">
                      #{{ accountInfo?.id }}
                    </code>
                  </div>
                  <span
                    v-if="formattedCreateAt"
                    class="text-xs text-muted-foreground"
                    >注册于 {{ formattedCreateAt }}</span
                  >
                </div>

                <div class="flex items-center gap-1.5 flex-wrap">
                  <Button
                    size="xs"
                    variant="outline"
                    @click="goToDecorate()"
                  >
                    <Palette class="size-3.5 mr-1" />
                    主页装修
                  </Button>
                  <Button
                    v-if="publicPageUrl"
                    size="xs"
                    variant="outline"
                    @click="publicLinksModalVisible = true"
                  >
                    <Share2 class="size-3.5 mr-1" />
                    全部公开链接
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger as-child>
                      <Button
                        size="icon-xs"
                        variant="outline"
                        aria-label="更多账号操作"
                      >
                        <MoreHorizontal class="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem @select="goToDecorate('theme')">
                        <Image />
                        更换主页背景
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        class="text-destructive"
                        @select="logoutDialogVisible = true"
                      >
                        <LogOut />
                        登出账号
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <!-- 公开主页主地址条 -->
              <div
                v-if="publicPageUrl"
                class="flex items-center justify-between gap-2 flex-wrap rounded-lg border border-border bg-muted/30 px-3 py-2"
              >
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <span class="text-[11px] font-medium text-muted-foreground shrink-0">公开主页</span>
                  <code class="text-xs font-mono text-foreground truncate">{{ publicPageUrl }}</code>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <Button
                    size="xs"
                    variant="outline"
                    @click="openPageAliasModal"
                  >
                    <Link2 class="size-3.5 mr-1" />
                    {{ pageAlias ? '修改短链' : '设置短链' }}
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    @click="copyPublicPage"
                  >
                    <Copy class="size-3.5 mr-1" />
                    复制
                  </Button>
                  <SimpleTooltip content="新窗口打开公开主页">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="新窗口打开公开主页"
                      as-child
                    >
                      <a
                        :href="publicPagePath"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink class="size-3.5" />
                      </a>
                    </Button>
                  </SimpleTooltip>
                </div>
              </div>
            </div>

            <Separator />

            <!-- 连接状态区域 -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <!-- 主播 Bilibili 账户卡片 -->
              <div class="p-3.5 rounded-lg border border-border bg-card space-y-2.5">
                <div class="flex-between gap-2">
                  <span class="text-xs font-semibold tracking-wide text-foreground">主播B站账号</span>
                  <div
                    v-if="accountInfo?.isBiliVerified"
                    class="flex items-center gap-1.5"
                  >
                    <Badge
                      v-if="accountInfo.biliAuthCodeStatus === BiliAuthCodeStatusType.Active"
                      variant="success"
                      size="xs"
                    >
                      身份码有效
                    </Badge>
                    <Badge
                      v-else-if="accountInfo.biliAuthCodeStatus === BiliAuthCodeStatusType.Inactive"
                      variant="destructive"
                      size="xs"
                    >
                      身份码需更新
                    </Badge>
                    <Badge
                      v-else-if="accountInfo.biliAuthCodeStatus === BiliAuthCodeStatusType.Notfound"
                      variant="warning"
                      size="xs"
                    >
                      身份码需绑定
                    </Badge>
                  </div>
                </div>

                <div
                  v-if="accountInfo?.isBiliVerified && streamerProfile"
                  class="flex-between gap-3 flex-wrap"
                >
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="relative shrink-0">
                      <Avatar class="size-9 border border-border/60">
                        <AvatarImage
                          v-if="streamerProfile.faceUrl"
                          :src="streamerProfile.faceUrl"
                          :alt="streamerProfile.name"
                          referrerpolicy="no-referrer"
                        />
                        <AvatarFallback class="bg-brand-soft text-brand text-xs font-semibold">
                          {{ Array.from(streamerProfile.name)[0] || 'B' }}
                        </AvatarFallback>
                      </Avatar>
                      <span
                        v-if="streamerProfile.isStreaming"
                        class="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card"
                      />
                    </div>

                    <div class="min-w-0 flex-1 space-y-0.5">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span class="text-xs font-semibold text-foreground truncate">
                          {{ streamerProfile.name }}
                        </span>
                        <Badge
                          v-if="streamerProfile.isStreaming"
                          variant="success"
                          size="xs"
                        >
                          直播中
                        </Badge>
                      </div>
                      <div class="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground font-mono tabular-nums">
                        <span v-if="streamerProfile.uid">UID {{ streamerProfile.uid }}</span>
                        <a
                          v-if="streamerProfile.roomId"
                          :href="`https://live.bilibili.com/${streamerProfile.roomId}`"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-0.5 text-primary hover:underline"
                        >
                          <span>房间 {{ streamerProfile.roomId }}</span>
                          <ExternalLink class="size-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="xs"
                      variant="outline"
                      @click="bindBiliCodeModalVisible = true"
                    >
                      更新身份码
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger as-child>
                        <Button
                          size="xs"
                          variant="ghost"
                          class="text-destructive hover:bg-destructive/10"
                        >
                          解除认证
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent class="sm:max-w-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>确定解除认证吗？</AlertDialogTitle>
                          <AlertDialogDescription class="text-xs text-destructive">
                            解除后现有直播跟踪数据将被删除且无法恢复。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction
                            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            @click="resetBili"
                          >
                            确认解除
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                <div
                  v-else
                  class="flex-between gap-3 flex-wrap"
                >
                  <div class="flex items-center gap-2">
                    <Badge
                      variant="destructive"
                      size="sm"
                    >
                      未绑定
                    </Badge>
                    <span class="text-[11px] text-muted-foreground">绑定身份码后解锁弹幕互动与中控台</span>
                  </div>

                  <Button
                    size="xs"
                    variant="brand"
                    @click="bindBiliCodeModalVisible = true"
                  >
                    进行绑定
                  </Button>
                </div>
              </div>

              <!-- EventFetcher 状态卡片 -->
              <EventFetcherStatusCard />
            </div>

            <!-- Token 卡片 -->
            <div class="p-3.5 rounded-lg border border-border bg-card space-y-2">
              <div class="flex-between gap-2 flex-wrap">
                <span class="text-xs font-semibold tracking-wide text-foreground uppercase">Token</span>
                <div class="flex items-center gap-2">
                  <span class="text-[11px] text-muted-foreground">敏感凭据，用于桌面客户端与 OBS 源鉴权</span>
                  <RouterLink
                    :to="{ name: 'manage-apiKeys' }"
                    class="text-[11px] text-primary hover:underline shrink-0"
                  >
                    个人 API Key
                  </RouterLink>
                </div>
              </div>

              <div class="flex items-center gap-2 max-w-lg">
                <div class="relative flex-1">
                  <Input
                    :type="showToken ? 'text' : 'password'"
                    :model-value="accountInfo?.token"
                    readonly
                    class="pr-8 font-mono"
                  />
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                    aria-label="切换 Token 显示"
                    @click="showToken = !showToken"
                  >
                    <component
                      :is="showToken ? EyeOff : Eye"
                      class="size-3.5"
                    />
                  </Button>
                </div>

                <Button
                  size="xs"
                  variant="outline"
                  :disabled="!accountInfo?.token"
                  @click="copyToClipboard(accountInfo?.token ?? '')"
                >
                  <Copy class="h-3.5 w-3.5 mr-1" />
                  复制
                </Button>

                <AlertDialog>
                  <AlertDialogTrigger as-child>
                    <Button
                      size="xs"
                      variant="destructive"
                    >
                      重置
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent class="sm:max-w-md">
                    <AlertDialogHeader>
                      <AlertDialogTitle>确定要重新生成 Token 吗？</AlertDialogTitle>
                      <AlertDialogDescription class="text-xs">
                        重新生成后，之前使用该 Token 登录的桌面客户端以及含 Token 鉴权的 OBS 浏览器源（如弹幕机）将立即失效，需要重新配置。
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction
                        class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        @click="resetToken"
                      >
                        确认重置
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>

            <!-- API 节点切换 -->
            <div class="p-3.5 rounded-lg border border-border bg-card space-y-2">
              <div class="text-xs font-semibold tracking-wide text-foreground uppercase">API 节点设置</div>

              <div class="flex items-center gap-3 flex-wrap">
                <span class="text-xs text-muted-foreground">当前 API 节点：</span>
                <Select
                  :model-value="currentAPIKey"
                  @update:model-value="handleAPIChange"
                >
                  <SelectTrigger class="w-48">
                    <SelectValue placeholder="选择 API 节点" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="api in apiOptions"
                      :key="api.value"
                      :value="api.value"
                    >
                      {{ api.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <span class="text-xs text-muted-foreground">如果访问速度较慢可以尝试切换 API</span>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <Dialog>
                <DialogTrigger as-child>
                  <Button
                    size="xs"
                    variant="ghost"
                    >更新日志</Button
                  >
                </DialogTrigger>
                <DialogContent class="sm:max-w-2xl">
                  <DialogHeader><DialogTitle>更新日志</DialogTitle></DialogHeader>
                  <UpdateNoteContainer />
                </DialogContent>
              </Dialog>
              <Button
                as-child
                size="xs"
                variant="ghost"
              >
                <RouterLink :to="{ name: 'manage-feedback' }">问题反馈</RouterLink>
              </Button>
              <Button
                as-child
                size="xs"
                variant="ghost"
              >
                <RouterLink :to="{ name: 'support' }">技术支持</RouterLink>
              </Button>
              <Button
                as="a"
                size="xs"
                variant="ghost"
                class="gap-1"
                :href="COMMUNITY_INFO.qqGroupJoinUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>交流群 {{ COMMUNITY_INFO.qqGroupNumber }}</span>
                <ExternalLink class="size-3 opacity-60" />
              </Button>
              <Button
                as="a"
                size="xs"
                variant="ghost"
                href="https://afdian.com/a/vtsuru"
                target="_blank"
                rel="noopener noreferrer"
              >
                赞助
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <!-- 设置 Tab -->
      <TabsContent
        value="setting"
        class="mt-3"
      >
        <SettingsManageView />
      </TabsContent>

      <TabsContent
        value="blacklist"
        class="mt-3"
      >
        <BlackListPane />
      </TabsContent>

      <TabsContent
        value="security"
        class="mt-3"
      >
        <AccountSecurityPanel />
      </TabsContent>

      <!-- 增值 Tab (仅 dev) -->
      <TabsContent
        v-if="isDev"
        value="billing"
        class="mt-3"
      >
        <SettingPaymentView />
      </TabsContent>
    </Tabs>
    </MotionContentSwap>

    <!-- 修改用户名弹窗 -->
    <Dialog v-model:open="resetNameModalVisible">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base"> 修改用户名 </DialogTitle>
          <DialogDescription class="text-xs">
            用户名是你在 VTsuru 的公开标识，修改后个人主页链接和提及名称将同步更新。
          </DialogDescription>
        </DialogHeader>

        <FormField
          label="新用户名"
          required
          class="py-2"
        >
          <Input
            v-model="newName"
            placeholder="新用户名"
            @keyup.enter="resetName"
          />
        </FormField>

        <DialogFooter>
          <Button
            variant="outline"
            @click="resetNameModalVisible = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isLoading"
            :disabled="!trimmedNewName || isNameUnchanged"
            @click="resetName"
          >
            确定修改
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 展示页短链别名弹窗 -->
    <Dialog v-model:open="pageAliasModalVisible">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base"> 个人主页短链别名 </DialogTitle>
          <DialogDescription class="text-xs">
            不修改站内用户名，额外绑定一个英文/数字短链（支持 /@别名 与 /@别名/song-list），原有用户名链接继续有效。
          </DialogDescription>
        </DialogHeader>

        <FormField
          label="短链别名（留空则清除）"
          class="py-2"
        >
          <Input
            v-model="newPageAlias"
            placeholder="例如 getsushop 或 klee-live"
            class="font-mono"
            @keyup.enter="savePageAlias"
          />
        </FormField>

        <div class="text-xs text-muted-foreground font-mono truncate">
          预览路径：/@{{ newPageAlias.trim().toLowerCase() || accountInfo?.name || 'your-name' }}/song-list
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="pageAliasModalVisible = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isLoading"
            @click="savePageAlias"
          >
            保存别名
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 绑定/更新身份码弹窗 -->
    <Dialog v-model:open="bindBiliCodeModalVisible">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base"> 绑定 / 更新身份码 </DialogTitle>
          <DialogDescription class="text-xs">
            用于获取B站直播间数据。刷新身份码后需要在这里同步更新。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <FormField
            label="主播身份码"
            required
          >
            <div class="flex gap-2">
              <Input
                v-model="biliCode"
                placeholder="请输入身份码"
                class="flex-1 font-mono"
              />
              <Button
                as="a"
                href="https://play-live.bilibili.com/"
                target="_blank"
                variant="outline"
              >
                <CircleHelp class="h-3.5 w-3.5 mr-1" />
                幻星页面
              </Button>
            </div>
          </FormField>

          <div
            class="text-[11px] text-muted-foreground leading-relaxed p-2.5 rounded bg-muted/40 border border-border/50"
          >
            在幻星页面右侧，或前往
            <a
              href="https://link.bilibili.com/p/center/index#/my-room/start-live"
              target="_blank"
              class="text-primary underline font-medium"
            >
              开播页
            </a>
            直播信息处可获取身份码。
          </div>

          <CaptchaWidget
            ref="turnstile"
            v-model="token"
            class="mt-2"
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="bindBiliCodeModalVisible = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :disabled="!token"
            :loading="isLoading"
            @click="accountInfo?.isBiliVerified ? ChangeBili() : BindBili()"
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <!-- 全部公开链接弹窗 -->
    <PublicLinksDialog
      v-if="accountInfo"
      v-model:open="publicLinksModalVisible"
      :account-info="accountInfo"
    />

    <!-- 登出确认弹窗 -->
    <AlertDialog v-model:open="logoutDialogVisible">
      <AlertDialogContent class="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>确定登出账号？</AlertDialogTitle>
          <AlertDialogDescription class="text-xs">
            登出后你需要重新验证身份才能登录管理后台。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="logoutAccount"
          >
            确认登出
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
