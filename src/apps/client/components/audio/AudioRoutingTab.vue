<script setup lang="ts">
import {
  CheckCircle2,
  Headphones,
  Layers,
  Plus,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import ClientMinVersionNotice from '@/apps/client/components/ClientMinVersionNotice.vue'
import {
  isSessionCapturedInObs,
  useAudioManager,
  type AudioSessionInfo,
} from '@/apps/client/store/useAudioManager'
import { useOBSStore, type ObsAudioInputDetail, type ObsAudioMonitorType } from '@/apps/client/store/useOBSStore'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Slider } from '@/shared/ui/slider'

const router = useRouter()
const audio = useAudioManager()
const obs = useOBSStore()

const addingPid = ref<number | null>(null)
const togglingDesktopMute = ref(false)

const sortedSessions = computed(() =>
  audio.sessions.toSorted((a, b) => {
    if (a.isSystemSounds !== b.isSystemSounds) return a.isSystemSounds ? 1 : -1
    if (a.state !== b.state) return a.state === 'active' ? -1 : 1
    return b.peak - a.peak || a.displayName.localeCompare(b.displayName)
  }),
)

const monitorOptions: Array<{ value: ObsAudioMonitorType; label: string }> = [
  { value: 'OBS_MONITORING_TYPE_NONE', label: '关闭监听' },
  { value: 'OBS_MONITORING_TYPE_MONITOR_ONLY', label: '仅监听（不推流）' },
  { value: 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT', label: '监听并输出' },
]

function obsInputKindLabel(item: ObsAudioInputDetail): string {
  if (item.isDesktopAudio) return '桌面音频'
  if (item.isProcessCapture) return '进程分轨'
  if (item.inputKind.includes('input_capture')) return '麦克风 / 输入'
  if (item.inputKind.includes('browser')) return '浏览器源'
  return item.inputKind
}

async function handleToggleDesktopMute() {
  togglingDesktopMute.value = true
  try {
    const muted = await audio.toggleObsDesktopAudioMute()
    toast.success(muted ? '已静音全局桌面音频，避免连麦与提示音漏进直播间' : '已恢复 OBS 全局桌面音频')
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换桌面音频静音状态失败', 'obs'))
  } finally {
    togglingDesktopMute.value = false
  }
}

async function handleAddToObs(session: AudioSessionInfo) {
  if (!obs.obsConnected) {
    toast.warning('请先连接 OBS WebSocket')
    return
  }
  addingPid.value = session.pid
  try {
    const res = await audio.addSessionToObsSplit(session, { muteDesktopAudio: false })
    if (res.ok) toast.success(res.message)
    else toast.warning(res.message)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '添加到 OBS 分轨失败', 'obs'))
  } finally {
    addingPid.value = null
  }
}

async function handleSessionVolume(pid: number, values: number[] | undefined) {
  const val = values?.[0]
  if (typeof val !== 'number') return
  try {
    await audio.setSessionVolume(pid, val / 100)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '调节应用音量失败', 'audio'))
  }
}

async function handleSessionMute(session: AudioSessionInfo) {
  try {
    await audio.setSessionMute(session.pid, !session.muted)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换应用静音失败', 'audio'))
  }
}

async function handleObsMute(item: ObsAudioInputDetail) {
  try {
    const nextMuted = !item.muted
    item.muted = nextMuted
    await obs.setInputMute(item.inputName, nextMuted)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换 OBS 音轨静音失败', 'obs'))
  }
}

async function handleObsVolume(item: ObsAudioInputDetail, values: number[] | undefined) {
  const val = values?.[0]
  if (typeof val !== 'number') return
  try {
    const mul = val / 100
    item.volumeMul = mul
    await obs.setInputVolume(item.inputName, mul)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '调节 OBS 音轨音量失败', 'obs'))
  }
}

async function handleTrackToggle(item: ObsAudioInputDetail, track: '1' | '2' | '3', checked: boolean | 'indeterminate') {
  try {
    await audio.setObsInputTracks(item.inputName, { [track]: checked === true })
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换 OBS 音轨路由失败', 'obs'))
  }
}

