<script setup lang="ts">
import { Cable, Keyboard, RefreshCw, Sliders } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import AudioRoutingTab from '@/apps/client/components/audio/AudioRoutingTab.vue'
import AudioShortcutsTab from '@/apps/client/components/audio/AudioShortcutsTab.vue'
import AudioVbCableTab from '@/apps/client/components/audio/AudioVbCableTab.vue'
import { useAudioManager } from '@/apps/client/store/useAudioManager'
import { useOBSStore } from '@/apps/client/store/useOBSStore'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

type AudioTabKey = 'routing' | 'vbcable' | 'shortcuts'

const route = useRoute()
const audio = useAudioManager()
const obs = useOBSStore()

const activeTab = ref<AudioTabKey>(
  ['routing', 'vbcable', 'shortcuts'].includes(String(route.query.tab))
    ? (route.query.tab as AudioTabKey)
    : 'routing',
)

let sessionPollTimer: ReturnType<typeof setInterval> | undefined

watch(
  () => route.query.tab,
  (tab) => {
    if (route.name === 'client-audio' && typeof tab === 'string' && ['routing', 'vbcable', 'shortcuts'].includes(tab)) {
      activeTab.value = tab as AudioTabKey
    }
  },
)

watch(
  () => obs.obsConnected,
  () => {
    void audio.refreshObsAudio()
  },
)

onMounted(() => {
  void audio.init()
  sessionPollTimer = setInterval(() => {
    if (audio.sessionFeature.supported && activeTab.value === 'routing') {
      void audio.refreshSessions()
    }
  }, 2000)
})

onBeforeUnmount(() => {
  if (sessionPollTimer) clearInterval(sessionPollTimer)
  audio.detachListeners()
})
</script>

<template>
  <div class="w-full flex flex-col gap-3.5">
    <ClientPageHeader
      v-reveal="'section'"
      title="音频与分轨"
      description="按进程管理本机音量与 OBS 音频分轨，支持 VB-Cable 体检修复、进程输出路由及伴奏混音进连麦"
    >
      <template #actions>
        <div class="flex items-center gap-2">
          <Badge
            v-if="audio.mixStatus.running"
            variant="secondary"
            size="xs"
            class="gap-1.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
          >
            <span class="size-1.5 rounded-full bg-emerald-500" />
            连麦混音中
          </Badge>
          <Button
            variant="secondary"
            size="xs"
            class="gap-1"
            :disabled="audio.loadingDevices || audio.loadingSessions || audio.loadingObs"
            @click="audio.refreshAll()"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': audio.loadingDevices || audio.loadingSessions || audio.loadingObs }"
            />
            全部刷新
          </Button>
        </div>
      </template>
    </ClientPageHeader>

    <Tabs
      v-model="activeTab"
      class="w-full"
    >
      <TabsList class="grid w-full max-w-xl grid-cols-3">
        <TabsTrigger
          value="routing"
          class="gap-1.5"
        >
          <Sliders class="size-3.5" />
          <span>分轨与混音</span>
        </TabsTrigger>
        <TabsTrigger
          value="vbcable"
          class="gap-1.5"
        >
          <Cable class="size-3.5" />
          <span>VB-Cable 与连麦</span>
        </TabsTrigger>
        <TabsTrigger
          value="shortcuts"
          class="gap-1.5"
        >
          <Keyboard class="size-3.5" />
          <span>快捷热键</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent
        value="routing"
        class="mt-3.5"
      >
        <AudioRoutingTab />
      </TabsContent>

      <TabsContent
        value="vbcable"
        class="mt-3.5"
      >
        <AudioVbCableTab />
      </TabsContent>

      <TabsContent
        value="shortcuts"
        class="mt-3.5"
      >
        <AudioShortcutsTab />
      </TabsContent>
    </Tabs>
  </div>
</template>
