<script setup lang="ts">
import { Copy, ExternalLink } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { QuestionDisplayShadow } from '@/api/generated/model'
import QuestionDisplayCard from '@/domains/obs-widgets/components/QuestionDisplayCard.vue'
import { CURRENT_HOST } from '@/shared/config'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { normalizeQuestionDisplaySetting } from '@/shared/questionDisplay'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { copyToClipboard, useMessage } from '@/shared/utils'
import { useQuestionBox } from '@/domains/question-box/useQuestionBox'

type QuestionObsStylePreset = 'default' | 'bare-stroke' | 'bare-soft' | 'transparent'

const STYLE_OPTIONS: Array<{ value: QuestionObsStylePreset; label: string }> = [
  { value: 'default', label: '默认卡片' },
  { value: 'bare-stroke', label: '纯文字描边' },
  { value: 'bare-soft', label: '纯文字柔影' },
  { value: 'transparent', label: '纯透明' },
]

const show = defineModel<boolean>('show', { required: true })
const accountInfo = useAccount()
const questionBox = useQuestionBox()
const router = useRouter()
const message = useMessage()

const savedCardSize = usePersistedStorage('Settings.QuestionDisplay.CardSize', { width: 720, height: 480 })
const selectedStyle = ref<QuestionObsStylePreset>('default')
const setting = computed(() => {
  const base = normalizeQuestionDisplaySetting(accountInfo.value?.settings?.questionDisplay)
  if (selectedStyle.value === 'default') return base
  return {
    ...base,
    backgroundOpacity: 0,
    borderWidth: 0,
    borderRadius: 0,
    shadow: QuestionDisplayShadow.None,
    textShadow: selectedStyle.value === 'bare-soft' ? QuestionDisplayShadow.Soft : QuestionDisplayShadow.Strong,
    fontColor: 'FFFFFF',
  }
})
const obsUrl = computed(() =>
  buildObsSourceUrl({
    path: 'obs/question-display',
    host: CURRENT_HOST,
    credential: 'public-id',
    userId: accountInfo.value?.id,
    params: selectedStyle.value === 'default' ? undefined : { style: selectedStyle.value },
  }),
)
const previewStyle = computed(() => ({ aspectRatio: `${savedCardSize.value.width} / ${savedCardSize.value.height}` }))

async function copyUrl() {
  if (!obsUrl.value) {
    message.error('请先登录后再复制 OBS 源链接')
    return
  }
  await copyToClipboard(obsUrl.value)
  message.success('已复制 OBS 源链接')
}

function openWorkbench() {
  show.value = false
  void router.push({ name: 'question-display' })
}
</script>

<template>
  <Dialog v-model:open="show">
    <DialogContent class="max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-thin">
      <DialogHeader>
        <DialogTitle class="text-sm">OBS 提问展示</DialogTitle>
      </DialogHeader>

      <div class="grid grid-cols-1 sm:grid-cols-5 gap-5 items-center py-2">
        <div class="sm:col-span-3 flex flex-col items-center gap-2 text-xs text-muted-foreground">
          <div
            class="w-full overflow-hidden bg-inset border border-border rounded-md"
            :style="previewStyle"
          >
            <QuestionDisplayCard
              :question="questionBox.displayQuestion"
              :setting="setting"
              :status="questionBox.displayQuestion ? 'ready' : 'empty'"
            />
          </div>
          <span class="text-[11px] tabular-nums">推荐尺寸：{{ savedCardSize.width }} × {{ savedCardSize.height }}</span>
        </div>

        <div class="sm:col-span-2 space-y-3">
          <FormField label="显示样式">
            <ToggleGroup
              v-model="selectedStyle"
              type="single"
              size="xs"
              class="w-full grid grid-cols-2"
            >
              <ToggleGroupItem
                v-for="opt in STYLE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <FormField label="OBS 源链接">
            <Input
              readonly
              :model-value="obsUrl"
              placeholder="登录后可复制 OBS 源链接"
              class="font-mono"
            />
          </FormField>
          <Button
            class="w-full gap-1.5"
            @click="copyUrl"
          >
            <Copy class="size-3.5" />
            复制 OBS 源链接
          </Button>
          <Button
            variant="outline"
            class="w-full gap-1.5"
            @click="openWorkbench"
          >
            <ExternalLink class="size-3.5" />
            打开独立设置页
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
