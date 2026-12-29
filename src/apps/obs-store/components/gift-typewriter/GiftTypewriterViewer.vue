<script setup lang="ts">
import {
  Crown,
  Flame,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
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
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError } from '@/shared/utils'

import { useObsWorkbench } from '../../sync/previewContext'

import GiftTypewriterDisplay from './GiftTypewriterDisplay.vue'
import {
  buildTypewriterEntry,
  DEFAULT_GIFT_TYPEWRITER_STATE,
  trimCloudTypewriterEntries,
  TYPEWRITER_SKIN_OPTIONS,
} from './types'
import type {
  GiftTypewriterAction,
  GiftTypewriterState,
  TypewriterCommentTier,
  TypewriterEntry,
  TypewriterSkin,
  TypewriterTsunderePhrase,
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
} = useObsBridge<GiftTypewriterState, GiftTypewriterAction>({
  componentId: 'gift-typewriter',
  channelId,
  defaultState: DEFAULT_GIFT_TYPEWRITER_STATE,
  role: 'controller',
})

const autoListen = useLiveTracking('gift-typewriter', channelId)
const displayRef = ref<InstanceType<typeof GiftTypewriterDisplay> | null>(null)
const controlTab = ref<'tiers' | 'eggs'>('tiers')
const uploadingTierId = ref<string | null>(null)
const eventDeduper = createEventDeduper(400)
const lastSimUser = ref('薄荷信使')

function dispatchEntry(entry: TypewriterEntry) {
  const nextCloud = trimCloudTypewriterEntries([...(state.value.recentEntries ?? []), entry])
  void updateState({ recentEntries: nextCloud })
  void displayRef.value?.playEntry(entry)
  if (account.value.id) {
    sendAction({ type: 'TYPE_ENTRY', entry })
  }
}

function handleSimulate(mode: 'normal' | 'tsundere' | 'combo' | 'ssr') {
  const now = Date.now()
  if (mode === 'combo') {
    const entry = buildTypewriterEntry(state.value, {
      id: `sim-tw-combo-${now}`,
      user: lastSimUser.value,
      itemName: '魔法星星',
      count: 5,
      price: Math.max(10, state.value.minYuan || 10),
    })
    dispatchEntry(entry)
    return
  }

  lastSimUser.value = mode === 'ssr' ? '星海总督' : '薄荷信使'
  const entry = buildTypewriterEntry(state.value, {
    id: `sim-tw-${mode}-${now}`,
    user: lastSimUser.value,
    itemName: mode === 'ssr' ? '星夜王冠' : mode === 'tsundere' ? '草莓小蛋糕' : '温热拿铁',
    count: mode === 'ssr' ? 1 : 2,
    price: mode === 'ssr' ? Math.max(520, state.value.ssrGuaranteeYuan || 520) : 52,
    forceTsundere: mode === 'tsundere',
    forceSsr: mode === 'ssr',
  })
  dispatchEntry(entry)
}

function handleClearPaper() {
  void updateState({ recentEntries: [] })
  displayRef.value?.clearPaper()
  if (account.value.id) {
    sendAction({ type: 'CLEAR_PAPER' })
  }
  toast.info('已清空当前纸张')
}

function addTier() {
  const list = state.value.tiers ?? []
  if (list.length >= 8) {
    toast.warning('最多配置 8 个评语档位')
    return
  }
  const next: TypewriterCommentTier = {
    id: `tw-t-${Date.now().toString(36)}`,
    label: `档位 ${list.length + 1}`,
    minYuan: 30,
    keyword: '',
    stampText: '特别感谢',
    stampColor: '#dc2626',
    stickerUrl: '',
    comments: ['感谢这份温暖的礼物'],
  }
  void updateState({ tiers: [...list, next] })
}

function patchTier(id: string, patch: Partial<TypewriterCommentTier>) {
  void updateState({
    tiers: (state.value.tiers ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t)),
  })
}

function removeTier(id: string) {
  void updateState({
    tiers: (state.value.tiers ?? []).filter((t) => t.id !== id),
  })
}

