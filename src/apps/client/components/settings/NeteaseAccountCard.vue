<script setup lang="ts">
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  Copy,
  Crown,
  KeyRound,
  LogOut,
  Music,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-vue-next'
import QrcodeVue from 'qrcode.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { toast } from 'vue-sonner'

import { useNeteaseAccount } from '@/apps/client/store/useNeteaseAccount'
import { useTauriStore } from '@/apps/client/store/useTauriStore'
import type { CookieCloudConfig } from '@/apps/client/utils/cookieCloud'
import { DEFAULT_COOKIE_CLOUD_HOST } from '@/apps/client/utils/cookieCloud'
import { isTauri } from '@/shared/config/api'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Spin } from '@/shared/ui/spin'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'

const neteaseAccount = useNeteaseAccount()
const inTauri = isTauri()

const showLoginDialog = ref(false)
const activeLoginTab = ref<'qrcode' | 'cloud' | 'manual'>('qrcode')

// 扫码登录状态
const isCreatingQr = ref(false)
const qrUrl = ref('')
const qrUnikey = ref('')
const qrStatus = ref<'idle' | 'waiting' | 'scanned' | 'confirmed' | 'expired' | 'unknown'>('idle')
const qrScannedUser = ref<{ nickname?: string | null; avatarUrl?: string | null } | null>(null)
let qrPollTimer: number | null = null

// CookieCloud 配置
const NETEASE_COOKIE_CLOUD_KEY = 'user.netease.cookie_cloud'
const BILI_COOKIE_CLOUD_KEY = 'user.bilibili.cookie_cloud'
const BILI_MULTI_COOKIE_CLOUD_KEY = 'user.bilibili.multi_cookie_cloud'
const cloudStore = useTauriStore().getTarget<CookieCloudConfig>(NETEASE_COOKIE_CLOUD_KEY, {
  host: DEFAULT_COOKIE_CLOUD_HOST,
  key: '',
  password: '',
})
const cloudConfig = ref<CookieCloudConfig>({
  host: DEFAULT_COOKIE_CLOUD_HOST,
  key: '',
  password: '',
})
const isSyncingCloud = ref(false)

// 手动 Cookie
const manualCookieInput = ref('')
const isImportingManual = ref(false)
const isLoggingOut = ref(false)

const qrStatusText = computed(() => {
  switch (qrStatus.value) {
    case 'waiting':
      return '请使用网易云音乐手机 App 扫码登录'
    case 'scanned':
      return qrScannedUser.value?.nickname
        ? `已扫码 (${qrScannedUser.value.nickname})，请在手机上点击确认`
        : '已扫码，请在手机上点击确认'
    case 'confirmed':
      return '登录成功，凭据已加密保存至本机'
    case 'expired':
      return '二维码已过期，请点击刷新重新获取'
    default:
      return '准备生成登录二维码...'
  }
})

const updatedTimeLabel = computed(() => {
  const ts = neteaseAccount.status.updatedAt
  if (!ts) return null
  return new Date(ts).toLocaleString()
})

onMounted(async () => {
  if (!neteaseAccount.initialized) {
    await neteaseAccount.refreshStatus(false)
  }
  if (inTauri) {
    const stored = await cloudStore.get()
    if (stored) {
      cloudConfig.value = {
        host: stored.host || DEFAULT_COOKIE_CLOUD_HOST,
        key: stored.key || '',
        password: stored.password || '',
      }
    }
  }
})

onUnmounted(() => {
  stopQrPolling()
})

function stopQrPolling() {
  if (qrPollTimer !== null) {
    window.clearInterval(qrPollTimer)
    qrPollTimer = null
  }
}

function handleDialogOpenChange(open: boolean) {
  showLoginDialog.value = open
  if (!open) {
    stopQrPolling()
    qrStatus.value = 'idle'
    qrUrl.value = ''
    qrUnikey.value = ''
    qrScannedUser.value = null
  }
}

