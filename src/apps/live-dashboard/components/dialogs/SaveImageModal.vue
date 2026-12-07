<script setup lang="ts">
import { snapdom } from '@zumer/snapdom'
import { saveAs } from 'file-saver'
import { computed, ref } from 'vue'

import { useAccount } from '@/api/account'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { useMessage } from '@/shared/utils'

import { PAID_TYPES } from '../../core/types'
import { useDashboardUi } from '../../store/ui'
import DanmakuRow from '../danmaku/DanmakuRow.vue'
import PaidCard from '../events/PaidCard.vue'

const message = useMessage()

const ui = useDashboardUi()
const account = useAccount()
const targetRef = ref<HTMLElement>()
const busy = ref(false)

const options = usePersistedStorage('vtsuru:settings:live-dashboard:image', {
  width: 480,
  showMedal: true,
  blurName: false,
  blurAvatar: false,
  ignoreRead: true,
  watermark: true,
  padding: true,
  background: 'transparent' as 'transparent' | 'white' | 'black',
})

const target = computed(() => ui.imageTarget)
const singleEvent = computed(() => (target.value?.kind === 'single' ? target.value.event : null))
const longEvents = computed(() => (target.value?.kind === 'long' ? target.value.events : []))
const longTotalPrice = computed(() =>
  Math.round(longEvents.value.reduce((sum, ev) => sum + (PAID_TYPES.has(ev.type) ? ev.price : 0), 0) * 100) / 100,
)

const BACKGROUND = { transparent: null, white: '#ffffff', black: '#000000' } as const
const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

const watermarkTime = computed(() => {
  const ts = singleEvent.value?.time ?? longEvents.value[0]?.time ?? Date.now()
  return new Date(ts).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

async function render() {
  return snapdom.toBlob(targetRef.value!, {
    type: 'png',
    backgroundColor: BACKGROUND[options.value.background],
    dpr: 2,
  })
}

async function exec(action: (blob: Blob) => Promise<void> | void) {
  busy.value = true
  try {
    await action(await render())
  } catch (error) {
    console.error(error)
    message.error('生成图片失败')
  } finally {
    busy.value = false
  }
}

const save = () =>
  exec((blob) => {
    if (target.value?.kind === 'single') {
      const ev = target.value.event
      saveAs(blob, `vtsuru-dashboard-${ev.type}-${ev.uid || ev.ouid}-${ev.time}.png`)
      return
    }
    saveAs(blob, `vtsuru-dashboard-long-${Date.now()}.png`)
  })

const copy = () =>
  exec(async (blob) => {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    message.success('已复制到剪贴板')
  })
</script>

<template>
  <Dialog
    :open="!!target"
    @update:open="(v: boolean) => !v && (ui.imageTarget = null)"
  >
    <DialogContent class="max-w-[min(760px,96vw)]">
      <DialogHeader>
        <DialogTitle>{{ target?.kind === 'long' ? '保存列表长图' : '保存为图片' }}</DialogTitle>
      </DialogHeader>
      <div
        v-if="target"
        class="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4"
      >
        <div class="image-dialog__stage max-h-[65vh] overflow-auto p-3 rounded-md scrollbar-thin">
          <div
            ref="targetRef"
            class="image-target box-border mx-auto"
            :class="{
              'image-target--pad': options.padding,
              'image-target--no-medal': !options.showMedal,
              'image-target--blur-name': options.blurName,
              'image-target--blur-avatar': options.blurAvatar,
            }"
            :style="{ width: `${options.width}px` }"
          >
            <template v-if="target.kind === 'single'">
              <PaidCard
                v-if="PAID_TYPES.has(target.event.type)"
                :event="target.event"
                :ignore-read="options.ignoreRead"
              />
              <DanmakuRow
                v-else
                :event="target.event"
                :ignore-read="options.ignoreRead"
              />
            </template>

            <div
              v-else
              class="rounded-md border border-border bg-card overflow-hidden"
            >
              <div class="flex-between gap-2 border-b border-border bg-muted/40 px-3 py-2 text-xs">
                <span class="font-semibold text-foreground">{{ target.title }}</span>
                <span class="text-[11px] text-muted-foreground tabular-nums">
                  共 {{ target.events.length }} 条
                  <template v-if="longTotalPrice > 0"> · 合计 ¥{{ longTotalPrice.toFixed(1) }}</template>
                </span>
              </div>
              <div class="py-1">
                <template
                  v-for="ev in target.events"
                  :key="ev.key"
                >
                  <PaidCard
                    v-if="PAID_TYPES.has(ev.type)"
                    :event="ev"
                    :ignore-read="options.ignoreRead"
                  />
                  <DanmakuRow
                    v-else
                    :event="ev"
                    :ignore-read="options.ignoreRead"
                  />
                </template>
              </div>
            </div>

            <div
              v-if="options.watermark"
              class="flex gap-2 justify-end mt-1.5 px-1.5 text-[11px] text-muted-foreground"
            >
              <span>VTsuru</span>
              <span>{{ account.name || '' }}</span>
              <span>{{ watermarkTime }}</span>
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <FormField
            label="宽度"
            :extra="`${options.width}px`"
          >
            <Slider
              :model-value="[options.width]"
              :min="300"
              :max="640"
              :step="10"
              @update:model-value="(val) => val && (options.width = val[0])"
            />
          </FormField>
          <SettingRow
            variant="none"
            title="粉丝勋章"
          >
            <Switch v-model="options.showMedal" />
          </SettingRow>
          <SettingRow
            variant="none"
            title="模糊用户名"
          >
            <Switch v-model="options.blurName" />
          </SettingRow>
          <SettingRow
            variant="none"
            title="模糊头像"
          >
            <Switch v-model="options.blurAvatar" />
          </SettingRow>
          <SettingRow
            variant="none"
            title="忽略已读状态"
          >
            <Switch v-model="options.ignoreRead" />
          </SettingRow>
          <SettingRow
            variant="none"
            title="水印"
          >
            <Switch v-model="options.watermark" />
          </SettingRow>
          <SettingRow
            variant="none"
            title="额外留白"
          >
            <Switch v-model="options.padding" />
          </SettingRow>
          <div class="flex items-center gap-1 mt-1">
            <Button
              v-for="mode in ['transparent', 'white', 'black'] as const"
              :key="mode"
              :variant="options.background === mode ? 'default' : 'outline'"
              class="flex-1 px-1"
              @click="options.background = mode"
            >
              {{ mode === 'transparent' ? '透明' : mode === 'white' ? '白色' : '黑色' }}
            </Button>
          </div>
        </div>
      </div>
      <DialogFooter>
        <div class="flex justify-end gap-2 w-full">
          <Button
            v-if="canCopy"
            variant="outline"
            :disabled="busy"
            @click="copy"
          >
            复制到剪贴板
          </Button>
          <Button
            :disabled="busy"
            @click="save"
          >
            保存图片
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.image-dialog__stage {
  background: repeating-conic-gradient(var(--muted) 0% 25%, transparent 0% 50%) 50% / 16px 16px;
}
.image-target--pad {
  padding: 16px;
}

.image-target--no-medal :deep(.medal) {
  display: none;
}

.image-target--blur-name :deep(.dm-name),
.image-target--blur-name :deep(.paid__name) {
  filter: blur(5px);
}

.image-target--blur-avatar :deep(.dm-avatar),
.image-target--blur-avatar :deep(.paid__avatar) {
  filter: blur(4px);
}
</style>
