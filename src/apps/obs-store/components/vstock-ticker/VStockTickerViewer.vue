<script setup lang="ts">
import { ExternalLink, RefreshCw, Sparkles } from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import {
  OBS_ACCENT_PRESETS,
  OBS_WIDGET_THEME_OPTIONS,
  type ObsWidgetTheme,
} from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import { buildVStockStockUrl, fetchVStockWidget } from '@/shared/api/vstock'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import VStockTickerDisplay from './VStockTickerDisplay.vue'
import {
  DEFAULT_VSTOCK_TICKER_STATE,
  type VStockColorScheme,
  type VStockTickerAction,
  type VStockTickerLayout,
  type VStockTickerState,
} from './types'

const props = defineProps<{ channelId?: string }>()
const account = useAccount()
const channelId = useObsChannelParam(() => props.channelId)

const { state, updateState, updateStateDebounced, currentHash, isSyncing, lastSyncError, hasPendingChanges, retry } =
  useObsBridge<VStockTickerState, VStockTickerAction>({
    componentId: 'vstock-ticker',
    channelId,
    defaultState: DEFAULT_VSTOCK_TICKER_STATE,
    role: 'controller',
  })

const roomIdInput = ref(state.value.roomId ? String(state.value.roomId) : '')
const previewSample = ref(false)
const checkingQuote = ref(false)
const checkHint = ref('')
let verifyController: AbortController | null = null
let verifySeq = 0

watch(
  () => state.value.roomId,
  (val) => {
    const next = val ? String(val) : ''
    if (next !== roomIdInput.value) roomIdInput.value = next
  },
)

watch(roomIdInput, () => {
  checkHint.value = ''
})

watch(
  () => account.value.biliRoomId,
  (boundRoomId) => {
    if (!state.value.roomId && boundRoomId && boundRoomId > 0) {
      roomIdInput.value = String(boundRoomId)
      void updateState({ roomId: boundRoomId })
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  verifyController?.abort()
})

const recommendedSize = computed(() => (state.value.layout === 'ticker' ? '520 × 64 px' : '380 × 140 px'))
const stockPageUrl = computed(() =>
  state.value.roomId ? buildVStockStockUrl(state.value.roomId, 'obs_workbench') : null,
)

function applyRoomIdInput(): number | null {
  const trimmed = roomIdInput.value.trim()
  if (!trimmed) {
    checkHint.value = ''
    void updateState({ roomId: null })
    return null
  }
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    toast.error('请输入有效的 B 站直播间房间号')
    return null
  }
  previewSample.value = false
  void updateState({ roomId: parsed })
  return parsed
}

function useMyRoomId() {
  const bound = account.value.biliRoomId
  if (!bound || bound <= 0) {
    toast.error('当前账号尚未绑定 B 站直播间')
    return
  }
  roomIdInput.value = String(bound)
  previewSample.value = false
  void updateState({ roomId: bound })
}

async function verifyRoomQuote() {
  if (checkingQuote.value) return
  const rid = applyRoomIdInput()
  if (!rid) return

  verifyController?.abort()
  const controller = new AbortController()
  verifyController = controller
  const seq = ++verifySeq
  checkingQuote.value = true
  try {
    const res = await fetchVStockWidget(rid, { signal: controller.signal, force: true })
    if (seq !== verifySeq || controller.signal.aborted || state.value.roomId !== rid) return
    if (res.status === 'ok') {
      checkHint.value = `已连接：${res.data.anchorName}（现价 ${res.data.currentPrice.toFixed(2)} V币）`
      toast.success(`已读取 ${res.data.anchorName} 的实时行情`)
    } else if (res.status === 'not_found') {
      checkHint.value = '该房间号尚未在 VStock 收录'
      toast.warning('该房间号暂未收录于 VStock')
    } else {
      checkHint.value = '暂时无法连接 VStock 行情接口'
      toast.error('获取 VStock 行情失败，请稍后重试')
    }
  } finally {
    if (seq === verifySeq) checkingQuote.value = false
  }
}
</script>

