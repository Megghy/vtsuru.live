<script setup lang="ts">
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ExternalLink,
  Mic,
  MicOff,
  Music2,
  Play,
  RefreshCw,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import ClientMinVersionNotice from '@/apps/client/components/ClientMinVersionNotice.vue'
import {
  formatSampleRate,
  useAudioManager,
  VBCABLE_OFFICIAL_URL,
  type VbCableIssue,
} from '@/apps/client/store/useAudioManager'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'

const audio = useAudioManager()
const fixingCode = ref<string | null>(null)
const routingPid = ref<number | null>(null)

const DEFAULT_DEVICE_VALUE = '__default__'
const NONE_MONITOR_VALUE = '__none__'

const nonSystemSessions = computed(() => audio.sessions.filter((s) => !s.isSystemSounds))

async function handleAutoFix(issue: VbCableIssue) {
  fixingCode.value = `${issue.code}:${issue.deviceId ?? ''}`
  try {
    if (issue.code === 'default_render_hijacked') {
      const targetId = audio.vbCableDiag?.recommendedPhysicalRenderId
      if (!targetId) {
        toast.warning('未检测到可用的物理耳机或音箱设备，请打开系统声音设置手动切换')
        await audio.openSystemSoundSettings('sound')
        return
      }
      await audio.setDefaultDevice(targetId, 'all')
      toast.success(`已恢复默认播放设备为：${audio.vbCableDiag?.recommendedPhysicalRenderName || '物理耳机'}`)
      return
    }
    if (issue.code === 'cable_muted' && issue.deviceId) {
      await audio.setDeviceMute(issue.deviceId, false)
      await audio.refreshVbCableDiagnostics()
      toast.success('已取消 VB-Cable 静音')
      return
    }
    if (issue.code === 'cable_low_volume' && issue.deviceId) {
      await audio.setDeviceVolume(issue.deviceId, 1)
      await audio.refreshVbCableDiagnostics()
      toast.success('已将 VB-Cable 设备音量恢复至 100%')
      return
    }
    await audio.openSystemSoundSettings('mmsys')
  } catch (err) {
    toast.error(getClientErrorMessage(err, '自动修复失败，请尝试在系统声音设置中调整', 'audio'))
  } finally {
    fixingCode.value = null
  }
}

async function handleAppRouteChange(pid: number, value: unknown) {
  if (typeof value !== 'string') return
  routingPid.value = pid
  try {
    const deviceId = value === DEFAULT_DEVICE_VALUE ? null : value
    const res = await audio.setAppOutput(pid, deviceId)
    if (res.applied) {
      toast.success(deviceId ? '已切换应用输出设备' : '已恢复跟随系统默认输出')
    } else if (res.fallbackOpenedSettings) {
      toast.info(res.message || '已打开 Windows 应用音量和设备设置页')
    } else if (res.message) {
      toast.warning(res.message)
    }
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换应用输出设备失败', 'audio'))
  } finally {
    routingPid.value = null
  }
}

async function handleToggleMixPid(pid: number, checked: boolean | 'indeterminate') {
  const next = new Set(audio.mixDraft.appPids)
  if (checked === true) next.add(pid)
  else next.delete(pid)
  try {
    await audio.updateMix({ appPids: Array.from(next) })
  } catch (err) {
    toast.error(getClientErrorMessage(err, '更新混音应用列表失败', 'audio'))
  }
}

async function handleToggleMixRunning() {
  try {
    if (audio.mixStatus.running) {
      await audio.stopMix()
      toast.info('已停止连麦伴奏混音')
    } else {
      await audio.startMix()
      toast.success('连麦伴奏混音已启动，可在连麦软件中选择 CABLE Output 作为麦克风')
    }
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换连麦伴奏混音状态失败', 'audio'))
  }
}

async function handleQuickUpdateMix(patch: Parameters<typeof audio.updateMix>[0]) {
  try {
    await audio.updateMix(patch)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '更新混音参数失败', 'audio'))
  }
}
</script>

