<script setup lang="ts">
import ObsLiveStatus from '../store/ObsLiveStatus.vue'
import { useLiveTracking } from '../../sync/useLiveTracking'
import {
  BellRing,
  Cake,
  CalendarCheck,
  Crown,
  Gift,
  MessageSquareQuote,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { getFanList, type FanListItem } from '@/api/fanProfile'
import { postApiFilesUpload } from '@/api/generated/file/file'
import type { CheckInHubEvent } from '@/apps/client/store/autoAction/modules/checkin'
import type { PointOrderRedeemedHubEvent } from '@/apps/client/store/autoAction/modules/pointRedeem'
import { OBS_WIDGET_THEME_OPTIONS } from '@/apps/obs-store/components/shared/theme'
import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { createEventDeduper, getGuardLevelLabel, useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { useRealtimeTopic } from '@/shared/realtime'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { formatUserError } from '@/shared/utils'

import { useObsWorkbench } from '../../sync/previewContext'

import AlertBoxDisplay from './AlertBoxDisplay.vue'
import {
  ALERT_KIND_LIST,
  DEFAULT_ALERT_BOX_STATE,
  DEFAULT_ALERT_RULES,
  createSampleAlertPayload,
  getAlertRule,
  getLocalDateKey,
  matchTodayCelebration,
  matchVipRule,
} from './types'
import type {
  AlertAnimation,
  AlertBoxAction,
  AlertBoxState,
  AlertCelebrationEntry,
  AlertEventKind,
  AlertLayoutMode,
  AlertOrientation,
  AlertPayload,
  AlertRuleConfig,
  AlertTierRule,
  AlertVipRule,
} from './types'

const props = defineProps<{ channelId?: string }>()
const account = useAccount()
const danmakuClient = useDanmakuClient()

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
} = useObsBridge<AlertBoxState, AlertBoxAction>({
  componentId: 'alert-box',
  channelId,
  defaultState: DEFAULT_ALERT_BOX_STATE,
  role: 'controller',
})

const displayRef = ref<InstanceType<typeof AlertBoxDisplay> | null>(null)
const autoListen = useLiveTracking('alert-box', channelId)
const controlTab = ref<'events' | 'tiers' | 'vip'>('events')
const activeRuleKind = ref<AlertEventKind>('guard')
const eventDeduper = createEventDeduper(400)
const mediaUrlDraft = ref('')
const mediaUrlError = ref('')
const uploadingKind = ref<string | null>(null)

// 粉丝档案搜索与今日纪念日同步
const fanSearchKeyword = ref('')
const fanSearchResults = ref<FanListItem[]>([])
const searchingFans = ref(false)
const syncingReminders = ref(false)
let celebrationSyncSeq = 0
let midnightTimer: ReturnType<typeof setTimeout> | undefined

watch(
  [() => account.value.id, channelId],
  () => {
    celebrationSyncSeq++
    syncingReminders.value = false
  },
)

function scheduleMidnightCelebrationSync() {
  if (midnightTimer) {
    clearTimeout(midnightTimer)
    midnightTimer = undefined
  }
  const now = new Date()
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0)
  const delay = Math.max(1000, nextMidnight.getTime() - now.getTime())
  midnightTimer = setTimeout(() => {
    midnightTimer = undefined
    if (account.value.id) {
      void syncTodayCelebrations(true)
    }
    scheduleMidnightCelebrationSync()
  }, delay)
}

function handleVisibilityCelebrationCheck() {
  if (document.visibilityState !== 'visible') return
  if (account.value.id && state.value.todayCelebrationsDate !== getLocalDateKey()) {
    void syncTodayCelebrations(true)
  }
}

const animationOptions: { label: string; value: AlertAnimation }[] = [
  { label: '弹出', value: 'pop' },
  { label: '滑入', value: 'slide' },
  { label: '缩放', value: 'scale' },
]

const layoutOptions: { label: string; value: AlertLayoutMode }[] = [
  { label: '经典卡片', value: 'card' },
  { label: '全屏庆典', value: 'fullscreen' },
  { label: 'Q 版弹窗', value: 'chibi' },
]

const kindIcons: Record<AlertEventKind, typeof Crown> = {
  guard: Crown,
  enter: Sparkles,
  sc: MessageSquareQuote,
  gift: Gift,
  point_redeem: ShoppingBag,
  checkin: CalendarCheck,
  follow: UserPlus,
}

const currentRule = computed(() => getAlertRule(state.value, activeRuleKind.value))
const tiersList = computed(() => state.value.tiers ?? [])
const vipRulesList = computed(() => state.value.vipRules ?? [])
const todayCelebrationsList = computed(() => state.value.todayCelebrations ?? [])

const recommendedSizeLabel = computed(() => {
  if (state.value.layoutMode === 'fullscreen') {
    return state.value.orientation === 'portrait' ? '1080 × 1920 px' : '1920 × 1080 px'
  }
  if (state.value.layoutMode === 'chibi') return '720 × 720 px'
  return '540 × 240 px'
})

watch(
  () => [activeRuleKind.value, currentRule.value.mediaUrl],
  () => {
    mediaUrlDraft.value = currentRule.value.mediaUrl || ''
    mediaUrlError.value = ''
  },
  { immediate: true },
)

