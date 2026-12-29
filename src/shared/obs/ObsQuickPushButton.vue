<script setup lang="ts">
import { CheckCircle2, Plug, RefreshCw, Send, Unplug } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useObsLocalBridge } from '@/shared/obs/useObsLocalBridge'
import { getUserErrorMessage } from '@/shared/utils/userError'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'

const props = withDefaults(
  defineProps<{
    url: string
    defaultSourceName: string
    width?: number
    height?: number
    fitCanvas?: boolean
    disabled?: boolean
    label?: string
    variant?: 'default' | 'secondary' | 'outline' | 'ghost'
  }>(),
  {
    width: 800,
    height: 600,
    fitCanvas: false,
    disabled: false,
    label: '添加到 OBS',
    variant: 'outline',
  },
)

const open = ref(false)
const bridge = useObsLocalBridge()
const targetSceneName = ref('')
const sourceName = ref(props.defaultSourceName)
const sourceWidth = ref(Math.max(16, Math.round(props.width)))
const sourceHeight = ref(Math.max(16, Math.round(props.height)))
const fitCanvasMode = ref(props.fitCanvas)
const pushing = ref(false)

const isConnected = computed(() => bridge.connected.value)

watch(
  () => [props.defaultSourceName, props.width, props.height, props.fitCanvas] as const,
  ([name, w, h, fit]) => {
    sourceName.value = name
    sourceWidth.value = Math.max(16, Math.round(w))
    sourceHeight.value = Math.max(16, Math.round(h))
    fitCanvasMode.value = fit
  },
)

watch(open, async (isOpen) => {
  if (!isOpen) return
  if (!sourceName.value.trim()) sourceName.value = props.defaultSourceName
  if (!bridge.connected.value && !bridge.connecting.value) {
    await bridge.connectAuto()
  }
  if (!targetSceneName.value && bridge.currentScene.value) {
    targetSceneName.value = bridge.currentScene.value
  }
})

watch(
  () => bridge.currentScene.value,
  (scene) => {
    if (scene && !targetSceneName.value) {
      targetSceneName.value = scene
    }
  },
)

async function handleConnectClient() {
  const ok = await bridge.connectViaClientRpc()
  if (ok && bridge.connected.value) {
    toast.success('已通过桌面客户端连接本地 OBS')
  } else if (ok) {
    toast.warning('已连上桌面客户端，请在客户端内连接 OBS WebSocket')
  } else {
    toast.error('未检测到运行中的 VTsuru 桌面客户端，可在下方直接填写 OBS WebSocket 地址')
  }
}

async function handleConnectDirect() {
  const ok = await bridge.connectDirect()
  if (ok) toast.success('已直连本地 OBS WebSocket')
  else toast.error(getUserErrorMessage(bridge.error.value, '直连 OBS 失败'))
}

async function handlePush() {
  if (!props.url) {
    toast.warning('当前缺少可用的 OBS 源链接')
    return
  }
  const scene = targetSceneName.value || bridge.currentScene.value
  if (!scene) {
    toast.warning('请先选择目标 OBS 场景')
    return
  }
  const name = sourceName.value.trim() || props.defaultSourceName
  pushing.value = true
  try {
    const res = await bridge.pushOverlayToObs({
      sceneName: scene,
      sourceName: name,
      url: props.url,
      width: Math.max(16, Math.round(sourceWidth.value)),
      height: Math.max(16, Math.round(sourceHeight.value)),
      fitCanvas: fitCanvasMode.value,
    })
    if (res.ok) {
      toast.success(res.message || `已写入场景「${scene}」`)
      open.value = false
    } else {
      toast.error(getUserErrorMessage(res.message, '写入 OBS 失败'))
    }
  } finally {
    pushing.value = false
  }
}
</script>

<template>
  <Button
    :variant="variant"
    :disabled="disabled || !url"
    class="gap-1.5"
    @click="open = true"
  >
    <Send class="size-3.5" />
    <span>{{ label }}</span>
  </Button>

  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Send class="size-4 text-primary" />
          <span>添加到 OBS</span>
          <Badge :variant="isConnected ? 'default' : 'secondary'">
            {{ bridge.transportLabel.value }}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          自动创建或更新 OBS 浏览器源及推荐尺寸，后续调整样式会自动生效，无需重新复制链接。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 py-1">
        <div class="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
          <div class="flex-between gap-2">
            <span class="text-xs font-medium text-foreground">OBS 连接</span>
            <div class="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="xs"
                :disabled="bridge.connecting.value"
                @click="handleConnectClient"
              >
                <Plug class="size-3.5" />
                <span>连桌面客户端</span>
              </Button>
              <Button
                v-if="bridge.transport.value !== 'disconnected'"
                variant="ghost"
                size="xs"
                @click="bridge.disconnect()"
              >
                <Unplug class="size-3.5" />
                <span>断开</span>
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-[1fr_116px_auto] gap-2 items-end">
            <FormField label="WebSocket 地址" class="min-w-0">
              <Input v-model="bridge.directAddress.value" placeholder="ws://127.0.0.1:4455" />
            </FormField>
            <FormField label="密码" class="min-w-0">
              <Input v-model="bridge.directPassword.value" type="password" placeholder="可选" />
            </FormField>
            <Button :disabled="bridge.connecting.value" @click="handleConnectDirect">
              直连
            </Button>
          </div>

          <p v-if="bridge.error.value" class="text-xs text-destructive">
            {{ bridge.error.value }}
          </p>
        </div>

        <template v-if="isConnected">
          <div class="flex-between gap-2 text-xs">
            <span class="flex items-center gap-1.5 text-foreground font-medium truncate">
              <CheckCircle2 class="size-3.5 text-emerald-500 shrink-0" />
              画布 {{ bridge.baseWidth.value }} × {{ bridge.baseHeight.value }}
            </span>
            <Button variant="ghost" size="xs" aria-label="刷新场景列表" @click="bridge.refreshStatus()">
              <RefreshCw class="size-3.5" />
            </Button>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <FormField label="目标场景" class="min-w-0">
              <Select v-model="targetSceneName">
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择场景" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="s in bridge.scenes.value" :key="s" :value="s">
                    {{ s }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="浏览器源名称" class="min-w-0">
              <Input v-model="sourceName" placeholder="VTsuru 组件" />
            </FormField>
            <FormField label="源宽度 (px)" class="min-w-0">
              <NumberField v-model="sourceWidth" :min="16" :max="3840" />
            </FormField>
            <FormField label="源高度 (px)" class="min-w-0">
              <NumberField v-model="sourceHeight" :min="16" :max="2160" />
            </FormField>
          </div>

          <SettingRow
            variant="compact"
            title="铺满 OBS 画布"
            description="关闭时按上方尺寸居中放置，全屏特效建议开启。"
          >
            <Switch v-model="fitCanvasMode" />
          </SettingRow>

          <Button class="w-full gap-1.5" :disabled="pushing" @click="handlePush">
            <Send class="size-3.5" />
            <span>{{ pushing ? '正在写入 OBS...' : '立即添加 / 更新浏览器源' }}</span>
          </Button>
        </template>
      </div>
    </DialogContent>
  </Dialog>
</template>
