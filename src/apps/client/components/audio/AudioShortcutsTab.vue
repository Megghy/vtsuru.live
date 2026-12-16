<script setup lang="ts">
import { ArrowUpRight, Keyboard, Plus } from 'lucide-vue-next'
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import {
  CLIENT_SHORTCUT_ACTION_META,
  type ClientShortcutActionType,
  useClientShortcuts,
} from '@/apps/client/store/useClientShortcuts'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'

const router = useRouter()
const shortcuts = useClientShortcuts()

onMounted(() => {
  void shortcuts.init()
})

const audioActionTypes = new Set<ClientShortcutActionType>([
  'audio_toggle_desktop_mute',
  'audio_toggle_mix_mic_mute',
  'audio_toggle_mix_app_mute',
  'obs_toggle_mute',
])

const audioShortcuts = computed(() => shortcuts.items.filter((item) => audioActionTypes.has(item.actionType)))

const presets: Array<{ actionType: ClientShortcutActionType; label: string; desc: string }> = [
  {
    actionType: 'audio_toggle_desktop_mute',
    label: '一键切换防漏音（静音 OBS 桌面音频）',
    desc: '开播或突发连麦时快速屏蔽全局桌面音频，避免私密语音漏进直播间。',
  },
  {
    actionType: 'audio_toggle_mix_mic_mute',
    label: '连麦混音一键闭麦',
    desc: '立即静音推入 VB-Cable 的麦克风通道，不影响伴奏与本机监听。',
  },
  {
    actionType: 'audio_toggle_mix_app_mute',
    label: '切换连麦仅人声 / 混入伴奏',
    desc: '歌回连麦间隙一键关闭混入伴奏，只把人声发给队友。',
  },
  {
    actionType: 'obs_toggle_mute',
    label: 'OBS 指定音频源静音切换',
    desc: '绑定任意 OBS 麦克风或进程分轨源的快速静音开关。',
  },
]

async function quickAdd(actionType: ClientShortcutActionType, label: string) {
  await shortcuts.addItem(actionType)
  const newest = shortcuts.items[shortcuts.items.length - 1]
  if (newest) {
    await shortcuts.upsertItem({ ...newest, label })
  }
  toast.success('已添加到全局热键中心，请前往设置按键组合')
  void router.push({ name: 'client-tools', query: { tab: 'shortcuts' } })
}
</script>

<template>
  <div class="space-y-4">
    <Card>
      <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Keyboard class="size-4 text-brand shrink-0" />
          <CardTitle class="text-xs font-semibold">音频防事故快捷热键</CardTitle>
        </div>
        <Button
          variant="outline"
          size="xs"
          class="gap-1"
          @click="router.push({ name: 'client-tools', query: { tab: 'shortcuts' } })"
        >
          <span>打开全局热键中心</span>
          <ArrowUpRight class="size-3.5" />
        </Button>
      </CardHeader>

      <CardContent class="p-3.5 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div
            v-for="preset in presets"
            :key="preset.actionType"
            class="rounded-lg border border-border/80 bg-muted/20 p-3 flex flex-col justify-between gap-2.5"
          >
            <div class="space-y-1">
              <div class="text-xs font-semibold text-foreground">{{ preset.label }}</div>
              <div class="text-[11px] leading-relaxed text-muted-foreground">{{ preset.desc }}</div>
            </div>
            <div>
              <Button
                variant="outline"
                size="xs"
                class="gap-1"
                @click="quickAdd(preset.actionType, preset.label)"
              >
                <Plus class="size-3" />
                添加并绑定按键
              </Button>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <div class="text-xs font-semibold text-foreground">已配置的音频相关全局热键</div>
          <Empty
            v-if="audioShortcuts.length === 0"
            description="暂未绑定音频全局热键，可点击上方预设一键添加。"
          />
          <div
            v-for="item in audioShortcuts"
            :key="item.id"
            class="rounded-lg border border-border/75 bg-card px-3 py-2 flex items-center justify-between gap-2 text-xs"
          >
            <div class="flex items-center gap-2 min-w-0">
              <Badge
                variant="secondary"
                size="xs"
              >
                {{ CLIENT_SHORTCUT_ACTION_META[item.actionType].group }}
              </Badge>
              <span class="font-medium text-foreground truncate">
                {{ item.label || CLIENT_SHORTCUT_ACTION_META[item.actionType].label }}
              </span>
              <span
                v-if="item.targetId"
                class="text-[11px] text-muted-foreground truncate"
              >
                ({{ item.targetId }})
              </span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <Badge
                variant="outline"
                size="xs"
                class="font-mono"
              >
                {{ item.shortcut || '未录制按键' }}
              </Badge>
              <Badge
                v-if="!item.enabled"
                variant="secondary"
                size="xs"
              >
                已停用
              </Badge>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