async function handleTierStickerUpload(event: Event, tierId: string) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!account.value.id) {
    toast.warning('请登录后再上传自定义贴纸')
    return
  }
  if (!file.type.startsWith('image/')) {
    toast.warning('请选择图片文件')
    return
  }
  uploadingTierId.value = tierId
  try {
    const res = await postApiFilesUpload({ files: [file], store: 'library' })
    const url = res.data?.[0]?.path?.trim()
    if (res.code === 200 && url) {
      patchTier(tierId, { stickerUrl: url })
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

function addTsunderePhrase() {
  const list = state.value.tsunderePhrases ?? []
  if (list.length >= 12) {
    toast.warning('最多配置 12 条傲娇划改词句')
    return
  }
  const next: TypewriterTsunderePhrase = {
    id: `ts-${Date.now().toString(36)}`,
    slip: '才不是在等你来呢',
    correction: '其实一直都很高兴见到你',
  }
  void updateState({ tsunderePhrases: [...list, next] })
}

function patchTsunderePhrase(id: string, patch: Partial<TypewriterTsunderePhrase>) {
  void updateState({
    tsunderePhrases: (state.value.tsunderePhrases ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)),
  })
}

function removeTsunderePhrase(id: string) {
  void updateState({
    tsunderePhrases: (state.value.tsunderePhrases ?? []).filter((p) => p.id !== id),
  })
}

function handleGiftEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableGift) return
  const price = Number(event.price ?? 0)
  if (state.value.ignoreFreeGift && price <= 0) return
  if (price < (state.value.minYuan ?? 0)) return
  const key = event.eventId || `tw-gift:${event.uid}:${event.time}:${event.msg}:${price}`
  if (eventDeduper.hasOrAdd(key)) return
  dispatchEntry(
    buildTypewriterEntry(state.value, {
      id: key,
      user: event.uname || '神秘观众',
      avatar: event.uface || undefined,
      itemName: event.msg || '礼物',
      count: event.num || 1,
      price,
    }),
  )
}

function handleScEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableSc) return
  const price = Number(event.price ?? 0)
  if (price < (state.value.minYuan ?? 0)) return
  const key = event.eventId || `tw-sc:${event.uid}:${event.time}:${price}`
  if (eventDeduper.hasOrAdd(key)) return
  dispatchEntry(
    buildTypewriterEntry(state.value, {
      id: key,
      user: event.uname || '神秘观众',
      avatar: event.uface || undefined,
      itemName: '醒目留言 SC',
      count: 1,
      price,
      message: event.msg || '',
    }),
  )
}

function handleGuardEvent(event: EventModel) {
  if (!autoListen.value || !state.value.enableGuard) return
  const key = event.eventId || `tw-guard:${event.uid}:${event.time}:${event.guard_level}`
  if (eventDeduper.hasOrAdd(key)) return
  const level = event.guard_level || 3
  dispatchEntry(
    buildTypewriterEntry(state.value, {
      id: key,
      user: event.uname || '大航海成员',
      avatar: event.uface || undefined,
      itemName: getGuardLevelLabel(level),
      count: event.num || 1,
      price: Number(event.price ?? 0),
      guardLevel: level,
      message: event.msg || '',
    }),
  )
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
    else if (kind === 'sc') handleSimulate('tsundere')
    else if (kind === 'guard') handleSimulate('ssr')
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  unbindDanmaku()
})

const splitLines = (text: string) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
</script>

