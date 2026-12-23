<script setup lang="ts">
import { LogOut, Mic, MicOff, Radio, Users, Volume2 } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { OBS_ACCENT_PRESETS } from '@/apps/obs-store/components/shared/theme'
import { useAudioReactive } from '@/domains/pngtuber/useAudioReactive'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Slider } from '@/shared/ui/slider'
import { getUserErrorMessage } from '@/shared/utils'

import { getMemberMonogram, type VoiceCollabRoomInfo } from './types'
import {
  extractVoiceInviteTokenFromLocation,
  getVoiceCollabRoomInfo,
  loadGuestIdentity,
  normalizeVoiceRoomCode,
  saveGuestIdentity,
  scrubVoiceInviteFromAddressBar,
  useVoiceCollabSession,
} from './useVoiceCollabRoom'

const route = useRoute()
const account = useAccount()

const roomCode = computed(() => normalizeVoiceRoomCode(String(route.params.code || '')))
const inviteToken = ref('')

function captureInviteToken() {
  const token = extractVoiceInviteTokenFromLocation()
  if (token) {
    inviteToken.value = token
    scrubVoiceInviteFromAddressBar()
  }
}

captureInviteToken()

const roomInfo = ref<VoiceCollabRoomInfo | null>(null)
const loadingInfo = ref(true)
const joining = ref(false)
const threshold = ref(12)
let infoRequestEpoch = 0
let joinOpEpoch = 0

const savedIdentity = loadGuestIdentity()
const displayName = ref(account.value.id ? account.value.name : savedIdentity.name || '')
const avatarUrl = ref(savedIdentity.avatarUrl || '')
const accentColor = ref(savedIdentity.accentColor || OBS_ACCENT_PRESETS[0])

const session = useVoiceCollabSession()
const micMuted = ref(false)
const micDeviceId = ref<string>('default')
const mic = useAudioReactive({
  threshold,
  closeThreshold: () => Math.max(1, Math.round(threshold.value * 0.7)),
  deviceId: micDeviceId,
  muted: micMuted,
  noiseSuppression: true,
  onVolume(volume, speaking) {
    if (session.joined.value) {
      session.sendAudio(speaking, Math.round(volume), micMuted.value)
    }
  },
})

const thresholdSlider = computed({
  get: () => [threshold.value],
  set: (vals: number[]) => {
    threshold.value = Math.max(1, Math.min(60, Math.round(vals[0] ?? 12)))
  },
})

const deviceOptions = computed(() => [
  { value: 'default', label: '系统默认麦克风' },
  ...mic.deviceList.value
    .filter((d) => Boolean(d.deviceId) && d.deviceId !== 'default')
    .map((d, idx) => ({ value: d.deviceId, label: d.label || `麦克风 ${idx + 1}` })),
])

const isHostAccount = computed(() => Boolean(account.value.id && roomInfo.value?.hostUserId === account.value.id))
const missingInvite = computed(() => !isHostAccount.value && !inviteToken.value)

async function refreshRoomInfo() {
  const epoch = ++infoRequestEpoch
  loadingInfo.value = true
  try {
    const info = await getVoiceCollabRoomInfo(roomCode.value)
    if (epoch !== infoRequestEpoch) return
    roomInfo.value = info
  } finally {
    if (epoch === infoRequestEpoch) {
      loadingInfo.value = false
    }
  }
}

async function handleJoin() {
  if (joining.value) return
  const cleanName = displayName.value.trim()
  if (!cleanName) {
    toast.warning('请先填写你的连麦昵称')
    return
  }
  if (missingInvite.value) {
    toast.error('邀请链接缺少有效凭证，请联系房主重新分享链接')
    return
  }

  joining.value = true
  const opEpoch = ++joinOpEpoch
  const targetRoomCode = roomCode.value
  const targetInvite = inviteToken.value
  try {
    saveGuestIdentity({
      guestId: savedIdentity.guestId,
      guestKey: savedIdentity.guestKey,
      name: cleanName,
      avatarUrl: avatarUrl.value.trim(),
      accentColor: accentColor.value,
    })

    if (!mic.isListening.value) {
      const okMic = await mic.startListening()
      if (!okMic) {
        if (opEpoch === joinOpEpoch && mic.errorMessage.value) {
          toast.error(getUserErrorMessage(mic.errorMessage.value, '麦克风开启失败'))
        }
        return
      }
    }
    if (opEpoch !== joinOpEpoch || !mic.isListening.value) {
      return
    }

    const ok = await session.joinRoom({
      roomCode: targetRoomCode,
      inviteToken: targetInvite,
      name: cleanName,
      avatarUrl: avatarUrl.value.trim(),
      accentColor: accentColor.value,
      muted: micMuted.value,
      guestId: savedIdentity.guestId,
      guestKey: savedIdentity.guestKey,
    })
    if (ok && opEpoch === joinOpEpoch) {
      toast.success('已加入连麦语音房间')
    }
  } catch (err) {
    if (opEpoch === joinOpEpoch) {
      void mic.stopListening()
      toast.error(getUserErrorMessage(err, '加入连麦失败'))
    }
  } finally {
    if (opEpoch === joinOpEpoch) {
      joining.value = false
    }
  }
}

