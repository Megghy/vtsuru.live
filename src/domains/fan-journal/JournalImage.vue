<script setup lang="ts">
import { ref, watch, type CSSProperties } from 'vue'

import { resolveExportableImage } from './utils'

const props = withDefaults(
  defineProps<{
    src?: string | null
    alt?: string
    imgClass?: string
    imgStyle?: CSSProperties
    fit?: 'cover' | 'contain'
  }>(),
  {
    src: '',
    alt: '',
    imgClass: '',
    imgStyle: undefined,
    fit: 'cover',
  },
)

const resolvedSrc = ref('')
const failed = ref(false)
let seq = 0

watch(
  () => props.src,
  async (val) => {
    const cur = ++seq
    failed.value = false
    resolvedSrc.value = ''
    if (!val) return
    const next = await resolveExportableImage(val)
    if (cur !== seq) return
    if (next) {
      resolvedSrc.value = next
    } else {
      failed.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <img
    v-if="resolvedSrc && !failed"
    :src="resolvedSrc"
    :alt="alt"
    decoding="sync"
    loading="eager"
    class="block size-full"
    :class="[fit === 'contain' ? 'object-contain' : 'object-cover', imgClass]"
    :style="imgStyle"
    @error="failed = true"
  />
  <slot
    v-else
    name="fallback"
  />
</template>
