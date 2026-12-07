<script setup lang="ts">
import type { BuilderColumnId } from '../../useBuilderLayout'
import BuilderBlocksPane from './BuilderBlocksPane.vue'
import BuilderPagesPane from './BuilderPagesPane.vue'
import BuilderPreviewPane from '../preview/BuilderPreviewPane.vue'
import BlockPropertyEditor from '../editors/BlockPropertyEditor.vue'

defineProps<{
  paneId: BuilderColumnId
  pagesCollapsed: boolean
  pagesCollapsible: boolean
  focusPreview?: boolean
  canFocusPreview?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-pages-collapse'): void
  (e: 'toggle-focus-preview'): void
}>()
</script>

<template>
  <BuilderPagesPane
    v-if="paneId === 'pages'"
    :collapsed="pagesCollapsed"
    :collapsible="pagesCollapsible"
    @toggle-collapse="emit('toggle-pages-collapse')"
  />
  <BuilderBlocksPane v-else-if="paneId === 'blocks'" />
  <BuilderPreviewPane
    v-else-if="paneId === 'preview'"
    :focus-preview="focusPreview"
    :can-focus-preview="canFocusPreview"
    @toggle-focus-preview="emit('toggle-focus-preview')"
  />
  <div v-else class="pane-scroll h-full overflow-y-auto">
    <BlockPropertyEditor />
  </div>
</template>