function handleLeave() {
  joinOpEpoch++
  joining.value = false
  session.leaveRoom(true)
  void mic.stopListening()
  toast.info('已离开连麦房间')
}

async function handleToggleMute() {
  const next = !micMuted.value
  micMuted.value = next
  if (session.joined.value) {
    session.sendAudio(false, 0, next)
    await session.updateProfile({ muted: next }).catch(() => {})
  }
}

async function handleSyncProfile() {
  const cleanName = displayName.value.trim()
  if (!cleanName) {
    toast.warning('昵称不能为空')
    return
  }
  saveGuestIdentity({
    guestId: savedIdentity.guestId,
    guestKey: savedIdentity.guestKey,
    name: cleanName,
    avatarUrl: avatarUrl.value.trim(),
    accentColor: accentColor.value,
  })
  try {
    await session.updateProfile({
      name: cleanName,
      avatarUrl: avatarUrl.value.trim(),
      accentColor: accentColor.value,
    })
    toast.success('资料已同步至房间')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '更新资料失败'))
  }
}

async function handleDeviceChange(nextId: string) {
  micDeviceId.value = nextId
}

// 会话终止（被踢 / 房主解散 / 主动退出）时立即释放麦克风
watch(
  () => session.joined.value,
  (isJoined, wasJoined) => {
    if (wasJoined && !isJoined) {
      void mic.stopListening()
    }
  },
)

watch(roomCode, () => {
  joinOpEpoch++
  joining.value = false
  session.leaveRoom(true)
  void mic.stopListening()
  inviteToken.value = ''
  captureInviteToken()
  void refreshRoomInfo()
})

watch(
  () => [route.fullPath, route.hash],
  () => {
    captureInviteToken()
  },
)

function handleHashChange() {
  captureInviteToken()
}

onMounted(() => {
  window.addEventListener('hashchange', handleHashChange)
  void refreshRoomInfo()
  void mic.refreshDevices()
})

onUnmounted(() => {
  window.removeEventListener('hashchange', handleHashChange)
  joinOpEpoch++
  session.leaveRoom(true)
  void mic.stopListening()
})
</script>

