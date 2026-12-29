<script setup lang="ts">
import { snapdom } from '@zumer/snapdom'
import { saveAs } from 'file-saver'
import { del, get, set } from 'idb-keyval'
import {
  Crown,
  Download,
  FileJson,
  Gift,
  ImageDown,
  MessageSquareQuote,
  Plus,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-vue-next'
import { computed, onUnmounted, ref, shallowRef, toRaw, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { postApiFilesUpload } from '@/api/generated/file/file'
import ObsLiveStatus from '@/apps/obs-store/components/store/ObsLiveStatus.vue'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import {
  createEventDeduper,
  getGuardLevelLabel,
  useObsBridge,
  useObsChannelParam,
} from '@/apps/obs-store/sync'
import { useLiveTracking } from '@/apps/obs-store/sync/useLiveTracking'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError } from '@/shared/utils'

import { useObsWorkbench } from '../../sync/previewContext'

import GiftReceiptDisplay from './GiftReceiptDisplay.vue'
import {
  createSampleReceiptItem,
  DEFAULT_GIFT_RECEIPT_STATE,
  formatReceiptPrice,
  formatReceiptSerial,
  formatReceiptTime,
  RECEIPT_PALETTE_OPTIONS,
  RECEIPT_SKIN_OPTIONS,
  resolveReceiptSpecialTier,
  resolveReceiptStickerUrl,
  sanitizeReceiptItem,
  toPlainReceiptItem,
  trimCloudReceiptItems,
} from './types'
import type {
  GiftReceiptAction,
  GiftReceiptState,
  ReceiptItem,
  ReceiptPalette,
  ReceiptSkin,
  ReceiptStickerTier,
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
} = useObsBridge<GiftReceiptState, GiftReceiptAction>({
  componentId: 'gift-receipt',
  channelId,
  defaultState: DEFAULT_GIFT_RECEIPT_STATE,
  role: 'controller',
})

const autoListen = useLiveTracking('gift-receipt', channelId)
const displayRef = ref<InstanceType<typeof GiftReceiptDisplay> | null>(null)
const controlTab = ref<'rules' | 'copy' | 'book'>('rules')
const archiveItems = shallowRef<ReceiptItem[]>([])
const exportingPng = ref(false)
const uploadingTierId = ref<string | null>(null)
const eventDeduper = createEventDeduper(400)
const importInputRef = ref<HTMLInputElement | null>(null)

const archiveStorageKey = computed(
  () => `vtsuru:gift-receipt:archive:${account.value.id || 'local'}:${channelId.value}`,
)

let archiveLoadSeq = 0
let archiveLoading = false
let pendingDuringLoad: ReceiptItem[] = []

function mergeUniqueReceipts(base: ReceiptItem[], incoming: ReceiptItem[]): ReceiptItem[] {
  const seen = new Set<string>()
  const result: ReceiptItem[] = []
  for (const item of base) {
    if (!item?.id || seen.has(item.id)) continue
    seen.add(item.id)
    result.push(item)
  }
  for (const item of incoming) {
    if (!item?.id || seen.has(item.id)) continue
    seen.add(item.id)
    result.push(item)
  }
  return result
}

const archiveTotal = computed(() =>
  archiveItems.value.reduce((sum, item) => sum + (Number.isFinite(item.price) ? item.price : 0), 0),
)

watch(
  archiveStorageKey,
  async (key) => {
    const seq = ++archiveLoadSeq
    archiveLoading = true
    pendingDuringLoad = []
    archiveItems.value = []

    let loaded: ReceiptItem[] = []
    try {
      const saved = await get<ReceiptItem[]>(key)
      if (seq !== archiveLoadSeq) return
      loaded = Array.isArray(saved)
        ? saved.map((x) => sanitizeReceiptItem(x)).filter((x): x is ReceiptItem => x !== null)
        : []
    } catch {
      if (seq !== archiveLoadSeq) return
      loaded = []
    }

    const buffered = pendingDuringLoad
    pendingDuringLoad = []
    const merged = mergeUniqueReceipts(loaded, buffered)
    const plainItems = merged.map((item) => toPlainReceiptItem(toRaw(item)))
    archiveItems.value = plainItems
    archiveLoading = false

    if (buffered.length > 0) {
      try {
        await set(key, plainItems)
      } catch (err) {
        toast.error(formatUserError('本地收据归档保存失败', err))
      }
    }
  },
  { immediate: true },
)

async function persistArchive(items: ReceiptItem[], key = archiveStorageKey.value) {
  const plainItems = items.map((item) => toPlainReceiptItem(toRaw(item)))
  if (key === archiveStorageKey.value) {
    archiveItems.value = plainItems
  }
  try {
    await set(key, plainItems)
  } catch (err) {
    toast.error(formatUserError('本地收据归档保存失败', err))
  }
}

function appendReceipt(item: ReceiptItem) {
  if (archiveLoading) {
    pendingDuringLoad.push(item)
  } else {
    const nextArchive = mergeUniqueReceipts(archiveItems.value, [item])
    void persistArchive(nextArchive)
  }

  const nextCloud = trimCloudReceiptItems([...(state.value.recentItems ?? []), item])
  void updateState({ recentItems: nextCloud })

  displayRef.value?.pushReceipt(item)
  if (account.value.id) {
    sendAction({ type: 'PRINT_RECEIPT', item })
  }
}

function handleSimulate(preset: 'normal' | 'sc' | 'zongdu') {
  const seq = archiveItems.value.length + 1
  const item = createSampleReceiptItem(state.value, preset, seq)
  appendReceipt(item)
}

async function handleClearArchive() {
  archiveLoadSeq++
  archiveLoading = false
  pendingDuringLoad = []
  try {
    await del(archiveStorageKey.value)
  } catch {
    // ignore
  }
  archiveItems.value = []
  void updateState({ recentItems: [] })
  displayRef.value?.clearReceipts()
  if (account.value.id) {
    sendAction({ type: 'CLEAR_RECEIPTS' })
  }
  toast.success('已清空本场收据册与画面')
}

async function handleExportPng() {
  const el = displayRef.value?.getPaperElement()
  if (!el) {
    toast.warning('小票画布尚未就绪')
    return
  }
  exportingPng.value = true
  try {
    const blob = await snapdom.toBlob(el, {
      type: 'png',
      scale: 2,
      backgroundColor: state.value.skin === 'prism-strip' && !state.value.lightBackdrop ? '#0f172a' : '#ffffff',
      embedFonts: false,
    })
    saveAs(blob, `gift-receipt-${Date.now()}.png`)
    toast.success('已导出高清长小票 PNG')
  } catch (err) {
    toast.error(formatUserError('导出失败', err))
  } finally {
    exportingPng.value = false
  }
}

function handleExportJson() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    storeName: state.value.storeName,
    serialPrefix: state.value.serialPrefix,
    items: archiveItems.value,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  saveAs(blob, `gift-receipt-backup-${Date.now()}.json`)
  toast.success(`已导出 ${archiveItems.value.length} 条收据记录`)
}

