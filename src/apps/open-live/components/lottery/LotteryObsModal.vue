<script setup lang="ts">
import Copy24Regular from '@vicons/fluent/es/Copy24Regular'
import Open24Regular from '@vicons/fluent/es/Open24Regular'
import { computed, ref } from 'vue'

import ObsLotteryContentEditor from '@/apps/obs/components/studio/ObsLotteryContentEditor.vue'
import ObsWidgetStudio, { type StudioFrameOption } from '@/apps/obs/components/studio/ObsWidgetStudio.vue'
import LiveLotteryOBS from '@/apps/obs/pages/LiveLotteryOBS.vue'
import {
  buildLotteryObsUrl,
  type LotteryObsMode,
  type LotteryObsStyle,
} from '@/apps/open-live/components/lottery/lotteryUtils'
import { CURRENT_HOST } from '@/shared/config'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/shared/ui/accordion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { copyToClipboard } from '@/shared/utils'

const props = defineProps<{
  show: boolean
  code?: string
  userId?: number | string | null
}>()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
}>()

const numericUserId = computed(() => {
  const n = Number(props.userId)
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0
})

const demoState = ref<'waiting' | 'drawing' | 'result'>('result')

const lotteryFrameOptions: StudioFrameOption[] = [
  { key: 'card', label: '竖卡 300×440', class: 'w-[300px] h-[440px]' },
  { key: 'banner', label: '横条 640×64', class: 'w-[640px] h-[64px]' },
  { key: 'compact', label: '胶囊 240×76', class: 'w-[240px] h-[76px]' },
  { key: 'grid', label: '网格 400×300', class: 'w-[400px] h-[300px]' },
]

const lotteryVariantOptions = [
  { value: 'card', label: '卡片' },
  { value: 'banner', label: '横条' },
  { value: 'compact', label: '胶囊' },
  { value: 'grid', label: '网格' },
]

// 无登录 userId 时（开放直播纯 code 匿名场景）的轻量 URL 覆写模式
const selectedMode = ref<LotteryObsMode>('card')
const selectedStyle = ref<LotteryObsStyle>('slate')

const modeOptions: Array<{ value: LotteryObsMode; label: string; desc: string }> = [
  { value: 'card', label: '标准卡片', desc: '侧边栏' },
  { value: 'banner', label: '横向长条', desc: '顶底栏' },
  { value: 'compact', label: '悬浮胶囊', desc: '小挂件' },
  { value: 'grid', label: '舞台网格', desc: '多列墙' },
]

const styleOptions: Array<{ value: LotteryObsStyle; label: string; desc: string }> = [
  { value: 'slate', label: '深色毛玻璃', desc: '推荐' },
  { value: 'transparent', label: '纯文字描边', desc: '无底框' },
  { value: 'champagne', label: '经典高对比', desc: '高可读' },
  { value: 'classic', label: '经典卡片', desc: '兼容' },
]

const showModel = computed({
  get: () => props.show,
  set: (value) => emit('update:show', value),
})

const url = computed(() =>
  buildLotteryObsUrl(CURRENT_HOST, props.userId, props.code, selectedStyle.value, selectedMode.value),
)

const recommendedSize = computed(() => {
  switch (selectedMode.value) {
    case 'banner':
      return { width: '680px', height: '64px', text: '宽 680px，高 64px（适合贴在画面顶部或底部）' }
    case 'compact':
      return { width: '240px', height: '76px', text: '宽 240px，高 76px（适合贴在角落作为微型小挂件）' }
    case 'grid':
      return { width: '400px', height: '300px', text: '宽 400px，高 300px（适合切屏到大舞台头像墙）' }
    case 'card':
    default:
      return { width: '300px', height: '440px', text: '宽 300px，高 440px（适合贴在左/右侧边栏）' }
  }
})

const previewBoxStyle = computed(() => {
  switch (selectedMode.value) {
    case 'banner':
      return { width: '100%', maxWidth: '380px', height: '64px' }
    case 'compact':
      return { width: '240px', height: '76px' }
    case 'grid':
      return { width: '100%', maxWidth: '340px', height: '260px' }
    case 'card':
    default:
      return { width: '280px', height: '380px' }
  }
})
</script>

