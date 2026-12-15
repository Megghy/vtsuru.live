<script setup lang="ts">
import { Monitor, Radio, Scissors, Send, Shield, Sparkles } from 'lucide-vue-next'
import { openUrl } from '@tauri-apps/plugin-opener'
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'

import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import BiliDynamicPanel from '@/apps/client/components/live-manage/BiliDynamicPanel.vue'
import FaceAuthModal from '@/apps/client/components/live-manage/FaceAuthModal.vue'
import LiveControlPanel from '@/apps/client/components/live-manage/LiveControlPanel.vue'
import LivePreflightPanel from '@/apps/client/components/live-manage/LivePreflightPanel.vue'
import LiveStreamInfo from '@/apps/client/components/live-manage/LiveStreamInfo.vue'
import ObsControlPanel from '@/apps/client/components/live-manage/ObsControlPanel.vue'
import RoomModerationPanel from '@/apps/client/components/live-manage/RoomModerationPanel.vue'
import StreamReplayClipPanel from '@/apps/client/components/live-manage/StreamReplayClipPanel.vue'
import TianxuanPanel from '@/apps/client/components/live-manage/TianxuanPanel.vue'
import type { CheckTarget } from '@/apps/client/components/live-manage/preflight'
import { useLiveControl } from '@/apps/client/composables/useLiveControl'
import { useLivePreflight } from '@/apps/client/composables/useLivePreflight'
import { Badge } from '@/shared/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

const control = useLiveControl()
const preflight = useLivePreflight(control)
const activeTab = ref('control')
const settingsPanel = ref<HTMLElement>()
const router = useRouter()

async function navigateCheck(target: CheckTarget) {
  if (target === 'account') {
    await openUrl('https://vtsuru.live/manage')
    return
  }
  if (target === 'account-manage') {
    await router.push({ name: 'client-account-manage' })
    return
  }
  if (target === 'fetcher') {
    await router.push({ name: 'client-fetcher' })
    return
  }
  if (target === 'vts') {
    await router.push({ name: 'client-vts' })
    return
  }
  if (target === 'transcription') {
    await router.push({ name: 'client-transcription' })
    return
  }
  if (target === 'tools') {
    await router.push({ name: 'client-tools' })
    return
  }
  activeTab.value = target
  await nextTick()
  settingsPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <div class="w-full flex flex-col gap-3.5">
    <!-- 标准页面标头 -->
    <ClientPageHeader
      v-reveal="'section'"
      title="直播管理"
      description="管理 B 站直播间标题、分区、封面与推流码，联动控制 OBS 本地推流"
    >
      <template #actions>
        <Badge
          variant="success"
          class="h-6 px-2.5 gap-1.5"
          :class="control.isLiving.value ? ' ' : 'text-muted-foreground'"
        >
          <div
            class="size-1.5 rounded-full"
            :class="control.isLiving.value ? 'bg-emerald-500 shadow-[0_0_6px_#10b981]' : 'bg-muted-foreground/40'"
          />
          {{ control.isLiving.value ? '直播进行中' : '未开播' }}
        </Badge>
      </template>
    </ClientPageHeader>

    <LivePreflightPanel
      v-reveal="'section'"
      :checks="preflight.checks.value"
      :refreshing="preflight.refreshing.value"
      :error="preflight.error.value"
      :checked-at="preflight.checkedAt.value"
      @refresh="preflight.refresh"
      @navigate="navigateCheck"
    />

    <div ref="settingsPanel">
      <Tabs
        v-model="activeTab"
        class="w-full"
      >
        <TabsList class="inline-flex flex-wrap gap-1">
          <TabsTrigger
            value="control"
            class="gap-1.5"
          >
            <Radio class="size-3.5" />
            直播控制
          </TabsTrigger>
          <TabsTrigger
            value="obs"
            class="gap-1.5"
          >
            <Monitor class="size-3.5" />
            OBS 与统计
          </TabsTrigger>
          <TabsTrigger
            value="moderation"
            class="gap-1.5"
          >
            <Shield class="size-3.5" />
            场控与房管
          </TabsTrigger>
          <TabsTrigger
            value="dynamic"
            class="gap-1.5"
          >
            <Send class="size-3.5" />
            动态与联动
          </TabsTrigger>
          <TabsTrigger
            value="tianxuan"
            class="gap-1.5"
          >
            <Sparkles class="size-3.5" />
            天选时刻
          </TabsTrigger>
          <TabsTrigger
            value="clip"
            class="gap-1.5"
          >
            <Scissors class="size-3.5" />
            高光切片
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="control"
          class="pt-3 space-y-3 client-readable"
        >
          <LiveControlPanel
            v-reveal="'section'"
            :control="control"
          />
          <LiveStreamInfo
            v-reveal="'section'"
            :control="control"
          />
        </TabsContent>

        <TabsContent
          value="obs"
          class="pt-3 client-readable"
        >
          <ObsControlPanel
            v-reveal="'section'"
            :control="control"
          />
        </TabsContent>

        <TabsContent
          value="moderation"
          class="pt-3 client-readable"
        >
          <RoomModerationPanel v-reveal="'section'" />
        </TabsContent>

        <TabsContent
          value="dynamic"
          class="pt-3 client-readable"
        >
          <BiliDynamicPanel v-reveal="'section'" />
        </TabsContent>

        <TabsContent
          value="tianxuan"
          class="pt-3 client-readable"
        >
          <TianxuanPanel v-reveal="'section'" />
        </TabsContent>

        <TabsContent
          value="clip"
          class="pt-3 client-readable"
        >
          <StreamReplayClipPanel v-reveal="'section'" />
        </TabsContent>
      </Tabs>
    </div>

    <!-- 人脸认证弹窗 -->
    <FaceAuthModal :control="control" />
  </div>
</template>
