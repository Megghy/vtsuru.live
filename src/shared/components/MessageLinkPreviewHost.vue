<script setup lang="ts">
import BiliVideoPreviewDialog from '@/shared/components/BiliVideoPreviewDialog.vue'
import { useMessageLinkActions } from '@/shared/composables/useMessageLinkActions'

const { previewState } = useMessageLinkActions()
</script>

<template>
  <BiliVideoPreviewDialog
    v-if="previewState.bvid"
    v-model:open="previewState.open"
    :bvid="previewState.bvid"
    :title="previewState.title"
    :page="previewState.page"
    :start-time="previewState.startTime"
    :subtitle="previewState.subtitle"
  />
</template>