<template>
  <Dialog v-model:open="showModel">
    <DialogContent
      class="max-h-[92vh] overflow-hidden flex flex-col p-5"
      :class="numericUserId > 0 ? 'max-w-[1180px] w-[96vw]' : 'max-w-[860px]'"
    >
      <DialogHeader class="flex flex-row items-center justify-between pb-2 border-b">
        <DialogTitle class="text-base">OBS 抽奖组件外观与链接</DialogTitle>
        <Button
          v-if="numericUserId <= 0 && url"
          as="a"
          variant="outline"
          target="_blank"
          :href="url"
          class="mr-6 gap-1"
        >
          <Open24Regular class="size-4" />
          浏览
        </Button>
      </DialogHeader>

      <!-- 已登录账号模式：完整多 Profile 外观工作台 -->
      <div
        v-if="numericUserId > 0"
        class="overflow-y-auto flex-1 min-h-0 pt-3 pr-1"
      >
        <ObsWidgetStudio
          module-id="live-lottery"
          obs-path="obs/live-lottery"
          :user-id="numericUserId"
          title="直播抽奖 OBS 外观配置"
          :frame-options="lotteryFrameOptions"
          default-frame="card"
          :variant-options="lotteryVariantOptions"
          recommended-size="推荐 OBS 来源尺寸：竖卡 300×440 / 横条 640×64 / 胶囊 240×76"
        >
          <template #toolbar>
            <ToggleGroup
              v-model="demoState"
              type="single"
              size="xs"
            >
              <ToggleGroupItem value="waiting">等待中</ToggleGroupItem>
              <ToggleGroupItem value="drawing">抽取中</ToggleGroupItem>
              <ToggleGroupItem value="result">已开奖</ToggleGroupItem>
            </ToggleGroup>
          </template>

          <template #content="{ config }">
            <ObsLotteryContentEditor v-model="config.content" />
          </template>

          <template #default="{ config, demoMode }">
            <LiveLotteryOBS
              :id="numericUserId"
              :code="code"
              :preview-config="config"
              :demo-mode="demoMode"
              :demo-state="demoState"
            />
          </template>
        </ObsWidgetStudio>
      </div>

      <!-- 开放直播匿名 code 模式：轻量 URL 链接配置 -->
      <div
        v-else
        class="overflow-y-auto max-h-[calc(90vh-110px)] -mx-1 pl-1 pr-2 pb-1 pt-4"
      >
        <div class="grid grid-cols-[minmax(320px,1fr)_300px] gap-6 items-start max-[720px]:grid-cols-1">
          <div class="flex flex-col gap-4 min-w-0">
            <Alert
              size="sm"
              class="bg-muted/50 border-muted"
            >
              <AlertDescription> 将抽奖等待队列与中奖揭榜结果实时展示在 OBS 浏览器源中。 </AlertDescription>
            </Alert>

            <div class="flex flex-col gap-2">
              <div class="text-[13px] font-medium text-foreground">显示版型</div>
              <div class="grid grid-cols-2 gap-1.5 w-full">
                <Button
                  v-for="opt in modeOptions"
                  :key="opt.value"
                  variant="outline"
                  class="flex-between py-1.5 px-2.5 h-auto font-normal"
                  :class="{
                    'bg-[var(--brand-soft,rgba(56,189,248,0.12))] border-[var(--brand,#38bdf8)] text-[var(--brand,#38bdf8)] font-semibold':
                      selectedMode === opt.value,
                  }"
                  @click="selectedMode = opt.value"
                >
                  <span class="text-xs">{{ opt.label }}</span>
                  <span class="text-[10px] text-muted-foreground bg-muted py-px px-1.5 rounded">{{ opt.desc }}</span>
                </Button>
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <div class="text-[13px] font-medium text-foreground">视觉风格</div>
              <div class="grid grid-cols-2 gap-1.5 w-full">
                <Button
                  v-for="opt in styleOptions"
                  :key="opt.value"
                  variant="outline"
                  class="flex-between py-1.5 px-2.5 h-auto font-normal"
                  :class="{
                    'bg-[var(--brand-soft,rgba(56,189,248,0.12))] border-[var(--brand,#38bdf8)] text-[var(--brand,#38bdf8)] font-semibold':
                      selectedStyle === opt.value,
                  }"
                  @click="selectedStyle = opt.value"
                >
                  <span class="text-xs">{{ opt.label }}</span>
                  <span class="text-[10px] text-muted-foreground bg-muted py-px px-1.5 rounded">{{ opt.desc }}</span>
                </Button>
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <div class="text-[13px] font-medium text-foreground">OBS 浏览器源链接</div>
              <Alert
                v-if="!url"
                size="sm"
                variant="warning"
              >
                <AlertDescription class="text-amber-700 dark:text-amber-400">
                  未获取到用户信息，无法生成 OBS 链接。请先登录，或通过幻星平台打开本页。
                </AlertDescription>
              </Alert>
              <div
                v-else
                class="flex items-center gap-2"
              >
                <Input
                  :model-value="url"
                  readonly
                  class="font-mono"
                />
                <Button
                  class="shrink-0 gap-1.5"
                  @click="copyToClipboard(url)"
                >
                  <Copy24Regular class="size-4" />
                  复制
                </Button>
              </div>
            </div>

            <Accordion
              type="single"
              collapsible
              class="border rounded-md px-3 text-xs"
            >
              <AccordionItem
                value="help"
                class="border-none"
              >
                <AccordionTrigger class="py-2 text-xs hover:no-underline"> OBS 使用说明 </AccordionTrigger>
                <AccordionContent class="text-muted-foreground text-xs pb-3 space-y-1">
                  <p>1. 在 OBS 来源中添加一个新的「浏览器」源。</p>
                  <p>2. 将上方链接复制并粘贴到「URL」栏中。</p>
                  <p>3. 当前推荐尺寸：{{ recommendedSize.text }}。</p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>

          <div class="flex flex-col items-center gap-2">
            <div class="text-xs text-muted-foreground text-center">
              实时预览 ({{ recommendedSize.width }} × {{ recommendedSize.height }})
            </div>
            <div
              class="w-full h-[400px] flex-center border border-dashed border-border rounded-lg bg-muted p-3 box-border"
            >
              <div
                class="relative overflow-hidden transition"
                :style="previewBoxStyle"
              >
                <LiveLotteryOBS
                  :code="code"
                  :id="userId"
                  :theme-style="selectedStyle"
                  :mode="selectedMode"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
