<script setup lang="ts">
import { useRafFn } from '@vueuse/core'
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'

import { gamepadConfigs, resolveGamepadBody } from '@/apps/obs-store/data/gamepadConfigs'
import { createInitialNormalizedState, useGamepadStore } from '@/apps/obs-store/store/useGamepadStore'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import type { GamepadRenderStyle, GamepadStickIndicatorMode, GamepadType, LogicalButton } from '@/shared/types/gamepad'
import { GamepadRenderStyles, GamepadStickIndicatorModes } from '@/shared/types/gamepad'
import { createGamepad3dEngine, type Gamepad3dEngine } from './gamepad3dEngine'
import GamepadHudOverlay from './GamepadHudOverlay.vue'

interface Props {
  type?: GamepadType
  bodyId?: string
  renderStyle?: GamepadRenderStyle
  pressedColor?: string | null
  stickSensitivity?: number
  deadzone?: number
  showTriggerHud?: boolean
  showStickArc?: boolean
  stickIndicator?: GamepadStickIndicatorMode
  triggerPopup?: boolean
  cameraTilt?: number
  autoDetect?: boolean
  gamepadIndex?: number | null
  inlineMode?: boolean
  interactive?: boolean
  /** 兼容历史 OBS 场景与旧路由调用，新版 3D 引擎不再使用 viewBox */
  viewBox?: string
}

const props = withDefaults(defineProps<Props>(), {
  type: undefined,
  bodyId: undefined,
  renderStyle: undefined,
  pressedColor: undefined,
  stickSensitivity: undefined,
  deadzone: undefined,
  showTriggerHud: undefined,
  showStickArc: undefined,
  stickIndicator: undefined,
  triggerPopup: undefined,
  cameraTilt: undefined,
  autoDetect: undefined,
  gamepadIndex: undefined,
  inlineMode: false,
  interactive: false,
  viewBox: undefined,
})

function parseBoolQuery(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null || v === '') return fallback
  const s = String(v).toLowerCase()
  if (s === '0' || s === 'false' || s === 'no') return false
  if (s === '1' || s === 'true' || s === 'yes') return true
  return fallback
}

function parseStyleQuery(v: unknown): GamepadRenderStyle {
  const s = String(v ?? '')
  return (GamepadRenderStyles as readonly string[]).includes(s) ? (s as GamepadRenderStyle) : 'flat'
}

function parseStickIndicatorQuery(v: unknown): GamepadStickIndicatorMode | '' {
  const s = String(v ?? '')
  return (GamepadStickIndicatorModes as readonly string[]).includes(s) ? (s as GamepadStickIndicatorMode) : ''
}

const SAFE_CSS_COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,4}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|(?:rgb|hsl)a?\(\s*[0-9.%\s,/+-]+\)|[a-zA-Z]{3,24})$/

function sanitizeCssColor(v: unknown): string | null {
  if (v === undefined || v === null) return null
  const s = String(v).trim()
  if (!s || s === 'null') return null
  return SAFE_CSS_COLOR_RE.test(s) ? s : null
}

// 路由查询参数（独立 OBS 浏览器源使用）
const queryType = useRouteQueryParam<GamepadType>('type', 'xbox', {
  transform: (v) => (v === 'ps' || v === 'nintendo' ? v : 'xbox'),
})
const queryBodyId = useRouteQueryParam<string>('bodyId', '')
const queryRenderStyle = useRouteQueryParam<GamepadRenderStyle>('style', 'flat', {
  transform: parseStyleQuery,
})
const queryPressedColor = useRouteQueryParam<string | null>('pressedColor', null, {
  transform: sanitizeCssColor,
})
const querySensitivity = useRouteQueryParam<number>('stickSensitivity', 20, {
  transform: (v) => {
    const n = Number(v)
    return Number.isNaN(n) || n <= 0 ? 20 : Math.min(50, Math.max(5, n))
  },
})
const queryDeadzone = useRouteQueryParam<number>('deadzone', 0.08, {
  transform: (v) => {
    const n = Number(v)
    return Number.isNaN(n) ? 0.08 : Math.min(0.35, Math.max(0, n))
  },
})
const queryShowTriggerHudRaw = useRouteQueryParam<string>('triggerHud', '1')
const queryShowStickArcRaw = useRouteQueryParam<string>('stickArc', '')
const queryStickIndicatorRaw = useRouteQueryParam<string>('stickIndicator', '')
const queryTriggerPopupRaw = useRouteQueryParam<string>('triggerPopup', '1')
const queryCameraTilt = useRouteQueryParam<number>('cameraTilt', 10, {
  transform: (v) => {
    const n = Number(v)
    return Number.isNaN(n) ? 10 : Math.min(35, Math.max(0, n))
  },
})
const queryAutoDetectRaw = useRouteQueryParam<string>('autoDetect', '0')
const queryGamepadIndex = useRouteQueryParam<number | null>('gamepadIndex', null, {
  transform: (v) => {
    if (v === undefined || v === null || v === '' || v === 'auto') return null
    const n = Number(v)
    return Number.isInteger(n) && n >= 0 ? n : null
  },
})

