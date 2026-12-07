<script setup lang="ts">
import { computed } from 'vue'
import {
  OBS_APPEARANCE_PRESETS,
  type ObsAppearancePresetId,
  type ObsWidgetAppearance,
} from '@/apps/obs/core/obsWidgetConfig'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/fonts/googleFonts'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  section: 'layout' | 'style'
  variantOptions?: { value: string; label: string }[]
  hideListControls?: boolean
}>()

const appearance = defineModel<ObsWidgetAppearance>({ required: true })

const emit = defineEmits<{
  applyPreset: [presetId: ObsAppearancePresetId]
}>()

const resolvedVariants = computed(
  () =>
    props.variantOptions ?? [
      { value: 'card-list', label: '标准列表' },
      { value: 'compact-bar', label: '紧凑条' },
      { value: 'ticker-row', label: '单行横条' },
    ],
)

const surfaceModes = [
  { value: 'glass', label: '毛玻璃' },
  { value: 'solid', label: '卡片' },
  { value: 'minimal', label: '极简' },
  { value: 'bare', label: '纯文字' },
] as const

const badgeStyles = [
  { value: 'pill', label: '胶囊' },
  { value: 'outline', label: '描边' },
  { value: 'plain-text', label: '纯文字' },
] as const

const alignOptions = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
] as const

const densityOptions = [
  { value: 'compact', label: '紧凑' },
  { value: 'normal', label: '标准' },
  { value: 'relaxed', label: '宽松' },
] as const

const scrollModes = [
  { value: 'ping-pong', label: '往复' },
  { value: 'marquee', label: '循环' },
  { value: 'none', label: '不滚' },
] as const

const shadowOptions = [
  { value: 'none', label: '无' },
  { value: 'soft', label: '柔和' },
  { value: 'strong', label: '强烈' },
] as const

const fontWeights = [
  { value: 400, label: '常规 (400)' },
  { value: 500, label: '中等 (500)' },
  { value: 600, label: '半粗 (600)' },
  { value: 700, label: '粗体 (700)' },
] as const
</script>

