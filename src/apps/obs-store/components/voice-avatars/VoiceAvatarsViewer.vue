<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { Copy, Link2, Lock, Mic, MicOff, Plus, Radio, RefreshCw, Trash2, Unlock, UserMinus, Users, Volume2, VolumeX } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { OBS_ACCENT_PRESETS, OBS_WIDGET_THEME_OPTIONS } from '@/apps/obs-store/components/shared/theme'
import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import { useAudioReactive } from '@/domains/pngtuber/useAudioReactive'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { formatUserError, getUserErrorMessage } from '@/shared/utils'

import { DEFAULT_VOICE_AVATARS_STATE, getMemberMonogram, MAX_VOICE_MEMBERS } from './types'
import type {
  VoiceAvatarMember,
  VoiceAvatarShape,
  VoiceAvatarsAction,
  VoiceAvatarsLayout,
  VoiceAvatarsState,
} from './types'
import {
  buildVoiceInviteUrl,
  createVoiceCollabRoom,
  rotateVoiceCollabInvite,
  useVoiceCollabSession,
} from './useVoiceCollabRoom'
import VoiceAvatarsDisplay from './VoiceAvatarsDisplay.vue'

const HOST_INVITE_STORAGE_PREFIX = 'vtsuru:voice-room:host-invite:'

function readHostInviteToken(code: string): string {
  if (!code || typeof sessionStorage === 'undefined') return ''
  try {
    return sessionStorage.getItem(`${HOST_INVITE_STORAGE_PREFIX}${code}`) || ''
  } catch {
    return ''
  }
}

function writeHostInviteToken(code: string, token: string) {
  if (!code || typeof sessionStorage === 'undefined') return
  try {
    if (token) sessionStorage.setItem(`${HOST_INVITE_STORAGE_PREFIX}${code}`, token)
    else sessionStorage.removeItem(`${HOST_INVITE_STORAGE_PREFIX}${code}`)
  } catch {
    // ignore storage restrictions
  }
}

const props = defineProps<{ channelId?: string }>()
const account = useAccount()
const { copy, isSupported: isCopySupported } = useClipboard()

const channelId = useObsChannelParam(() => props.channelId)

const {
  state,
  updateState,
  updateStateDebounced,
  sendAction,
  currentHash,
  isSyncing,
  lastSyncError,
  hasPendingChanges,
  retry,
} = useObsBridge<VoiceAvatarsState, VoiceAvatarsAction>({
  componentId: 'voice-avatars',
  channelId,
  defaultState: DEFAULT_VOICE_AVATARS_STATE,
  role: 'controller',
})

const selectedMemberId = ref<string>(state.value.members[0]?.id ?? '')
const simulatedSpeaking = reactive<Record<string, boolean>>({})

const selectedMember = computed(
  () => state.value.members.find((m) => m.id === selectedMemberId.value) ?? state.value.members[0] ?? null,
)

watch(
  () => state.value.members,
  (list) => {
    if (!list.length) {
      selectedMemberId.value = ''
      return
    }
    if (!list.some((m) => m.id === selectedMemberId.value)) {
      selectedMemberId.value = list[0].id
    }
  },
  { deep: true },
)

const hasAnySimulated = computed(() => Object.values(simulatedSpeaking).some(Boolean))

// 复用统一后台保活 VAD（worker-timers）
let lastSentLevelAt = 0
let lastSentSpeaking = false
const audio = useAudioReactive({
  threshold: () => Math.max(1, Number(state.value.vadThreshold) || 12),
  closeThreshold: () => Math.max(1, Math.round((Number(state.value.vadThreshold) || 12) * 0.7)),
  noiseSuppression: true,
  onVolume(volume, speaking) {
    const level = Math.round(volume)
    const now = performance.now()
    if (speaking !== lastSentSpeaking || (speaking && now - lastSentLevelAt > 110)) {
      lastSentSpeaking = speaking
      lastSentLevelAt = now
      broadcastMicBoundMembers(speaking, speaking ? level : 0)
    }
  },
})