async function uploadMediaAsset(file: File, kind: 'image' | 'audio', tag: string): Promise<string | null> {
  if (!account.value.id) {
    toast.warning('请登录后再上传自定义素材')
    return null
  }
  if (kind === 'image' && !file.type.startsWith('image/')) {
    toast.warning('请选择 PNG / WebP / GIF 图片文件')
    return null
  }
  if (kind === 'audio' && !file.type.startsWith('audio/')) {
    toast.warning('请选择 MP3 / WAV / OGG / M4A 音频文件')
    return null
  }
  if (file.size > 10 * 1024 * 1024) {
    toast.warning('文件体积不能超过 10 MB')
    return null
  }
  uploadingKind.value = tag
  try {
    const res = await postApiFilesUpload({ files: [file], store: 'library' })
    const uploadedUrl = res.data?.[0]?.path?.trim()
    if (res.code === 200 && uploadedUrl) {
      toast.success(kind === 'image' ? '动图/立绘已上传' : '感谢语音已上传')
      return uploadedUrl
    }
    toast.error(formatUserError('上传失败', res.message))
    return null
  } catch (err) {
    toast.error(formatUserError('上传失败', err))
    return null
  } finally {
    uploadingKind.value = null
  }
}

async function handleRuleFileUpload(event: Event, kind: 'image' | 'audio') {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const url = await uploadMediaAsset(file, kind, `rule-${kind}`)
  if (!url) return
  if (kind === 'image') {
    mediaUrlDraft.value = url
    mediaUrlError.value = ''
    patchRule(activeRuleKind.value, { mediaUrl: url })
  } else {
    patchRule(activeRuleKind.value, { audioUrl: url })
  }
}

async function handleTierFileUpload(event: Event, tierId: string, kind: 'image' | 'audio') {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const url = await uploadMediaAsset(file, kind, `tier-${tierId}-${kind}`)
  if (!url) return
  patchTier(tierId, kind === 'image' ? { mediaUrl: url } : { audioUrl: url })
}

async function handleVipFileUpload(event: Event, vipId: string, kind: 'image' | 'audio') {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const url = await uploadMediaAsset(file, kind, `vip-${vipId}-${kind}`)
  if (!url) return
  patchVipRule(vipId, kind === 'image' ? { mediaUrl: url } : { audioUrl: url })
}

function buildMergedRules(kind: AlertEventKind, patch: Partial<AlertRuleConfig>) {
  return {
    ...DEFAULT_ALERT_RULES,
    ...state.value.rules,
    [kind]: {
      ...getAlertRule(state.value, kind),
      ...patch,
    },
  }
}

function patchRule(kind: AlertEventKind, patch: Partial<AlertRuleConfig>) {
  void updateState({ rules: buildMergedRules(kind, patch) })
}

function patchRuleDebounced(kind: AlertEventKind, patch: Partial<AlertRuleConfig>) {
  updateStateDebounced({ rules: buildMergedRules(kind, patch) })
}

function handleMediaUrlInput(val: string | number) {
  const next = String(val)
  mediaUrlDraft.value = next
  const trimmed = next.trim()
  if (trimmed && !/^https?:\/\/|^\//i.test(trimmed)) {
    mediaUrlError.value = '配图地址须以 http://、https:// 或 / 开头'
    return
  }
  mediaUrlError.value = ''
  patchRuleDebounced(activeRuleKind.value, { mediaUrl: trimmed })
}

function resetCurrentRule() {
  patchRule(activeRuleKind.value, { ...DEFAULT_ALERT_RULES[activeRuleKind.value] })
  toast.success('已恢复该类事件的默认播报模板')
}

function toggleEnterGuardLevel(level: number, checked: boolean) {
  const current = new Set(state.value.enterGuardLevels ?? [1, 2, 3])
  if (checked) current.add(level)
  else current.delete(level)
  void updateState({ enterGuardLevels: [...current].toSorted((a, b) => a - b) })
}

function addTierRule() {
  if (tiersList.value.length >= 9) {
    toast.warning('最多配置 9 个分档特效规则')
    return
  }
  const next: AlertTierRule = {
    id: `tier-${Date.now().toString(36)}`,
    label: `档位 ${tiersList.value.length + 1}`,
    enabled: true,
    kind: 'gift',
    minYuan: 30,
    giftNameKeyword: '',
    guardLevel: 0,
    title: '特别投喂致谢',
    template: '感谢 {user} 投喂 {item} ×{count}（￥{price}）',
    accentColor: '#f43f5e',
    mediaUrl: '',
    audioUrl: '',
    layoutOverride: '',
    durationMs: 5500,
  }
  void updateState({ tiers: [...tiersList.value, next] })
}

function patchTier(id: string, patch: Partial<AlertTierRule>) {
  void updateState({
    tiers: tiersList.value.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  })
}

function removeTier(id: string) {
  void updateState({ tiers: tiersList.value.filter((t) => t.id !== id) })
}

async function searchFans() {
  if (!account.value.id) return
  searchingFans.value = true
  try {
    const res = await getFanList({
      keyword: fanSearchKeyword.value.trim() || undefined,
      page: 1,
      pageSize: 8,
    })
    fanSearchResults.value = res.code === 200 && res.data ? res.data.items : []
  } finally {
    searchingFans.value = false
  }
}

function importFanAsVip(fan: FanListItem) {
  if (vipRulesList.value.length >= 30) {
    toast.warning('最多绑定 30 条专属 VIP 观众规则')
    return
  }
  const exists = vipRulesList.value.some(
    (v) =>
      (fan.canonicalOUId && v.ouid === fan.canonicalOUId) ||
      (fan.uId && v.uid === fan.uId),
  )
  if (exists) {
    toast.info('该粉丝已在 VIP 专属列表中')
    return
  }
  const name = fan.displayName || fan.latestKnownName || '专属贵宾'
  const rule: AlertVipRule = {
    id: `vip-${Date.now().toString(36)}`,
    ouid: fan.canonicalOUId || '',
    uid: fan.uId ?? undefined,
    uname: name,
    badgeTitle: '专属贵宾',
    greeting: `欢迎专属贵宾 ${name} 回到直播间`,
    accentColor: '#eab308',
    mediaUrl: '',
    audioUrl: '',
    bypassMinPrice: true,
    triggerOnEnter: true,
    triggerOnGift: true,
    triggerOnGuard: true,
  }
  void updateState({ vipRules: [rule, ...vipRulesList.value] })
  toast.success(`已绑定防改名 VIP 规则：${name}`)
}

