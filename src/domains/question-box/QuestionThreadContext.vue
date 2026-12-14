<script setup lang="ts">
import type { ResponseQAInfo } from '@/api/generated/model'
import RichMessageText from '@/shared/components/RichMessageText.vue'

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
      class="space-y-1"
    >
      <div class="space-y-0.5 text-muted-foreground">
        <span class="font-medium">{{ index === 0 ? '原提问' : `追问 ${index}` }}：</span>
        <RichMessageText
          :text="entry.question.message"
          compact-links
          message-class="text-muted-foreground"
        />
      </div>
      <div
        v-if="entry.answer"
        class="space-y-0.5 text-foreground/80"
      >
        <span class="font-medium">{{ answerLabel }}：</span>
        <RichMessageText
          :text="entry.answer.message"
          compact-links
          message-class="text-foreground/80"
        />
      </div>
    </li>
  </ol>
</template>
