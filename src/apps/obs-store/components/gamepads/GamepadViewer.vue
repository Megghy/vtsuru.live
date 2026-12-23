<script setup lang="ts">
import { watchEffect } from 'vue'
import { useObsWorkbench } from '../../sync/previewContext'
import { useClipboard } from '@vueuse/core'
import { Copy, ExternalLink, Gamepad2, Play, RotateCcw, Square } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  controllerBodies,
  GAMEPAD_RENDER_STYLE_OPTIONS,
  GAMEPAD_STICK_INDICATOR_OPTIONS,
  gamepadConfigs,
  resolveGamepadBody,
} from '@/apps/obs-store/data/gamepadConfigs'
import { DEFAULT_AXIS_DEADZONE, useGamepadStore } from '@/apps/obs-store/store/useGamepadStore'
import { usePersistedStorage } from '@/shared/storage/persist'
import type { GamepadRenderStyle, GamepadStickIndicatorMode, GamepadType } from '@/shared/types/gamepad'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const GamepadDisplay = defineAsyncComponent(() => import('./GamepadDisplay.vue'))

const { copy, isSupported: isCopySupported } = useClipboard()
const gamepadStore = useGamepadStore()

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
onMounted(startPolling)
onActivated(startPolling)
onDeactivated(stopPolling)
onBeforeUnmount(stopPolling)

const showGamepadSelector = computed(
  () => gamepadStore.preferredGamepadIndex !== null || gamepadStore.connectedGamepadsList.length > 1,
)

// --- 手柄型号、外观与渲染风格 ---
const selectedType = usePersistedStorage<GamepadType>('Setting.Gamepad.SelectedType', 'xbox')
const renderStyle = usePersistedStorage<GamepadRenderStyle>('Setting.Gamepad.RenderStyle', 'flat')
const showTriggerHud = usePersistedStorage<boolean>('Setting.Gamepad.ShowTriggerHud', true)
const stickIndicator = usePersistedStorage<GamepadStickIndicatorMode>('Setting.Gamepad.StickIndicator', 'both')
const triggerPopup = usePersistedStorage<boolean>('Setting.Gamepad.TriggerPopup', true)
const cameraTilt = usePersistedStorage<number>('Setting.Gamepad.CameraTilt', 10)
const autoDetect = usePersistedStorage<boolean>('Setting.Gamepad.AutoDetect', false)
const persistedDeadzone = usePersistedStorage<number>('Setting.Gamepad.Deadzone', DEFAULT_AXIS_DEADZONE)

watch(
  persistedDeadzone,
  (val) => {
    gamepadStore.deadzone = val
  },
  { immediate: true },
)

const gamepadTypeOptions: { label: string; value: GamepadType }[] = [
  { label: 'Xbox Series / One', value: 'xbox' },
  { label: 'PlayStation (PS5 / PS4)', value: 'ps' },
  { label: 'Nintendo Switch Pro', value: 'nintendo' },
]

const config = computed(() => gamepadConfigs[selectedType.value])
const bodies = computed(() => controllerBodies[selectedType.value] || [])
const bodyOptions = computed(() => bodies.value.map((b) => ({ label: b.name, value: b.id })))

const bodyKey = computed(() => `gamepad-body-${selectedType.value}`)
const selectedBodyId = usePersistedStorage<string>(bodyKey, '')
const resolvedBody = computed(() => resolveGamepadBody(selectedType.value, selectedBodyId.value))
const validBodyId = computed({
  get: () => resolvedBody.value.id,
  set: (v: string) => {
    selectedBodyId.value = v
  },
})

const pressedColorKey = computed(() => `gamepad-pressed-color-${selectedType.value}`)
const customPressedColor = usePersistedStorage<string | null>(pressedColorKey, null)
const enableCustomColor = computed({
  get: () =>
    customPressedColor.value !== null && customPressedColor.value !== 'null' && customPressedColor.value !== '',
  set: (v: boolean) => {
    customPressedColor.value = v ? resolvedBody.value.palette.defaultAccent : null
  },
})

const sensitivityKey = computed(() => `gamepad-stick-sensitivity-${selectedType.value}`)
const stickSensitivity = usePersistedStorage<number>(sensitivityKey, 20)

// --- 多手柄设备选择 ---
const selectedGamepadIndexValue = computed({
  get: () => (gamepadStore.preferredGamepadIndex === null ? 'auto' : String(gamepadStore.preferredGamepadIndex)),
  set: (v: string) => {
    if (v === 'auto') {
      gamepadStore.selectGamepad(null)
      return
    }
    const n = Number(v)
    if (Number.isInteger(n) && n >= 0) {
      gamepadStore.selectGamepad(n)
    }
  },
})