function patchVipRule(id: string, patch: Partial<AlertVipRule>) {
  void updateState({
    vipRules: vipRulesList.value.map((v) => (v.id === id ? { ...v, ...patch } : v)),
  })
}

function removeVipRule(id: string) {
  void updateState({ vipRules: vipRulesList.value.filter((v) => v.id !== id) })
}

async function syncTodayCelebrations(silent = false) {
  const reqAccountId = account.value.id
  if (!reqAccountId) return
  const reqChannelId = channelId.value
  const reqDate = getLocalDateKey()
  const seq = ++celebrationSyncSeq
  syncingReminders.value = true
  try {
    const res = await getFanList({ page: 1, pageSize: 1 })
    if (
      seq !== celebrationSyncSeq ||
      account.value.id !== reqAccountId ||
      channelId.value !== reqChannelId ||
      getLocalDateKey() !== reqDate
    ) {
      return
    }
    if (res.code === 200 && Array.isArray(res.data?.upcomingReminders)) {
      const today: AlertCelebrationEntry[] = res.data.upcomingReminders
        .filter((r) => r.daysUntil === 0)
        .slice(0, 30)
        .map((r) => ({
          ouid: r.canonicalOUId,
          uid: r.uId ?? undefined,
          uname: r.displayName || r.latestKnownName || '亲爱的观众',
          kind: r.kind === 'anniversary' ? 'anniversary' : 'birthday',
          title: r.title || (r.kind === 'anniversary' ? '专属纪念日' : '生日快乐'),
          years: r.years ?? undefined,
        }))
      void updateState({
        todayCelebrations: today,
        todayCelebrationsDate: reqDate,
      })
      if (!silent) {
        toast.success(today.length ? `已同步今日 ${today.length} 位寿星 / 纪念日观众` : '今日暂无过生日或纪念日的建档粉丝')
      }
    }
  } finally {
    if (seq === celebrationSyncSeq) {
      syncingReminders.value = false
    }
  }
}

function recordSeenKey(key: string): boolean {
  return !eventDeduper.hasOrAdd(key)
}

function handleTestSound() {
  if ((state.value.soundVolume ?? 45) <= 0) {
    toast.warning('当前音量为 0%，请先调高提示音音量')
    return
  }
  displayRef.value?.playTestSound(activeRuleKind.value, currentRule.value.audioUrl)
}

function dispatchAlert(payload: AlertPayload) {
  displayRef.value?.enqueueAlert(payload)
  if (account.value.id) {
    sendAction({ type: 'TRIGGER_ALERT', payload })
  }
}

function handleSimulate(kind: AlertEventKind) {
  const payload = createSampleAlertPayload(kind)
  dispatchAlert(payload)
}

function handleSimulateBirthday() {
  dispatchAlert({
    id: `sim-birthday-${Date.now()}`,
    kind: 'enter',
    user: '今日寿星观众',
    item: '生日庆贺',
    extra: '生日快乐',
    badgeOverride: '生日快乐',
    titleOverride: '今日寿星驾到',
    accentOverride: '#f43f5e',
    celebrationKind: 'birthday',
    layoutOverride: 'fullscreen',
    isVip: true,
    timestamp: Date.now(),
  })
}

function handleSimulateVip(vip: AlertVipRule) {
  dispatchAlert({
    id: `sim-vip-${vip.id}-${Date.now()}`,
    kind: 'enter',
    ouid: vip.ouid,
    uid: vip.uid,
    user: vip.uname,
    item: vip.badgeTitle,
    isVip: true,
    timestamp: Date.now(),
  })
}

function handleClearQueue() {
  displayRef.value?.clearQueue()
  if (account.value.id) {
    sendAction({ type: 'CLEAR_QUEUE' })
  }
  toast.info('已清空播报队列')
}

function handleEnterEvent(event: EventModel) {
  if (!autoListen.value) return
  const ouid = event.ouid || event.open_id || ''
  const vip = matchVipRule(state.value, ouid, event.uid)
  const celebration = matchTodayCelebration(state.value, ouid, event.uid)
  const enterEnabled = getAlertRule(state.value, 'enter').enabled

  const guardLevel = event.guard_level || 0
  const medalLevel = event.fans_medal_level || 0
  const guardMatch = guardLevel > 0 && (state.value.enterGuardLevels ?? [1, 2, 3]).includes(guardLevel)
  const medalMatch = (state.value.enterMinMedalLevel ?? 0) > 0 && medalLevel >= (state.value.enterMinMedalLevel ?? 0)
  const regularMatch = enterEnabled && (Boolean(state.value.enterAllVisitors) || guardMatch || medalMatch)
  const vipMatch = Boolean(vip && vip.triggerOnEnter)

  if (!regularMatch && !vipMatch && !celebration) return

  const key = event.eventId || `enter:${ouid || event.uid}:${Math.floor(Date.now() / 60_000)}`
  if (!recordSeenKey(key)) return

  dispatchAlert({
    id: key,
    kind: 'enter',
    ouid: ouid || undefined,
    uid: event.uid || undefined,
    user: event.uname || '贵宾观众',
    avatar: event.uface || undefined,
    item: guardLevel > 0 ? getGuardLevelLabel(guardLevel) : medalLevel > 0 ? `${medalLevel} 级粉丝牌` : '访客',
    guardLevel,
    medalLevel,
    count: 1,
    price: 0,
    extra: celebration?.title || '',
    isVip: vipMatch,
    timestamp: Date.now(),
  })
}