async function handleMonitorChange(item: ObsAudioInputDetail, value: unknown) {
  if (typeof value !== 'string') return
  try {
    await audio.setObsInputMonitorType(item.inputName, value as ObsAudioMonitorType)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '更新监听模式失败', 'obs'))
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 顶部防漏音与 OBS 连接状态摘要 -->
    <div class="rounded-lg border border-border bg-card p-3.5 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-lg"
          :class="
            !obs.obsConnected
              ? 'bg-muted text-muted-foreground'
              : audio.isLeakProofActive
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
          "
        >
          <ShieldCheck
            v-if="obs.obsConnected && audio.isLeakProofActive"
            class="size-4"
          />
          <ShieldAlert
            v-else
            class="size-4"
          />
        </span>
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-semibold text-foreground">
              {{
                !obs.obsConnected
                  ? '尚未连接 OBS WebSocket'
                  : audio.isLeakProofActive
                    ? '防漏音分轨已就绪'
                    : 'OBS 全局桌面音频处于开启状态'
              }}
            </span>
            <Badge
              v-if="obs.obsConnected && obs.currentObsScene"
              variant="secondary"
              size="xs"
            >
              当前场景：{{ obs.currentObsScene }}
            </Badge>
          </div>
          <p class="text-[11px] text-muted-foreground mt-0.5">
            {{
              !obs.obsConnected
                ? '连接 OBS 后可直接控制各音频源的直播/录播音轨，并一键把软件加入 OBS 应用音频捕获。'
                : audio.isLeakProofActive
                  ? '全局桌面音频已静音，仅下方勾选了「直播音轨 1」的独立分轨源会进入直播间。'
                  : '全局桌面音频会把电脑上所有声音（含连麦语音、系统提示音）一起推流，建议静音后改用左侧按应用分轨捕获。'
            }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Button
          v-if="!obs.obsConnected"
          size="xs"
          class="gap-1"
          @click="router.push({ name: 'client-live-manage' })"
        >
          <Radio class="size-3.5" />
          前往连接 OBS
        </Button>
        <Button
          v-else-if="audio.desktopAudioInputs.length > 0"
          :variant="audio.isLeakProofActive ? 'outline' : 'default'"
          size="xs"
          class="gap-1"
          :disabled="togglingDesktopMute"
          @click="handleToggleDesktopMute"
        >
          <VolumeX
            v-if="!audio.isLeakProofActive"
            class="size-3.5"
          />
          <Volume2
            v-else
            class="size-3.5"
          />
          {{ audio.isLeakProofActive ? '恢复桌面音频' : '一键静音桌面音频' }}
        </Button>
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <!-- 左侧：Windows 进程音频会话 -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <Headphones class="size-4 text-brand shrink-0" />
            <CardTitle class="text-xs font-semibold">本机应用音量（Windows WASAPI）</CardTitle>
            <Badge
              variant="secondary"
              size="xs"
              class="font-mono tabular-nums"
            >
              {{ sortedSessions.length }}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="xs"
            class="gap-1"
            :disabled="audio.loadingSessions || !audio.sessionFeature.supported"
            @click="audio.refreshSessions()"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': audio.loadingSessions }"
            />
            刷新
          </Button>
        </CardHeader>

        <CardContent class="p-3.5 space-y-2.5">
          <ClientMinVersionNotice
            feature="audio-session"
            compact
          />

          <Empty
            v-if="audio.sessionFeature.supported && sortedSessions.length === 0"
            description="暂未检测到正在运行或发声的音频进程，请先打开游戏、播放器或语音软件后点刷新。"
          />

          <div
            v-for="session in sortedSessions"
            :key="session.pid"
            class="rounded-lg border border-border/80 bg-muted/20 p-2.5 space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span
                  class="size-2 rounded-full shrink-0"
                  :class="session.state === 'active' ? 'bg-emerald-500' : 'bg-muted-foreground/35'"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="text-xs font-medium text-foreground truncate">
                      {{ session.displayName || session.processName }}
                    </span>
                    <span class="text-[11px] font-mono text-muted-foreground shrink-0">
                      {{ session.processName }}
                    </span>
                  </div>
                  <div
                    v-if="session.windowTitle"
                    class="text-[11px] text-muted-foreground truncate"
                  >
                    {{ session.windowTitle }}
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <template v-if="!session.isSystemSounds && obs.obsConnected">
                  <Badge
                    v-if="isSessionCapturedInObs(session, audio.obsAudioInputs)"
                    variant="secondary"
                    size="xs"
                    class="gap-1 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  >
                    <CheckCircle2 class="size-3" />
                    已进 OBS
                  </Badge>
                  <Button
                    v-else
                    variant="outline"
                    size="xs"
                    class="gap-1"
                    :disabled="addingPid === session.pid"
                    @click="handleAddToObs(session)"
                  >
                    <Plus class="size-3" />
                    加进 OBS 分轨
                  </Button>
                </template>
              </div>
            </div>

            <div class="flex items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon-xs"
                :aria-label="session.muted ? '取消静音' : '静音'"
                :class="session.muted ? 'text-destructive' : 'text-muted-foreground'"
                @click="handleSessionMute(session)"
              >
                <VolumeX
                  v-if="session.muted"
                  class="size-3.5"
                />
                <Volume2
                  v-else
                  class="size-3.5"
                />
              </Button>

              <div class="flex-1 min-w-0 space-y-1">
                <Slider
                  :model-value="[Math.round(session.volume * 100)]"
                  :min="0"
                  :max="100"
                  :step="1"
                  @update:model-value="(v) => handleSessionVolume(session.pid, v)"
                />
                <div class="h-1 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    class="h-full bg-emerald-500/80 transition-[width] duration-100"
                    :style="{ width: `${Math.min(100, Math.round(session.peak * 100))}%` }"
                  />
                </div>
              </div>

              <span class="w-9 text-right text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                {{ Math.round(session.volume * 100) }}%
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- 右侧：OBS 音轨分轨矩阵 -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <Layers class="size-4 text-brand shrink-0" />
            <CardTitle class="text-xs font-semibold">OBS 音频源与音轨分配</CardTitle>
            <Badge
              variant="secondary"
              size="xs"
              class="font-mono tabular-nums"
            >
              {{ audio.obsAudioInputs.length }}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="xs"
            class="gap-1"
            :disabled="audio.loadingObs || !obs.obsConnected"
            @click="audio.refreshObsAudio()"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': audio.loadingObs }"
            />
            刷新
          </Button>
        </CardHeader>

        <CardContent class="p-3.5 space-y-2.5">
          <Alert
            v-if="!obs.obsConnected"
            class="bg-muted/30"
          >
            <AlertTitle class="text-xs">OBS 未连接</AlertTitle>
            <AlertDescription class="text-xs">
              请先在「直播管理」或「工具中心」连接本机 OBS WebSocket（默认端口 4455）。
            </AlertDescription>
          </Alert>

          <Empty
            v-else-if="audio.obsAudioInputs.length === 0"
            description="OBS 当前场景集合中未检测到音频输入源，可从左侧应用列表点击「加进 OBS 分轨」快速创建。"
          />

          <div
            v-for="item in audio.obsAudioInputs"
            :key="item.inputName"
            class="rounded-lg border p-2.5 space-y-2.5"
            :class="
              item.isDesktopAudio && !item.muted
                ? 'border-amber-500/40 bg-amber-500/[0.04]'
                : 'border-border/80 bg-muted/20'
            "
          >
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs font-medium text-foreground truncate">{{ item.inputName }}</span>
                <Badge
                  variant="outline"
                  size="xs"
                  class="shrink-0 text-muted-foreground"
                >
                  {{ obsInputKindLabel(item) }}
                </Badge>
              </div>

              <div class="w-36 shrink-0">
                <Select
                  :model-value="item.monitorType"
                  @update:model-value="(v) => handleMonitorChange(item, v)"
                >
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="opt in monitorOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div class="flex items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon-xs"
                :aria-label="item.muted ? '取消静音' : '静音'"
                :class="item.muted ? 'text-destructive' : 'text-muted-foreground'"
                @click="handleObsMute(item)"
              >
                <VolumeX
                  v-if="item.muted"
                  class="size-3.5"
                />
                <Volume2
                  v-else
                  class="size-3.5"
                />
              </Button>

              <div class="flex-1 min-w-0 space-y-1">
                <Slider
                  :model-value="[Math.round(Math.min(1, item.volumeMul) * 100)]"
                  :min="0"
                  :max="100"
                  :step="1"
                  @update:model-value="(v) => handleObsVolume(item, v)"
                />
                <div class="h-1 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    class="h-full bg-brand transition-[width] duration-75"
                    :style="{ width: `${Math.min(100, Math.round(audio.obsMeters[item.inputName] ?? 0))}%` }"
                  />
                </div>
              </div>

              <span class="w-9 text-right text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                {{ Math.round(item.volumeMul * 100) }}%
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t border-border/50 text-[11px] text-muted-foreground">
              <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  :checked="item.tracks['1']"
                  @update:checked="(v) => handleTrackToggle(item, '1', v)"
                />
                <span>进直播间（音轨 1）</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  :checked="item.tracks['2']"
                  @update:checked="(v) => handleTrackToggle(item, '2', v)"
                />
                <span>进录播（音轨 2）</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  :checked="item.tracks['3']"
                  @update:checked="(v) => handleTrackToggle(item, '3', v)"
                />
                <span>备用音轨 3</span>
              </label>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