<template>
  <div class="min-h-dvh bg-background text-foreground flex items-center justify-center p-4">
    <div class="w-full max-w-xl space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div class="space-y-0.5">
          <div class="flex items-center gap-2">
            <Radio class="size-4 text-primary" />
            <h1 class="text-base font-semibold">连麦语音头像房间</h1>
            <Badge
              variant="secondary"
              class="font-mono"
            >
              {{ roomCode || '---' }}
            </Badge>
          </div>
          <p class="text-xs text-muted-foreground">
            无需登录，开启麦克风即可将你的说话高亮实时同步到房主 OBS 画面
          </p>
        </div>

        <Badge
          v-if="session.joined.value"
          variant="default"
          class="shrink-0"
        >
          已连麦 · {{ session.members.value.length }} 人在线
        </Badge>
        <Badge
          v-else-if="roomInfo"
          variant="outline"
          class="shrink-0"
        >
          当前 {{ roomInfo.memberCount }} 人在线
        </Badge>
      </div>

      <Alert
        v-if="!loadingInfo && !roomInfo"
        variant="destructive"
      >
        <AlertTitle>房间不可用</AlertTitle>
        <AlertDescription>该连麦房间不存在或已解散，请向房主确认最新邀请链接。</AlertDescription>
      </Alert>

      <Alert
        v-else-if="roomInfo?.isLocked && !session.joined.value && !isHostAccount"
        variant="warning"
      >
        <AlertTitle>房间已锁定</AlertTitle>
        <AlertDescription>房主当前已锁定房间，暂不允许新成员加入。</AlertDescription>
      </Alert>

      <Alert
        v-else-if="missingInvite && !session.joined.value"
        variant="warning"
      >
        <AlertTitle>缺少邀请凭证</AlertTitle>
        <AlertDescription>请直接打开房主分享的完整邀请链接加入连麦。</AlertDescription>
      </Alert>

      <Alert
        v-if="session.error.value"
        variant="destructive"
      >
        <AlertDescription>{{ session.error.value }}</AlertDescription>
      </Alert>

      <Card v-if="roomInfo">
        <CardHeader class="p-4 pb-3 border-b flex flex-row items-center justify-between gap-2">
          <CardTitle class="text-sm">
            {{ session.joined.value ? '连麦控制与资料' : '加入前准备' }}
          </CardTitle>
          <div class="flex items-center gap-2">
            <Button
              v-if="session.joined.value"
              :variant="micMuted ? 'destructive' : 'outline'"
              class="gap-1.5"
              @click="handleToggleMute"
            >
              <MicOff
                v-if="micMuted"
                class="size-3.5"
              />
              <Mic
                v-else
                class="size-3.5"
              />
              {{ micMuted ? '已闭麦' : '闭麦' }}
            </Button>
            <Button
              v-if="session.joined.value"
              variant="destructive"
              class="gap-1.5"
              @click="handleLeave"
            >
              <LogOut class="size-3.5" />
              离开房间
            </Button>
          </div>
        </CardHeader>

        <CardContent class="p-4 space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="连麦昵称"
              class="min-w-0"
            >
              <Input
                v-model="displayName"
                :maxlength="32"
                placeholder="输入展示在头像下方的名字"
              />
            </FormField>

            <FormField
              label="边框光环色"
              class="min-w-0"
            >
              <ColorPicker
                v-model="accentColor"
                :show-alpha="false"
                :swatches="OBS_ACCENT_PRESETS"
              />
            </FormField>
          </div>

          <FormField label="头像图片链接（可选，留空显示首字母）">
            <Input
              v-model="avatarUrl"
              placeholder="https://..."
            />
          </FormField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="麦克风设备"
              class="min-w-0"
            >
              <Select
                :model-value="micDeviceId"
                @update:model-value="(v) => handleDeviceChange(String(v ?? 'default'))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="dev in deviceOptions"
                    :key="dev.value"
                    :value="dev.value"
                  >
                    {{ dev.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              :label="`说话触发阈值 (${threshold})`"
              class="min-w-0"
            >
              <Slider
                v-model="thresholdSlider"
                :min="1"
                :max="60"
                :step="1"
              />
            </FormField>
          </div>

          <!-- 音量监测条 -->
          <div class="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="inline-flex items-center gap-1.5 text-muted-foreground">
                <Volume2 class="size-3.5" />
                麦克风电平
              </span>
              <span
                class="tabular-nums font-medium"
                :class="mic.isSpeaking.value && !micMuted ? 'text-primary' : 'text-muted-foreground'"
              >
                {{ micMuted ? '已静音' : mic.isListening.value ? `${Math.round(mic.smoothedVolume.value)}% · ${mic.isSpeaking.value ? '说话中' : '安静'}` : '未开启' }}
              </span>
            </div>
            <Progress :model-value="micMuted ? 0 : Math.round(mic.smoothedVolume.value)" />
          </div>

          <div class="flex items-center justify-end gap-2">
            <Button
              v-if="session.joined.value"
              variant="secondary"
              @click="handleSyncProfile"
            >
              更新昵称/头像
            </Button>
            <Button
              v-else
              class="w-full sm:w-auto gap-1.5"
              :disabled="joining || missingInvite || (roomInfo.isLocked && !isHostAccount)"
              @click="handleJoin"
            >
              <Mic class="size-3.5" />
              {{ joining ? '正在连接...' : '开启麦克风并加入连麦' }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- 在线成员预览 -->
      <Card v-if="session.joined.value">
        <CardHeader class="p-4 pb-3 border-b flex flex-row items-center justify-between">
          <div class="flex items-center gap-2">
            <Users class="size-4 text-primary" />
            <CardTitle class="text-sm">房间成员实时状态</CardTitle>
          </div>
          <span class="text-[11px] text-muted-foreground tabular-nums">{{ session.members.value.length }} 人</span>
        </CardHeader>
        <CardContent class="p-4">
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div
              v-for="m in session.members.value"
              :key="m.memberId"
              class="rounded-lg border p-3 flex flex-col items-center gap-2 transition-colors"
              :class="m.isSpeaking && !m.muted ? 'border-primary bg-primary/5' : 'border-border bg-card'"
            >
              <div
                class="size-14 rounded-full overflow-hidden flex items-center justify-center text-lg font-bold bg-muted border-2 transition-transform"
                :style="{
                  borderColor: m.isSpeaking && !m.muted ? m.accentColor : 'transparent',
                  transform: m.isSpeaking && !m.muted ? 'scale(1.06)' : 'scale(1)',
                }"
              >
                <img
                  v-if="m.avatarUrl"
                  :src="m.avatarUrl"
                  :alt="m.name"
                  class="size-full object-cover"
                />
                <span v-else>{{ getMemberMonogram(m.name) }}</span>
              </div>
              <div class="text-xs font-medium truncate max-w-full flex items-center gap-1">
                <span class="truncate">{{ m.name }}</span>
                <Badge
                  v-if="m.memberId === session.myMemberId.value"
                  variant="secondary"
                  size="xs"
                >
                  我
                </Badge>
              </div>
              <span class="text-[11px] text-muted-foreground">
                {{ m.muted ? '已闭麦' : m.isSpeaking ? '说话中' : '安静' }}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