function handleGuardEvent(event: EventModel) {
  if (!autoListen.value) return
  if (!getAlertRule(state.value, 'guard').enabled) return
  const key = event.eventId || `guard:${event.uid}:${event.time}:${event.guard_level}:${event.num}`
  if (!recordSeenKey(key)) return
  dispatchAlert({
    id: key,
    kind: 'guard',
    ouid: event.ouid || event.open_id || undefined,
    uid: event.uid || undefined,
    user: event.uname || '神秘舰长',
    avatar: event.uface || undefined,
    item: getGuardLevelLabel(event.guard_level),
    guardLevel: event.guard_level || 3,
    count: event.num || 1,
    price: event.price || 0,
    extra: event.msg || '',
    timestamp: Date.now(),
  })
}

function handleScEvent(event: EventModel) {
  if (!autoListen.value) return
  if (!getAlertRule(state.value, 'sc').enabled) return
  const key = event.eventId || `sc:${event.uid}:${event.time}:${event.price}`
  if (!recordSeenKey(key)) return
  dispatchAlert({
    id: key,
    kind: 'sc',
    ouid: event.ouid || event.open_id || undefined,
    uid: event.uid || undefined,
    user: event.uname || '神秘观众',
    avatar: event.uface || undefined,
    item: '醒目留言',
    count: 1,
    price: event.price || 0,
    extra: event.msg || '',
    timestamp: Date.now(),
  })
}

function handleGiftEvent(event: EventModel) {
  if (!autoListen.value) return
  const ouid = event.ouid || event.open_id || ''
  const vip = matchVipRule(state.value, ouid, event.uid)
  const bypass = Boolean(vip && vip.triggerOnGift && vip.bypassMinPrice)
  if (!getAlertRule(state.value, 'gift').enabled && !bypass) return
  const price = event.price || 0
  if (!bypass && price < (state.value.minGiftYuan ?? 0)) return
  const key = event.eventId || `gift:${event.uid}:${event.time}:${event.msg}:${event.num}:${price}`
  if (!recordSeenKey(key)) return
  dispatchAlert({
    id: key,
    kind: 'gift',
    ouid: ouid || undefined,
    uid: event.uid || undefined,
    user: event.uname || '神秘观众',
    avatar: event.uface || undefined,
    item: event.msg || '礼物',
    count: event.num || 1,
    price,
    extra: '',
    isVip: Boolean(vip && vip.triggerOnGift),
    timestamp: Date.now(),
  })
}

function handleFollowEvent(event: EventModel) {
  if (!autoListen.value) return
  if (!getAlertRule(state.value, 'follow').enabled) return
  const key = event.eventId || `follow:${event.uid || event.ouid}:${event.time}`
  if (!recordSeenKey(key)) return
  dispatchAlert({
    id: key,
    kind: 'follow',
    ouid: event.ouid || event.open_id || undefined,
    uid: event.uid || undefined,
    user: event.uname || '新关注观众',
    avatar: event.uface || undefined,
    item: '关注',
    count: 1,
    price: 0,
    extra: '',
    timestamp: Date.now(),
  })
}

function pickField<T>(source: Record<string, unknown>, ...keys: string[]): T | undefined {
  for (const key of keys) {
    const val = source[key]
    if (val !== undefined && val !== null) return val as T
  }
  return undefined
}

const userEventsTopic = computed(() =>
  autoListen.value && account.value.id ? `user:events:${account.value.id}` : '',
)
const { on: onUserEvent } = useRealtimeTopic(userEventsTopic)

onUserEvent<PointOrderRedeemedHubEvent>('PointOrderRedeemed', (payload) => {
  if (!autoListen.value || !getAlertRule(state.value, 'point_redeem').enabled) return
  const raw = payload as unknown as Record<string, unknown>
  const orderId = Number(pickField<number>(raw, 'OrderId', 'orderId') ?? 0)
  const timestamp = Number(pickField<number>(raw, 'Timestamp', 'timestamp') ?? Date.now())
  const key = `point:${orderId || timestamp}`
  if (!recordSeenKey(key)) return

  const remark = String(pickField<string>(raw, 'Remark', 'remark') ?? '').trim()
  const subItems = pickField<string[]>(raw, 'SelectedSubItems', 'selectedSubItems') ?? []
  const extraParts = [subItems.length > 0 ? subItems.join(' / ') : '', remark ? `备注：${remark}` : ''].filter(Boolean)

  dispatchAlert({
    id: key,
    kind: 'point_redeem',
    user: String(pickField<string>(raw, 'BuyerName', 'buyerName') ?? '站内观众'),
    item: String(pickField<string>(raw, 'GoodsName', 'goodsName') ?? '积分商品'),
    count: Number(pickField<number>(raw, 'Count', 'count') ?? 1),
    price: Number(pickField<number>(raw, 'Point', 'point') ?? 0),
    extra: extraParts.join(' · '),
    timestamp,
  })
})

onUserEvent<CheckInHubEvent>('CheckInResult', (payload) => {
  if (!autoListen.value || !getAlertRule(state.value, 'checkin').enabled) return
  const success = payload.Success ?? payload.success ?? false
  if (!success) return

  const rawEvent = (payload.Event ?? payload.event) as unknown as Record<string, unknown> | undefined
  const uname = rawEvent ? String(pickField<string>(rawEvent, 'uname', 'uName', 'UName') ?? '签到观众') : '签到观众'
  const uface = rawEvent ? String(pickField<string>(rawEvent, 'uface', 'uFace', 'UFace') ?? '') : ''
  const points = payload.Points ?? payload.points ?? 0
  const consecutiveDays = payload.ConsecutiveDays ?? payload.consecutiveDays ?? 1
  const todayRank = payload.TodayRank ?? payload.todayRank ?? 0
  const timestamp = payload.Timestamp ?? payload.timestamp ?? Date.now()
  const key = `checkin:${uname}:${timestamp}`
  if (!recordSeenKey(key)) return

  const extra =
    todayRank > 0 ? `连续签到 ${consecutiveDays} 天 · 今日第 ${todayRank} 名` : `连续签到 ${consecutiveDays} 天`

  dispatchAlert({
    id: key,
    kind: 'checkin',
    user: uname,
    avatar: uface || undefined,
    item: '弹幕签到',
    count: 1,
    price: points,
    extra,
    timestamp,
  })
})