// --- 预览舞台背景 ---
const previewBg = ref<'checker' | 'dark' | 'light' | 'transparent'>('checker')

// --- 生成完整 OBS 浏览器源 URL ---
const displayRelativeUrl = computed(() => {
  const p = new URLSearchParams()
  p.set('type', selectedType.value)
  if (validBodyId.value) p.set('bodyId', validBodyId.value)
  if (renderStyle.value !== 'flat') p.set('style', renderStyle.value)
  if (enableCustomColor.value && customPressedColor.value) {
    p.set('pressedColor', customPressedColor.value)
  }
  if (stickSensitivity.value !== 20) p.set('stickSensitivity', String(stickSensitivity.value))
  if (Math.abs(persistedDeadzone.value - DEFAULT_AXIS_DEADZONE) > 0.001) {
    p.set('deadzone', persistedDeadzone.value.toFixed(2))
  }
  if (!showTriggerHud.value) p.set('triggerHud', '0')
  if (stickIndicator.value !== 'both') p.set('stickIndicator', stickIndicator.value)
  if (!triggerPopup.value) p.set('triggerPopup', '0')
  if (cameraTilt.value !== 10) p.set('cameraTilt', String(cameraTilt.value))
  if (autoDetect.value) p.set('autoDetect', '1')
  if (gamepadStore.preferredGamepadIndex !== null) {
    p.set('gamepadIndex', String(gamepadStore.preferredGamepadIndex))
  }
  return `/obs-store/gamepad?${p.toString()}`
})