<template>
  <ObsWidgetWorkbench
    component-id="vstock-ticker"
    title="VStock 实时股价牌"
    obs-path="/obs-store/vstock-ticker"
    :recommended-size="recommendedSize"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="200"
    @update:channel-id="(val) => (channelId = val)"
    @retry="retry"
  >
    <template #controls>
      <FormField
        label="B 站直播间房间号"
        :description="checkHint || 'OBS 浏览器源将每 20 秒自动从 VStock 拉取最新股价，无需保持本页常开'"
      >
        <div class="flex items-center gap-2">
          <Input
            v-model="roomIdInput"
            placeholder="例如 22637261"
            @blur="applyRoomIdInput"
            @keyup.enter="verifyRoomQuote"
          />
          <Button
            variant="outline"
            :disabled="checkingQuote"
            @click="verifyRoomQuote"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': checkingQuote }"
            />
            检测
          </Button>
        </div>
      </FormField>

      <div class="flex flex-wrap gap-2">
        <Button
          v-if="account.biliRoomId && account.biliRoomId > 0"
          variant="secondary"
          class="flex-1"
          @click="useMyRoomId"
        >
          填入我的房间号 ({{ account.biliRoomId }})
        </Button>
        <Button
          variant="outline"
          class="gap-1.5"
          @click="previewSample = !previewSample"
        >
          <Sparkles class="size-3.5" />
          {{ previewSample ? '退出示例预览' : '本地示例预览' }}
        </Button>
      </div>

      <a
        v-if="stockPageUrl"
        :href="stockPageUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
      >
        <span>在 VStock 查看该标的详情</span>
        <ExternalLink class="size-3" />
      </a>
    </template>

    <template #preview>
      <VStockTickerDisplay
        :channel-id="channelId"
        :user-id="account.id"
        :preview-state="state"
        :force-sample="previewSample"
        inline-mode
      />
    </template>

    <template #settings>
      <FormField label="挂件布局">
        <ToggleGroup
          type="single"
          :model-value="state.layout"
          class="grid grid-cols-2 w-full"
          @update:model-value="(val) => val && updateState({ layout: val as VStockTickerLayout })"
        >
          <ToggleGroupItem value="card">行情卡片</ToggleGroupItem>
          <ToggleGroupItem value="ticker">单行横条</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <FormField label="外观风格">
        <Select
          :model-value="state.theme"
          @update:model-value="(val) => val && updateState({ theme: val as ObsWidgetTheme })"
        >
          <SelectTrigger>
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

      <FormField label="涨跌配色习惯">
        <ToggleGroup
          type="single"
          :model-value="state.colorScheme"
          class="grid grid-cols-2 w-full"
          @update:model-value="(val) => val && updateState({ colorScheme: val as VStockColorScheme })"
        >
          <ToggleGroupItem value="cn">红涨绿跌</ToggleGroupItem>
          <ToggleGroupItem value="intl">绿涨红跌</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <FormField label="主题强调色">
        <ColorPicker
          :model-value="state.accentColor"
          :presets="OBS_ACCENT_PRESETS"
          @update:model-value="(val) => updateStateDebounced({ accentColor: val })"
        />
      </FormField>

      <FormField label="字体">
        <GoogleFontPicker
          :model-value="state.fontFamily"
          :presets="SYSTEM_CHINESE_FONT_OPTIONS"
          @update:model-value="(val) => updateStateDebounced({ fontFamily: val })"
        />
      </FormField>

      <Separator />

      <SettingRow
        :model-value="state.showSparkline"
        type="switch"
        title="显示分时折线"
        @update:model-value="(val) => updateState({ showSparkline: Boolean(val) })"
      />
      <SettingRow
        :model-value="state.showClub"
        type="switch"
        title="显示股东会首席与应援"
        @update:model-value="(val) => updateState({ showClub: Boolean(val) })"
      />
      <SettingRow
        :model-value="state.showWatermark"
        type="switch"
        title="显示 vstock.icu 角落标识"
        @update:model-value="(val) => updateState({ showWatermark: Boolean(val) })"
      />
    </template>
  </ObsWidgetWorkbench>
</template>
