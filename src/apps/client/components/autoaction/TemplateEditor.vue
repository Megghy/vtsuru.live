<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { Code, Info, List } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { EventDataTypes } from '@/api/generated/model'
import { evaluateTemplateExpressions } from '@/apps/client/store/autoAction/expressionEvaluator'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { buildExecutionContext } from '@/apps/client/store/autoAction/utils'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Separator } from '@/shared/ui/separator'
import { Textarea } from '@/shared/ui/textarea'

import type { Placeholder } from './placeholders'
import { getPlaceholdersForTrigger } from './placeholders'
import TemplateHelper from './TemplateHelper.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    triggerType: TriggerType
    placeholder?: string
    checkLength?: boolean
    extraPlaceholders?: Placeholder[]
  }>(),
  {
    placeholder: '输入模板内容，多行时每次按模式选取其中一条；点击右侧变量可快速插入',
    checkLength: false,
    extraPlaceholders: undefined,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const mergedPlaceholders = computed(() => {
  const base = getPlaceholdersForTrigger(props.triggerType)
  if (!props.extraPlaceholders?.length) return base
  const combined = [...props.extraPlaceholders, ...base]
  return Array.from(new Map(combined.map((item) => [item.name, item])).values())
})

function buildPreviewPayload(triggerType: TriggerType) {
  const baseEvent = {
    msg: '早安主播',
    time: 1713542400,
    num: 1,
    price: 50,
    guard_level: 3,
    uname: '测试用户',
    uface: 'https://example.com/test.jpg',
    uid: 12345,
    ouid: '1234567890',
    type: EventDataTypes.Message,
    open_id: '1234567890',
    fans_medal_level: 10,
    fans_medal_name: '测试粉丝勋章',
    fans_medal_wearing_status: true,
  }

  switch (triggerType) {
    case TriggerType.GIFT:
      return {
        event: { ...baseEvent, type: EventDataTypes.Gift, msg: '小花花', num: 5, price: 50 },
      }
    case TriggerType.SUPER_CHAT:
      return {
        event: { ...baseEvent, type: EventDataTypes.SC, msg: '主播加油', price: 50 },
      }
    case TriggerType.GUARD:
      return {
        event: { ...baseEvent, type: EventDataTypes.Guard, msg: '舰长', price: 198, guard_level: 3 },
        extra: {
          guard: {
            level: 3,
            levelName: '舰长',
            giftCode: 'GUARD-DEMO-8888',
            giftCodeRemaining: 12,
          },
        },
      }
    case TriggerType.CHECK_IN_SUCCESS:
    case TriggerType.CHECK_IN_DUPLICATE:
      return {
        event: baseEvent,
        extra: {
          checkin: {
            points: 20,
            consecutiveDays: 5,
            todayRank: 3,
            time: new Date().toLocaleTimeString(),
          },
          live: {
            isLive: true,
            elapsedMinutes: 15,
          },
        },
      }
    case TriggerType.POINT_REDEEM:
      return {
        event: { ...baseEvent, type: EventDataTypes.Gift, msg: '测试整活道具', num: 1, price: 100 },
        extra: {
          order: {
            id: 99999,
            goodsId: 1,
            goodsName: '测试整活道具',
            count: 1,
            point: 100,
            isFree: false,
            remark: '请主播摆个造型',
          },
        },
      }
    case TriggerType.SONG_REQUEST:
    case TriggerType.SONG_START:
      return {
        event: { ...baseEvent, type: EventDataTypes.Message, msg: '晴天' },
        extra: {
          song: {
            name: '晴天',
            singer: '周杰伦',
            requester: '测试观众',
            index: 1,
          },
        },
      }
    default:
      return { event: baseEvent }
  }
}

const showLivePreview = ref(true)
const showSyntaxModal = ref(false)
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const inputInst = ref<{ $el?: HTMLElement } | HTMLTextAreaElement | null>(null)

function countGraphemes(value: string) {
  return [...segmenter.segment(value)].length
}

const MAX_LENGTH = 40
const WARNING_THRESHOLD = 32

function evaluateTemplateForUI(template: string): string {
  const { event, extra } = buildPreviewPayload(props.triggerType)
  const executionContext = buildExecutionContext(event, undefined, props.triggerType, extra, { dryRun: true })

  try {
    return evaluateTemplateExpressions(template, executionContext)
  } catch (error) {
    return `[预览错误: ${(error as Error).message}]`
  }
}

const evaluatedTemplateResult = ref('')

const updatePreview = useDebounceFn(() => {
  if (!props.modelValue || !showLivePreview.value) {
    evaluatedTemplateResult.value = ''
    return
  }
  evaluatedTemplateResult.value = evaluateTemplateForUI(props.modelValue)
}, 200)

watch(() => [props.modelValue, showLivePreview.value, props.triggerType], updatePreview, {
  immediate: true,
})

const isEmptyTemplate = computed(() => !props.modelValue?.trim())

const previewLines = computed(() =>
  evaluatedTemplateResult.value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0),
)