<template>
  <!-- Tab 1: 预设与排版布局 -->
  <div
    v-if="props.section === 'layout'"
    class="space-y-4"
  >
    <div class="space-y-2">
      <div class="text-xs font-semibold text-foreground">快速视觉预设</div>
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="preset in OBS_APPEARANCE_PRESETS"
          :key="preset.id"
          type="button"
          class="flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer"
          :class="
            appearance.presetId === preset.id
              ? 'border-primary bg-primary/8 text-foreground font-semibold'
              : 'border-border bg-card hover:bg-muted/50 text-foreground'
          "
          @click="emit('applyPreset', preset.id)"
        >
          <span class="flex items-center -space-x-1 shrink-0">
            <span
              class="size-3 rounded-full border border-border/80"
              :style="{ backgroundColor: preset.swatches[0] === 'transparent' ? '#ffffff22' : preset.swatches[0] }"
            />
            <span
              class="size-3 rounded-full border border-border/80"
              :style="{ backgroundColor: preset.swatches[1] }"
            />
          </span>
          <span class="truncate flex-1">{{ preset.label }}</span>
          <span
            v-if="preset.badgeText"
            class="text-[10px] text-muted-foreground shrink-0"
          >
            {{ preset.badgeText }}
          </span>
        </button>
      </div>
    </div>

    <Separator />

    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">版型与排布</div>

      <FormField
        v-if="!hideListControls || variantOptions"
        label="展示形态"
      >
        <ToggleGroup
          v-model="appearance.layout.variant"
          type="single"
          class="w-full grid"
          :class="resolvedVariants.length === 4 ? 'grid-cols-4' : resolvedVariants.length === 2 ? 'grid-cols-2' : 'grid-cols-3'"
        >
          <ToggleGroupItem
            v-for="v in resolvedVariants"
            :key="v.value"
            :value="v.value"
          >
            {{ v.label }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <div class="grid grid-cols-2 gap-2.5">
        <FormField
          label="文本对齐"
          class="min-w-0"
        >
          <ToggleGroup
            v-model="appearance.layout.align"
            type="single"
            class="w-full grid grid-cols-3"
          >
            <ToggleGroupItem
              v-for="a in alignOptions"
              :key="a.value"
              :value="a.value"
            >
              {{ a.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="排列密度"
          class="min-w-0"
        >
          <ToggleGroup
            v-model="appearance.layout.density"
            type="single"
            class="w-full grid grid-cols-3"
          >
            <ToggleGroupItem
              v-for="d in densityOptions"
              :key="d.value"
              :value="d.value"
            >
              {{ d.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>
      </div>

      <template v-if="!hideListControls">
        <FormField
          label="生长方向"
          description="选择「贴底向上」时，正在进行项固定在最底部，适合屏幕下角摆位"
        >
          <ToggleGroup
            v-model="appearance.layout.direction"
            type="single"
            class="w-full grid grid-cols-2"
          >
            <ToggleGroupItem value="normal">从上到下</ToggleGroupItem>
            <ToggleGroupItem value="reverse">贴底向上</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="滚动模式"
            class="min-w-0"
          >
            <ToggleGroup
              v-model="appearance.layout.scrollMode"
              type="single"
              class="w-full grid grid-cols-3"
            >
              <ToggleGroupItem
                v-for="m in scrollModes"
                :key="m.value"
                :value="m.value"
              >
                {{ m.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <FormField
            label="滚动倍率"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.layout.scrollSpeed"
              :min="0.25"
              :max="3"
              :step="0.25"
            />
          </FormField>
        </div>

        <FormField
          label="最大显示条数"
          description="设为 0 表示展示全部并自动滚动"
        >
          <NumberField
            v-model="appearance.layout.maxItems"
            :min="0"
            :max="50"
            :step="1"
          />
        </FormField>
      </template>

      <SettingRow
        v-model="appearance.layout.hideWhenEmpty"
        type="switch"
        variant="none"
        title="空闲自动淡出隐藏"
        description="队列及当前项均为空时自动透明隐藏"
      />
    </div>
  </div>

  <!-- Tab 2: 背景、边框与字体 -->
  <div
    v-else
    class="space-y-4"
  >
    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">容器表面与背景</div>

      <FormField
        label="表面模式"
        description="「纯文字」彻底去除背景与边框，仅保留文字与描边"
      >
        <ToggleGroup
          v-model="appearance.surface.mode"
          type="single"
          class="w-full grid grid-cols-4"
        >
          <ToggleGroupItem
            v-for="m in surfaceModes"
            :key="m.value"
            :value="m.value"
          >
            {{ m.label }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <div
        v-if="appearance.surface.mode !== 'bare'"
        class="space-y-3"
      >
        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="背景颜色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.surface.backgroundColor" />
          </FormField>

          <FormField
            label="边框颜色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.surface.borderColor" />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="圆角 (px)"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.surface.borderRadius"
              :min="0"
              :max="32"
            />
          </FormField>

          <FormField
            label="边框宽度 (px)"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.surface.borderWidth"
              :min="0"
              :max="6"
            />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            v-if="appearance.surface.mode === 'glass'"
            label="毛玻璃模糊 (px)"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.surface.backdropBlur"
              :min="0"
              :max="40"
            />
          </FormField>

          <FormField
            label="容器阴影"
            class="min-w-0"
          >
            <ToggleGroup
              v-model="appearance.surface.boxShadow"
              type="single"
              class="w-full grid grid-cols-3"
            >
              <ToggleGroupItem
                v-for="s in shadowOptions"
                :key="s.value"
                :value="s.value"
              >
                {{ s.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <FormField
          label="内边距 (px)"
          class="min-w-0"
        >
          <NumberField
            v-model="appearance.surface.padding"
            :min="0"
            :max="32"
          />
        </FormField>

        <FormField
          label="徽章形态"
          class="min-w-0"
        >
          <ToggleGroup
            v-model="appearance.surface.badgeStyle"
            type="single"
            class="w-full grid grid-cols-3"
          >
            <ToggleGroupItem
              v-for="b in badgeStyles"
              :key="b.value"
              :value="b.value"
            >
              {{ b.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>
      </div>
    </div>

    <template v-if="!hideListControls || variantOptions">
      <Separator />

      <div class="space-y-3">
        <div class="text-xs font-semibold text-foreground">条目卡片（单行 / 歌曲卡片）</div>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="单卡背景色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.itemCard.backgroundColor" />
          </FormField>

          <FormField
            label="单卡边框色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.itemCard.borderColor" />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="单卡圆角 (px)"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.itemCard.borderRadius"
              :min="0"
              :max="32"
            />
          </FormField>

          <FormField
            label="单卡边框宽度 (px)"
            class="min-w-0"
          >
            <NumberField
              v-model="appearance.itemCard.borderWidth"
              :min="0"
              :max="6"
            />
          </FormField>
        </div>

        <div
          v-if="!hideListControls"
          class="grid grid-cols-2 gap-2.5"
        >
          <FormField
            label="当前焦点背景色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.itemCard.currentBackgroundColor" />
          </FormField>

          <FormField
            label="当前焦点边框色"
            class="min-w-0"
          >
            <ColorPicker v-model="appearance.itemCard.currentBorderColor" />
          </FormField>
        </div>
      </div>
    </template>

    <Separator />

    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">字体与可读性</div>

      <FormField label="显示字体">
        <GoogleFontPicker
          v-model="appearance.typography.fontFamily"
          :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
          :clearable="false"
        />
      </FormField>

      <div class="grid grid-cols-3 gap-2">
        <FormField
          label="字号 (px)"
          class="min-w-0"
        >
          <NumberField
            v-model="appearance.typography.fontSize"
            :min="11"
            :max="32"
          />
        </FormField>

        <FormField
          label="字重"
          class="min-w-0"
        >
          <Select
            :model-value="String(appearance.typography.fontWeight)"
            @update:model-value="(v) => (appearance.typography.fontWeight = Number(v) as 400 | 500 | 600 | 700)"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="w in fontWeights"
                :key="w.value"
                :value="String(w.value)"
              >
                {{ w.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="行高"
          class="min-w-0"
        >
          <NumberField
            v-model="appearance.typography.lineHeight"
            :min="1.1"
            :max="2.0"
            :step="0.05"
          />
        </FormField>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <FormField
          label="主文字色"
          class="min-w-0"
        >
          <ColorPicker v-model="appearance.typography.textColor" />
        </FormField>

        <FormField
          label="次文字色"
          class="min-w-0"
        >
          <ColorPicker v-model="appearance.typography.mutedColor" />
        </FormField>

        <FormField
          label="强调色"
          class="min-w-0"
        >
          <ColorPicker v-model="appearance.typography.accentColor" />
        </FormField>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <FormField
          label="文字投影"
          class="min-w-0"
        >
          <ToggleGroup
            v-model="appearance.typography.textShadow"
            type="single"
            class="w-full grid grid-cols-3"
          >
            <ToggleGroupItem
              v-for="s in shadowOptions"
              :key="s.value"
              :value="s.value"
            >
              {{ s.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="描边宽度 (px)"
          class="min-w-0"
        >
          <NumberField
            v-model="appearance.typography.textStrokeWidth"
            :min="0"
            :max="4"
            :step="0.5"
          />
        </FormField>

        <FormField
          label="描边颜色"
          class="min-w-0"
        >
          <ColorPicker v-model="appearance.typography.textStrokeColor" />
        </FormField>
      </div>
    </div>
  </div>
</template>