<template>
  <ObsWidgetWorkbench
    component-id="gift-typewriter"
    title="礼物打字机"
    version="v1.0"
    obs-path="/obs-store/gift-typewriter"
    recommended-size="560 × 460 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="440"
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
        description="开启期间保持控制台打开，实时敲字播报"
      />

      <div class="space-y-2">
        <div class="flex-between">
          <span class="text-xs font-semibold text-foreground">一键模拟敲字</span>
          <Button variant="ghost" size="xs" class="gap-1 text-muted-foreground" @click="handleClearPaper">
            <Trash2 class="size-3.5" />
            撕纸清空
          </Button>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSimulate('normal')">
            <Sparkles class="size-3.5" />
            普通打字
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSimulate('tsundere')">
            <Flame class="size-3.5 text-rose-500" />
            傲娇划改
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSimulate('combo')">
            <MessageSquarePlus class="size-3.5 text-sky-500" />
            连击 PS 续写
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSimulate('ssr')">
            <Crown class="size-3.5 text-amber-500" />
            SSR 稀有纸
          </Button>
        </div>
      </div>

      <Separator />

      <Tabs v-model="controlTab" class="w-full">
        <TabsList size="xs" class="grid w-full grid-cols-2 mb-2.5">
          <TabsTrigger value="tiers">评语池与印章 ({{ state.tiers.length }})</TabsTrigger>
          <TabsTrigger value="eggs">彩蛋与连击</TabsTrigger>
        </TabsList>

        <TabsContent value="tiers" class="space-y-3">
          <div class="flex flex-wrap gap-2">
            <SettingRow
              type="switch"
              variant="compact"
              title="礼物"
              class="flex-1 min-w-[96px]"
              :model-value="state.enableGift"
              @change="(val: boolean) => updateState({ enableGift: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="SC"
              class="flex-1 min-w-[96px]"
              :model-value="state.enableSc"
              @change="(val: boolean) => updateState({ enableSc: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="大航海"
              class="flex-1 min-w-[108px]"
              :model-value="state.enableGuard"
              @change="(val: boolean) => updateState({ enableGuard: val })"
            />
          </div>

          <div class="flex-between">
            <span class="text-xs font-semibold text-foreground">分档评语池</span>
            <Button variant="outline" size="xs" class="gap-1" @click="addTier">
              <Plus class="size-3.5" />
              新增档位
            </Button>
          </div>

          <div
            v-for="tier in state.tiers"
            :key="tier.id"
            class="rounded-md border border-border bg-card p-2.5 space-y-2"
          >
            <div class="flex items-center gap-2">
              <Input
                :model-value="tier.label"
                class="flex-1 min-w-0"
                placeholder="档位名称"
                @update:model-value="(val) => patchTier(tier.id, { label: String(val) })"
              />
              <NumberField
                :model-value="tier.minYuan"
                :min="0"
                :max="50000"
                :step="10"
                class="w-20 shrink-0"
                :show-buttons="false"
                @update:model-value="(val) => patchTier(tier.id, { minYuan: val ?? 0 })"
              />
              <Button variant="ghost" size="icon-xs" aria-label="删除档位" @click="removeTier(tier.id)">
                <Trash2 class="size-3.5 text-muted-foreground" />
              </Button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <FormField label="匹配礼物关键词" class="min-w-0">
                <Input
                  :model-value="tier.keyword"
                  placeholder="留空按金额匹配"
                  @update:model-value="(val) => patchTier(tier.id, { keyword: String(val) })"
                />
              </FormField>
              <FormField label="评级印章文字" class="min-w-0">
                <Input
                  :model-value="tier.stampText"
                  @update:model-value="(val) => patchTier(tier.id, { stampText: String(val) })"
                />
              </FormField>
            </div>

            <div class="flex items-center gap-2">
              <ColorPicker
                :model-value="tier.stampColor"
                @update:model-value="(val) => patchTier(tier.id, { stampColor: val })"
              />
              <Input
                :model-value="tier.stickerUrl"
                class="flex-1 min-w-0"
                placeholder="贴纸图 URL（可选）"
                @update:model-value="(val) => patchTier(tier.id, { stickerUrl: String(val) })"
              />
              <label class="inline-flex shrink-0">
                <input
                  type="file"
                  accept="image/*"
                  class="hidden"
                  @change="(e) => handleTierStickerUpload(e, tier.id)"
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

            <FormField label="随机评语池（每行一条）" class="min-w-0">
              <Textarea
                :model-value="tier.comments.join('\n')"
                rows="2"
                @update:model-value="(val) => patchTier(tier.id, { comments: splitLines(String(val)) })"
              />
            </FormField>
          </div>
        </TabsContent>

        <TabsContent value="eggs" class="space-y-3">
          <SettingRow
            type="switch"
            variant="compact"
            title="启用傲娇错字划改彩蛋"
            :model-value="state.enableTsundere"
            @change="(val: boolean) => updateState({ enableTsundere: val })"
          />
          <FormField
            v-if="state.enableTsundere"
            label="划改触发概率"
            :extra="`${state.tsundereChance}%`"
            class="min-w-0"
          >
            <Slider
              :model-value="[state.tsundereChance]"
              :min="0"
              :max="100"
              :step="5"
              @update:model-value="(val) => val?.[0] !== undefined && updateState({ tsundereChance: val[0] })"
            />
          </FormField>

          <div v-if="state.enableTsundere" class="space-y-2">
            <div class="flex-between">
              <span class="text-xs font-semibold text-foreground">口误划改词句</span>
              <Button variant="outline" size="xs" class="gap-1" @click="addTsunderePhrase">
                <Plus class="size-3.5" />
                新增
              </Button>
            </div>
            <div
              v-for="p in state.tsunderePhrases"
              :key="p.id"
              class="rounded-md border border-border bg-card p-2 space-y-1.5"
            >
              <div class="flex items-center gap-1.5">
                <Input
                  :model-value="p.slip"
                  class="flex-1 min-w-0"
                  placeholder="被划掉的口误"
                  @update:model-value="(val) => patchTsunderePhrase(p.id, { slip: String(val) })"
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="删除词句"
                  @click="removeTsunderePhrase(p.id)"
                >
                  <Trash2 class="size-3.5 text-muted-foreground" />
                </Button>
              </div>
              <Input
                :model-value="p.correction"
                placeholder="改口后的真话"
                @update:model-value="(val) => patchTsunderePhrase(p.id, { correction: String(val) })"
              />
            </div>
          </div>

          <Separator />

          <SettingRow
            type="switch"
            variant="compact"
            title="同观众连击 PS. 续写"
            :model-value="state.enableComboPs"
            @change="(val: boolean) => updateState({ enableComboPs: val })"
          />
          <div v-if="state.enableComboPs" class="space-y-2">
            <FormField label="连击窗口时长 (秒)" class="min-w-0">
              <NumberField
                :model-value="state.comboWindowSec"
                :min="10"
                :max="300"
                :step="10"
                @update:model-value="(val) => updateState({ comboWindowSec: val ?? 60 })"
              />
            </FormField>
            <FormField label="续写模板" class="min-w-0">
              <Input
                :model-value="state.comboTemplate"
                @update:model-value="(val) => updateStateDebounced({ comboTemplate: String(val) })"
              />
            </FormField>
          </div>

          <Separator />

          <SettingRow
            type="switch"
            variant="compact"
            title="启用 SSR 稀有金箔纸"
            :model-value="state.enableSsr"
            @change="(val: boolean) => updateState({ enableSsr: val })"
          />
          <div v-if="state.enableSsr" class="space-y-2">
            <FormField label="随机概率" :extra="`${state.ssrChance}%`" class="min-w-0">
              <Slider
                :model-value="[state.ssrChance]"
                :min="0"
                :max="100"
                :step="2"
                @update:model-value="(val) => val?.[0] !== undefined && updateState({ ssrChance: val[0] })"
              />
            </FormField>
            <div class="grid grid-cols-2 gap-2">
              <FormField label="必出金额阈值 (¥)" class="min-w-0">
                <NumberField
                  :model-value="state.ssrGuaranteeYuan"
                  :min="1"
                  :max="50000"
                  :step="50"
                  @update:model-value="(val) => updateState({ ssrGuaranteeYuan: val ?? 520 })"
                />
              </FormField>
              <FormField label="SSR 印章文案" class="min-w-0">
                <Input
                  :model-value="state.ssrStampText"
                  @update:model-value="(val) => updateStateDebounced({ ssrStampText: String(val) })"
                />
              </FormField>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </template>

    <template #stage-actions>
      <Button variant="outline" size="xs" class="gap-1" @click="displayRef?.playTestSound()">
        <Volume2 class="size-3.5" />
        音效测试
      </Button>
    </template>

    <template #preview>
      <GiftTypewriterDisplay
        ref="displayRef"
        :channel-id="channelId"
        :user-id="account.id"
        :preview-state="state"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FormField label="打字机机身皮肤" class="min-w-0 md:col-span-2">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-4"
            :model-value="state.skin"
            @update:model-value="(val) => val && updateState({ skin: val as TypewriterSkin })"
          >
            <ToggleGroupItem v-for="opt in TYPEWRITER_SKIN_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="打字速度 (ms/字)" class="min-w-0">
          <NumberField
            :model-value="state.typeSpeedMs"
            :min="18"
            :max="140"
            :step="4"
            @update:model-value="(val) => updateState({ typeSpeedMs: val ?? 52 })"
          />
        </FormField>

        <FormField label="最低触发金额 (¥)" class="min-w-0">
          <NumberField
            :model-value="state.minYuan"
            :min="0"
            :max="10000"
            :step="1"
            @update:model-value="(val) => updateState({ minYuan: val ?? 0 })"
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

        <FormField label="敲击音效音量" :extra="`${state.soundVolume}%`" class="min-w-0">
          <Slider
            :model-value="[state.soundVolume]"
            :min="0"
            :max="100"
            :step="5"
            :disabled="!state.playSound"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ soundVolume: val[0] })"
          />
        </FormField>

        <div class="grid grid-cols-3 gap-2 md:col-span-3">
          <SettingRow
            type="switch"
            variant="compact"
            title="机械敲击音效"
            :model-value="state.playSound"
            @change="(val: boolean) => updateState({ playSound: val })"
          />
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
            title="忽略免费礼物"
            :model-value="state.ignoreFreeGift"
            @change="(val: boolean) => updateState({ ignoreFreeGift: val })"
          />
        </div>
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