function unbindDanmaku() {
  danmakuClient.offEvent('guard', handleGuardEvent)
  danmakuClient.offEvent('sc', handleScEvent)
  danmakuClient.offEvent('gift', handleGiftEvent)
  danmakuClient.offEvent('follow', handleFollowEvent)
  danmakuClient.offEvent('enter', handleEnterEvent)
}

watch(
  autoListen,
  async (enabled) => {
    if (enabled) {
      danmakuClient.onEvent('guard', handleGuardEvent)
      danmakuClient.onEvent('sc', handleScEvent)
      danmakuClient.onEvent('gift', handleGiftEvent)
      danmakuClient.onEvent('follow', handleFollowEvent)
      danmakuClient.onEvent('enter', handleEnterEvent)
      try {
        await danmakuClient.ensureOpenlive()
      } catch {
        toast.warning('站内事件监听已开启；直播间事件需先在弹幕机或中控台连接')
      }
    } else {
      unbindDanmaku()
    }
  },
  { immediate: true },
)

onMounted(() => {
  if (account.value.id) {
    void syncTodayCelebrations(true)
  }
  scheduleMidnightCelebrationSync()
  document.addEventListener('visibilitychange', handleVisibilityCelebrationCheck)
})

const workbench = useObsWorkbench()
if (workbench) {
  workbench.simulate = (kind) => {
    if (kind === 'gift' || kind === 'sc' || kind === 'guard' || kind === 'follow') {
      handleSimulate(kind)
    }
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  celebrationSyncSeq++
  unbindDanmaku()
  if (midnightTimer) {
    clearTimeout(midnightTimer)
    midnightTimer = undefined
  }
  document.removeEventListener('visibilitychange', handleVisibilityCelebrationCheck)
})
</script>

