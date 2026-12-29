<script setup lang="ts">
import { FolderOpen, Play } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import { executePlayAudioConfig } from '@/apps/client/store/autoAction/modules/audioPlayer'
import type { ActionStep } from '@/apps/client/store/autoAction/types'
import { formatClientError, getClientErrorMessage } from '@/apps/client/utils/clientError'
import { isTauri } from '@/shared/config'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { SettingRow } from '@/shared/ui/setting-row'

const props = defineProps<{
  step: ActionStep
}>()

const playing = ref(false)
const volumePercent = computed({
  get: () => Math.round((props.step.config.audioVolume ?? 0.8) * 100),
  set: (v: number | undefined) => {
    const clamped = Math.min(100, Math.max(0, Number(v ?? 80)))
    props.step.config.audioVolume = Number((clamped / 100).toFixed(2))
  },
})

async function pickLocalAudio() {
  if (!isTauri()) {
    toast.info('网页端请直接填写音频 URL，本地文件选择仅在客户端可用')
    return
  }
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const selected = await open({
      multiple: false,
      title: '选择音效文件',
      filters: [{ name: '音频文件', extensions: ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'webm'] }],
    })
    if (typeof selected === 'string' && selected.trim()) {
      props.step.config.audioSource = selected
    }
  } catch (err) {
    toast.error(formatClientError('选择文件失败', err, 'file'))
  }
}

async function testPlayAudio() {
  if (playing.value) return
  playing.value = true
  try {
    await executePlayAudioConfig(props.step.config)
    toast.success('试听完成')
  } catch (err) {
    toast.error(getClientErrorMessage(err, '播放音效失败，请检查音频地址或文件是否存在', 'audio'))
  } finally {
    playing.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <FormField label="音频路径或 URL">
      <div class="flex items-center gap-2">
        <Input
          v-model="step.config.audioSource"
          placeholder="输入音频 https:// URL 或本地文件路径"
          class="flex-1"
        />
        <Button
          v-if="isTauri()"
          variant="outline"
          class="gap-1 shrink-0"
          @click="pickLocalAudio"
        >
          <FolderOpen class="size-3.5" />
          浏览
        </Button>
        <Button
          variant="secondary"
          class="gap-1 shrink-0"
          :disabled="playing || !step.config.audioSource?.trim()"
          @click="testPlayAudio"
        >
          <Play class="size-3.5" />
          试听
        </Button>
      </div>
    </FormField>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <SettingRow
        variant="compact"
        title="音量 (%)"
        hint="0 - 100，默认 80%"
      >
        <NumberField
          v-model="volumePercent"
          :min="0"
          :max="100"
          :step="5"
          class="w-28"
        />
      </SettingRow>

      <SettingRow
        type="switch"
        variant="compact"
        title="等待播放完毕"
        hint="开启后等待音效播放结束再继续下一步"
        v-model="step.config.audioWaitForEnd"
      />
    </div>
  </div>
</template>