<template>
  <div class="space-y-4">
    <ClientMinVersionNotice
      feature="audio-session"
      compact
    />

    <!-- 1. VB-Cable 安装与体检卡片 -->
    <Card>
      <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2">
          <Cable class="size-4 text-brand shrink-0" />
          <CardTitle class="text-xs font-semibold">VB-Cable 虚拟声卡体检与修复</CardTitle>
          <Badge
            v-if="audio.vbCableDiag"
            variant="secondary"
            size="xs"
            :class="
              audio.vbCableDiag.installed
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground'
            "
          >
            {{ audio.vbCableDiag.installed ? `已检测到 ${audio.vbCableDiag.channels.length} 组通道` : '未安装' }}
          </Badge>
        </div>

        <div class="flex items-center gap-1.5">
          <Button
            as="a"
            variant="outline"
            size="xs"
            class="gap-1"
            :href="VBCABLE_OFFICIAL_URL"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>VB-Cable 官网下载</span>
            <ExternalLink class="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="gap-1"
            :disabled="!audio.sessionFeature.supported"
            @click="audio.openSystemSoundSettings('mmsys')"
          >
            <Settings2 class="size-3.5" />
            系统声音面板
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="gap-1"
            :disabled="audio.loadingVbCable || !audio.sessionFeature.supported"
            @click="audio.refreshVbCableDiagnostics()"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': audio.loadingVbCable }"
            />
            重新体检
          </Button>
        </div>
      </CardHeader>

      <CardContent class="p-3.5 space-y-3">
        <p
          v-if="!audio.vbCableDiag"
          class="text-xs text-muted-foreground"
        >
          {{
            audio.sessionFeature.supported
              ? '点击右上角「重新体检」检测本机 VB-Cable 通道、默认播放设备与采样率状态。'
              : '在 Windows 桌面客户端（≥ v0.2.0）中打开此页后，将自动检测 VB-Cable 通道、默认设备被抢占与采样率异常。'
          }}
        </p>

        <template v-else>
          <!-- 未安装引导 -->
          <Alert
            v-if="!audio.vbCableDiag.installed"
            class="bg-muted/30"
          >
            <Cable class="size-4" />
            <AlertTitle class="text-xs">未检测到 VB-Cable 虚拟音频线</AlertTitle>
            <AlertDescription class="text-xs space-y-1">
              <p>
                仅做 OBS 直播分轨无需安装 VB-Cable；如需把伴奏或音效混进麦克风送给 YY / KOOK / Discord 连麦队友，建议前往 VB-Audio 官网下载安装免费的 VB-Cable，安装完成后点击右上角「重新体检」即可。
              </p>
              <p class="text-muted-foreground">
                提示：安装 VB-Cable 后若电脑突然没声音，回来点「一键恢复默认耳机」即可自动修复。
              </p>
            </AlertDescription>
          </Alert>

          <!-- 异常问题列表 -->
          <div
            v-if="audio.vbCableDiag.issues.length > 0 && audio.vbCableDiag.installed"
            class="space-y-2"
          >
            <div
              v-for="issue in audio.vbCableDiag.issues"
              :key="`${issue.code}:${issue.deviceId ?? ''}`"
              class="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2.5"
              :class="
                issue.severity === 'error'
                  ? 'border-destructive/40 bg-destructive/5'
                  : 'border-amber-500/40 bg-amber-500/5'
              "
            >
              <div class="flex items-start gap-2 min-w-0">
                <AlertTriangle
                  class="size-4 shrink-0 mt-0.5"
                  :class="issue.severity === 'error' ? 'text-destructive' : 'text-amber-500'"
                />
                <div class="min-w-0 space-y-0.5">
                  <div class="text-xs font-semibold text-foreground">{{ issue.title }}</div>
                  <div class="text-[11px] text-muted-foreground">{{ issue.detail }}</div>
                </div>
              </div>
              <Button
                v-if="issue.canAutoFix"
                size="xs"
                variant="outline"
                class="gap-1 shrink-0"
                :disabled="fixingCode === `${issue.code}:${issue.deviceId ?? ''}`"
                @click="handleAutoFix(issue)"
              >
                <Wrench class="size-3" />
                一键修复
              </Button>
            </div>
          </div>

          <!-- 全部正常提示 -->
          <div
            v-else-if="audio.vbCableDiag.installed"
            class="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
          >
            <CheckCircle2 class="size-4 shrink-0" />
            <span>VB-Cable 状态正常，系统默认播放设备未被抢占，采样率与静音状态均无异常。</span>
          </div>

          <!-- 检测到的通道列表 -->
          <div
            v-if="audio.vbCableDiag.channels.length > 0"
            class="grid grid-cols-1 md:grid-cols-2 gap-2.5"
          >
            <div
              v-for="ch in audio.vbCableDiag.channels"
              :key="ch.kind"
              class="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-1.5 text-xs"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-foreground">{{ ch.label }}</span>
                <span class="text-[11px] font-mono text-muted-foreground tabular-nums">
                  {{ formatSampleRate(ch.renderSampleRate) }} → {{ formatSampleRate(ch.captureSampleRate) }}
                </span>
              </div>
              <div class="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                <div class="min-w-0 truncate">
                  写入端：{{ ch.renderDeviceName || '未检测到' }}
                  <span
                    v-if="ch.renderMuted"
                    class="text-destructive font-medium"
                  >
                    （已静音）
                  </span>
                </div>
                <div class="min-w-0 truncate">
                  录音端：{{ ch.captureDeviceName || '未检测到' }}
                  <span
                    v-if="ch.captureMuted"
                    class="text-destructive font-medium"
                  >
                    （已静音）
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </CardContent>
    </Card>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <!-- 2. 连麦伴奏混音器（Process Loopback + 麦 -> CABLE Input） -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Music2 class="size-4 text-brand shrink-0" />
            <CardTitle class="text-xs font-semibold">伴奏 + 麦克风混音进连麦</CardTitle>
            <Badge
              v-if="audio.mixStatus.running"
              variant="secondary"
              size="xs"
              class="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            >
              运行中
            </Badge>
          </div>
          <Button
            :variant="audio.mixStatus.running ? 'destructive' : 'default'"
            size="xs"
            class="gap-1"
            :disabled="audio.busyMix || !audio.bridgeFeature.supported || !audio.mixDraft.outputDeviceId"
            @click="handleToggleMixRunning"
          >
            <Square
              v-if="audio.mixStatus.running"
              class="size-3"
            />
            <Play
              v-else
              class="size-3"
            />
            {{ audio.mixStatus.running ? '停止混音' : '启动混音' }}
          </Button>
        </CardHeader>

        <CardContent class="p-3.5 space-y-3.5">
          <ClientMinVersionNotice
            v-if="audio.sessionFeature.supported && !audio.bridgeFeature.supported"
            feature="audio-bridge"
            compact
          />

          <Alert
            v-if="audio.mixStatus.lastError"
            variant="destructive"
          >
            <AlertDescription class="text-xs">{{ audio.mixStatus.lastError }}</AlertDescription>
          </Alert>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="输入麦克风">
              <Select
                :model-value="audio.mixDraft.micDeviceId ?? DEFAULT_DEVICE_VALUE"
                @update:model-value="
                  (v) =>
                    handleQuickUpdateMix({
                      micDeviceId: v === DEFAULT_DEVICE_VALUE ? null : String(v),
                    })
                "
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="跟随系统默认麦克风" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="DEFAULT_DEVICE_VALUE">系统默认麦克风</SelectItem>
                  <SelectItem
                    v-for="dev in audio.physicalCaptureDevices"
                    :key="dev.id"
                    :value="dev.id"
                  >
                    {{ dev.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="输出到虚拟通道">
              <Select
                :model-value="audio.mixDraft.outputDeviceId"
                @update:model-value="(v) => v && handleQuickUpdateMix({ outputDeviceId: String(v) })"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择 CABLE Input" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="dev in audio.renderDevices"
                    :key="dev.id"
                    :value="dev.id"
                  >
                    {{ dev.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <!-- 选择混入的软件进程 -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-foreground">勾选要混入连麦的软件声音（不会回传队友声音）</span>
              <span class="text-[11px] font-mono text-muted-foreground tabular-nums">
                已选 {{ audio.mixDraft.appPids.length }} 个
              </span>
            </div>
            <div class="max-h-36 overflow-y-auto rounded-lg border border-border/80 bg-muted/20 p-2 space-y-1">
              <div
                v-if="nonSystemSessions.length === 0"
                class="py-3 text-center text-[11px] text-muted-foreground"
              >
                暂无可选进程，请先打开音乐播放器或浏览器后刷新列表
              </div>
              <label
                v-for="session in nonSystemSessions"
                :key="session.pid"
                class="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-muted/60 cursor-pointer"
              >
                <span class="flex items-center gap-2 min-w-0">
                  <Checkbox
                    :checked="audio.mixDraft.appPids.includes(session.pid)"
                    @update:checked="(v) => handleToggleMixPid(session.pid, v)"
                  />
                  <span class="truncate text-foreground">{{ session.displayName || session.processName }}</span>
                </span>
                <span class="text-[11px] font-mono text-muted-foreground shrink-0">{{ session.processName }}</span>
              </label>
            </div>
          </div>

          <!-- 人声与伴奏推子 + 实时电平 -->
          <div class="space-y-3 rounded-lg border border-border/80 bg-muted/15 p-3">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 text-xs font-medium">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    :aria-label="audio.mixDraft.micMuted ? '取消闭麦' : '一键闭麦'"
                    :class="audio.mixDraft.micMuted ? 'text-destructive' : 'text-foreground'"
                    @click="handleQuickUpdateMix({ micMuted: !audio.mixDraft.micMuted })"
                  >
                    <MicOff
                      v-if="audio.mixDraft.micMuted"
                      class="size-3.5"
                    />
                    <Mic
                      v-else
                      class="size-3.5"
                    />
                  </Button>
                  <span>麦克风增益</span>
                </div>
                <span class="text-[11px] font-mono tabular-nums text-muted-foreground">
                  {{ Math.round(audio.mixDraft.micVolume * 100) }}%
                </span>
              </div>
              <Slider
                :model-value="[Math.round(audio.mixDraft.micVolume * 100)]"
                :min="0"
                :max="200"
                :step="5"
                @update:model-value="(v) => typeof v?.[0] === 'number' && handleQuickUpdateMix({ micVolume: v[0] / 100 })"
              />
              <div class="h-1 w-full rounded-full bg-muted overflow-hidden">
                <div
                  class="h-full bg-emerald-500 transition-[width] duration-75"
                  :style="{ width: `${Math.min(100, Math.round(audio.mixStatus.micPeak * 100))}%` }"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 text-xs font-medium">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    :aria-label="audio.mixDraft.appMuted ? '恢复伴奏混入' : '切回仅人声'"
                    :class="audio.mixDraft.appMuted ? 'text-amber-500' : 'text-foreground'"
                    @click="handleQuickUpdateMix({ appMuted: !audio.mixDraft.appMuted })"
                  >
                    <VolumeX
                      v-if="audio.mixDraft.appMuted"
                      class="size-3.5"
                    />
                    <Volume2
                      v-else
                      class="size-3.5"
                    />
                  </Button>
                  <span>伴奏 / 软件混入音量</span>
                  <Badge
                    v-if="audio.mixDraft.appMuted"
                    variant="outline"
                    size="xs"
                    class="text-amber-600 dark:text-amber-400"
                  >
                    仅人声
                  </Badge>
                </div>
                <span class="text-[11px] font-mono tabular-nums text-muted-foreground">
                  {{ Math.round(audio.mixDraft.appVolume * 100) }}%
                </span>
              </div>
              <Slider
                :model-value="[Math.round(audio.mixDraft.appVolume * 100)]"
                :min="0"
                :max="150"
                :step="5"
                @update:model-value="(v) => typeof v?.[0] === 'number' && handleQuickUpdateMix({ appVolume: v[0] / 100 })"
              />
              <div class="h-1 w-full rounded-full bg-muted overflow-hidden">
                <div
                  class="h-full bg-brand transition-[width] duration-75"
                  :style="{ width: `${Math.min(100, Math.round(audio.mixStatus.appPeak * 100))}%` }"
                />
              </div>
            </div>

            <!-- 可选本机监听 -->
            <div class="pt-2 border-t border-border/50 space-y-2">
              <FormField label="可选：本机耳机监听输出">
                <Select
                  :model-value="audio.mixDraft.monitorDeviceId ?? NONE_MONITOR_VALUE"
                  @update:model-value="
                    (v) =>
                      handleQuickUpdateMix({
                        monitorDeviceId: v === NONE_MONITOR_VALUE ? null : String(v),
                      })
                  "
                >
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="关闭监听" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem :value="NONE_MONITOR_VALUE">关闭（软件原本就会在耳机播放）</SelectItem>
                    <SelectItem
                      v-for="dev in audio.physicalRenderDevices"
                      :key="dev.id"
                      :value="dev.id"
                    >
                      {{ dev.name }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <SettingRow
                v-if="audio.mixDraft.monitorDeviceId"
                variant="none"
                label="监听时排除自己麦克风"
                description="用户态混音约有 20–40ms 延迟，唱歌实时耳返请使用声卡硬件监听"
              >
                <Switch
                  :checked="audio.mixDraft.monitorAppOnly"
                  @update:checked="(v) => handleQuickUpdateMix({ monitorAppOnly: v })"
                />
              </SettingRow>
            </div>
          </div>

          <p class="text-[11px] leading-relaxed text-muted-foreground">
            使用方法：启动混音后，在 YY / KOOK / Discord 的语音设置里把「输入设备（麦克风）」改为 <span class="font-mono text-foreground">CABLE Output</span> 即可。
          </p>
        </CardContent>
      </Card>

      <!-- 3. 进程级输出设备路由 -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <Settings2 class="size-4 text-brand shrink-0" />
            <CardTitle class="text-xs font-semibold">进程输出设备路由</CardTitle>
          </div>
          <div class="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              :disabled="!audio.sessionFeature.supported"
              @click="audio.openSystemSoundSettings('apps-volume')"
            >
              打开系统混合器
            </Button>
            <Button
              variant="ghost"
              size="xs"
              class="gap-1"
              :disabled="!audio.bridgeFeature.supported"
              @click="audio.refreshAppRoutes()"
            >
              <RefreshCw class="size-3.5" />
              刷新
            </Button>
          </div>
        </CardHeader>

        <CardContent class="p-3.5 space-y-2.5">
          <Alert
            v-if="audio.bridgeFeature.supported && !audio.appRoutes.supported && audio.appRoutes.reason"
            class="bg-muted/30"
          >
            <AlertDescription class="text-xs">
              {{ audio.appRoutes.reason }}，可在系统混合器中为应用分配输出设备
            </AlertDescription>
          </Alert>

          <Empty
            v-if="nonSystemSessions.length === 0"
            description="暂未检测到可路由的音频进程，请先运行目标软件后点击刷新。"
          />

          <div
            v-for="session in nonSystemSessions"
            :key="session.pid"
            class="rounded-lg border border-border/80 bg-muted/20 p-2.5 flex items-center justify-between gap-3"
          >
            <div class="min-w-0">
              <div class="text-xs font-medium text-foreground truncate">
                {{ session.displayName || session.processName }}
              </div>
              <div class="text-[11px] font-mono text-muted-foreground truncate">
                {{ session.processName }} · PID {{ session.pid }}
              </div>
            </div>

            <div class="w-48 shrink-0">
              <Select
                :model-value="audio.routeMapByPid.get(session.pid) ?? DEFAULT_DEVICE_VALUE"
                :disabled="routingPid === session.pid || !audio.bridgeFeature.supported"
                @update:model-value="(v) => handleAppRouteChange(session.pid, v)"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="DEFAULT_DEVICE_VALUE">跟随系统默认</SelectItem>
                  <SelectItem
                    v-for="dev in audio.renderDevices"
                    :key="dev.id"
                    :value="dev.id"
                  >
                    {{ dev.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
