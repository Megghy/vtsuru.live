<script setup lang="ts">
import { useObsWorkbench } from '../../sync/previewContext'
import {
  Check as Checkmark24Regular,
  Copy as Copy24Regular,
  ExternalLink as Open24Regular,
  RefreshCw,
  Send as Send24Regular,
  Trash2 as Delete24Regular,
} from 'lucide-vue-next'
import { useClipboard } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import ObsChannelSwitcher from '@/apps/obs-store/components/store/ObsChannelSwitcher.vue'
import {
  OBS_SYNC_CHANNEL_HINT,
  parseObsSyncChannel,
  useObsBridge,
  useObsChannelParam,
} from '@/apps/obs-store/sync'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import SubtitleDisplay from './SubtitleDisplay.vue'
import { DEFAULT_SUBTITLE_STATE } from './types'
import type { SubtitleAction, SubtitleAlign, SubtitleState } from './types'

const { copy, isSupported: isCopySupported } = useClipboard()
const account = useAccount()

const props = defineProps<{ channelId?: string }>()
const channelId = useObsChannelParam(() => props.channelId)
const channelDraft = ref(channelId.value)
watch(channelId, (val) => {
  channelDraft.value = val
})
const copied = ref(false)
const testSentence = ref('')
const previewBg = ref<'checker' | 'dark' | 'light'>('dark')

const {
  state,
  updateState,
  updateStateDebounced,
  currentHash,
  isSyncing,
  lastSyncError,
  hasPendingChanges,
  retry,
} = useObsBridge<SubtitleState, SubtitleAction>({
  componentId: 'subtitle',
  channelId,
  defaultState: DEFAULT_SUBTITLE_STATE,
  role: 'controller',
})

const alignOptions: { label: string; value: SubtitleAlign }[] = [
  { label: '左对齐', value: 'left' },
  { label: '居中', value: 'center' },
  { label: '右对齐', value: 'right' },
]

const fontWeightOptions = [
  { label: '常规', value: '400' },
  { label: '中等', value: '500' },
  { label: '加粗', value: '700' },
  { label: '特粗', value: '800' },
]

const obsUrl = computed(() => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return buildObsSourceUrl({
    path: '/obs-store/subtitle',
    host: origin,
    credential: 'public-id',
    userId: account.value.id,
    params: channelId.value !== 'default' ? { channel: channelId.value } : undefined,
  })
})

function onAlignChange(v: unknown) {
  if (v === 'left' || v === 'center' || v === 'right') {
    void updateState({ align: v })
  }
}

function onFontWeightChange(v: unknown) {
  const num = Number(v)
  if (num === 400 || num === 500 || num === 700 || num === 800) {
    void updateState({ fontWeight: num })
  }
}

function onPreviewBgChange(v: unknown) {
  if (v === 'checker' || v === 'dark' || v === 'light') {
    previewBg.value = v
  }
}

function applyChannel() {
  const parsed = parseObsSyncChannel(channelDraft.value)
  if (!parsed) {
    toast.error(OBS_SYNC_CHANNEL_HINT)
    return
  }
  channelId.value = parsed
}

async function copyObsUrl() {
  if (!isCopySupported.value) {
    toast.error('当前浏览器不支持自动复制，请手动复制地址')
    return
  }
  await copy(obsUrl.value)
  copied.value = true
  toast.success('已复制 OBS 源链接')
  setTimeout(() => (copied.value = false), 2000)
}

function sendTestLine() {
  const text = testSentence.value.trim() || '这是一条实时语音转写 OBS 字幕测试文本'
  const nextLines = [...state.value.lines, { text, ts: Date.now() }].slice(-6)
  updateStateDebounced({
    lines: nextLines,
    partialText: '',
    updatedAt: Date.now(),
  }, 120)
  testSentence.value = ''
}

function clearSubtitles() {
  void updateState({
    lines: [],
    partialText: '',
    updatedAt: Date.now(),
  })
}

const workbench = useObsWorkbench()
</script>

