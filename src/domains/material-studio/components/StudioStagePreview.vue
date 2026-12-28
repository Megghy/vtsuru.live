<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { computed, nextTick, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    width: number
    height: number
    /** 透明画幅预览棋盘格 */
    transparent?: boolean
    /** 允许纵向滚动查看长图（例如一图流歌单） */
    scrollable?: boolean
    /** 最小边距 */
    padding?: number
    /** 右上角附加信息 */
    label?: string
  }>(),
  {
    transparent: false,
    scrollable: false,
    padding: 20,
    label: '',
  },
)

const viewportRef = ref<HTMLElement | null>(null)
const captureRef = ref<HTMLElement | null>(null)
const boxWidth = ref(800)
const boxHeight = ref(600)
const measuredHeight = ref(props.height)

useResizeObserver(viewportRef, (entries) => {
  const rect = entries[0]?.contentRect
  if (!rect) return
  boxWidth.value = Math.max(120, rect.width)
  boxHeight.value = Math.max(120, rect.height)
})

useResizeObserver(captureRef, () => {
  if (!props.scrollable) return
  const h = captureRef.value?.offsetHeight ?? 0
  if (h > 0) measuredHeight.value = Math.max(props.height, Math.round(h))
})

watch(
  [() => props.scrollable, () => props.height],
  async ([isScrollable, nextHeight]) => {
    if (!isScrollable) {
      measuredHeight.value = nextHeight
      return
    }
    await nextTick()
    const h = captureRef.value?.offsetHeight ?? 0
    measuredHeight.value = h > 0 ? Math.max(nextHeight, Math.round(h)) : nextHeight
  },
)

const effectiveHeight = computed(() =>
  props.scrollable ? Math.max(props.height, measuredHeight.value) : props.height,
)

const scale = computed(() => {
  const availW = Math.max(80, boxWidth.value - props.padding * 2)
  if (props.scrollable) {
    return Math.min(1, availW / Math.max(1, props.width))
  }
  const availH = Math.max(80, boxHeight.value - props.padding * 2 - 24)
  return Math.min(1, availW / Math.max(1, props.width), availH / Math.max(1, props.height))
})

const scaledWidth = computed(() => Math.round(props.width * scale.value))
const scaledHeight = computed(() => Math.round(effectiveHeight.value * scale.value))
const zoomPercent = computed(() => Math.round(scale.value * 100))

defineExpose({
  getCaptureElement: () => captureRef.value,
})
</script>

<template>
  <div
    ref="viewportRef"
    class="relative flex flex-col w-full rounded-xl border border-border bg-muted/30 overflow-hidden"
    :class="scrollable ? 'min-h-[540px] max-h-[820px]' : 'min-h-[460px] h-[calc(100vh-290px)] max-h-[820px]'"
  >
    <div class="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border/60 bg-background/80 backdrop-blur-sm shrink-0">
      <div class="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
        <span>画幅 {{ width }} × {{ effectiveHeight }}</span>
        <span class="opacity-50">/</span>
        <span>缩放 {{ zoomPercent }}%</span>
        <span v-if="transparent" class="text-brand font-medium">透明底预览</span>
      </div>
      <div v-if="label" class="text-[11px] text-muted-foreground truncate">{{ label }}</div>
    </div>

    <div
      class="flex-1 min-h-0 w-full flex justify-center p-5 scrollbar-thin"
      :class="scrollable ? 'overflow-y-auto items-start' : 'overflow-hidden items-center'"
    >
      <div
        class="relative shrink-0 shadow-xl ring-1 ring-black/10 dark:ring-white/10"
        :class="transparent ? 'stage-checker' : ''"
        :style="{
          width: `${scaledWidth}px`,
          height: `${scaledHeight}px`,
        }"
      >
        <div
          ref="captureRef"
          class="origin-top-left"
          :style="
            scrollable
              ? {
                  width: `${width}px`,
                  minHeight: `${height}px`,
                  height: 'auto',
                  transform: `scale(${scale})`,
                  position: 'relative',
                }
              : {
                  width: `${width}px`,
                  height: `${height}px`,
                  transform: `scale(${scale})`,
                  position: 'relative',
                }
          "
        >
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage-checker {
  background-color: #f3f4f6;
  background-image:
    linear-gradient(45deg, rgba(0, 0, 0, 0.08) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.08) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.08) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.08) 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
}

:global(.dark) .stage-checker {
  background-color: #1c1e24;
  background-image:
    linear-gradient(45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%);
}
</style>