async function handleImportJson(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const targetKey = archiveStorageKey.value
  try {
    const raw = await file.text()
    const parsed = JSON.parse(raw) as { items?: ReceiptItem[] }
    const incoming = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : null
    if (!incoming) {
      toast.error('JSON 格式无效，未找到收据记录数组')
      return
    }
    const valid = incoming
      .map((x) => sanitizeReceiptItem(x))
      .filter((x): x is ReceiptItem => x !== null)
    if (targetKey === archiveStorageKey.value) {
      archiveLoadSeq++
      archiveLoading = false
      pendingDuringLoad = []
    }
    await persistArchive(valid, targetKey)
    if (targetKey === archiveStorageKey.value) {
      const trimmed = trimCloudReceiptItems(valid)
      void updateState({ recentItems: trimmed })
      displayRef.value?.replaceReceipts(trimmed)
      if (account.value.id) {
        sendAction({ type: 'REPLACE_RECEIPTS', items: trimmed })
      }
    }
    toast.success(`已导入恢复 ${valid.length} 条收据记录`)
  } catch (err) {
    toast.error(formatUserError('导入失败', err))
  }
}

function addStickerTier() {
  const tiers = state.value.stickerTiers ?? []
  if (tiers.length >= 8) {
    toast.warning('最多配置 8 个表情包金额档位')
    return
  }
  const next: ReceiptStickerTier = {
    id: `st-${Date.now().toString(36)}`,
    label: `档位 ${tiers.length + 1}`,
    minYuan: tiers.length ? (tiers[tiers.length - 1]?.minYuan ?? 0) + 50 : 30,
    imageUrl: '',
  }
  void updateState({ stickerTiers: [...tiers, next] })
}

