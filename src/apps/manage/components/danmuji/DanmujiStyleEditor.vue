<script setup lang="ts">
import { computed } from 'vue'

import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import type { DanmujiPreset, DanmujiRenderMode, DanmujiStyle } from '@/shared/danmujiStyle'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/fonts/googleFonts'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const style = defineModel<DanmujiStyle>({ required: true })

const renderModeMeta = computed(() => {
  switch (style.value.renderMode) {
    case 'semantic':
      return '原生轻量语义 DOM，内置纯文字描边、毛玻璃、粉丝牌与精细字号排版。'
    case 'laplace':
      return '兼容 LAPLACE Chat (.events-list / .event / @layer custom-css) 样式包。'
    default:
      return '保留 yt-live-chat-* DOM，兼容社区通用 YouTube / blivechat 样式包。'
  }
})

const presetOptions: { label: string; value: DanmujiPreset }[] = [
  { label: '纯文字描边 (无框)', value: 'bare-stroke' },
  { label: '纯文字柔影 (无框)', value: 'bare-soft' },
  { label: '经典列表 (Classic)', value: 'classic' },
  { label: '气泡卡片 (Bubble)', value: 'bubble' },
  { label: '深色毛玻璃 (Glass)', value: 'glass-dark' },
  { label: '浅色冰透 (Light)', value: 'glass-light' },
  { label: '极简无头像 (Minimal)', value: 'minimal' },
]

const isBarePreset = computed(
  () => style.value.preset === 'bare-stroke' || style.value.preset === 'bare-soft',
)
</script>

<template>
  <div class="space-y-4">
    <!-- 渲染引擎选择 -->
    <FormField
      label="渲染引擎与样式规范"
      :description="renderModeMeta"
    >
      <ToggleGroup
        type="single"
        :model-value="style.renderMode"
        class="grid w-full grid-cols-3"
        @update:model-value="
          (v) => {
            if (v) style.renderMode = String(v) as DanmujiRenderMode
          }
        "
      >
        <ToggleGroupItem value="youtube">YouTube 兼容</ToggleGroupItem>
        <ToggleGroupItem value="semantic">现代语义化</ToggleGroupItem>
        <ToggleGroupItem value="laplace">LAPLACE 兼容</ToggleGroupItem>
      </ToggleGroup>
    </FormField>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <FormField label="外观预设">
        <Select v-model="style.preset">
          <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="item in presetOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="字号 (px)">
        <NumberField
          v-model="style.fontSize"
          :min="10"
          :max="72"
        />
      </FormField>

      <FormField
        label="字体"
        class="col-span-full"
      >
        <GoogleFontPicker
          :model-value="style.fontFamily || null"
          :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
          :show-preview="false"
          @update:model-value="style.fontFamily = $event || ''"
        />
      </FormField>

      <FormField label="整体不透明度">
        <NumberField
          v-model="style.opacity"
          :min="0"
          :max="1"
          :step="0.05"
        />
      </FormField>

      <FormField label="消息保留秒数 (0 不自动隐藏)">
        <NumberField
          v-model="style.autoHide"
          :min="0"
          :max="3600"
        />
      </FormField>

      <FormField label="描边厚度 (px)">
        <NumberField
          v-model="style.strokeWidth"
          :min="0"
          :max="4"
          :step="0.5"
        />
      </FormField>

      <FormField label="描边颜色">
        <ColorPicker v-model="style.strokeColor" />
      </FormField>

      <template v-if="style.renderMode !== 'youtube'">
        <FormField label="消息间距 (px)">
          <NumberField
            v-model="style.lineGap"
            :min="0"
            :max="24"
          />
        </FormField>

        <FormField
          v-if="!isBarePreset"
          label="卡片圆角 (px)"
        >
          <NumberField
            v-model="style.cardRadius"
            :min="0"
            :max="32"
          />
        </FormField>

        <FormField label="正文字色 (留空跟随预设)">
          <ColorPicker
            :model-value="style.textColor || '#ffffff'"
            @update:model-value="style.textColor = $event"
          />
        </FormField>

        <FormField label="强调色 (留空跟随预设)">
          <ColorPicker
            :model-value="style.accentColor || '#38bdf8'"
            @update:model-value="style.accentColor = $event"
          />
        </FormField>
      </template>
    </div>

    <Separator />

    <!-- 内容显示与布局开关 -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
      <SettingRow
        variant="none"
        title="显示用户头像"
      >
        <Switch v-model="style.showAvatar" />
      </SettingRow>

      <SettingRow
        variant="none"
        title="显示消息时间"
      >
        <Switch v-model="style.showTimestamp" />
      </SettingRow>

      <template v-if="style.renderMode !== 'youtube'">
        <SettingRow
          variant="none"
          title="显示粉丝勋章"
        >
          <Switch v-model="style.showMedal" />
        </SettingRow>

        <SettingRow
          variant="none"
          title="显示大航海角标"
        >
          <Switch v-model="style.showGuardIcon" />
        </SettingRow>
      </template>

      <SettingRow
        variant="none"
        title="最新消息置底滚动"
      >
        <Switch v-model="style.reverse" />
      </SettingRow>

      <SettingRow
        variant="none"
        title="顶部 SC / 礼物置顶条"
      >
        <Switch v-model="style.pinned" />
      </SettingRow>
    </div>

    <FormField
      v-if="style.pinned"
      label="置顶礼物最低金额 (元)"
    >
      <NumberField
        v-model="style.pinnedMinPrice"
        :min="0"
        :max="100000"
      />
    </FormField>
  </div>
</template>