const gamepadStore = useGamepadStore()

const effectiveGamepadIndex = computed(() =>
  props.gamepadIndex !== undefined ? props.gamepadIndex : queryGamepadIndex.value,
)
const effectiveAutoDetect = computed(() => props.autoDetect ?? parseBoolQuery(queryAutoDetectRaw.value, false))
const effectiveType = computed<GamepadType>(() => {
  if (effectiveAutoDetect.value && !gamepadStore.isSimulating) {
    const info = gamepadStore.getGamepadInfoByIndex(effectiveGamepadIndex.value)
    if (info) return info.detectedType
  }
  return props.type ?? queryType.value
})
const effectiveBodyId = computed(() => props.bodyId ?? queryBodyId.value)
const effectiveRenderStyle = computed<GamepadRenderStyle>(() => props.renderStyle ?? queryRenderStyle.value)
const effectivePressedColor = computed(() =>
  sanitizeCssColor(props.pressedColor !== undefined ? props.pressedColor : queryPressedColor.value),
)
const effectiveSensitivity = computed(() => props.stickSensitivity ?? querySensitivity.value)
const effectiveDeadzone = computed(() => props.deadzone ?? queryDeadzone.value)
const effectiveShowTriggerHud = computed(
  () => props.showTriggerHud ?? parseBoolQuery(queryShowTriggerHudRaw.value, true),
)
const effectiveStickIndicator = computed<GamepadStickIndicatorMode>(() => {
  if (props.stickIndicator) return props.stickIndicator
  const qMode = parseStickIndicatorQuery(queryStickIndicatorRaw.value)
  if (qMode) return qMode
  if (props.showStickArc !== undefined) return props.showStickArc ? 'both' : 'none'
  if (queryShowStickArcRaw.value !== '') {
    return parseBoolQuery(queryShowStickArcRaw.value, true) ? 'both' : 'none'
  }
  return 'both'
})
const effectiveShowStickArc = computed(
  () => effectiveStickIndicator.value === 'arc' || effectiveStickIndicator.value === 'both',
)
const effectiveTriggerPopup = computed(() => props.triggerPopup ?? parseBoolQuery(queryTriggerPopupRaw.value, true))
const effectiveCameraTilt = computed(() => props.cameraTilt ?? queryCameraTilt.value)

const config = computed(() => gamepadConfigs[effectiveType.value] ?? gamepadConfigs.xbox)
const selectedBody = computed(() => resolveGamepadBody(effectiveType.value, effectiveBodyId.value))

const canvasHostRef = ref<HTMLElement | null>(null)
const hudRef = ref<InstanceType<typeof GamepadHudOverlay> | null>(null)
const webglFailed = ref(false)
const modelLoadFailed = ref(false)
const isModelReady = ref(false)

let engine: Gamepad3dEngine | null = null
const sampledState = createInitialNormalizedState()

function buildEngineOptions() {
  return {
    type: effectiveType.value,
    modelId: selectedBody.value.modelId,
    palette: selectedBody.value.palette,
    renderStyle: effectiveRenderStyle.value,
    pressedColor: effectivePressedColor.value,
    stickSensitivity: effectiveSensitivity.value,
    triggerPopup: effectiveTriggerPopup.value,
    cameraTilt: effectiveCameraTilt.value,
    stickIndicator: effectiveStickIndicator.value,
    showTriggerHud: effectiveShowTriggerHud.value,
  }
}

watch(
  () => [
    effectiveType.value,
    selectedBody.value.id,
    effectiveRenderStyle.value,
    effectivePressedColor.value,
    effectiveSensitivity.value,
    effectiveTriggerPopup.value,
    effectiveCameraTilt.value,
    effectiveStickIndicator.value,
    effectiveShowTriggerHud.value,
  ],
  () => {
    engine?.setOptions(buildEngineOptions())
  },
)

let pollingAcquired = false
function startPolling() {
  if (pollingAcquired) return
  pollingAcquired = true
  gamepadStore.acquirePolling()
}
function stopPolling() {
  if (!pollingAcquired) return
  pollingAcquired = false
  gamepadStore.releasePolling()
}