const lengthStatus = computed(() => {
  if (isEmptyTemplate.value || !props.checkLength || !showLivePreview.value) {
    return { status: 'normal' as const, message: '' }
  }
  const formattedText = evaluatedTemplateResult.value
  if (!formattedText || formattedText.startsWith('[预览错误:')) {
    return { status: 'normal' as const, message: '' }
  }

  const lines = previewLines.value
  if (lines.length === 0) return { status: 'normal' as const, message: '' }

  let maxLen = 0
  let longestLineIdx = 0
  lines.forEach((line, idx) => {
    const len = countGraphemes(line)
    if (len > maxLen) {
      maxLen = len
      longestLineIdx = idx
    }
  })

  const prefix = lines.length > 1 ? `第 ${longestLineIdx + 1} 行预览长度` : '预览长度'
  if (maxLen > MAX_LENGTH) {
    return { status: 'error' as const, message: `${prefix}超出 B 站弹幕限制（${maxLen}/${MAX_LENGTH} 字）` }
  }
  if (maxLen >= WARNING_THRESHOLD) {
    return { status: 'warning' as const, message: `${prefix}接近弹幕上限（${maxLen}/${MAX_LENGTH} 字）` }
  }
  return { status: 'normal' as const, message: '' }
})

function resolveTextareaEl(): HTMLTextAreaElement | null {
  const inst = inputInst.value
  if (!inst) return null
  if (inst instanceof HTMLTextAreaElement) return inst
  if (inst.$el instanceof HTMLTextAreaElement) return inst.$el
  return inst.$el?.querySelector('textarea') ?? null
}

function handleVariableInsert(text: string) {
  const inputEl = resolveTextareaEl()
  let nextVal = props.modelValue || ''

  if (inputEl) {
    const start = inputEl.selectionStart ?? nextVal.length
    const end = inputEl.selectionEnd ?? nextVal.length
    nextVal = nextVal.substring(0, start) + text + nextVal.substring(end)
    emit('update:modelValue', nextVal)

    void nextTick(() => {
      inputEl.focus()
      inputEl.setSelectionRange(start + text.length, start + text.length)
    })
  } else {
    emit('update:modelValue', nextVal + text)
  }
}

function copySyntaxSnippet(snippet: string) {
  navigator.clipboard
    .writeText(snippet)
    .then(() => toast.success('已复制'))
    .catch(() => {})
}
</script>

