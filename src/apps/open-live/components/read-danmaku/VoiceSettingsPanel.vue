<script setup lang="ts">
import { computed } from 'vue'

import { Separator } from '@/shared/ui/separator'
import { Slider } from '@/shared/ui/slider'
import { useSpeechService } from '@/domains/danmaku/useSpeechService'

import AzureForm from './providers/AzureForm.vue'
import CosyVoiceForm from './providers/CosyVoiceForm.vue'
import CustomApiForm from './providers/CustomApiForm.vue'
import LocalForm from './providers/LocalForm.vue'
import MimoForm from './providers/MimoForm.vue'
import OpenAIForm from './providers/OpenAIForm.vue'
import ServerVoiceForm from './providers/ServerVoiceForm.vue'
import ProviderTile from './ProviderTile.vue'
import SectionField from './SectionField.vue'

const speechService = useSpeechService()
const { settings } = speechService

const supportsProsody = computed(
  () =>
    settings.value.provider === 'local' ||
    settings.value.provider === 'azure' ||
    settings.value.provider === 'cosyvoice',
)

const providers = [
  { id: 'vtsuru', title: '本站提供', desc: '自托管免费语音，支持中英混读', badge: '免费' },
  { id: 'cosyvoice', title: 'CosyVoice3', desc: '阿里云百炼, 支持中英混合' },
  { id: 'mimo', title: 'MiMo TTS', desc: '小米 MiMo 语音, 支持风格标签' },
  { id: 'grok-tts', title: 'Grok TTS', desc: '第三方渠道，不保证可用性' },
  { id: 'qwen-tts', title: '千问 TTS', desc: '第三方渠道，支持中英文语音' },
  { id: 'azure', title: 'Azure', desc: '本站托管的 Microsoft Azure 语音' },
  { id: 'local', title: '本地语音', desc: '使用浏览器内置 TTS' },
  { id: 'openai', title: 'OpenAI 兼容', desc: '直连 OpenAI Audio API', badge: '前端直连' },
  { id: 'api', title: '自定义 API', desc: '指向自建 / 第三方 TTS 服务' },
]
</script>

<template>
  <div class="flex flex-col gap-3">
    <SectionField
      label="音量"
      :value="`${(settings.speechInfo.volume * 100).toFixed(0)}%`"
    >
      <Slider
        :model-value="[settings.speechInfo.volume]"
        :min="0"
        :max="1"
        :step="0.01"
        @update:model-value="settings.speechInfo.volume = $event?.[0] ?? 1"
      />
    </SectionField>

    <template v-if="supportsProsody">
      <SectionField
        label="音调"
        :value="settings.speechInfo.pitch.toFixed(2)"
      >
        <Slider
          :model-value="[settings.speechInfo.pitch]"
          :min="0.5"
          :max="2"
          :step="0.01"
          @update:model-value="settings.speechInfo.pitch = $event?.[0] ?? 1"
        />
      </SectionField>

      <SectionField
        label="语速"
        :value="settings.speechInfo.rate.toFixed(2)"
      >
        <Slider
          :model-value="[settings.speechInfo.rate]"
          :min="0.5"
          :max="2"
          :step="0.01"
          @update:model-value="settings.speechInfo.rate = $event?.[0] ?? 1"
        />
      </SectionField>
    </template>

    <Separator class="my-1" />

    <SectionField label="语音引擎">
      <div class="flex flex-wrap gap-1.5">
        <ProviderTile
          v-for="p in providers"
          :key="p.id"
          :title="p.title"
          :description="p.desc"
          :badge="p.badge"
          :active="settings.provider === p.id"
          style="flex: 1 1 calc(50% - 3px); min-width: 140px"
          @click="settings.provider = p.id"
        />
      </div>
    </SectionField>

    <Transition
      name="fade"
      mode="out-in"
    >
      <LocalForm v-if="settings.provider === 'local'" />
      <AzureForm v-else-if="settings.provider === 'azure'" />
      <CosyVoiceForm v-else-if="settings.provider === 'cosyvoice'" />
      <CustomApiForm v-else-if="settings.provider === 'api'" />
      <MimoForm v-else-if="settings.provider === 'mimo'" />
      <ServerVoiceForm
        v-else-if="settings.provider === 'vtsuru' || settings.provider === 'grok-tts' || settings.provider === 'qwen-tts'"
        :key="settings.provider"
        :provider-id="settings.provider"
      />
      <OpenAIForm v-else-if="settings.provider === 'openai'" />
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