const micActive = audio.isListening
const micLevel = computed(() => Math.round(audio.smoothedVolume.value))
const micSpeaking = audio.isSpeaking

// 多人连麦房间状态（inviteToken 仅保存在房主本机 sessionStorage，绝不写入公开 obs-store state）
const voiceSession = useVoiceCollabSession()
const creatingRoom = ref(false)
const rotatingInvite = ref(false)
const customRoomCode = ref('')
const hostInviteToken = ref('')

const activeCollabCode = computed(() => voiceSession.roomCode.value || (state.value.collabRoomCode || '').trim().toUpperCase())
watch(
  activeCollabCode,
  (code) => {
    if (!code) {
      hostInviteToken.value = ''
      return
    }
    const stored = readHostInviteToken(code)
    if (stored && !hostInviteToken.value) {
      hostInviteToken.value = stored
    }
  },
  { immediate: true },
)

const inviteLink = computed(() =>
  activeCollabCode.value && hostInviteToken.value
    ? buildVoiceInviteUrl(activeCollabCode.value, hostInviteToken.value)
    : '',
)

function resolveHostProfile() {
  const bound = state.value.members.find((m) => m.bindMic) ?? state.value.members[0]
  return {
    name: bound?.name?.trim() || account.value.name || '房主',
    avatarUrl: bound?.avatarUrl?.trim() || '',
    accentColor: bound?.accentColor || OBS_ACCENT_PRESETS[0],
  }
}

async function handleCreateCollabRoom() {
  if (creatingRoom.value) return
  if (!account.value.id) {
    toast.warning('请先登录 VTsuru 账号后再创建连麦房间')
    return
  }
  creatingRoom.value = true
  try {
    const created = await createVoiceCollabRoom(customRoomCode.value)
    hostInviteToken.value = created.inviteToken
    writeHostInviteToken(created.roomCode, created.inviteToken)
    void updateState({ collabRoomCode: created.roomCode })
    const profile = resolveHostProfile()
    await voiceSession.joinRoom({
      roomCode: created.roomCode,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      accentColor: profile.accentColor,
      muted: !micActive.value,
    })
    customRoomCode.value = ''
    toast.success(`已创建连麦房间 ${created.roomCode}`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '创建连麦房间失败'))
  } finally {
    creatingRoom.value = false
  }
}

async function handleRotateInvite() {
  if (!activeCollabCode.value || rotatingInvite.value) return
  rotatingInvite.value = true
  try {
    const res = await rotateVoiceCollabInvite(activeCollabCode.value)
    hostInviteToken.value = res.inviteToken
    writeHostInviteToken(activeCollabCode.value, res.inviteToken)
    toast.success('已重置邀请链接，旧链接立即失效')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '重置邀请链接失败'))
  } finally {
    rotatingInvite.value = false
  }
}

async function copyInviteLink() {
  if (!inviteLink.value) {
    toast.warning('当前无可用邀请凭证，请点击“重置链接”生成新邀请链接')
    return
  }
  if (!isCopySupported.value) {
    toast.warning('当前环境不支持直接写入剪贴板，请手动复制')
    return
  }
  try {
    await copy(inviteLink.value)
    toast.success('已复制免登录嘉宾邀请链接')
  } catch {
    toast.error('复制失败，请手动复制')
  }
}

async function handleToggleRoomLock() {
  try {
    await voiceSession.setLocked(!voiceSession.isLocked.value)
    toast.success(voiceSession.isLocked.value ? '房间已锁定' : '房间已解锁')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '切换锁房失败'))
  }
}

async function handleKickMember(memberId: string) {
  try {
    await voiceSession.kickMember(memberId)
    toast.info('已移出该成员')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '移出成员失败'))
  }
}

function isRoomNotFoundError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 404) {
    return true
  }
  const msg = err instanceof Error ? err.message : String(err)
  return msg.includes('404') || msg.includes('不存在') || msg.includes('已解散')
}