<template>
  <div class="@container space-y-2">
    <div class="grid grid-cols-1 @[520px]:grid-cols-12 gap-3 items-start">
      <div class="@[520px]:col-span-7 flex flex-col gap-2 min-w-0">
        <Alert
          v-if="checkLength && lengthStatus.message && lengthStatus.status !== 'normal'"
          size="sm"
          :variant="lengthStatus.status === 'error' ? 'destructive' : 'warning'"
        >
          <AlertDescription class="m-0">{{ lengthStatus.message }}</AlertDescription>
        </Alert>

        <Textarea
          ref="inputInst"
          :model-value="modelValue"
          :placeholder="placeholder"
          class="min-h-[92px] font-mono text-xs leading-relaxed"
          @update:model-value="emit('update:modelValue', String($event ?? ''))"
        />

        <!-- 轻量单层预览条 -->
        <div
          v-if="showLivePreview"
          class="bg-muted/25 rounded-md border border-border/70 px-2.5 py-1.5 space-y-1"
        >
          <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span class="inline-flex items-center gap-1">
              <List class="size-3" />
              效果预览
            </span>
            <div class="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                class="h-5 px-1.5 text-[11px] text-muted-foreground"
                @click="showLivePreview = false"
              >
                隐藏
              </Button>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                class="h-5 px-1.5 text-[11px] text-muted-foreground gap-1"
                @click="showSyntaxModal = true"
              >
                <Info class="size-3" />
                语法
              </Button>
            </div>
          </div>

          <div class="break-all space-y-0.5">
            <template v-if="previewLines.length > 0">
              <div
                v-for="(line, idx) in previewLines"
                :key="idx"
                class="text-xs font-sans text-foreground flex items-baseline gap-2"
              >
                <span
                  v-if="previewLines.length > 1"
                  class="text-[11px] text-muted-foreground tabular-nums shrink-0"
                >
                  #{{ idx + 1 }}
                </span>
                <span class="flex-1">{{ line }}</span>
                <span
                  v-if="checkLength"
                  class="text-[11px] tabular-nums shrink-0"
                  :class="countGraphemes(line) > MAX_LENGTH ? 'text-destructive font-semibold' : 'text-muted-foreground'"
                >
                  {{ countGraphemes(line) }}/{{ MAX_LENGTH }}
                </span>
              </div>
            </template>
            <span
              v-else
              class="text-xs text-muted-foreground/70"
            >
              输入内容后在此预览实际效果
            </span>
          </div>
        </div>

        <div
          v-else
          class="flex items-center justify-between gap-2"
        >
          <Button
            type="button"
            size="xs"
            variant="ghost"
            class="gap-1 px-1.5 text-muted-foreground"
            @click="showLivePreview = true"
          >
            <Code class="size-3.5" />
            显示预览
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            class="gap-1 px-1.5 text-muted-foreground"
            @click="showSyntaxModal = true"
          >
            <Info class="size-3.5" />
            语法说明
          </Button>
        </div>
      </div>

      <div class="@[520px]:col-span-5 min-w-0">
        <TemplateHelper
          :placeholders="mergedPlaceholders"
          @insert="handleVariableInsert"
        />
      </div>
    </div>

    <Dialog v-model:open="showSyntaxModal">
      <DialogContent class="max-w-xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle class="text-sm">模板语法与变量说明</DialogTitle>
        </DialogHeader>
        <ScrollArea class="h-[55vh] pr-3 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <div class="space-y-3 text-xs">
            <Alert>
              <AlertTitle class="text-xs font-semibold mb-1">基础插值与 JS 表达式</AlertTitle>
              <AlertDescription class="space-y-1.5 text-xs">
                <div>1. 变量插值：<code v-pre class="px-1 rounded bg-muted">{{user.name}}</code></div>
                <div>
                  2. 表达式求值：<code v-pre class="px-1 rounded bg-muted">{{js: user.guardLevel > 0 ? '舰长' : '观众'}}</code>
                </div>
                <div>
                  3. 自定义变量：通过「变量操作」步骤写入后，可直接引用 <code v-pre class="px-1 rounded bg-muted">{{vars.xxx}}</code> 或 <code v-pre class="px-1 rounded bg-muted">{{storage.xxx}}</code>
                </div>
              </AlertDescription>
            </Alert>

            <Separator />

            <div class="space-y-1.5">
              <div class="font-semibold text-foreground">当前触发器可用变量</div>
              <div
                v-for="ph in mergedPlaceholders"
                :key="ph.name"
                class="flex items-center justify-between gap-2 py-1 border-b border-border/40"
              >
                <div class="min-w-0">
                  <code class="bg-muted px-1.5 py-0.5 rounded text-[11px] font-mono mr-1.5">{{ ph.name }}</code>
                  <span class="text-muted-foreground">{{ ph.description }}</span>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  @click="copySyntaxSnippet(ph.name)"
                >
                  复制
                </Button>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  </div>
</template>
