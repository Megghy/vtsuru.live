<script setup lang="ts">
import type { ObsLyricContentConfig } from '@/apps/obs/core/obsWidgetConfig'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'

const content = defineModel<ObsLyricContentConfig>({ required: true })
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">歌词行数与偏移</div>

      <div class="grid grid-cols-2 gap-2.5">
        <FormField
          label="显示行数 (1~7)"
          class="min-w-0"
        >
          <NumberField
            v-model="content.visibleLines"
            :min="1"
            :max="7"
            :step="1"
          />
        </FormField>

        <FormField
          label="全局时间偏移 (ms)"
          class="min-w-0"
        >
          <NumberField
            v-model="content.offsetMs"
            :min="-10000"
            :max="10000"
            :step="100"
          />
        </FormField>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <FormField
          label="当前行放大"
          class="min-w-0"
        >
          <NumberField
            v-model="content.currentScale"
            :min="1"
            :max="1.6"
            :step="0.05"
          />
        </FormField>

        <FormField
          label="罗马音比例"
          class="min-w-0"
        >
          <NumberField
            v-model="content.romajiScale"
            :min="0.5"
            :max="1"
            :step="0.05"
          />
        </FormField>

        <FormField
          label="翻译比例"
          class="min-w-0"
        >
          <NumberField
            v-model="content.translationScale"
            :min="0.5"
            :max="1"
            :step="0.05"
          />
        </FormField>
      </div>
    </div>

    <Separator />

    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">信息与注音开关</div>

      <SettingRow
        v-model="content.showSongInfo"
        type="switch"
        variant="none"
        title="显示顶部歌名与原唱"
      />

      <SettingRow
        v-if="content.showSongInfo"
        v-model="content.showRequester"
        type="switch"
        variant="none"
        title="显示点歌用户"
      />

      <SettingRow
        v-model="content.showProgress"
        type="switch"
        variant="none"
        title="显示播放进度条与时间码"
      />

      <SettingRow
        v-model="content.showRomaji"
        type="switch"
        variant="none"
        title="显示日语罗马音"
        description="日语歌词在原文上方显示罗马音注音"
      />

      <SettingRow
        v-model="content.showTranslation"
        type="switch"
        variant="none"
        title="显示双语翻译"
        description="在歌词原文下方显示中文翻译"
      />

      <SettingRow
        v-model="content.showInterludeHint"
        type="switch"
        variant="none"
        title="长间奏显示等待提示"
      />

      <SettingRow
        v-model="content.showNextSongPreview"
        type="switch"
        variant="none"
        title="无歌词时显示下一首预告"
      />

      <SettingRow
        v-model="content.showEmptyState"
        type="switch"
        variant="none"
        title="无演唱曲目时显示空闲占位"
      />
    </div>
  </div>
</template>
