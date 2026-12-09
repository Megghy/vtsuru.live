<script setup lang="ts">
import { computed, ref } from 'vue'

import CyanotypeChartTemplate from './templates/CyanotypeChartTemplate.vue'
import LetterpressFloralTemplate from './templates/LetterpressFloralTemplate.vue'
import PlaybillOperaTemplate from './templates/PlaybillOperaTemplate.vue'
import RisographZineTemplate from './templates/RisographZineTemplate.vue'
import WashiReceiptTemplate from './templates/WashiReceiptTemplate.vue'
import type { ThankYouRenderModel, ThankYouTemplateId } from './types'

const props = defineProps<{
  model: ThankYouRenderModel
}>()

const captureRootRef = ref<HTMLElement | null>(null)

const templateMap: Record<ThankYouTemplateId, unknown> = {
  'washi-receipt': WashiReceiptTemplate,
  'cyanotype-chart': CyanotypeChartTemplate,
  'playbill-opera': PlaybillOperaTemplate,
  'risograph-zine': RisographZineTemplate,
  'letterpress-floral': LetterpressFloralTemplate,
}

const activeTemplate = computed(() => templateMap[props.model.settings.templateId] ?? WashiReceiptTemplate)

defineExpose({
  getCaptureElement: () => captureRootRef.value,
})
</script>

<template>
  <div
    ref="captureRootRef"
    class="ty-capture-root"
  >
    <component
      :is="activeTemplate"
      :model="model"
    />
  </div>
</template>

<style scoped>
.ty-capture-root {
  display: inline-block;
  width: 540px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
</style>
