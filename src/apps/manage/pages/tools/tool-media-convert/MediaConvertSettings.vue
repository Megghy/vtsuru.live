<script setup lang="ts">
import { computed, ref } from 'vue'

import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { canStreamCopy, formatMap, formats, presets, type Rotate } from '../mediaConvert'
import type { ConvertSettings } from '../mediaConvert'

const { settings, applyPreset } = defineProps<{
  settings: ConvertSettings
  applyPreset: (key: string) => void
}>()
const activePreset = defineModel<string | null>('activePreset', { required: true })
const showAdvanced = ref(false)
const selectedFormat = computed(() => formatMap.get(settings.format)!)
const formatOptions = formats.map((f) => ({ label: f.label, value: f.value }))
const videoMaxWidthOptions = [
  { label: '保持原尺寸', value: null },
  { label: '最大 2160px', value: 2160 },
  { label: '最大 1440px', value: 1440 },
  { label: '最大 1080px', value: 1080 },
  { label: '最大 720px', value: 720 },
  { label: '最大 480px', value: 480 },
]
const videoFpsOptions = [
  { label: '保持原帧率', value: null },
  { label: '60 FPS', value: 60 },
  { label: '30 FPS', value: 30 },
  { label: '24 FPS', value: 24 },
]
const audioBitrateOptions = [64, 96, 128, 160, 192, 256, 320].map((v) => ({ label: `${v} kbps`, value: v }))
const sampleRateOptions = [
  { label: '保持原采样率', value: null },
  { label: '48 kHz', value: 48000 },
  { label: '44.1 kHz', value: 44100 },
  { label: '32 kHz', value: 32000 },
  { label: '22.05 kHz', value: 22050 },
]
const channelOptions = [
  { label: '保持原声道', value: 'keep' },
  { label: '单声道', value: 'mono' },
  { label: '双声道', value: 'stereo' },
]
const gifFpsOptions = [10, 12, 15, 20, 24].map((v) => ({ label: `${v} FPS`, value: v }))
const gifWidthOptions = [240, 320, 480, 640].map((v) => ({ label: `${v}px`, value: v }))
const videoCodecOptions = [
  { label: 'H.264（兼容性最好）', value: 'h264' },
  { label: 'H.265（同画质体积更小，编码慢）', value: 'h265' },
]
const videoPresetOptions = ['ultrafast', 'veryfast', 'faster', 'medium', 'slow'].map((v) => ({ label: v, value: v }))
const rotateOptions = [
  { label: '不旋转', value: 0 },
  { label: '顺时针 90°', value: 90 },
  { label: '180°', value: 180 },
  { label: '逆时针 90°', value: 270 },
]
const speedOptions = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((v) => ({ label: `${v}x`, value: v }))
const highpassOptions = [
  { label: '关闭', value: null },
  { label: '80 Hz（去低频隆隆声）', value: 80 },
  { label: '120 Hz', value: 120 },
  { label: '200 Hz（去人声以下）', value: 200 },
]
const lowpassOptions = [
  { label: '关闭', value: null },
  { label: '15 kHz', value: 15000 },
  { label: '10 kHz（去高频嘶声）', value: 10000 },
  { label: '8 kHz（电话音质）', value: 8000 },
]

const isStreamCopyActive = computed(() => canStreamCopy(settings))
</script>