async function handleRejoinCollabRoom() {
  const code = activeCollabCode.value
  if (!code || voiceSession.joined.value) return
  try {
    const profile = resolveHostProfile()
    const ok = await voiceSession.joinRoom({
      roomCode: code,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      accentColor: profile.accentColor,
      muted: !micActive.value,
    })
    if (ok) {
      toast.success(`已重新接入房间 ${code}`)
    }
  } catch (err) {
    if (isRoomNotFoundError(err)) {
      writeHostInviteToken(code, '')
      hostInviteToken.value = ''
      void updateState({ collabRoomCode: '' })
      toast.error('房间不存在或已解散，已切回本地模式')
      return
    }
    toast.error(getUserErrorMessage(err, '接入房间失败，请检查网络后重试'))
  }
}

async function handleCloseCollabRoom() {
  const code = activeCollabCode.value
  if (!code) return

  try {
    if (!voiceSession.joined.value) {
      const profile = resolveHostProfile()
      const joined = await voiceSession.joinRoom({
        roomCode: code,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        accentColor: profile.accentColor,
        muted: !micActive.value,
      })
      if (!joined) return
    }
    await voiceSession.closeRoom()
    writeHostInviteToken(code, '')
    hostInviteToken.value = ''
    void updateState({ collabRoomCode: '' })
    toast.info('已解散多人连麦房间并切回本地模式')
  } catch (err) {
    if (isRoomNotFoundError(err)) {
      voiceSession.leaveRoom(false)
      writeHostInviteToken(code, '')
      hostInviteToken.value = ''
      void updateState({ collabRoomCode: '' })
      toast.info('服务端房间已不存在，已切回本地模式')
      return
    }
    toast.error(formatUserError('关闭房间失败', err))
  }
}

function broadcastMicBoundMembers(speaking: boolean, level: number) {
  if (voiceSession.joined.value) {
    voiceSession.sendAudio(speaking, level, !micActive.value)
  }
  for (const member of state.value.members) {
    if (!member.bindMic) continue
    if (simulatedSpeaking[member.id]) continue
    sendAction({ type: 'SPEAKING_STATE', memberId: member.id, speaking, level })
  }
}

async function toggleMic() {
  if (micActive.value) {
    await audio.stopListening()
    lastSentSpeaking = false
    broadcastMicBoundMembers(false, 0)
    if (voiceSession.joined.value) {
      voiceSession.sendAudio(false, 0, true)
    }
    toast.info('已停止本机麦克风说话检测')
    return
  }

  const ok = await audio.startListening()
  if (!ok) {
    toast.error(getUserErrorMessage(audio.errorMessage.value, '麦克风开启失败'))
    return
  }
  if (voiceSession.joined.value) {
    voiceSession.sendAudio(false, 0, false)
  }
  toast.success('已开启本机麦克风说话检测')
}

function toggleSimulateSpeaking(memberId: string) {
  const next = !simulatedSpeaking[memberId]
  simulatedSpeaking[memberId] = next
  sendAction({
    type: 'SPEAKING_STATE',
    memberId,
    speaking: next,
    level: next ? 68 : 0,
  })
}

function clearAllSimulated() {
  for (const key of Object.keys(simulatedSpeaking)) {
    simulatedSpeaking[key] = false
  }
  sendAction({ type: 'RESET_ALL_SPEAKING' })
}

function addMember() {
  if (state.value.members.length >= MAX_VOICE_MEMBERS) {
    toast.warning(`最多支持 ${MAX_VOICE_MEMBERS} 位连麦成员`)
    return
  }
  const index = state.value.members.length + 1
  const newMember: VoiceAvatarMember = {
    id: `member-${Date.now().toString(36)}`,
    name: `嘉宾 ${index}`,
    avatarUrl: '',
    accentColor: OBS_ACCENT_PRESETS[(index - 1) % OBS_ACCENT_PRESETS.length],
    bindMic: false,
  }
  updateState({ members: [...state.value.members, newMember] })
  selectedMemberId.value = newMember.id
}

