<script setup lang="ts">
import type { ResponseQAInfo } from '@/api/generated/model'
import RichMessageText from '@/shared/components/RichMessageText.vue'
import VoiceAudioPlayer from '@/shared/components/VoiceAudioPlayer.vue'

defineProps<{
  items: ResponseQAInfo[]
  answerLabel: string
}>()
</script>

<template>
  <ol class="m-0 p-0 list-none space-y-2 border-l-2 border-border pl-2.5 text-xs">
    <li
      v-for="(entry, index) in items"
      :key="entry.id"
      class="space-y-1.5"
    >
      <div class="space-y-1 text-muted-foreground">
        <span class="font-medium">{{ index === 0 ? '原提问' : `追问 ${index}` }}：</span>
        <RichMessageText
          v-if="entry.question.message?.trim()"
          :text="entry.question.message"
          compact-links
          message-class="text-muted-foreground"
        />
        <VoiceAudioPlayer
          v-if="entry.questionVoice?.path"
          :src="entry.questionVoice.path"
          :duration-seconds="entry.questionVoiceDurationSeconds"
          :transcript="entry.questionVoiceTranscript"
          :transcript-status="entry.questionVoiceTranscriptStatus"
          compact
          label="提问语音"
        />
      </div>
      <div
        v-if="entry.answer"
        class="space-y-1 text-foreground/80"
      >
        <span class="font-medium">{{ answerLabel }}：</span>
        <RichMessageText
          v-if="entry.answer.message?.trim()"
          :text="entry.answer.message"
          compact-links
          message-class="text-foreground/80"
        />
        <VoiceAudioPlayer
          v-if="entry.answerVoice?.path"
          :src="entry.answerVoice.path"
          :duration-seconds="entry.answerVoiceDurationSeconds"
          :show-transcript="false"
          compact
          label="语音回复"
        />
      </div>
    </li>
  </ol>
</template>