<template>
  <div class="preset-bar">
    <span class="preset-label text-xs text-muted-foreground"> 快捷预设 </span>
    <div class="flex flex-wrap gap-2">
      <Button
        v-for="preset in presets"
        :key="preset.key"
        :variant="activePreset === preset.key ? 'default' : 'outline'"
        :aria-label="preset.desc"
        @click="applyPreset(preset.key)"
      >
        {{ preset.label }}
      </Button>
    </div>
  </div>

  <Button
    variant="ghost"
    size="xs"
    class="advanced-toggle h-auto p-0 text-foreground/80 justify-start"
    @click="showAdvanced = !showAdvanced"
  >
    {{ showAdvanced ? '▾' : '▸' }} 高级设置（编码 / 画面 / 速度 / 音频）
  </Button>

  <div
    v-if="showAdvanced"
    class="advanced-panel"
  >
    <FormField label="输出格式">
      <Select
        :model-value="settings.format"
        @update:model-value="
          (v) => {
            settings.format = v as any
            activePreset = null
          }
        "
      >
        <SelectTrigger class="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="opt in formatOptions"
            :key="opt.value"
            :value="opt.value"
          >
            {{ opt.label }}
          </SelectItem>
        </SelectContent>
      </Select>
    </FormField>

    <Tabs default-value="audio">
      <TabsList class="w-full grid grid-cols-5">
        <TabsTrigger
          v-if="selectedFormat.kind === 'video'"
          value="video"
        >
          编码
        </TabsTrigger>
        <TabsTrigger
          v-if="selectedFormat.kind === 'gif'"
          value="gif"
        >
          GIF
        </TabsTrigger>
        <TabsTrigger
          v-if="selectedFormat.kind !== 'audio'"
          value="picture"
        >
          画面
        </TabsTrigger>
        <TabsTrigger
          v-if="selectedFormat.kind !== 'audio'"
          value="speed"
        >
          速度
        </TabsTrigger>
        <TabsTrigger value="audio"> 音频 </TabsTrigger>
      </TabsList>

      <!-- 视频编码 -->
      <TabsContent
        v-if="selectedFormat.kind === 'video'"
        value="video"
        class="space-y-3 pt-2"
      >
        <SettingRow
          title="无损直出（流拷贝）"
          description="不重新编码，秒速截取或重封装；若启用了缩放/帧率/滤镜则自动转为编码模式"
          variant="compact"
        >
          <Switch
            :checked="settings.streamCopy"
            @update:checked="(v) => (settings.streamCopy = v)"
          />
        </SettingRow>
        <div
          v-if="!isStreamCopyActive"
          class="space-y-3"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <FormField
              v-if="settings.format === 'mp4'"
              label="编码器"
              class="min-w-0"
            >
              <Select v-model="settings.videoCodec">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in videoCodecOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              label="最大宽度"
              class="min-w-0"
            >
              <Select
                :model-value="settings.videoMaxWidth === null ? 'null' : String(settings.videoMaxWidth)"
                @update:model-value="(v) => (settings.videoMaxWidth = v === 'null' ? null : Number(v))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in videoMaxWidthOptions"
                    :key="String(opt.value)"
                    :value="String(opt.value)"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              label="帧率"
              class="min-w-0"
            >
              <Select
                :model-value="settings.videoFps === null ? 'null' : String(settings.videoFps)"
                @update:model-value="(v) => (settings.videoFps = v === 'null' ? null : Number(v))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in videoFpsOptions"
                    :key="String(opt.value)"
                    :value="String(opt.value)"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              v-if="settings.format === 'mp4'"
              label="编码速度（越慢压缩越好）"
              class="min-w-0"
            >
              <Select v-model="settings.videoPreset">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in videoPresetOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div class="flex justify-center mt-2">
            <ToggleGroup
              type="single"
              :model-value="settings.rateMode"
              @update:model-value="
                (val) => {
                  if (val) settings.rateMode = val as any
                }
              "
            >
              <ToggleGroupItem value="crf"> 画质优先 (CRF) </ToggleGroupItem>
              <ToggleGroupItem value="targetSize"> 目标体积 </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <FormField
            v-if="settings.rateMode === 'crf'"
            label="视频质量 CRF"
            :extra="settings.videoCrf"
            description="越小画质越高、体积越大"
          >
            <Slider
              :model-value="[settings.videoCrf]"
              :min="18"
              :max="36"
              :step="1"
              @update:model-value="
                (val) => {
                  if (val?.[0] !== undefined) settings.videoCrf = val[0]
                }
              "
            />
          </FormField>
          <FormField
            v-else
            label="目标体积（每个文件，MB）"
            description="按文件时长自动计算码率，适配 B 站群文件 / 动态大小限制"
            class="max-w-[280px]"
          >
            <NumberField
              v-model="settings.targetSizeMb"
              :min="1"
              :max="2000"
              :step="1"
            />
          </FormField>
        </div>
      </TabsContent>

      <!-- GIF -->
      <TabsContent
        v-if="selectedFormat.kind === 'gif'"
        value="gif"
        class="space-y-3 pt-2"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <FormField
            label="GIF 宽度"
            class="min-w-0"
          >
            <Select
              :model-value="String(settings.gifWidth)"
              @update:model-value="(v) => (settings.gifWidth = Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in gifWidthOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="GIF 帧率"
            class="min-w-0"
          >
            <Select
              :model-value="String(settings.gifFps)"
              @update:model-value="(v) => (settings.gifFps = Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in gifFpsOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            title="循环播放"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.gifLoop"
              @update:checked="(v) => (settings.gifLoop = v)"
            />
          </SettingRow>
        </div>
      </TabsContent>

      <!-- 画面处理 -->
      <TabsContent
        v-if="selectedFormat.kind !== 'audio'"
        value="picture"
        class="space-y-3 pt-2"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <FormField
            label="旋转"
            class="min-w-0"
          >
            <Select
              :model-value="String(settings.rotate)"
              @update:model-value="(v) => (settings.rotate = Number(v) as Rotate)"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in rotateOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            title="水平翻转"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.flipH"
              @update:checked="(v) => (settings.flipH = v)"
            />
          </SettingRow>
          <SettingRow
            title="垂直翻转"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.flipV"
              @update:checked="(v) => (settings.flipV = v)"
            />
          </SettingRow>
          <SettingRow
            title="锐化"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.sharpen"
              @update:checked="(v) => (settings.sharpen = v)"
            />
          </SettingRow>
          <SettingRow
            title="去隔行（老录像）"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.deinterlace"
              @update:checked="(v) => (settings.deinterlace = v)"
            />
          </SettingRow>
        </div>
        <FormField
          label="亮度"
          :extra="settings.brightness.toFixed(2)"
        >
          <Slider
            :model-value="[settings.brightness]"
            :min="-0.5"
            :max="0.5"
            :step="0.05"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.brightness = Number(val[0].toFixed(2))
              }
            "
          />
        </FormField>
        <FormField
          label="对比度"
          :extra="settings.contrast.toFixed(2)"
        >
          <Slider
            :model-value="[settings.contrast]"
            :min="0.5"
            :max="2"
            :step="0.05"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.contrast = Number(val[0].toFixed(2))
              }
            "
          />
        </FormField>
        <FormField
          label="饱和度"
          :extra="settings.saturation.toFixed(2)"
        >
          <Slider
            :model-value="[settings.saturation]"
            :min="0"
            :max="3"
            :step="0.1"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.saturation = Number(val[0].toFixed(1))
              }
            "
          />
        </FormField>
      </TabsContent>

      <!-- 速度 -->
      <TabsContent
        v-if="selectedFormat.kind !== 'audio'"
        value="speed"
        class="space-y-3 pt-2"
      >
        <FormField label="播放速度（音画同步）">
          <Select
            :model-value="String(settings.speed)"
            @update:model-value="(v) => (settings.speed = Number(v))"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in speedOptions"
                :key="opt.value"
                :value="String(opt.value)"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="画面淡入"
          :extra="`${settings.videoFadeIn} 秒`"
        >
          <Slider
            :model-value="[settings.videoFadeIn]"
            :min="0"
            :max="5"
            :step="0.5"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.videoFadeIn = val[0]
              }
            "
          />
        </FormField>
        <FormField
          label="画面淡出"
          :extra="`${settings.videoFadeOut} 秒`"
        >
          <Slider
            :model-value="[settings.videoFadeOut]"
            :min="0"
            :max="5"
            :step="0.5"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.videoFadeOut = val[0]
              }
            "
          />
        </FormField>
      </TabsContent>

      <!-- 音频 -->
      <TabsContent
        value="audio"
        class="space-y-3 pt-2"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <FormField
            label="音频码率"
            class="min-w-0"
          >
            <Select
              :model-value="String(settings.audioBitrate)"
              :disabled="settings.format === 'wav'"
              @update:model-value="(v) => (settings.audioBitrate = Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in audioBitrateOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="采样率"
            class="min-w-0"
          >
            <Select
              :model-value="settings.sampleRate === null ? 'null' : String(settings.sampleRate)"
              @update:model-value="(v) => (settings.sampleRate = v === 'null' ? null : Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in sampleRateOptions"
                  :key="String(opt.value)"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="声道"
            class="min-w-0"
          >
            <Select v-model="settings.channelMode">
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in channelOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="高通滤波"
            class="min-w-0"
          >
            <Select
              :model-value="settings.highpass === null ? 'null' : String(settings.highpass)"
              @update:model-value="(v) => (settings.highpass = v === 'null' ? null : Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in highpassOptions"
                  :key="String(opt.value)"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="低通滤波"
            class="min-w-0"
          >
            <Select
              :model-value="settings.lowpass === null ? 'null' : String(settings.lowpass)"
              @update:model-value="(v) => (settings.lowpass = v === 'null' ? null : Number(v))"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in lowpassOptions"
                  :key="String(opt.value)"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            v-if="selectedFormat.kind === 'audio'"
            title="保留元数据/封面"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.keepMetadata"
              @update:checked="(v) => (settings.keepMetadata = v)"
            />
          </SettingRow>
          <SettingRow
            title="响度标准化"
            variant="compact"
            class="self-end"
          >
            <Switch
              :checked="settings.loudnorm"
              @update:checked="(v) => (settings.loudnorm = v)"
            />
          </SettingRow>
        </div>
        <FormField
          v-if="!settings.loudnorm"
          label="音量"
          :extra="`${settings.volume}%`"
        >
          <Slider
            :model-value="[settings.volume]"
            :min="0"
            :max="300"
            :step="10"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.volume = val[0]
              }
            "
          />
        </FormField>
        <FormField
          label="音频淡入"
          :extra="`${settings.audioFadeIn} 秒`"
        >
          <Slider
            :model-value="[settings.audioFadeIn]"
            :min="0"
            :max="5"
            :step="0.5"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.audioFadeIn = val[0]
              }
            "
          />
        </FormField>
        <FormField
          label="音频淡出"
          :extra="`${settings.audioFadeOut} 秒`"
        >
          <Slider
            :model-value="[settings.audioFadeOut]"
            :min="0"
            :max="5"
            :step="0.5"
            @update:model-value="
              (val) => {
                if (val?.[0] !== undefined) settings.audioFadeOut = val[0]
              }
            "
          />
        </FormField>
      </TabsContent>
    </Tabs>
  </div>
</template>

<style scoped>
.preset-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.preset-label {
  font-size: 13px;
}

.advanced-toggle {
  cursor: pointer;
  user-select: none;
  font-size: 13px;
}

.advanced-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 2px 2px;
}
</style>