function patchStickerTier(id: string, patch: Partial<ReceiptStickerTier>) {
  void updateState({
    stickerTiers: (state.value.stickerTiers ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t)),
  })
}

function removeStickerTier(id: string) {
  void updateState({
    stickerTiers: (state.value.stickerTiers ?? []).filter((t) => t.id !== id),
  })
}

async function handleStickerUpload(event: Event, tierId: string) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!account.value.id) {
    toast.warning('请登录后再上传自定义贴纸图片')
    return
  }
  if (!file.type.startsWith('image/')) {
    toast.warning('请选择 PNG / WebP / GIF 图片文件')
    return
  }
  uploadingTierId.value = tierId
  try {
    const res = await postApiFilesUpload({ files: [file], store: 'library' })
    const url = res.data?.[0]?.path?.trim()
    if (res.code === 200 && url) {
      patchStickerTier(tierId, { imageUrl: url })
      toast.success('贴纸已上传')
    } else {
      toast.error(formatUserError('上传失败', res.message))
    }
  } catch (err) {
    toast.error(formatUserError('上传失败', err))
  } finally {
    uploadingTierId.value = null
  }
}

function handleGiftEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableGift) return
  const price = Number(event.price ?? 0)
  if (state.value.ignoreFreeGift && price <= 0) return
  if (price < (state.value.minYuan ?? 0)) return
  const key = event.eventId || `rcpt-gift:${event.uid}:${event.time}:${event.msg}:${price}`
  if (eventDeduper.hasOrAdd(key)) return
  const seq = archiveItems.value.length + 1
  appendReceipt({
    id: key,
    serial: formatReceiptSerial(state.value.serialPrefix, seq),
    kind: 'gift',
    user: event.uname || '神秘观众',
    avatar: event.uface || undefined,
    itemName: event.msg || '礼物',
    count: event.num || 1,
    price,
    stickerUrl: resolveReceiptStickerUrl(state.value.stickerTiers, price),
    specialTier: resolveReceiptSpecialTier(state.value, 'gift', price),
    timestamp: Date.now(),
  })
}

function handleScEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableSc) return
  const price = Number(event.price ?? 0)
  if (price < (state.value.minYuan ?? 0)) return
  const key = event.eventId || `rcpt-sc:${event.uid}:${event.time}:${price}`
  if (eventDeduper.hasOrAdd(key)) return
  const seq = archiveItems.value.length + 1
  appendReceipt({
    id: key,
    serial: formatReceiptSerial(state.value.serialPrefix, seq),
    kind: 'sc',
    user: event.uname || '神秘观众',
    avatar: event.uface || undefined,
    itemName: '醒目留言 SC',
    count: 1,
    price,
    message: event.msg || '',
    stickerUrl: resolveReceiptStickerUrl(state.value.stickerTiers, price),
    specialTier: resolveReceiptSpecialTier(state.value, 'sc', price),
    timestamp: Date.now(),
  })
}

function handleGuardEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableGuard) return
  const key = event.eventId || `rcpt-guard:${event.uid}:${event.time}:${event.guard_level}`
  if (eventDeduper.hasOrAdd(key)) return
  const price = Number(event.price ?? 0)
  const level = event.guard_level || 3
  const seq = archiveItems.value.length + 1
  appendReceipt({
    id: key,
    serial: formatReceiptSerial(state.value.serialPrefix, seq),
    kind: 'guard',
    user: event.uname || '大航海成员',
    avatar: event.uface || undefined,
    itemName: getGuardLevelLabel(level),
    count: event.num || 1,
    price,
    guardLevel: level,
    message: event.msg || '',
    stickerUrl: resolveReceiptStickerUrl(state.value.stickerTiers, price),
    specialTier: resolveReceiptSpecialTier(state.value, 'guard', price, level),
    timestamp: Date.now(),
  })
}

function unbindDanmaku() {
  danmakuClient.offEvent('gift', handleGiftEvent)
  danmakuClient.offEvent('sc', handleScEvent)
  danmakuClient.offEvent('guard', handleGuardEvent)
}

