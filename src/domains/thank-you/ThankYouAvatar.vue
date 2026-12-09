<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { loadProxiedBiliImage } from '@/api/thank-you'
import { AVATAR_URL } from '@/shared/config'

import { getInitialChar } from './helpers'

const props = withDefaults(
  defineProps<{
    uFace?: string | null
    uid?: number | null
    name: string
    size?: number
    borderColor?: string
    fallbackBg?: string
    fallbackColor?: string
    radius?: string
  }>(),
  {
    uFace: null,
    uid: null,
    size: 32,
    borderColor: 'rgba(0,0,0,0.08)',
    fallbackBg: '#E7DFD2',
    fallbackColor: '#5B4E40',
    radius: '9999px',
  },
)

const imgFailed = ref(false)
const resolvedSrc = ref('')
const rawSource = computed(() => {
  if (props.uFace && props.uFace.trim()) return props.uFace.trim()
  if (props.uid && props.uid > 0) return `${AVATAR_URL}${props.uid}`
  return ''
})
const initial = computed(() => getInitialChar(props.name))

let loadSeq = 0
watch(
  rawSource,
  async (url) => {
    const seq = ++loadSeq
    imgFailed.value = false
    resolvedSrc.value = ''
    if (!url) return
    try {
      const next = await loadProxiedBiliImage(url)
      if (seq === loadSeq) resolvedSrc.value = next
    } catch {
      if (seq === loadSeq) imgFailed.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <span
    class="ty-avatar"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: radius,
      borderColor,
      backgroundColor: fallbackBg,
      color: fallbackColor,
    }"
  >
    <img
      v-if="resolvedSrc && !imgFailed"
      :src="resolvedSrc"
      :alt="name"
      decoding="sync"
      loading="eager"
      class="ty-avatar__img"
      @error="imgFailed = true"
    />
    <span
      v-else
      class="ty-avatar__fallback"
      :style="{ fontSize: `${Math.max(11, Math.round(size * 0.42))}px` }"
    >
      {{ initial }}
    </span>
  </span>
</template>

<style scoped>
.ty-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  border-width: 1px;
  border-style: solid;
}

.ty-avatar__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.ty-avatar__fallback {
  font-weight: 600;
  line-height: 1;
  user-select: none;
}
</style>