function removeMember(memberId: string) {
  if (state.value.members.length <= 1) {
    toast.warning('至少保留 1 位连麦成员')
    return
  }
  delete simulatedSpeaking[memberId]
  sendAction({ type: 'SPEAKING_STATE', memberId, speaking: false, level: 0 })
  const next = state.value.members.filter((m) => m.id !== memberId)
  updateState({ members: next })
}

function updateMember(memberId: string, patch: Partial<VoiceAvatarMember>, debounced = false) {
  const next = state.value.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m))
  if (patch.bindMic === false && micSpeaking.value && !simulatedSpeaking[memberId]) {
    sendAction({ type: 'SPEAKING_STATE', memberId, speaking: false, level: 0 })
  }
  if (debounced) {
    updateStateDebounced({ members: next })
  } else {
    void updateState({ members: next })
  }
}

const vadSliderValue = computed({
  get: () => [state.value.vadThreshold],
  set: (vals: number[]) => {
    const next = Math.max(1, Math.min(60, Math.round(vals[0] ?? 12)))
    updateStateDebounced({ vadThreshold: next })
  },
})
</script>

<template>
  <ObsWidgetWorkbench
    component-id="voice-avatars"
    title="极简连麦语音头像"
    obs-path="/obs-store/voice-avatars"
    recommended-size="560×180 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="200"
    @update:channel-id="channelId = $event"
    @retry="retry"
  >
    <template #controls>
      <!-- 多人连麦房间（支持未登录嘉宾免注册加入） -->
      <div class="rounded-lg border border-border bg-card p-3 space-y-2.5">
        <div class="flex-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Radio class="size-3.5 text-primary shrink-0" />
              <span>多人连麦房间</span>
              <Badge
                v-if="activeCollabCode"
                variant="secondary"
                size="xs"
                class="font-mono"
              >
                {{ activeCollabCode }}
              </Badge>
            </div>
            <div class="text-[11px] text-muted-foreground">
              生成免登录邀请链接发给嘉宾，各自网页采集麦克风实时同步到 OBS
            </div>
          </div>

          <Button
            v-if="!activeCollabCode"
            size="xs"
            class="gap-1 shrink-0"
            :disabled="creatingRoom"
            @click="handleCreateCollabRoom"
          >
            <Users class="size-3.5" />
            {{ creatingRoom ? '创建中...' : '创建房间' }}
          </Button>
        </div>

        <div
          v-if="!activeCollabCode"
          class="flex items-center gap-2"
        >
          <Input
            v-model="customRoomCode"
            placeholder="自定义房间码（可选，4-16 位）"
            class="flex-1"
          />
        </div>

        <template v-else>
          <div class="flex items-center gap-1.5 flex-wrap">
            <Button
              v-if="!voiceSession.joined.value"
              size="xs"
              variant="secondary"
              class="gap-1"
              @click="handleRejoinCollabRoom"
            >
              <Radio class="size-3.5" />
              重新接入管理
            </Button>
            <Button
              size="xs"
              variant="default"
              class="gap-1 flex-1"
              @click="copyInviteLink"
            >
              <Copy class="size-3.5" />
              复制嘉宾邀请链接
            </Button>
            <Button
              size="xs"
              variant="outline"
              class="gap-1"
              :disabled="rotatingInvite"
              @click="handleRotateInvite"
            >
              <RefreshCw class="size-3.5" />
              重置链接
            </Button>
            <Button
              v-if="voiceSession.joined.value"
              size="xs"
              variant="outline"
              class="gap-1"
              @click="handleToggleRoomLock"
            >
              <Lock
                v-if="voiceSession.isLocked.value"
                class="size-3.5"
              />
              <Unlock
                v-else
                class="size-3.5"
              />
              {{ voiceSession.isLocked.value ? '已锁房' : '锁房' }}
            </Button>
            <Popconfirm
              title="解散房间后所有嘉宾将断开连接，且 OBS 切回本地成员模式，确认继续？"
              @confirm="handleCloseCollabRoom"
            >
              <Button
                size="xs"
                variant="ghost"
                class="text-destructive hover:text-destructive"
              >
                关闭房间
              </Button>
            </Popconfirm>
          </div>

          <div
            v-if="inviteLink"
            class="flex items-center gap-1.5 rounded bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground font-mono truncate"
          >
            <Link2 class="size-3 shrink-0" />
            <span class="truncate">{{ inviteLink }}</span>
          </div>

          <!-- 房间在线成员 -->
          <div class="space-y-1">
            <div class="flex-between text-[11px] text-muted-foreground">
              <span>房间在线成员</span>
              <span class="tabular-nums">{{ voiceSession.members.value.length }} 人</span>
            </div>
            <div
              v-if="voiceSession.members.value.length === 0"
              class="text-[11px] text-muted-foreground py-1.5 text-center border border-dashed rounded"
            >
              等待嘉宾通过邀请链接加入，或开启下方本机麦克风
            </div>
            <div
              v-else
              class="space-y-1 max-h-[150px] overflow-y-auto scrollbar-thin"
            >
              <div
                v-for="cm in voiceSession.members.value"
                :key="cm.memberId"
                class="flex items-center gap-2 px-2 py-1 rounded border border-border/70 bg-background/60 text-xs"
              >
                <span
                  class="size-2 rounded-full shrink-0"
                  :class="cm.isSpeaking && !cm.muted ? 'bg-emerald-500' : 'bg-muted-foreground/30'"
                />
                <span class="truncate font-medium flex-1 min-w-0">{{ cm.name }}</span>
                <Badge
                  v-if="cm.isHost"
                  variant="secondary"
                  size="xs"
                >
                  房主
                </Badge>
                <Badge
                  v-else-if="cm.isGuest"
                  variant="outline"
                  size="xs"
                >
                  访客
                </Badge>
                <Button
                  v-if="voiceSession.isHost.value && !cm.isHost"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="移出成员"
                  class="text-muted-foreground hover:text-destructive"
                  @click="handleKickMember(cm.memberId)"
                >
                  <UserMinus class="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- 本机麦克风 VAD 控制 -->
      <div class="rounded-lg border border-border bg-card p-3 space-y-2.5">
        <div class="flex-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-foreground">本机麦克风说话检测</div>
            <div class="text-[11px] text-muted-foreground">自动驱动已绑定麦克风的成员亮灯</div>
          </div>
          <Button
            :variant="micActive ? 'destructive' : 'default'"
            class="gap-1.5 shrink-0"
            @click="toggleMic"
          >
            <MicOff
              v-if="micActive"
              class="size-3.5"
            />
            <Mic
              v-else
              class="size-3.5"
            />
            {{ micActive ? '停止采集' : '开启麦克风' }}
          </Button>
        </div>

        <!-- 实时音量条 + 阈值参考线 -->
        <div class="space-y-1">
          <div class="flex-between text-[11px] text-muted-foreground tabular-nums">
            <span>实时音量：{{ micLevel }}%</span>
            <span :class="micSpeaking ? 'text-emerald-500 font-medium' : ''">
              {{ micActive ? (micSpeaking ? '说话中' : '静音') : '未开启' }}
            </span>
          </div>
          <div class="relative">
            <Progress
              :model-value="micLevel"
              :class="micSpeaking ? '[&>div]:bg-emerald-500' : ''"
            />
            <SimpleTooltip content="触发阈值">
              <div
                class="absolute top-0 bottom-0 w-0.5 bg-amber-500"
                :style="{ left: `${Math.min(100, state.vadThreshold)}%` }"
                aria-label="触发阈值"
              />
            </SimpleTooltip>
          </div>
        </div>

        <FormField
          label="触发灵敏度阈值"
          :extra="`${state.vadThreshold}%`"
        >
          <Slider
            v-model="vadSliderValue"
            :min="1"
            :max="60"
            :step="1"
          />
        </FormField>
      </div>

      <!-- 成员槽位与模拟说话 -->
      <div class="space-y-2">
        <div class="flex-between gap-2">
          <span class="text-xs font-semibold text-foreground">
            连麦成员 ({{ state.members.length }}/{{ MAX_VOICE_MEMBERS }})
          </span>
          <div class="flex items-center gap-1.5">
            <Button
              v-if="hasAnySimulated"
              variant="ghost"
              size="xs"
              class="gap-1"
              @click="clearAllSimulated"
            >
              <VolumeX class="size-3.5" />
              全静
            </Button>
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              :disabled="state.members.length >= MAX_VOICE_MEMBERS"
              @click="addMember"
            >
              <Plus class="size-3.5" />
              添加成员
            </Button>
          </div>
        </div>

        <div class="text-[11px] text-muted-foreground">
          点击头像即可切换「模拟说话」测试 OBS 亮灯效果，点击右侧区域编辑成员资料
        </div>

        <div class="space-y-1.5 max-h-[210px] overflow-y-auto scrollbar-thin pr-0.5">
          <div
            v-for="member in state.members"
            :key="member.id"
            class="flex items-center gap-2 p-1.5 rounded-md border transition-colors cursor-pointer"
            :class="
              selectedMember?.id === member.id
                ? 'border-primary/60 bg-accent/30'
                : 'border-border/70 bg-card hover:bg-accent/15'
            "
            @click="selectedMemberId = member.id"
          >
            <!-- 点击头像即时切换模拟说话 -->
            <SimpleTooltip content="点击切换模拟说话">
              <button
                type="button"
                aria-label="点击切换模拟说话"
                class="relative size-8 rounded-full shrink-0 flex-center text-xs font-bold text-white border-2 transition-transform cursor-pointer"
                :class="simulatedSpeaking[member.id] ? 'scale-105' : 'opacity-85 hover:opacity-100'"
                :style="{
                  backgroundColor: member.accentColor,
                  borderColor: simulatedSpeaking[member.id] ? '#10b981' : 'transparent',
                }"
                @click.stop="toggleSimulateSpeaking(member.id)"
              >
                <img
                  v-if="member.avatarUrl"
                  :src="member.avatarUrl"
                  :alt="member.name"
                  referrerpolicy="no-referrer"
                  class="size-full rounded-full object-cover"
                />
                <span v-else>{{ getMemberMonogram(member.name) }}</span>
              </button>
            </SimpleTooltip>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-medium text-foreground truncate">{{ member.name }}</span>
                <SimpleTooltip
                  v-if="member.bindMic"
                  content="已绑定本机麦克风"
                >
                  <Mic
                    class="size-3 text-emerald-500 shrink-0"
                    aria-label="已绑定本机麦克风"
                  />
                </SimpleTooltip>
              </div>
              <div class="text-[11px] text-muted-foreground">
                {{ simulatedSpeaking[member.id] ? '模拟说话中' : member.bindMic ? '本机麦驱动' : '点击头像测试' }}
              </div>
            </div>

            <SimpleTooltip :content="simulatedSpeaking[member.id] ? '停止模拟说话' : '模拟说话'">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :aria-label="simulatedSpeaking[member.id] ? '停止模拟说话' : '模拟说话'"
                @click.stop="toggleSimulateSpeaking(member.id)"
              >
                <Volume2
                  class="size-3.5"
                  :class="simulatedSpeaking[member.id] ? 'text-emerald-500' : 'text-muted-foreground'"
                />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="删除成员">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-destructive"
                aria-label="删除成员"
                :disabled="state.members.length <= 1"
                @click.stop="removeMember(member.id)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>
      </div>

      <!-- 当前选中成员编辑区 -->
      <template v-if="selectedMember">
        <Separator />
        <div class="space-y-2.5">
          <div class="text-xs font-semibold text-foreground">编辑成员：{{ selectedMember.name }}</div>
          <div class="grid grid-cols-2 gap-2">
            <FormField
              label="成员昵称"
              class="min-w-0"
            >
              <Input
                :model-value="selectedMember.name"
                placeholder="输入昵称"
                @update:model-value="(val) => updateMember(selectedMember!.id, { name: String(val ?? '') }, true)"
              />
            </FormField>

            <FormField
              label="高亮强调色"
              class="min-w-0"
            >
              <ColorPicker
                :model-value="selectedMember.accentColor"
                :show-alpha="false"
                :swatches="OBS_ACCENT_PRESETS"
                @update:model-value="(val) => updateMember(selectedMember!.id, { accentColor: val }, true)"
              />
            </FormField>

            <FormField
              label="头像图片 URL"
              class="min-w-0 col-span-2"
            >
              <Input
                :model-value="selectedMember.avatarUrl"
                placeholder="留空则自动显示昵称首字徽标"
                @update:model-value="(val) => updateMember(selectedMember!.id, { avatarUrl: String(val ?? '') }, true)"
              />
            </FormField>
          </div>

          <SettingRow
            title="绑定本机麦克风"
            description="开启后由本机麦克风音量自动驱动此成员说话亮灯"
            variant="compact"
          >
            <Switch
              :checked="selectedMember.bindMic"
              @update:checked="(val) => updateMember(selectedMember!.id, { bindMic: Boolean(val) })"
            />
          </SettingRow>
        </div>
      </template>
    </template>

    <template #preview>
      <VoiceAvatarsDisplay
        :channel-id="channelId"
        :user-id="account.id"
        :room-code="activeCollabCode || undefined"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <FormField
          label="排列布局"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.layout"
            @update:model-value="(val) => val && updateState({ layout: val as VoiceAvatarsLayout })"
          >
            <ToggleGroupItem value="row">横排</ToggleGroupItem>
            <ToggleGroupItem value="column">竖排</ToggleGroupItem>
            <ToggleGroupItem value="grid">网格</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="头像形状"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-2"
            :model-value="state.shape"
            @update:model-value="(val) => val && updateState({ shape: val as VoiceAvatarShape })"
          >
            <ToggleGroupItem value="circle">圆形头像</ToggleGroupItem>
            <ToggleGroupItem value="rounded">圆角方形</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="视觉主题"
          class="min-w-0"
        >
          <Select
            :model-value="state.theme"
            @update:model-value="(val) => updateState({ theme: val as ObsWidgetTheme })"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in OBS_WIDGET_THEME_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="昵称字体"
          class="min-w-0"
        >
          <GoogleFontPicker
            :model-value="state.fontFamily || null"
            :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
            @update:model-value="(val) => updateState({ fontFamily: val || '' })"
          />
        </FormField>

        <FormField
          label="头像尺寸 (px)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.avatarSize"
            :min="44"
            :max="140"
            :step="2"
            @update:model-value="(val) => updateStateDebounced({ avatarSize: Math.max(44, Math.min(140, Number(val) || 78)) })"
          />
        </FormField>

        <FormField
          label="成员间距 (px)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.gap"
            :min="6"
            :max="48"
            :step="2"
            @update:model-value="(val) => updateStateDebounced({ gap: Math.max(6, Math.min(48, Number(val) || 20)) })"
          />
        </FormField>

        <SettingRow
          title="显示成员昵称"
          description="说话时昵称底色同步以成员强调色点亮"
          type="switch"
          variant="compact"
          :model-value="state.showName"
          @update:model-value="(val) => updateState({ showName: Boolean(val) })"
        />

        <SettingRow
          title="隐藏静音成员"
          description="仅在 OBS 画面中显示当前正在说话的连麦成员"
          type="switch"
          variant="compact"
          :model-value="state.hideMuted"
          @update:model-value="(val) => updateState({ hideMuted: Boolean(val) })"
        />
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