function openLoginDialog(tab: 'qrcode' | 'cloud' | 'manual' = 'qrcode') {
  activeLoginTab.value = tab
  showLoginDialog.value = true
  if (tab === 'qrcode') {
    void startQrLogin()
  }
}

function handleLoginTabChange(val: string | number) {
  const next = val as 'qrcode' | 'cloud' | 'manual'
  activeLoginTab.value = next
  if (next === 'qrcode') {
    if (!qrUrl.value || qrStatus.value === 'expired' || qrStatus.value === 'idle') {
      void startQrLogin()
    }
  } else {
    stopQrPolling()
  }
}

async function startQrLogin() {
  if (isCreatingQr.value) return
  stopQrPolling()
  isCreatingQr.value = true
  qrStatus.value = 'idle'
  qrScannedUser.value = null
  try {
    const created = await neteaseAccount.createQrCode()
    qrUnikey.value = created.unikey
    qrUrl.value = created.qrUrl
    qrStatus.value = 'waiting'

    qrPollTimer = window.setInterval(async () => {
      if (!qrUnikey.value) return
      try {
        const res = await neteaseAccount.checkQrCode(qrUnikey.value)
        qrStatus.value = res.status
        if (res.status === 'scanned') {
          qrScannedUser.value = { nickname: res.nickname, avatarUrl: res.avatarUrl }
        } else if (res.status === 'confirmed') {
          stopQrPolling()
          toast.success(`网易云账号 ${res.account?.nickname || res.nickname || ''} 登录成功`)
          showLoginDialog.value = false
        } else if (res.status === 'expired') {
          stopQrPolling()
        }
      } catch (err) {
        console.warn('[Netease] 轮询扫码状态失败:', err)
      }
    }, 2000)
  } catch (err) {
    toast.error(`获取网易云二维码失败: ${err instanceof Error ? err.message : String(err)}`)
    qrStatus.value = 'expired'
  } finally {
    isCreatingQr.value = false
  }
}

async function handleReuseBiliCloudConfig() {
  const store = useTauriStore()
  const mainCfg = await store.getTarget<CookieCloudConfig>(BILI_COOKIE_CLOUD_KEY, { host: '', key: '', password: '' }).get()
  const multiCfg = await store
    .getTarget<CookieCloudConfig>(BILI_MULTI_COOKIE_CLOUD_KEY, { host: '', key: '', password: '' })
    .get()
  const source = mainCfg?.key ? mainCfg : multiCfg?.key ? multiCfg : null
  if (!source?.key) {
    toast.info('未检测到已保存的 B 站 CookieCloud 配置')
    return
  }
  cloudConfig.value = {
    host: source.host || DEFAULT_COOKIE_CLOUD_HOST,
    key: source.key,
    password: source.password || '',
  }
  toast.success('已填充 B 站 CookieCloud 配置')
}

