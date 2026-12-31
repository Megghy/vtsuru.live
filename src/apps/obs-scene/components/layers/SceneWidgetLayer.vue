<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'

import { getObsComponentById } from '@/apps/obs-store/registry'

import type { VtsuruWidgetLayer } from '../../types'
import { parseResolution } from '../../types'

const props = defineProps<{
  layer: VtsuruWidgetLayer
  ownerUserId?: number
  mode: 'edit' | 'preview' | 'live'
}>()

const widgetComponents: Record<string, ReturnType<typeof defineAsyncComponent>> = {
  clock: defineAsyncComponent(() => import('@/apps/obs-store/components/clock/ClockDisplay.vue')),
  counter: defineAsyncComponent(() => import('@/apps/obs-store/components/counter/CounterDisplay.vue')),
  goal: defineAsyncComponent(() => import('@/apps/obs-store/components/goal/GoalDisplay.vue')),
  wheel: defineAsyncComponent(() => import('@/apps/obs-store/components/wheel/WheelDisplay.vue')),
  subtitle: defineAsyncComponent(() => import('@/apps/obs-store/components/subtitle/SubtitleDisplay.vue')),
  keycast: defineAsyncComponent(() => import('@/apps/obs-store/components/keycast/KeycastDisplay.vue')),
  'typing-cat': defineAsyncComponent(() => import('@/apps/obs-store/components/typing-cat/TypingCatDisplay.vue')),
  gamepad: defineAsyncComponent(() => import('@/apps/obs-store/components/gamepads/GamepadDisplay.vue')),
  pngtuber: defineAsyncComponent(() => import('./PngtuberSceneWidget.vue')),
  'alert-box': defineAsyncComponent(() => import('@/apps/obs-store/components/alert-box/AlertBoxDisplay.vue')),
  'live-hud': defineAsyncComponent(() => import('@/apps/obs-store/components/live-hud/LiveHudDisplay.vue')),
  'vstock-ticker': defineAsyncComponent(
    () => import('@/apps/obs-store/components/vstock-ticker/VStockTickerDisplay.vue'),
  ),
  'gift-board': defineAsyncComponent(() => import('@/apps/obs-store/components/gift-board/GiftBoardDisplay.vue')),
  schedule: defineAsyncComponent(() => import('@/apps/obs-store/components/schedule/ScheduleDisplay.vue')),
  'point-showcase': defineAsyncComponent(
    () => import('@/apps/obs-store/components/point-showcase/PointShowcaseDisplay.vue'),
  ),
  'video-collect': defineAsyncComponent(
    () => import('@/apps/obs-store/components/video-collect/VideoCollectDisplay.vue'),
  ),
  'now-playing': defineAsyncComponent(() => import('@/apps/obs-store/components/now-playing/NowPlayingDisplay.vue')),
  checklist: defineAsyncComponent(() => import('@/apps/obs-store/components/checklist/ChecklistDisplay.vue')),
  'song-picker': defineAsyncComponent(() => import('@/apps/obs-store/components/song-picker/SongPickerDisplay.vue')),
  'mystery-box': defineAsyncComponent(() => import('@/apps/obs-store/components/mystery-box/MysteryBoxDisplay.vue')),
  'emote-hype': defineAsyncComponent(() => import('@/apps/obs-store/components/emote-hype/EmoteHypeDisplay.vue')),
  'voice-avatars': defineAsyncComponent(
    () => import('@/apps/obs-store/components/voice-avatars/VoiceAvatarsDisplay.vue'),
  ),
}

const definition = computed(() => getObsComponentById(props.layer.widget.componentId))
const resolvedComponent = computed(() => widgetComponents[props.layer.widget.componentId])
const baseSize = computed(() => parseResolution(definition.value?.defaultResolution))

const scaleStyle = computed(() => {
  if (props.layer.widget.scaleMode !== 'fit') {
    return {
      width: '100%',
      height: '100%',
    }
  }
  const scaleX = props.layer.width / baseSize.value.width
  const scaleY = props.layer.height / baseSize.value.height
  const scale = Math.min(scaleX, scaleY)
  return {
    width: `${baseSize.value.width}px`,
    height: `${baseSize.value.height}px`,
    transform: `translate(-50%, -50%) scale(${scale})`,
    position: 'absolute' as const,
    left: '50%',
    top: '50%',
    transformOrigin: 'center center',
  }
})

const widgetRenderKey = computed(() => {
  return `${props.layer.widget.componentId}:${props.layer.widget.channelId || 'default'}`
})

const componentProps = computed(() => {
  const id = props.layer.widget.componentId
  const noShadow = Boolean(props.layer.disableShadow)
  if (id === 'gamepad') {
    const gp = props.layer.widget.gamepadParams
    const gpType = gp?.type === 'ps' || gp?.type === 'nintendo' ? gp.type : 'xbox'
    return {
      inlineMode: true,
      type: gpType,
      bodyId: gp?.bodyId || undefined,
      renderStyle: gp?.renderStyle ?? 'flat',
      pressedColor: gp?.pressedColor || null,
      stickSensitivity: gp?.stickSensitivity && gp.stickSensitivity > 1 ? gp.stickSensitivity : 20,
      deadzone: gp?.deadzone ?? 0.08,
      showTriggerHud: gp?.showTriggerHud ?? true,
      stickIndicator: gp?.stickIndicator ?? (gp?.showStickArc === false ? 'none' : 'both'),
      triggerPopup: gp?.triggerPopup ?? true,
      cameraTilt: gp?.cameraTilt ?? 10,
      autoDetect: false,
      gamepadIndex: null,
    }
  }
  return {
    channelId: props.layer.widget.channelId || 'default',
    userId: props.ownerUserId,
    inlineMode: true,
    noShadow,
  }
})
</script>

<template>
  <div class="relative w-full h-full overflow-hidden" :class="{ 'obs-widget-no-shadow': layer.disableShadow }">
    <div v-if="resolvedComponent" :style="scaleStyle" class="flex-center">
      <component :is="resolvedComponent" :key="widgetRenderKey" v-bind="componentProps" />
    </div>
    <div
      v-else
      class="w-full h-full flex-center bg-muted/60 text-muted-foreground text-xs border border-dashed border-border"
    >
      未知组件: {{ layer.widget.componentId }}
    </div>
  </div>
</template>

<style scoped>
/* 精准移除各 obs-store 组件的外框投影与 drop-shadow，同时保留 LED 点亮与辉光管灯丝等核心发光元素 */
.obs-widget-no-shadow :deep(*:not(.dot-led):not(.filament-digit):not(.apm-dot)) {
  box-shadow: none !important;
}

.obs-widget-no-shadow :deep(.avatar-image),
.obs-widget-no-shadow :deep(.wheel-pointer) {
  filter: none !important;
}

.obs-widget-no-shadow :deep(.minimal-clock-root),
.obs-widget-no-shadow :deep(.counter-prefix),
.obs-widget-no-shadow :deep(.counter-title),
.obs-widget-no-shadow :deep(.counter-value),
.obs-widget-no-shadow :deep(.goal-container),
.obs-widget-no-shadow :deep(.keycap-chip),
.obs-widget-no-shadow :deep(.keycast-apm-pill) {
  text-shadow: none !important;
}
</style>