onMounted(() => {
  startPolling()
  window.addEventListener('blur', releaseInteractiveInput)
  if (!canvasHostRef.value) return
  engine = createGamepad3dEngine(
    canvasHostRef.value,
    buildEngineOptions(),
    () => {
      modelLoadFailed.value = false
      isModelReady.value = true
    },
    () => {
      modelLoadFailed.value = true
      isModelReady.value = false
    },
  )
  if (!engine) {
    webglFailed.value = true
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('blur', releaseInteractiveInput)
  releaseInteractiveInput()
  stopPolling()
  engine?.dispose()
  engine = null
})

// 驱动 3D 渲染与 2D HUD（每个实例按自身 deadzone / gamepadIndex 独立采样，仅变动时提交渲染）
const { pause: pauseRenderLoop, resume: resumeRenderLoop } = useRafFn(() => {
  if (!engine) return
  const connected = gamepadStore.sampleDisplayState(sampledState, {
    deadzone: effectiveDeadzone.value,
    gamepadIndex: effectiveGamepadIndex.value,
  })
  const hudFrame = engine.update(sampledState, connected)
  if (hudFrame && hudRef.value) {
    hudRef.value.applyFrame(hudFrame)
  }
})

onDeactivated(() => {
  releaseInteractiveInput()
  stopPolling()
  pauseRenderLoop()
})

onActivated(() => {
  startPolling()
  engine?.markDirty()
  resumeRenderLoop()
})

// --- 预览舞台鼠标交互测试（拖拽摇杆 / 拖拉扳机 / 点按按钮） ---

let activePointerId: number | null = null
let activeDragTarget: LogicalButton | 'LEFT_STICK' | 'RIGHT_STICK' | null = null
let dragStartX = 0
let dragStartY = 0

function releaseInteractiveInput() {
  if (!activeDragTarget) return
  if (activeDragTarget === 'LEFT_STICK' || activeDragTarget === 'RIGHT_STICK') {
    gamepadStore.simulateStick(activeDragTarget, 0, 0)
  } else {
    gamepadStore.simulateButton(activeDragTarget, false, 0)
  }
  activeDragTarget = null
  activePointerId = null
  gamepadStore.setInteractiveTesting(false)
}

function onPointerDown(event: PointerEvent) {
  if (!props.interactive || !engine || event.button !== 0) return
  const hit = engine.hitTestInteractive(event.clientX, event.clientY)
  if (!hit) return

  activePointerId = event.pointerId
  activeDragTarget = hit
  dragStartX = event.clientX
  dragStartY = event.clientY
  ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)

  gamepadStore.setInteractiveTesting(true)
  if (hit === 'LEFT_STICK' || hit === 'RIGHT_STICK') {
    gamepadStore.simulateStick(hit, 0, 0)
  } else if (hit === 'LEFT_SHOULDER_2' || hit === 'RIGHT_SHOULDER_2') {
    gamepadStore.simulateButton(hit, true, 0.85)
  } else {
    gamepadStore.simulateButton(hit, true, 1)
  }
}

function onPointerMove(event: PointerEvent) {
  if (!props.interactive || activePointerId !== event.pointerId || !activeDragTarget) return
  const dx = event.clientX - dragStartX
  const dy = event.clientY - dragStartY

  if (activeDragTarget === 'LEFT_STICK' || activeDragTarget === 'RIGHT_STICK') {
    const radius = 48
    gamepadStore.simulateStick(activeDragTarget, dx / radius, dy / radius)
  } else if (activeDragTarget === 'LEFT_SHOULDER_2' || activeDragTarget === 'RIGHT_SHOULDER_2') {
    const val = Math.max(0.05, Math.min(1, 0.5 + dy / 70))
    gamepadStore.simulateButton(activeDragTarget, val > 0.12, val)
  }
}

function onPointerUp(event: PointerEvent) {
  if (activePointerId !== event.pointerId) return
  ;(event.currentTarget as HTMLElement | null)?.releasePointerCapture?.(event.pointerId)
  releaseInteractiveInput()
}
</script>

<template>
  <div :class="inlineMode ? 'gp-container-inline' : 'gp-container-obs'">
    <div
      class="gp-stage-box"
      :class="{ 'gp-stage-interactive': interactive }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <div
        ref="canvasHostRef"
        class="gp-canvas-host"
      />
      <GamepadHudOverlay
        v-if="!webglFailed && !modelLoadFailed"
        ref="hudRef"
        :show-trigger-hud="effectiveShowTriggerHud"
        :show-stick-arc="effectiveShowStickArc"
        :trigger-labels="config.triggerLabels"
        :bumper-labels="config.bumperLabels"
      />
      <div
        v-if="webglFailed || modelLoadFailed"
        class="gp-fallback-tip"
      >
        {{ webglFailed ? '当前浏览器环境不支持 WebGL，无法渲染手柄视图' : '手柄模型加载失败，请刷新重试' }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.gp-container-obs {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  margin: 0;
  padding: 12px;
  box-sizing: border-box;
  overflow: hidden;
  background: transparent;
  display: flex;
  justify-content: center;
  align-items: center;
  container-type: size;
}

.gp-container-inline {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  overflow: hidden;
  box-sizing: border-box;
  container-type: size;
}

.gp-stage-box {
  position: relative;
  width: min(100cqw, 160cqh);
  height: min(100cqh, 62.5cqw);
  display: flex;
  justify-content: center;
  align-items: center;
  user-select: none;
  touch-action: none;
}

.gp-stage-interactive {
  cursor: grab;
}

.gp-stage-interactive:active {
  cursor: grabbing;
}

.gp-canvas-host {
  width: 100%;
  height: 100%;
  position: relative;
}

.gp-fallback-tip {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted-foreground, #94a3b8);
  font-size: 13px;
}
</style>