watch(
  autoListen,
  async (enabled) => {
    if (enabled) {
      danmakuClient.onEvent('gift', handleGiftEvent)
      danmakuClient.onEvent('sc', handleScEvent)
      danmakuClient.onEvent('guard', handleGuardEvent)
      try {
        await danmakuClient.ensureOpenlive()
      } catch {
        toast.warning('请先在弹幕机或中控台连接直播间以接收实时事件')
      }
    } else {
      unbindDanmaku()
    }
  },
  { immediate: true },
)

const workbench = useObsWorkbench()
if (workbench) {
  workbench.simulate = (kind) => {
    if (kind === 'gift') handleSimulate('normal')
    else if (kind === 'sc') handleSimulate('sc')
    else if (kind === 'guard') handleSimulate('zongdu')
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  unbindDanmaku()
})
</script>

<template>
  <ObsWidgetWorkbench
    component-id="gift-receipt"
    title="心意小票机"
    version="v1.0"
    obs-path="/obs-store/gift-receipt"
    recommended-size="500 × 800 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="420"
    @update:channel-id="(val) => (channelId = val)"
    @retry="retry"
  >
    <template #controls>
      <ObsLiveStatus />
      <SettingRow
        v-model="autoListen"
        type="switch"
        variant="card"
        title="自动监听礼物 / SC / 大航海"
        description="开启期间保持控制台页面打开即可自动出票"
      />

      <div class="space-y-2">
        <span class="text-xs font-semibold text-foreground">一键模拟出票</span>
        <div class="grid grid-cols-3 gap-1.5">
          <Button variant="outline" size="xs" class="gap-1 justify-center" @click="handleSimulate('normal')">
            <Gift class="size-3.5" />
            普通礼物
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-center" @click="handleSimulate('sc')">
            <MessageSquareQuote class="size-3.5" />
            大额 SC
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-center" @click="handleSimulate('zongdu')">
            <Crown class="size-3.5 text-amber-500" />
            总督回执
          </Button>
        </div>
      </div>

      <Separator />

      <Tabs v-model="controlTab" class="w-full">
        <TabsList size="xs" class="grid w-full grid-cols-3 mb-2.5">
          <TabsTrigger value="rules">触发与贴纸</TabsTrigger>
          <TabsTrigger value="copy">小票文案</TabsTrigger>
          <TabsTrigger value="book">收据册 ({{ archiveItems.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="rules" class="space-y-3">
          <div class="flex flex-wrap gap-2">
            <SettingRow
              class="flex-1 min-w-[104px]"
              type="switch"
              variant="compact"
              title="礼物"
              :model-value="state.enableGift"
              @change="(val: boolean) => updateState({ enableGift: val })"
            />
            <SettingRow
              class="flex-1 min-w-[104px]"
              type="switch"
              variant="compact"
              title="SC"
              :model-value="state.enableSc"
              @change="(val: boolean) => updateState({ enableSc: val })"
            />
            <SettingRow
              class="flex-1 min-w-[116px]"
              type="switch"
              variant="compact"
              title="大航海"
              :model-value="state.enableGuard"
              @change="(val: boolean) => updateState({ enableGuard: val })"
            />
          </div>

          <SettingRow
            type="switch"
            variant="compact"
            title="忽略免费礼物（0 元）"
            :model-value="state.ignoreFreeGift"
            @change="(val: boolean) => updateState({ ignoreFreeGift: val })"
          />

          <div class="grid grid-cols-2 gap-2">
            <FormField label="最低触发金额 (¥)" class="min-w-0">
              <NumberField
                :model-value="state.minYuan"
                :min="0"
                :max="10000"
                :step="1"
                @update:model-value="(val) => updateState({ minYuan: val ?? 0 })"
              />
            </FormField>
            <FormField label="特别回执阈值 (¥)" class="min-w-0">
              <NumberField
                :model-value="state.specialMinYuan"
                :min="1"
                :max="50000"
                :step="10"
                @update:model-value="(val) => updateState({ specialMinYuan: val ?? 100 })"
              />
            </FormField>
          </div>

          <div class="space-y-2">
            <div class="flex-between">
              <span class="text-xs font-semibold text-foreground">分档贴纸 / 表情包</span>
              <Button variant="outline" size="xs" class="gap-1" @click="addStickerTier">
                <Plus class="size-3.5" />
                新增档位
              </Button>
            </div>
            <div
              v-for="tier in state.stickerTiers"
              :key="tier.id"
              class="rounded-md border border-border bg-card p-2.5 space-y-2"
            >
              <div class="flex items-center gap-2">
                <Input
                  :model-value="tier.label"
                  class="flex-1 min-w-0"
                  placeholder="档位名称"
                  @update:model-value="(val) => patchStickerTier(tier.id, { label: String(val) })"
                />
                <NumberField
                  :model-value="tier.minYuan"
                  :min="0"
                  :max="50000"
                  :step="10"
                  class="w-24 shrink-0"
                  :show-buttons="false"
                  @update:model-value="(val) => patchStickerTier(tier.id, { minYuan: val ?? 0 })"
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="删除档位"
                  @click="removeStickerTier(tier.id)"
                >
                  <Trash2 class="size-3.5 text-muted-foreground" />
                </Button>
              </div>
              <div class="flex items-center gap-2">
                <Input
                  :model-value="tier.imageUrl"
                  class="flex-1 min-w-0"
                  placeholder="贴纸图片 URL（支持上传）"
                  @update:model-value="(val) => patchStickerTier(tier.id, { imageUrl: String(val) })"
                />
                <label class="inline-flex shrink-0">
                  <input
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="(e) => handleStickerUpload(e, tier.id)"
                  />
                  <Button
                    as="span"
                    variant="outline"
                    size="xs"
                    class="cursor-pointer gap-1"
                    :disabled="uploadingTierId === tier.id"
                  >
                    <Upload class="size-3.5" />
                    上传
                  </Button>
                </label>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="copy" class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <FormField label="店铺 / 直播间抬头" class="min-w-0">
              <Input
                :model-value="state.storeName"
                @update:model-value="(val) => updateStateDebounced({ storeName: String(val) })"
              />
            </FormField>
            <FormField label="序列号前缀" class="min-w-0">
              <Input
                :model-value="state.serialPrefix"
                @update:model-value="(val) => updateStateDebounced({ serialPrefix: String(val) })"
              />
            </FormField>
          </div>
          <FormField label="欢迎标语" class="min-w-0">
            <Input
              :model-value="state.welcomeText"
              @update:model-value="(val) => updateStateDebounced({ welcomeText: String(val) })"
            />
          </FormField>
          <FormField label="合计栏标签" class="min-w-0">
            <Input
              :model-value="state.totalLabel"
              @update:model-value="(val) => updateStateDebounced({ totalLabel: String(val) })"
            />
          </FormField>
          <FormField label="感谢寄语" class="min-w-0">
            <Textarea
              :model-value="state.thankMessage"
              rows="2"
              @update:model-value="(val) => updateStateDebounced({ thankMessage: String(val) })"
            />
          </FormField>
          <FormField label="底部备注" class="min-w-0">
            <Input
              :model-value="state.footerNote"
              @update:model-value="(val) => updateStateDebounced({ footerNote: String(val) })"
            />
          </FormField>
        </TabsContent>

        <TabsContent value="book" class="space-y-3">
          <div class="rounded-md border border-border bg-card p-2.5 flex-between">
            <div class="space-y-0.5">
              <div class="text-xs font-semibold text-foreground">本场收据档案</div>
              <div class="text-[11px] text-muted-foreground tabular-nums">
                {{ archiveItems.length }} 笔 · 累计 ¥{{ formatReceiptPrice(archiveTotal) }}
              </div>
            </div>
            <Badge variant="secondary">本地 IndexedDB</Badge>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <Button
              variant="outline"
              size="xs"
              class="gap-1 justify-center"
              :disabled="exportingPng"
              @click="handleExportPng"
            >
              <ImageDown class="size-3.5" />
              导出长小票 PNG
            </Button>
            <Button variant="outline" size="xs" class="gap-1 justify-center" @click="handleExportJson">
              <Download class="size-3.5" />
              导出 JSON 备份
            </Button>
            <Button
              variant="outline"
              size="xs"
              class="gap-1 justify-center"
              @click="importInputRef?.click()"
            >
              <FileJson class="size-3.5" />
              导入恢复 JSON
            </Button>
            <Popconfirm title="确认清空本场收据册与画面吗？" @confirm="handleClearArchive">
              <template #trigger>
                <Button variant="outline" size="xs" class="gap-1 justify-center text-destructive">
                  <Trash2 class="size-3.5" />
                  清空收据册
                </Button>
              </template>
            </Popconfirm>
            <input
              ref="importInputRef"
              type="file"
              accept="application/json,.json"
              class="hidden"
              @change="handleImportJson"
            />
          </div>

          <ScrollArea class="h-52 rounded-md border border-border bg-card p-2">
            <div v-if="archiveItems.length === 0" class="py-8 text-center text-[11px] text-muted-foreground">
              暂无收据记录
            </div>
            <div v-else class="space-y-1.5">
              <div
                v-for="item in [...archiveItems].reverse()"
                :key="item.id"
                class="flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-[11px] bg-muted/40"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="font-medium text-foreground truncate">{{ item.user }}</span>
                    <span class="text-muted-foreground truncate">{{ item.itemName }} ×{{ item.count }}</span>
                  </div>
                  <div class="text-muted-foreground tabular-nums">
                    {{ item.serial }} · {{ formatReceiptTime(item.timestamp) }}
                  </div>
                </div>
                <span class="font-semibold text-foreground tabular-nums shrink-0">
                  ¥{{ formatReceiptPrice(item.price) }}
                </span>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </template>

    <template #stage-actions>
      <Button variant="outline" size="xs" class="gap-1" @click="displayRef?.playPrinterSound(true)">
        <Volume2 class="size-3.5" />
        音效测试
      </Button>
      <Button
        variant="outline"
        size="xs"
        class="gap-1"
        :disabled="exportingPng"
        @click="handleExportPng"
      >
        <ImageDown class="size-3.5" />
        导出 PNG
      </Button>
    </template>

    <template #preview>
      <GiftReceiptDisplay
        ref="displayRef"
        :channel-id="channelId"
        :user-id="account.id"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FormField label="小票机皮肤" class="min-w-0 md:col-span-2">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.skin"
            @update:model-value="(val) => val && updateState({ skin: val as ReceiptSkin })"
          >
            <ToggleGroupItem v-for="opt in RECEIPT_SKIN_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="主题色盘" class="min-w-0">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-4"
            :model-value="state.palette"
            @update:model-value="(val) => val && updateState({ palette: val as ReceiptPalette })"
          >
            <ToggleGroupItem
              v-for="opt in RECEIPT_PALETTE_OPTIONS"
              :key="opt.value"
              :value="opt.value"
              :aria-label="opt.label"
            >
              <span class="size-3 rounded-full" :style="{ backgroundColor: opt.secondary }" />
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="同屏展示条数" class="min-w-0">
          <NumberField
            :model-value="state.maxVisible"
            :min="1"
            :max="12"
            :step="1"
            @update:model-value="(val) => updateState({ maxVisible: val ?? 5 })"
          />
        </FormField>

        <FormField label="闲置自动收纸 (秒，0=常驻)" class="min-w-0">
          <NumberField
            :model-value="state.autoHideIdleSec"
            :min="0"
            :max="300"
            :step="5"
            @update:model-value="(val) => updateState({ autoHideIdleSec: val ?? 0 })"
          />
        </FormField>

        <FormField label="吐纸动画时长 (ms)" class="min-w-0">
          <NumberField
            :model-value="state.printSpeedMs"
            :min="350"
            :max="2200"
            :step="50"
            @update:model-value="(val) => updateState({ printSpeedMs: val ?? 900 })"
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

        <FormField label="出纸音效音量" :extra="`${state.soundVolume}%`" class="min-w-0">
          <Slider
            :model-value="[state.soundVolume]"
            :min="0"
            :max="100"
            :step="5"
            :disabled="!state.playSound"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ soundVolume: val[0] })"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-2 md:col-span-3">
          <SettingRow
            type="switch"
            variant="compact"
            title="浅色底自动适配"
            :model-value="state.lightBackdrop"
            @change="(val: boolean) => updateState({ lightBackdrop: val })"
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="显示观众头像"
            :model-value="state.showAvatar"
            @change="(val: boolean) => updateState({ showAvatar: val })"
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="显示底部条形码"
            :model-value="state.showBarcode"
            @change="(val: boolean) => updateState({ showBarcode: val })"
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="出纸机械音效"
            :model-value="state.playSound"
            @change="(val: boolean) => updateState({ playSound: val })"
          />
        </div>
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