async function handleCloudImport() {
  if (!cloudConfig.value.key.trim() || !cloudConfig.value.password.trim()) {
    toast.warning('请填写完整的 CookieCloud Key 和 Password')
    return
  }
  isSyncingCloud.value = true
  try {
    await cloudStore.set({ ...cloudConfig.value })
    const account = await neteaseAccount.importFromCookieCloud(cloudConfig.value)
    toast.success(`已导入网易云账号：${account.nickname || account.userId}`)
    showLoginDialog.value = false
  } catch (err) {
    toast.error(`CookieCloud 导入失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    isSyncingCloud.value = false
  }
}

async function handleManualImport() {
  const raw = manualCookieInput.value.trim()
  if (!raw) {
    toast.warning('请粘贴网易云 Cookie 或 MUSIC_U 值')
    return
  }
  isImportingManual.value = true
  try {
    const account = await neteaseAccount.importCookie(raw)
    toast.success(`网易云账号 ${account.nickname || account.userId} 验证并保存成功`)
    manualCookieInput.value = ''
    showLoginDialog.value = false
  } catch (err) {
    toast.error(`导入失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    isImportingManual.value = false
  }
}

async function handleRefreshStatus() {
  const res = await neteaseAccount.refreshStatus(true)
  if (res.loggedIn && res.isValid) {
    toast.success(`网易云账号 ${res.nickname || ''} 状态正常`)
  } else if (res.loggedIn) {
    toast.error(res.message || '网易云凭据已失效，请重新登录')
  } else {
    toast.info('当前尚未登录网易云账号')
  }
}

async function handleLogout() {
  isLoggingOut.value = true
  try {
    await neteaseAccount.logout()
    toast.info('已清除本机网易云账号凭据')
  } catch (err) {
    toast.error(`退出失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    isLoggingOut.value = false
  }
}
</script>

<template>
  <Card>
    <CardHeader class="py-3 px-4 flex-row items-center justify-between space-y-0">
      <div class="flex items-center gap-2">
        <Music class="size-4 text-primary" />
        <CardTitle>网易云音乐凭据</CardTitle>
        <Badge
          v-if="neteaseAccount.isLoggedIn"
          variant="outline"
          size="xs"
          class="border-emerald-500/40 text-emerald-600 bg-emerald-500/10 gap-1"
        >
          <CheckCircle2 class="size-3" />
          <span>已启用本地直连</span>
        </Badge>
        <Badge
          v-else-if="neteaseAccount.status.loggedIn"
          variant="outline"
          size="xs"
          class="border-amber-500/40 text-amber-600 bg-amber-500/10 gap-1"
        >
          <AlertCircle class="size-3" />
          <span>凭据需重新登录</span>
        </Badge>
        <Badge
          v-else
          variant="secondary"
          size="xs"
        >
          未登录
        </Badge>
      </div>

      <div class="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5"
          :disabled="neteaseAccount.isChecking"
          @click="handleRefreshStatus"
        >
          <RefreshCw
            class="size-3.5"
            :class="{ 'animate-spin': neteaseAccount.isChecking }"
          />
          <span>刷新状态</span>
        </Button>

        <Button
          v-if="inTauri && neteaseAccount.isSupported"
          size="xs"
          class="gap-1.5"
          @click="openLoginDialog('qrcode')"
        >
          <QrCode class="size-3.5" />
          <span>{{ neteaseAccount.status.loggedIn ? '切换账号' : '登录网易云' }}</span>
        </Button>
      </div>
    </CardHeader>

    <CardContent class="px-4 pb-4 space-y-3">
      <Alert v-if="!inTauri">
        <AlertTitle>请在桌面客户端中配置</AlertTitle>
        <AlertDescription>
          音乐平台凭据由桌面客户端本地加密保存并直连上游接口。浏览器管理页在本地客户端运行时会自动复用客户端已登录的凭据。
        </AlertDescription>
      </Alert>

      <Alert
        v-else-if="!neteaseAccount.isSupported"
        variant="destructive"
      >
        <AlertTitle>当前客户端外壳版本过旧</AlertTitle>
        <AlertDescription>
          本地加密凭据库与原生网易云直连需要新版桌面客户端外壳，请更新客户端后再试。
        </AlertDescription>
      </Alert>

      <!-- 已登录账号卡片 -->
      <div
        v-if="neteaseAccount.status.loggedIn"
        class="p-3 rounded-lg border border-border bg-inset/50 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-3 min-w-0">
          <Avatar class="size-10 shrink-0">
            <AvatarImage
              v-if="neteaseAccount.status.avatarUrl"
              :src="neteaseAccount.status.avatarUrl"
              :alt="neteaseAccount.status.nickname || '网易云用户'"
            />
            <AvatarFallback>
              <Music class="size-4 text-muted-foreground" />
            </AvatarFallback>
          </Avatar>

          <div class="min-w-0 space-y-0.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-semibold text-foreground truncate">
                {{ neteaseAccount.status.nickname || '已保存网易云凭据' }}
              </span>
              <Badge
                v-if="neteaseAccount.hasVip"
                variant="outline"
                size="xs"
                class="border-amber-500/40 text-amber-600 bg-amber-500/10 gap-1"
              >
                <Crown class="size-3" />
                <span>
                  {{ neteaseAccount.status.redVipLevel > 0 ? `黑胶 VIP Lv.${neteaseAccount.status.redVipLevel}` : '黑胶 VIP' }}
                </span>
              </Badge>
              <Badge
                v-else-if="neteaseAccount.isLoggedIn"
                variant="secondary"
                size="xs"
              >
                普通账号
              </Badge>
            </div>
            <div class="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
              <span v-if="neteaseAccount.status.userId">UID: {{ neteaseAccount.status.userId }}</span>
              <span v-if="updatedTimeLabel">更新于 {{ updatedTimeLabel }}</span>
              <span
                v-if="neteaseAccount.status.message"
                class="text-destructive"
              >
                {{ neteaseAccount.status.message }}
              </span>
            </div>
          </div>
        </div>

        <Popconfirm
          v-if="inTauri"
          title="确认移除本机保存的网易云凭据？"
          description="移除后将立即删除本地加密凭据文件，点歌与歌词自动回退至公共服务。"
          confirm-text="确认移除"
          confirm-variant="destructive"
          @confirm="handleLogout"
        >
          <template #trigger>
            <Button
              variant="outline"
              size="xs"
              class="gap-1.5 text-destructive hover:text-destructive shrink-0"
              :disabled="isLoggingOut"
            >
              <LogOut class="size-3.5" />
              <span>退出登录</span>
            </Button>
          </template>
        </Popconfirm>
      </div>

      <!-- 未登录引导 -->
      <div
        v-else
        class="p-3 rounded-lg border border-dashed border-border bg-muted/20 flex items-center justify-between gap-3"
      >
        <div class="space-y-1 text-xs">
          <div class="font-medium text-foreground">使用自己的网易云账号直连搜歌、播流与拉取歌词</div>
          <div class="text-muted-foreground">
            登录后点歌机、KTV 伴奏播放、歌词获取及私密歌单导入将优先走本机直连；遇到无 VIP 曲目时仍自动回退服务端跨源兜底。
          </div>
        </div>
        <Button
          v-if="inTauri && neteaseAccount.isSupported"
          variant="secondary"
          class="shrink-0 gap-1.5"
          @click="openLoginDialog('qrcode')"
        >
          <QrCode class="size-3.5" />
          <span>立即登录</span>
        </Button>
      </div>

      <Separator />

      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <SettingRow
          variant="compact"
          title="凭据本地加密隔离"
          description="MUSIC_U 由系统 DPAPI 加密落盘，仅在客户端发请求时注入，绝不上传 VTsuru 服务器"
        >
          <ShieldCheck class="size-4 text-emerald-600 shrink-0" />
        </SettingRow>

        <SettingRow
          variant="compact"
          title="跨源兜底兼容"
          description="若账号无 VIP 仅返回试听片段，播放链路会自动回退至服务端公共通道继续解锁"
        >
          <Music class="size-4 text-muted-foreground shrink-0" />
        </SettingRow>
      </div>
    </CardContent>
  </Card>

  <!-- 登录弹窗 -->
  <Dialog
    :open="showLoginDialog"
    @update:open="handleDialogOpenChange"
  >
    <DialogContent class="sm:max-w-[440px]">
      <DialogHeader>
        <DialogTitle>登录网易云音乐账号</DialogTitle>
        <DialogDescription>
          凭据仅加密保存在当前电脑，用于点歌搜索、完整音频播放、歌词下载与私密歌单导入。
        </DialogDescription>
      </DialogHeader>

      <Tabs
        :model-value="activeLoginTab"
        class="w-full"
        @update:model-value="handleLoginTabChange"
      >
        <TabsList class="grid w-full grid-cols-3">
          <TabsTrigger
            value="qrcode"
            class="gap-1.5"
          >
            <QrCode class="size-3.5" />
            <span>扫码登录</span>
          </TabsTrigger>
          <TabsTrigger
            value="cloud"
            class="gap-1.5"
          >
            <CloudDownload class="size-3.5" />
            <span>CookieCloud</span>
          </TabsTrigger>
          <TabsTrigger
            value="manual"
            class="gap-1.5"
          >
            <KeyRound class="size-3.5" />
            <span>手动粘贴</span>
          </TabsTrigger>
        </TabsList>

        <!-- 扫码登录 -->
        <TabsContent
          value="qrcode"
          class="pt-4 space-y-3"
        >
          <div class="flex flex-col items-center justify-center gap-3 py-2">
            <div class="relative p-3 rounded-lg border border-border bg-white flex-center min-h-[196px] min-w-[196px]">
              <div
                v-if="isCreatingQr"
                class="flex flex-col items-center gap-2 text-xs text-muted-foreground"
              >
                <Spin class="size-5" />
                <span>生成二维码中...</span>
              </div>
              <QrcodeVue
                v-else-if="qrUrl"
                :value="qrUrl"
                :size="172"
                level="M"
              />
              <div
                v-if="qrStatus === 'expired'"
                class="absolute inset-0 bg-background/85 backdrop-blur-[1px] rounded-lg flex-col-center gap-2"
              >
                <span class="text-xs font-medium text-foreground">二维码已过期</span>
                <Button
                  size="xs"
                  @click="startQrLogin"
                >
                  重新获取
                </Button>
              </div>
            </div>

            <div class="flex items-center gap-2 text-xs text-muted-foreground text-center">
              <Avatar
                v-if="qrStatus === 'scanned' && qrScannedUser?.avatarUrl"
                class="size-5"
              >
                <AvatarImage :src="qrScannedUser.avatarUrl" />
                <AvatarFallback>云</AvatarFallback>
              </Avatar>
              <span>{{ qrStatusText }}</span>
            </div>

            <Button
              v-if="qrStatus !== 'expired'"
              variant="ghost"
              size="xs"
              class="gap-1.5"
              :disabled="isCreatingQr"
              @click="startQrLogin"
            >
              <RefreshCw
                class="size-3.5"
                :class="{ 'animate-spin': isCreatingQr }"
              />
              <span>刷新二维码</span>
            </Button>
          </div>
        </TabsContent>

        <!-- CookieCloud 导入 -->
        <TabsContent
          value="cloud"
          class="pt-4 space-y-3"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs text-muted-foreground">从 CookieCloud 提取 music.163.com 域 Cookie</span>
            <Button
              variant="ghost"
              size="xs"
              class="gap-1"
              @click="handleReuseBiliCloudConfig"
            >
              <Copy class="size-3" />
              <span>复用 B 站配置</span>
            </Button>
          </div>

          <FormField label="服务器地址">
            <Input
              v-model="cloudConfig.host"
              placeholder="https://cookie.vtsuru.live"
            />
          </FormField>

          <FormField label="用户 Key (UUID)">
            <Input
              v-model="cloudConfig.key"
              placeholder="请输入 CookieCloud UUID"
            />
          </FormField>

          <FormField label="端对端加密密码">
            <Input
              v-model="cloudConfig.password"
              type="password"
              placeholder="请输入加密密码"
            />
          </FormField>

          <Button
            class="w-full"
            :disabled="isSyncingCloud"
            @click="handleCloudImport"
          >
            <Spin
              v-if="isSyncingCloud"
              class="size-3.5 mr-1.5"
            />
            <span>同步并验证网易云凭据</span>
          </Button>
        </TabsContent>

        <!-- 手动粘贴 -->
        <TabsContent
          value="manual"
          class="pt-4 space-y-3"
        >
          <FormField
            label="Cookie 或 MUSIC_U"
            description="可直接粘贴浏览器 music.163.com 请求头中的完整 Cookie，或单独粘贴 MUSIC_U 的值。"
          >
            <Textarea
              v-model="manualCookieInput"
              :rows="4"
              placeholder="MUSIC_U=...; __csrf=..."
            />
          </FormField>

          <Button
            class="w-full"
            :disabled="isImportingManual || !manualCookieInput.trim()"
            @click="handleManualImport"
          >
            <Spin
              v-if="isImportingManual"
              class="size-3.5 mr-1.5"
            />
            <span>验证并加密保存</span>
          </Button>
        </TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>