const displayAbsoluteUrl = computed(() => {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${displayRelativeUrl.value}`
  }
  return displayRelativeUrl.value
})

function onStyleUpdate(val: unknown) {
  if (val === 'flat' || val === 'matte' || val === 'cel' || val === 'wireframe') {
    renderStyle.value = val
  }
}

function onStickIndicatorUpdate(val: unknown) {
  if (val === 'both' || val === 'tint' || val === 'arc' || val === 'none') {
    stickIndicator.value = val
  }
}

function onPreviewBgUpdate(val: unknown) {
  if (val === 'checker' || val === 'dark' || val === 'light' || val === 'transparent') {
    previewBg.value = val
  }
}

function resetMotionTuning() {
  stickSensitivity.value = 20
  persistedDeadzone.value = DEFAULT_AXIS_DEADZONE
  cameraTilt.value = 10
  triggerPopup.value = true
  stickIndicator.value = 'both'
}

async function copyObsUrl() {
  if (!isCopySupported.value) {
    toast.warning('当前环境不支持直接写入剪贴板，请手动复制')
    return
  }
  try {
    await copy(displayAbsoluteUrl.value)
    toast.success('OBS 源链接已复制')
  } catch {
    toast.error('复制失败，请手动复制')
  }
}

const workbench = useObsWorkbench()
if (workbench) watchEffect(() => { workbench.sourceUrl = displayAbsoluteUrl.value })
</script>

<template>
  <div class="p-4">
    <Card
      v-if="config"
      class="max-w-[860px] mx-auto p-4"
    >
      <CardContent class="p-0 space-y-4">
        <!-- 顶部栏 -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <Gamepad2 class="size-4 text-primary" />
            <h2 class="text-base font-semibold text-foreground">游戏手柄 OBS 投屏</h2>
          </div>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              @click="gamepadStore.isSimulating ? gamepadStore.stopSimulation() : gamepadStore.startSimulation()"
            >
              <Square
                v-if="gamepadStore.isSimulating"
                class="size-3.5"
              />
              <Play
                v-else
                class="size-3.5"
              />
              <span>{{ gamepadStore.isSimulating ? '停止演示' : '演示动画' }}</span>
            </Button>
            <Button v-if="!workbench" @click="copyObsUrl">
              <Copy class="size-3.5" />
              <span>复制 OBS 源链接</span>
            </Button>
            <Button
              variant="outline"
              as-child
            >
              <a
                :href="displayRelativeUrl"
                target="_blank"
              >
                <ExternalLink class="size-3.5" />
                <span>预览画面</span>
              </a>
            </Button>
          </div>
        </div>

        <!-- 设备状态 -->
        <Alert
          v-if="gamepadStore.isSimulating"
          variant="info"
        >
          <div class="flex items-center justify-between gap-2">
            <AlertDescription class="m-0">
              正在演示手柄动作
            </AlertDescription>
            <Badge variant="outline">演示中</Badge>
          </div>
        </Alert>
        <Alert
          v-else-if="gamepadStore.connectedGamepadInfo"
          variant="success"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <AlertDescription class="m-0 truncate">
              已连接: {{ gamepadStore.connectedGamepadInfo.id }}
            </AlertDescription>
            <div class="flex items-center gap-2">
              <Select
                v-if="showGamepadSelector"
                v-model="selectedGamepadIndexValue"
              >
                <SelectTrigger class="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">自动选择</SelectItem>
                  <SelectItem
                    v-for="gp in gamepadStore.connectedGamepadsList"
                    :key="gp.index"
                    :value="String(gp.index)"
                  >
                    #{{ gp.index + 1 }} {{ gp.id.slice(0, 22) }}
                  </SelectItem>
                  <SelectItem
                    v-if="
                      gamepadStore.preferredGamepadIndex !== null &&
                      !gamepadStore.connectedGamepadsList.some((gp) => gp.index === gamepadStore.preferredGamepadIndex)
                    "
                    :value="String(gamepadStore.preferredGamepadIndex)"
                  >
                    #{{ gamepadStore.preferredGamepadIndex + 1 }}（已断开）
                  </SelectItem>
                </SelectContent>
              </Select>
              <Badge variant="outline">已连接</Badge>
            </div>
          </div>
        </Alert>
        <Alert
          v-else
          variant="warning"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <AlertDescription class="m-0">
              {{
                gamepadStore.preferredGamepadIndex !== null
                  ? `已锁定的手柄 #${gamepadStore.preferredGamepadIndex + 1} 当前未连接，请按任意键唤醒或切回自动选择。`
                  : '未检测到手柄。按任意键唤醒已连接设备，或直接在下方预览区域拖动摇杆、点击按键进行交互测试。'
              }}
            </AlertDescription>
            <Select
              v-if="showGamepadSelector"
              v-model="selectedGamepadIndexValue"
            >
              <SelectTrigger class="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">自动选择</SelectItem>
                <SelectItem
                  v-for="gp in gamepadStore.connectedGamepadsList"
                  :key="gp.index"
                  :value="String(gp.index)"
                >
                  #{{ gp.index + 1 }} {{ gp.id.slice(0, 22) }}
                </SelectItem>
                <SelectItem
                  v-if="
                    gamepadStore.preferredGamepadIndex !== null &&
                    !gamepadStore.connectedGamepadsList.some((gp) => gp.index === gamepadStore.preferredGamepadIndex)
                  "
                  :value="String(gamepadStore.preferredGamepadIndex)"
                >
                  #{{ gamepadStore.preferredGamepadIndex + 1 }}（已断开）
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Alert>
        <div class="text-[11px] text-muted-foreground leading-relaxed">
          若 OBS 浏览器源无法读取手柄输入，请右键该源选择「交互」，在弹出窗口内按一次手柄任意键。
        </div>

        <!-- 实时预览舞台 -->
        <div
          class="gp-stage-wrapper"
          :class="`bg-${previewBg}`"
        >
          <GamepadDisplay
            :type="selectedType"
            :body-id="validBodyId"
            :render-style="renderStyle"
            :pressed-color="enableCustomColor ? customPressedColor : null"
            :stick-sensitivity="stickSensitivity"
            :deadzone="persistedDeadzone"
            :show-trigger-hud="showTriggerHud"
            :stick-indicator="stickIndicator"
            :trigger-popup="triggerPopup"
            :camera-tilt="cameraTilt"
            :auto-detect="autoDetect"
            :gamepad-index="gamepadStore.preferredGamepadIndex"
            :inline-mode="true"
            :interactive="true"
          />

          <div class="gp-stage-tools">
            <ToggleGroup
              type="single"
              :model-value="previewBg"
              @update:model-value="onPreviewBgUpdate"
            >
              <ToggleGroupItem value="checker">网格</ToggleGroupItem>
              <ToggleGroupItem value="dark">深色</ToggleGroupItem>
              <ToggleGroupItem value="light">浅色</ToggleGroupItem>
              <ToggleGroupItem value="transparent">透明</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        <Separator />

        <!-- 外观与渲染风格 -->
        <div class="space-y-3">
          <div class="text-xs font-semibold text-foreground">外观与渲染风格</div>

          <FormField label="渲染风格">
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-4"
              :model-value="renderStyle"
              @update:model-value="onStyleUpdate"
            >
              <ToggleGroupItem
                v-for="opt in GAMEPAD_RENDER_STYLE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="手柄型号"
              class="min-w-0"
            >
              <Select v-model="selectedType">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in gamepadTypeOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="外观配色"
              class="min-w-0"
            >
              <Select v-model="validBodyId">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in bodyOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SettingRow
              v-model="enableCustomColor"
              title="自定义激活高亮色"
              type="switch"
              variant="card"
            />
            <FormField
              v-if="enableCustomColor"
              label="高亮颜色"
              class="min-w-0"
            >
              <ColorPicker
                :model-value="customPressedColor || resolvedBody.palette.defaultAccent"
                @update:model-value="customPressedColor = $event"
              />
            </FormField>
            <SettingRow
              v-else
              v-model="autoDetect"
              title="自动识别接入的手柄型号"
              type="switch"
              variant="card"
            />
          </div>
          <SettingRow
            v-if="enableCustomColor"
            v-model="autoDetect"
            title="自动识别接入的手柄型号"
            type="switch"
            variant="card"
          />
        </div>

        <Separator />

        <!-- 摇杆、肩键与压感扳机调校 -->
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-foreground">摇杆、扳机与压力条</span>
            <Button
              variant="ghost"
              size="xs"
              @click="resetMotionTuning"
            >
              <RotateCcw class="size-3.5" />
              <span>恢复默认</span>
            </Button>
          </div>

          <FormField label="摇杆方向指示">
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-4"
              :model-value="stickIndicator"
              @update:model-value="onStickIndicatorUpdate"
            >
              <ToggleGroupItem
                v-for="opt in GAMEPAD_STICK_INDICATOR_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SettingRow
              v-model="showTriggerHud"
              title="压感扳机进度条与百分比"
              type="switch"
              variant="card"
            />
            <SettingRow
              v-model="triggerPopup"
              title="肩键与扳机顶部弹出展示"
              type="switch"
              variant="card"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField
              label="摇杆旋转幅度"
              :extra="String(stickSensitivity)"
              class="min-w-0"
            >
              <div class="flex items-center gap-2">
                <Slider
                  :model-value="[stickSensitivity]"
                  :min="8"
                  :max="40"
                  :step="1"
                  class="flex-1"
                  @update:model-value="
                    (val) => {
                      if (val?.[0] !== undefined) stickSensitivity = val[0]
                    }
                  "
                />
                <NumberField
                  :model-value="stickSensitivity"
                  :min="8"
                  :max="40"
                  :show-buttons="false"
                  class="w-16"
                  @update:model-value="stickSensitivity = $event || 20"
                />
              </div>
            </FormField>

            <FormField
              label="圆形中心死区"
              :extra="persistedDeadzone.toFixed(2)"
              class="min-w-0"
            >
              <div class="flex items-center gap-2">
                <Slider
                  :model-value="[persistedDeadzone]"
                  :min="0"
                  :max="0.3"
                  :step="0.01"
                  class="flex-1"
                  @update:model-value="
                    (val) => {
                      if (val?.[0] !== undefined) persistedDeadzone = Number(val[0].toFixed(2))
                    }
                  "
                />
                <NumberField
                  :model-value="persistedDeadzone"
                  :min="0"
                  :max="0.3"
                  :step="0.01"
                  :show-buttons="false"
                  class="w-16"
                  @update:model-value="persistedDeadzone = Number(($event ?? 0.08).toFixed(2))"
                />
              </div>
            </FormField>

            <FormField
              label="视角俯仰角"
              :extra="`${cameraTilt}°`"
              class="min-w-0"
            >
              <div class="flex items-center gap-2">
                <Slider
                  :model-value="[cameraTilt]"
                  :min="0"
                  :max="30"
                  :step="1"
                  class="flex-1"
                  @update:model-value="
                    (val) => {
                      if (val?.[0] !== undefined) cameraTilt = val[0]
                    }
                  "
                />
                <NumberField
                  :model-value="cameraTilt"
                  :min="0"
                  :max="30"
                  :show-buttons="false"
                  class="w-16"
                  @update:model-value="cameraTilt = $event ?? 10"
                />
              </div>
            </FormField>
          </div>
        </div>

      </CardContent>
    </Card>
  </div>
</template>

<style scoped>
.gp-stage-wrapper {
  position: relative;
  width: 100%;
  height: 340px;
  border-radius: 10px;
  border: 1px dashed var(--border);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gp-stage-tools {
  position: absolute;
  bottom: 10px;
  right: 10px;
  z-index: 2;
  background: color-mix(in srgb, var(--popover) 88%, transparent);
  backdrop-filter: blur(8px);
  padding: 3px;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.bg-checker {
  background-color: #161922;
  background-image:
    linear-gradient(45deg, #212633 25%, transparent 25%),
    linear-gradient(-45deg, #212633 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #212633 75%),
    linear-gradient(-45deg, transparent 75%, #212633 75%);
  background-size: 16px 16px;
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
}

.bg-dark {
  background: #0b0e14;
}

.bg-light {
  background: #e2e8f0;
}

.bg-transparent {
  background: transparent;
}
</style>