<template>
  <div class="space-y-4">
    <Card>
      <CardContent class="p-4 space-y-4">
        <div class="flex-between gap-3 flex-wrap">
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold">OBS 实时字幕条</span>
            <Badge
              variant="outline"
              :class="
                lastSyncError ? 'text-destructive border-destructive/40' : 'text-emerald-600 border-emerald-500/40'
              "
            >
              {{
                isSyncing
                  ? '同步中…'
                  : lastSyncError
                    ? '同步异常'
                    : hasPendingChanges
                      ? '待保存'
                      : currentHash
                        ? '已实时连接'
                        : '就绪'
              }}
            </Badge>
            <Button
              v-if="lastSyncError"
              variant="outline"
              size="xs"
              class="gap-1"
              :disabled="isSyncing"
              @click="retry"
            >
              <RefreshCw class="size-3.5" />
              重试
            </Button>
          </div>
          <div v-if="!workbench" class="flex items-center gap-2">
            <ObsChannelSwitcher
              v-model="channelDraft"
              button-variant="outline"
              button-label="切换频道"
              placeholder="频道名 (default)"
              input-class="w-36"
              @submit="applyChannel"
            />
            <Button
              variant="outline"
              @click="copyObsUrl"
            >
              <component
                :is="copied ? Checkmark24Regular : Copy24Regular"
                class="size-3.5 mr-1"
              />
              {{ copied ? '已复制' : '复制 OBS 源链接' }}
            </Button>
            <Button
              as="a"
              :href="obsUrl"
              target="_blank"
              variant="outline"
            >
              <component
                :is="Open24Regular"
                class="size-3.5 mr-1"
              />
              预览画面
            </Button>
          </div>
        </div>

        <Alert variant="info">
          <AlertDescription class="m-0">
            实时字幕由 VTsuru 桌面端「语音转写」模块推送；请打开桌面端并启用向当前频道（{{ channelId }}）输出字幕，或在下方发送测试文本预览效果。
          </AlertDescription>
        </Alert>

        <div class="space-y-2">
          <div class="flex justify-end">
            <ToggleGroup
              type="single"
              size="xs"
              :model-value="previewBg"
              @update:model-value="onPreviewBgChange"
            >
              <ToggleGroupItem value="checker">网格</ToggleGroupItem>
              <ToggleGroupItem value="dark">深色</ToggleGroupItem>
              <ToggleGroupItem value="light">浅色</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div
            class="rounded-lg border border-border overflow-hidden"
            :class="{
              'bg-zinc-900/90': previewBg === 'dark',
              'bg-slate-100': previewBg === 'light',
              'bg-[linear-gradient(45deg,rgba(128,128,128,0.14)_25%,transparent_25%,transparent_75%,rgba(128,128,128,0.14)_75%),linear-gradient(45deg,rgba(128,128,128,0.14)_25%,transparent_25%,transparent_75%,rgba(128,128,128,0.14)_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]':
                previewBg === 'checker',
            }"
          >
            <SubtitleDisplay
              :channel-id="channelId"
              inline-mode
            />
          </div>
        </div>

        <div class="flex items-center gap-2">
          <Input
            v-model="testSentence"
            placeholder="输入测试字幕文本，直接发送至 OBS 字幕源…"
            class="flex-1"
            @keyup.enter="sendTestLine"
          />
          <Button
            variant="brand"
            @click="sendTestLine"
          >
            <component
              :is="Send24Regular"
              class="size-3.5 mr-1"
            />
            发送测试
          </Button>
          <Button
            variant="outline"
            @click="clearSubtitles"
          >
            <component
              :is="Delete24Regular"
              class="size-3.5 mr-1"
            />
            清屏
          </Button>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardContent class="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        <FormField
          label="对齐方向"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.align"
            @update:model-value="onAlignChange"
          >
            <ToggleGroupItem
              v-for="opt in alignOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="字重"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-4"
            :model-value="String(state.fontWeight || 700)"
            @update:model-value="onFontWeightChange"
          >
            <ToggleGroupItem
              v-for="opt in fontWeightOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="同时显示行数 (1-5)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.maxLines"
            :min="1"
            :max="5"
            @update:model-value="(v) => updateStateDebounced({ maxLines: Math.max(1, Math.min(5, Math.round(Number(v) || 2))) })"
          />
        </FormField>

        <FormField
          label="自动淡出隐藏秒数 (0 为常驻)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.fadeSeconds"
            :min="0"
            :max="120"
            @update:model-value="(v) => updateStateDebounced({ fadeSeconds: Math.max(0, Number(v) || 0) })"
          />
        </FormField>

        <FormField
          label="字体大小 (px)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.fontSize"
            :min="14"
            :max="72"
            @update:model-value="(v) => updateStateDebounced({ fontSize: Math.max(14, Math.min(72, Number(v) || 32)) })"
          />
        </FormField>

        <FormField
          label="字体"
          class="min-w-0"
        >
          <GoogleFontPicker
            :model-value="state.fontFamily || null"
            :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
            :show-preview="false"
            @update:model-value="updateState({ fontFamily: $event || '' })"
          />
        </FormField>

        <FormField
          label="文字颜色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.textColor"
            @update:model-value="(v) => updateStateDebounced({ textColor: String(v || '#ffffff') })"
          />
        </FormField>

        <FormField
          label="描边 / 阴影色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.strokeColor || '#000000'"
            @update:model-value="(v) => updateStateDebounced({ strokeColor: String(v || '#000000') })"
          />
        </FormField>

        <FormField
          label="背景颜色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.bgColor || 'rgba(15, 23, 42, 0.55)'"
            @update:model-value="(v) => updateStateDebounced({ bgColor: String(v || 'rgba(15, 23, 42, 0.55)') })"
          />
        </FormField>

        <SettingRow
          type="switch"
          variant="card"
          title="显示识别中临时句子"
          :description="state.showPartial ? '低延迟输出' : '仅输出定稿句'"
          :model-value="state.showPartial"
          class="min-w-0 md:col-span-2 lg:col-span-3"
          @update:model-value="(v) => updateState({ showPartial: Boolean(v) })"
        />
      </CardContent>
    </Card>
  </div>
</template>