<template>
  <ObsWidgetWorkbench
    component-id="alert-box"
    title="重点播报与专属进场特效"
    version="v2.0"
    obs-path="/obs-store/alert-box"
    :recommended-size="recommendedSizeLabel"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="state.layoutMode === 'fullscreen' ? 360 : 280"
    @update:channel-id="(val) => (channelId = val)"
    @retry="retry"
  >
    <template #controls>
      <ObsLiveStatus />
      <SettingRow
        v-model="autoListen"
        type="switch"
        variant="card"
        title="自动监听直播间与站内事件"
        description="实时弹幕监听需保持本控制台打开（含贵宾进场、上舰、SC、礼物、关注、积分兑换与签到）"
      />

      <div class="space-y-2">
        <div class="flex-between">
          <span class="text-xs font-semibold text-foreground">一键模拟播报</span>
          <div class="flex items-center gap-1">
            <Button variant="ghost" size="xs" class="gap-1 text-rose-500" @click="handleSimulateBirthday">
              <Cake class="size-3.5" />
              模拟寿星
            </Button>
            <Button variant="ghost" size="xs" class="gap-1 text-muted-foreground" @click="handleClearQueue">
              <Trash2 class="size-3.5" />
              清空队列
            </Button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <Button
            v-for="item in ALERT_KIND_LIST"
            :key="item.kind"
            variant="outline"
            class="justify-start gap-1.5"
            @click="handleSimulate(item.kind)"
          >
            <component
              :is="kindIcons[item.kind]"
              class="size-3.5 shrink-0"
              :style="{ color: getAlertRule(state, item.kind).accentColor }"
            />
            <span class="truncate">{{ item.shortLabel }}</span>
          </Button>
        </div>
      </div>

      <Separator />

      <Tabs v-model="controlTab" class="w-full">
        <TabsList size="xs" class="grid w-full grid-cols-3 mb-2.5">
          <TabsTrigger value="events">事件规则</TabsTrigger>
          <TabsTrigger value="tiers">分档特效 ({{ tiersList.length }})</TabsTrigger>
          <TabsTrigger value="vip">VIP 与生日 ({{ vipRulesList.length }})</TabsTrigger>
        </TabsList>

        <!-- Tab 1: 基础事件规则 -->
        <TabsContent value="events" class="space-y-2.5">
          <div class="flex-between">
            <span class="text-xs font-semibold text-foreground">分事件规则配置</span>
            <Button variant="ghost" size="xs" class="gap-1 text-muted-foreground" @click="resetCurrentRule">
              <RotateCcw class="size-3" />
              重置当前类
            </Button>
          </div>

          <div class="grid grid-cols-3 gap-1">
            <Button
              v-for="item in ALERT_KIND_LIST"
              :key="item.kind"
              size="xs"
              :variant="activeRuleKind === item.kind ? 'default' : 'outline'"
              class="justify-center gap-1 px-1.5"
              @click="activeRuleKind = item.kind"
            >
              <span
                class="size-1.5 rounded-full shrink-0"
                :class="getAlertRule(state, item.kind).enabled ? 'bg-emerald-500' : 'bg-muted-foreground/40'"
              />
              <span class="truncate">{{ item.badge }}</span>
            </Button>
          </div>

          <div class="rounded-md border border-border bg-card p-2.5 space-y-2.5">
            <SettingRow
              type="switch"
              variant="none"
              :model-value="currentRule.enabled"
              :title="`启用「${ALERT_KIND_LIST.find((i) => i.kind === activeRuleKind)?.label}」播报`"
              @change="(val: boolean) => patchRule(activeRuleKind, { enabled: val })"
            />

            <div class="grid grid-cols-2 gap-2">
              <FormField label="弹窗标题" class="min-w-0">
                <Input
                  :model-value="currentRule.title"
                  @update:model-value="(val) => patchRuleDebounced(activeRuleKind, { title: String(val) })"
                />
              </FormField>

              <FormField label="事件强调色" class="min-w-0">
                <ColorPicker
                  :model-value="currentRule.accentColor"
                  :show-alpha="false"
                  @update:model-value="(val) => patchRule(activeRuleKind, { accentColor: val })"
                />
              </FormField>
            </div>

            <FormField
              label="播报文案模板"
              description="可用变量：{user}、{item}、{count}、{price}、{extra}"
            >
              <Input
                :model-value="currentRule.template"
                @update:model-value="(val) => patchRuleDebounced(activeRuleKind, { template: String(val) })"
              />
            </FormField>

            <FormField
              label="动图 / Q 版立绘（支持直接上传或外链）"
              :description="mediaUrlError || '支持 PNG / WebP / APNG / GIF，留空时展示头像'"
            >
              <div class="flex items-center gap-1.5">
                <Input
                  :model-value="mediaUrlDraft"
                  placeholder="输入图片链接或上传"
                  :aria-invalid="Boolean(mediaUrlError)"
                  class="flex-1 min-w-0"
                  @update:model-value="handleMediaUrlInput"
                />
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="image/png,image/webp,image/gif"
                    class="hidden"
                    @change="(e) => handleRuleFileUpload(e, 'image')"
                  >
                  <Button
                    as="span"
                    variant="outline"
                    :loading="uploadingKind === 'rule-image'"
                    class="cursor-pointer gap-1 shrink-0"
                  >
                    <Upload class="size-3.5" />
                    传图
                  </Button>
                </label>
              </div>
            </FormField>

            <FormField
              label="主播自录感谢语音（可选）"
              description="支持 MP3 / WAV / OGG / M4A，未上传时使用合成提示音"
            >
              <div class="flex items-center gap-1.5">
                <Input
                  :model-value="currentRule.audioUrl || ''"
                  placeholder="上传自定义语音后自动填入地址"
                  class="flex-1 min-w-0"
                  @update:model-value="(val) => patchRuleDebounced(activeRuleKind, { audioUrl: String(val).trim() })"
                />
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac"
                    class="hidden"
                    @change="(e) => handleRuleFileUpload(e, 'audio')"
                  >
                  <Button
                    as="span"
                    variant="outline"
                    :loading="uploadingKind === 'rule-audio'"
                    class="cursor-pointer gap-1 shrink-0"
                  >
                    <Music class="size-3.5" />
                    传语音
                  </Button>
                </label>
              </div>
            </FormField>

            <FormField
              v-if="activeRuleKind === 'gift'"
              label="最低礼物金额阈值 (元)"
              description="低于该金额的礼物不触发弹窗（VIP 豁免除外）"
            >
              <NumberField
                :model-value="state.minGiftYuan"
                :min="0"
                :step="1"
                @update:model-value="(val) => updateState({ minGiftYuan: val ?? 0 })"
              />
            </FormField>

            <div v-if="activeRuleKind === 'enter'" class="space-y-2 pt-1 border-t border-border">
              <div class="text-xs font-medium text-foreground">进场触发身份门槛</div>
              <div class="flex flex-wrap items-center gap-3 text-xs">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    :checked="(state.enterGuardLevels ?? [1, 2, 3]).includes(1)"
                    @update:checked="(v) => toggleEnterGuardLevel(1, Boolean(v))"
                  />
                  <span>总督</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    :checked="(state.enterGuardLevels ?? [1, 2, 3]).includes(2)"
                    @update:checked="(v) => toggleEnterGuardLevel(2, Boolean(v))"
                  />
                  <span>提督</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    :checked="(state.enterGuardLevels ?? [1, 2, 3]).includes(3)"
                    @update:checked="(v) => toggleEnterGuardLevel(3, Boolean(v))"
                  />
                  <span>舰长</span>
                </label>
              </div>
              <FormField label="粉丝牌等级门槛（0 关闭）">
                <NumberField
                  :model-value="state.enterMinMedalLevel ?? 20"
                  :min="0"
                  :max="40"
                  @update:model-value="(val) => updateState({ enterMinMedalLevel: val ?? 0 })"
                />
              </FormField>
              <SettingRow
                type="switch"
                variant="none"
                title="所有访客进场均触发"
                :model-value="Boolean(state.enterAllVisitors)"
                @change="(val: boolean) => updateState({ enterAllVisitors: val })"
              />
            </div>
          </div>
        </TabsContent>

        <!-- Tab 2: 多档位分档特效（最多 9 档） -->
        <TabsContent value="tiers" class="space-y-2.5">
          <div class="flex-between">
            <span class="text-xs text-muted-foreground">按金额、礼物名或大航海等级独立配立绘与语音（最多 9 档）</span>
            <Button size="xs" variant="outline" class="gap-1 shrink-0" @click="addTierRule">
              <Plus class="size-3.5" />
              新增档位
            </Button>
          </div>

          <div class="space-y-2 max-h-[340px] overflow-y-auto scrollbar-thin pr-1">
            <div
              v-for="tier in tiersList"
              :key="tier.id"
              class="rounded-md border border-border bg-card p-2.5 space-y-2"
            >
              <div class="flex-between gap-2">
                <Input
                  :model-value="tier.label"
                  class="flex-1 min-w-0"
                  @update:model-value="(v) => patchTier(tier.id, { label: String(v) })"
                />
                <div class="flex items-center gap-1.5 shrink-0">
                  <SettingRow
                    type="switch"
                    variant="none"
                    title=""
                    :model-value="tier.enabled"
                    @change="(v: boolean) => patchTier(tier.id, { enabled: v })"
                  />
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="删除档位"
                    @click="removeTier(tier.id)"
                  >
                    <Trash2 class="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <FormField label="适用事件" class="min-w-0">
                  <Select
                    :model-value="tier.kind"
                    @update:model-value="(v) => patchTier(tier.id, { kind: v as AlertTierRule['kind'] })"
                  >
                    <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gift">礼物</SelectItem>
                      <SelectItem value="sc">醒目留言</SelectItem>
                      <SelectItem value="guard">上舰</SelectItem>
                      <SelectItem value="enter">进场</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="最低金额 (元)" class="min-w-0">
                  <NumberField
                    :model-value="tier.minYuan"
                    :min="0"
                    @update:model-value="(v) => patchTier(tier.id, { minYuan: v ?? 0 })"
                  />
                </FormField>

                <FormField label="礼物关键词(可选)" class="min-w-0">
                  <Input
                    :model-value="tier.giftNameKeyword"
                    placeholder="留空不限"
                    @update:model-value="(v) => patchTier(tier.id, { giftNameKeyword: String(v) })"
                  />
                </FormField>

                <FormField label="覆盖版式" class="min-w-0">
                  <Select
                    :model-value="tier.layoutOverride || 'inherit'"
                    @update:model-value="
                      (v) => patchTier(tier.id, { layoutOverride: v === 'inherit' ? '' : (v as AlertLayoutMode) })
                    "
                  >
                    <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inherit">跟随全局</SelectItem>
                      <SelectItem value="card">经典卡片</SelectItem>
                      <SelectItem value="fullscreen">全屏庆典</SelectItem>
                      <SelectItem value="chibi">Q 版弹窗</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap">
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="image/png,image/webp,image/gif"
                    class="hidden"
                    @change="(e) => handleTierFileUpload(e, tier.id, 'image')"
                  >
                  <Button
                    as="span"
                    size="xs"
                    variant="outline"
                    :loading="uploadingKind === `tier-${tier.id}-image`"
                    class="cursor-pointer gap-1"
                  >
                    <Upload class="size-3" />
                    {{ tier.mediaUrl ? '已配动图' : '上传动图' }}
                  </Button>
                </label>
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac"
                    class="hidden"
                    @change="(e) => handleTierFileUpload(e, tier.id, 'audio')"
                  >
                  <Button
                    as="span"
                    size="xs"
                    variant="outline"
                    :loading="uploadingKind === `tier-${tier.id}-audio`"
                    class="cursor-pointer gap-1"
                  >
                    <Music class="size-3" />
                    {{ tier.audioUrl ? '已配语音' : '上传语音' }}
                  </Button>
                </label>
                <ColorPicker
                  :model-value="tier.accentColor"
                  :show-alpha="false"
                  @update:model-value="(v) => patchTier(tier.id, { accentColor: v })"
                />
              </div>
            </div>
          </div>
        </TabsContent>

        <!-- Tab 3: VIP 防改名绑定与生日/纪念日联动 -->
        <TabsContent value="vip" class="space-y-3">
          <div class="rounded-md border border-border bg-card p-2.5 space-y-2">
            <div class="flex-between gap-2">
              <span class="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Cake class="size-3.5 text-rose-500" />
                生日与纪念日自动进场庆贺
              </span>
              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                :loading="syncingReminders"
                @click="syncTodayCelebrations(false)"
              >
                <RefreshCw class="size-3" />
                同步今日 ({{ todayCelebrationsList.length }})
              </Button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <SettingRow
                type="switch"
                variant="none"
                title="生日进场庆贺"
                :model-value="state.autoBirthdayAlert ?? true"
                @change="(v: boolean) => updateState({ autoBirthdayAlert: v })"
              />
              <SettingRow
                type="switch"
                variant="none"
                title="纪念日进场庆贺"
                :model-value="state.autoAnniversaryAlert ?? true"
                @change="(v: boolean) => updateState({ autoAnniversaryAlert: v })"
              />
            </div>
            <div v-if="todayCelebrationsList.length" class="flex flex-wrap gap-1 pt-1">
              <Badge v-for="c in todayCelebrationsList" :key="`${c.ouid}-${c.kind}`" variant="secondary" size="xs">
                {{ c.uname }} · {{ c.title }}
              </Badge>
            </div>
          </div>

          <div class="rounded-md border border-border bg-card p-2.5 space-y-2">
            <div class="text-xs font-semibold text-foreground">从粉丝档案导入防改名 VIP</div>
            <div class="flex items-center gap-1.5">
              <Input
                v-model="fanSearchKeyword"
                placeholder="输入粉丝昵称或备注搜索"
                class="flex-1 min-w-0"
                @keydown.enter="searchFans"
              />
              <Button variant="outline" :loading="searchingFans" class="gap-1 shrink-0" @click="searchFans">
                <Search class="size-3.5" />
                搜索
              </Button>
            </div>
            <div v-if="fanSearchResults.length" class="space-y-1 max-h-32 overflow-y-auto scrollbar-thin">
              <div
                v-for="fan in fanSearchResults"
                :key="fan.canonicalOUId"
                class="flex-between gap-2 rounded px-2 py-1 text-xs bg-muted/40"
              >
                <span class="truncate">{{ fan.displayName || fan.latestKnownName }}</span>
                <Button size="xs" variant="secondary" @click="importFanAsVip(fan)">
                  绑定 VIP
                </Button>
              </div>
            </div>
          </div>

          <div v-if="vipRulesList.length" class="space-y-2 max-h-[240px] overflow-y-auto scrollbar-thin pr-1">
            <div
              v-for="vip in vipRulesList"
              :key="vip.id"
              class="rounded-md border border-border bg-card p-2.5 space-y-2"
            >
              <div class="flex-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <Badge variant="outline" size="xs">{{ vip.badgeTitle || 'VIP' }}</Badge>
                  <span class="text-xs font-medium truncate">{{ vip.uname }}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <Button size="xs" variant="outline" @click="handleSimulateVip(vip)">测试</Button>
                  <Button size="icon-xs" variant="ghost" aria-label="删除 VIP 规则" @click="removeVipRule(vip.id)">
                    <Trash2 class="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <FormField label="专属头衔" class="min-w-0">
                  <Input
                    :model-value="vip.badgeTitle"
                    @update:model-value="(v) => patchVipRule(vip.id, { badgeTitle: String(v) })"
                  />
                </FormField>
                <FormField label="专属主题色" class="min-w-0">
                  <ColorPicker
                    :model-value="vip.accentColor"
                    :show-alpha="false"
                    @update:model-value="(v) => patchVipRule(vip.id, { accentColor: v })"
                  />
                </FormField>
              </div>

              <FormField label="专属进场 / 贺词文案">
                <Input
                  :model-value="vip.greeting"
                  @update:model-value="(v) => patchVipRule(vip.id, { greeting: String(v) })"
                />
              </FormField>

              <div class="flex flex-wrap items-center gap-2 text-xs">
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="image/png,image/webp,image/gif"
                    class="hidden"
                    @change="(e) => handleVipFileUpload(e, vip.id, 'image')"
                  >
                  <Button as="span" size="xs" variant="outline" class="cursor-pointer gap-1">
                    <Upload class="size-3" />
                    {{ vip.mediaUrl ? '已配图' : '专属图' }}
                  </Button>
                </label>
                <label class="inline-flex">
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac"
                    class="hidden"
                    @change="(e) => handleVipFileUpload(e, vip.id, 'audio')"
                  >
                  <Button as="span" size="xs" variant="outline" class="cursor-pointer gap-1">
                    <Music class="size-3" />
                    {{ vip.audioUrl ? '已配音' : '专属语音' }}
                  </Button>
                </label>
                <label class="flex items-center gap-1 cursor-pointer ml-auto">
                  <Checkbox
                    :checked="vip.bypassMinPrice"
                    @update:checked="(v) => patchVipRule(vip.id, { bypassMinPrice: Boolean(v) })"
                  />
                  <span>越过金额门槛</span>
                </label>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </template>

    <template #stage-actions>
      <Button variant="outline" size="xs" class="gap-1" @click="handleTestSound">
        <Volume2 class="size-3.5" />
        音效测试
      </Button>
      <Button variant="outline" size="xs" class="gap-1" @click="handleSimulate(activeRuleKind)">
        <BellRing class="size-3.5" />
        测试当前类
      </Button>
    </template>

    <template #preview>
      <AlertBoxDisplay
        ref="displayRef"
        :channel-id="channelId"
        :user-id="account.id"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FormField label="播报布局形态" class="min-w-0">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.layoutMode || 'card'"
            @update:model-value="(val) => val && updateState({ layoutMode: val as AlertLayoutMode })"
          >
            <ToggleGroupItem v-for="opt in layoutOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="视觉主题" class="min-w-0">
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

        <FormField label="画幅方向（全屏模式）" class="min-w-0">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-2"
            :model-value="state.orientation || 'landscape'"
            @update:model-value="(val) => val && updateState({ orientation: val as AlertOrientation })"
          >
            <ToggleGroupItem value="landscape">16:9 横屏</ToggleGroupItem>
            <ToggleGroupItem value="portrait">9:16 竖屏</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="入场动效" class="min-w-0">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.animation"
            @update:model-value="(val) => val && updateState({ animation: val as AlertAnimation })"
          >
            <ToggleGroupItem v-for="opt in animationOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="停留时长 (毫秒)"
          :extra="`${(state.durationMs / 1000).toFixed(1)}s`"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.durationMs"
            :min="1500"
            :max="25000"
            :step="500"
            @update:model-value="(val) => updateState({ durationMs: val ?? 4500 })"
          />
        </FormField>

        <FormField label="字体" class="min-w-0">
          <GoogleFontPicker
            :model-value="state.fontFamily || null"
            :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
            :show-preview="false"
            @update:model-value="(val) => updateState({ fontFamily: val || '' })"
          />
        </FormField>

        <FormField label="提示音与语音音量" :extra="`${state.soundVolume}%`" class="min-w-0">
          <Slider
            :model-value="[state.soundVolume]"
            :min="0"
            :max="100"
            :step="5"
            :disabled="!state.playSound"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ soundVolume: val[0] })"
          />
        </FormField>

        <div class="space-y-2 min-w-0 md:col-span-2">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <SettingRow
              type="switch"
              variant="compact"
              title="启用音效/语音"
              :model-value="state.playSound"
              @change="(val: boolean) => updateState({ playSound: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="等语音播完切队"
              :model-value="state.waitForAudioEnd ?? true"
              @change="(val: boolean) => updateState({ waitForAudioEnd: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="浅色背景适配"
              :model-value="Boolean(state.lightBackdrop)"
              @change="(val: boolean) => updateState({ lightBackdrop: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="显示头像与进度"
              :model-value="state.showAvatar"
              @change="(val: boolean) => updateState({ showAvatar: val, showProgressBar: val })"
            />
          </div>
        </div>
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
