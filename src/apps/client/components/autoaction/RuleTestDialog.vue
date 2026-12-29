<script setup lang="ts">
import { AlertCircle, CheckCircle2, FlaskConical, Play, Send } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { formatClientError, getClientErrorMessage } from '@/apps/client/utils/clientError'

import type { TestSingleActionOptions } from '@/apps/client/store/autoAction/actionTesting'
import { getTriggerMeta } from '@/apps/client/store/autoAction/registry'
import type { AutoActionRule, RuleExecutionResult } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'

import StepTraceNode from './StepTraceNode.vue'

const props = defineProps<{
  open: boolean
  rule: AutoActionRule | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'tested', result: RuleExecutionResult): void
}>()

const autoActionStore = useAutoAction()

const mock = reactive({
  uname: '测试观众',
  uid: 10004,
  msg: '测试弹幕消息',
  giftName: '小花花',
  giftNum: 5,
  giftPrice: 10,
  guardLevel: '3',
  scPrice: 50,
  scMsg: '主播加油',
  hasMedal: true,
  medalLevel: 12,
  goodsId: 1,
  goodsName: '测试整活道具',
  point: 100,
  count: 1,
  isFree: false,
  checkInPoints: 20,
  consecutiveDays: 5,
  todayRank: 3,
  elapsedMinutes: 15,
  songName: '晴天',
  singer: '周杰伦',
  queueCount: 4,
})

const running = ref(false)
const lastResult = ref<RuleExecutionResult | null>(null)
const lastWasDryRun = ref(true)
let testRunSeq = 0

const triggerMeta = computed(() => (props.rule ? getTriggerMeta(props.rule.triggerType) : null))

watch(
  () => [props.open, props.rule?.id],
  ([isOpen]) => {
    testRunSeq++
    running.value = false
    if (isOpen && props.rule) {
      if (
        props.rule.triggerType === TriggerType.DANMAKU &&
        props.rule.triggerConfig.keywords &&
        props.rule.triggerConfig.keywords.length > 0
      ) {
        mock.msg = props.rule.triggerConfig.keywords[0]
      } else {
        mock.msg = '测试弹幕消息'
      }
      void runTest(true)
    } else {
      lastResult.value = null
    }
  },
)

function buildTestPayload(): Omit<TestSingleActionOptions, 'dryRun'> {
  if (!props.rule) return {}
  const tt = props.rule.triggerType
  const baseEvent = {
    uname: mock.uname,
    uid: mock.uid,
    ouid: String(mock.uid),
    fans_medal_wearing_status: mock.hasMedal,
    fans_medal_level: mock.hasMedal ? mock.medalLevel : 0,
    fans_medal_name: mock.hasMedal ? '粉丝牌' : '',
    guard_level: tt === TriggerType.GUARD ? Number(mock.guardLevel) : 0,
  }

  switch (tt) {
    case TriggerType.DANMAKU:
      return { mockEvent: { ...baseEvent, msg: mock.msg } }
    case TriggerType.GIFT:
      return { mockEvent: { ...baseEvent, msg: mock.giftName, num: mock.giftNum, price: mock.giftPrice } }
    case TriggerType.GUARD:
      return { mockEvent: { ...baseEvent, guard_level: Number(mock.guardLevel), num: 1, price: 198 } }
    case TriggerType.SUPER_CHAT:
      return { mockEvent: { ...baseEvent, price: mock.scPrice, msg: mock.scMsg } }
    case TriggerType.POINT_REDEEM:
      return {
        mockEvent: baseEvent,
        mockPointOrder: {
          OrderId: 9999,
          GoodsId: mock.goodsId,
          GoodsName: mock.goodsName,
          Point: mock.isFree ? 0 : mock.point,
          Count: mock.count,
          IsFree: mock.isFree,
          BuyerName: mock.uname,
          BuyerUid: mock.uid,
          Remark: '测试备注',
        },
      }
    case TriggerType.CHECK_IN_SUCCESS:
    case TriggerType.CHECK_IN_DUPLICATE:
      return {
        mockEvent: baseEvent,
        mockCheckIn: {
          points: mock.checkInPoints,
          consecutiveDays: mock.consecutiveDays,
          todayRank: mock.todayRank,
          elapsedMinutes: mock.elapsedMinutes,
        },
      }
    case TriggerType.SONG_REQUEST:
    case TriggerType.SONG_START:
      return {
        mockEvent: baseEvent,
        mockSong: {
          name: mock.songName,
          author: mock.singer,
          queueCount: 1,
        },
      }
    case TriggerType.QUEUE_JOIN:
    case TriggerType.QUEUE_NEXT_BATCH:
      return {
        mockEvent: baseEvent,
        mockQueue: {
          names: `${mock.uname}、观众B`,
          count: mock.queueCount,
          waitingCount: mock.queueCount,
        },
      }
    default:
      return { mockEvent: baseEvent }
  }
}

async function runTest(dryRun: boolean) {
  if (!props.rule) return
  const seq = ++testRunSeq
  const targetRule = props.rule
  running.value = true
  lastWasDryRun.value = dryRun
  try {
    const payload = buildTestPayload()
    const result = await autoActionStore.testSingleAction(targetRule, {
      ...payload,
      dryRun,
    })
    if (seq !== testRunSeq || !props.open || props.rule?.id !== targetRule.id) return
    lastResult.value = result
    emit('tested', result)
    if (!dryRun) {
      if (result.executed) {
        toast.success('真实执行已完成')
      } else {
        const msg = result.reason || (result.error ? getClientErrorMessage(result.error, '规则未命中或未执行任何动作') : '')
        toast.warning(msg || '规则未命中或未执行任何动作')
      }
    }
  } catch (err) {
    if (seq !== testRunSeq) return
    toast.error(formatClientError('测试失败', err))
  } finally {
    if (seq === testRunSeq) {
      running.value = false
    }
  }
}
</script>

<template>
  <Dialog
    :open="props.open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[680px] p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-4 pb-3 border-b">
        <DialogTitle class="flex items-center gap-2 text-base">
          <FlaskConical class="size-4 text-primary" />
          <span>步骤轨迹沙盒测试</span>
          <Badge
            v-if="rule"
            variant="secondary"
            size="xs"
            class="max-w-[220px] truncate"
          >
            {{ rule.name || '未命名规则' }}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          「干跑模拟」会完整评估触发条件、控制流分支与模板变量但不产生真实副作用；「真实执行」将触发实际动作。
        </DialogDescription>
      </DialogHeader>

      <ScrollArea
        v-if="rule && triggerMeta"
        class="max-h-[68vh] [&_[data-reka-scroll-area-viewport]>div]:!block"
      >
        <div class="p-5 space-y-4">
          <!-- 模拟事件参数 -->
          <div class="rounded-md border bg-muted/20 p-3.5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-foreground">
                模拟事件输入（{{ triggerMeta.label }}）
              </span>
            </div>

            <div
              v-if="triggerMeta.hasUser"
              class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <FormField label="观众昵称">
                <Input v-model="mock.uname" />
              </FormField>
              <FormField label="观众 UID">
                <NumberField
                  :model-value="mock.uid"
                  :min="1"
                  @update:model-value="mock.uid = Number($event ?? 10004)"
                />
              </FormField>
            </div>

            <FormField
              v-if="rule.triggerType === TriggerType.DANMAKU"
              label="模拟弹幕内容"
            >
              <Input
                v-model="mock.msg"
                placeholder="输入测试弹幕..."
              />
            </FormField>

            <div
              v-else-if="rule.triggerType === TriggerType.GIFT"
              class="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <FormField label="礼物名称">
                <Input v-model="mock.giftName" />
              </FormField>
              <FormField label="数量">
                <NumberField
                  :model-value="mock.giftNum"
                  :min="1"
                  @update:model-value="mock.giftNum = Math.max(1, Number($event ?? 1))"
                />
              </FormField>
              <FormField label="总价 (元)">
                <NumberField
                  :model-value="mock.giftPrice"
                  :min="0"
                  :step="0.1"
                  @update:model-value="mock.giftPrice = Math.max(0, Number($event ?? 0))"
                />
              </FormField>
            </div>

            <FormField
              v-else-if="rule.triggerType === TriggerType.GUARD"
              label="大航海等级"
            >
              <Select v-model="mock.guardLevel">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">舰长</SelectItem>
                  <SelectItem value="2">提督</SelectItem>
                  <SelectItem value="1">总督</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div
              v-else-if="rule.triggerType === TriggerType.SUPER_CHAT"
              class="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <FormField label="SC 金额 (元)">
                <NumberField
                  :model-value="mock.scPrice"
                  :min="1"
                  @update:model-value="mock.scPrice = Math.max(1, Number($event ?? 30))"
                />
              </FormField>
              <FormField
                label="SC 留言"
                class="sm:col-span-2"
              >
                <Input v-model="mock.scMsg" />
              </FormField>
            </div>

            <div
              v-else-if="rule.triggerType === TriggerType.POINT_REDEEM"
              class="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <FormField label="商品 ID">
                <NumberField
                  :model-value="mock.goodsId"
                  :min="1"
                  @update:model-value="mock.goodsId = Math.max(1, Number($event ?? 1))"
                />
              </FormField>
              <FormField label="商品名称">
                <Input v-model="mock.goodsName" />
              </FormField>
              <FormField label="消耗积分">
                <NumberField
                  :model-value="mock.point"
                  :min="0"
                  @update:model-value="mock.point = Math.max(0, Number($event ?? 0))"
                />
              </FormField>
              <div class="sm:col-span-3">
                <SettingRow
                  variant="compact"
                  title="作为 0 积分免费兑换"
                >
                  <Switch v-model:checked="mock.isFree" />
                </SettingRow>
              </div>
            </div>

            <div
              v-else-if="rule.triggerType === TriggerType.CHECK_IN_SUCCESS || rule.triggerType === TriggerType.CHECK_IN_DUPLICATE"
              class="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            >
              <FormField label="获得积分">
                <NumberField
                  :model-value="mock.checkInPoints"
                  :min="0"
                  @update:model-value="mock.checkInPoints = Math.max(0, Number($event ?? 0))"
                />
              </FormField>
              <FormField label="连续天数">
                <NumberField
                  :model-value="mock.consecutiveDays"
                  :min="1"
                  @update:model-value="mock.consecutiveDays = Math.max(1, Number($event ?? 1))"
                />
              </FormField>
              <FormField label="今日排名">
                <NumberField
                  :model-value="mock.todayRank"
                  :min="1"
                  @update:model-value="mock.todayRank = Math.max(1, Number($event ?? 1))"
                />
              </FormField>
              <FormField label="开播时长 (分)">
                <NumberField
                  :model-value="mock.elapsedMinutes"
                  :min="0"
                  @update:model-value="mock.elapsedMinutes = Math.max(0, Number($event ?? 0))"
                />
              </FormField>
            </div>

            <div
              v-else-if="rule.triggerType === TriggerType.SONG_REQUEST || rule.triggerType === TriggerType.SONG_START"
              class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <FormField label="歌曲名">
                <Input v-model="mock.songName" />
              </FormField>
              <FormField label="歌手">
                <Input v-model="mock.singer" />
              </FormField>
            </div>

            <div
              v-if="triggerMeta.hasUser"
              class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-border/60"
            >
              <SettingRow
                variant="compact"
                title="佩戴粉丝牌"
              >
                <Switch v-model:checked="mock.hasMedal" />
              </SettingRow>
              <FormField label="牌子等级">
                <NumberField
                  :model-value="mock.medalLevel"
                  :min="0"
                  :max="40"
                  :disabled="!mock.hasMedal"
                  @update:model-value="mock.medalLevel = Math.max(0, Number($event ?? 0))"
                />
              </FormField>
            </div>
          </div>

          <!-- 执行结果与步骤轨迹 -->
          <div
            v-if="lastResult"
            class="space-y-3"
          >
            <Alert :variant="lastResult.matched ? (lastResult.error ? 'destructive' : 'success') : 'warning'">
              <component
                :is="lastResult.matched && !lastResult.error ? CheckCircle2 : AlertCircle"
                class="size-4"
              />
              <AlertTitle class="flex items-center gap-2">
                <span>
                  {{
                    !lastResult.matched
                      ? '规则未命中'
                      : lastWasDryRun
                        ? '干跑命中（未产生真实副作用）'
                        : '规则已执行'
                  }}
                </span>
                <Badge
                  v-if="lastResult.stoppedPropagation"
                  variant="outline"
                  size="xs"
                >
                  已阻断低优规则
                </Badge>
              </AlertTitle>
              <AlertDescription
                v-if="lastResult.reason || lastResult.error"
                class="mt-1"
              >
                {{ lastResult.error || lastResult.reason }}
              </AlertDescription>
            </Alert>

            <div
              v-if="lastResult.traces.length > 0"
              class="space-y-2"
            >
              <div class="text-xs font-semibold text-foreground">
                步骤执行轨迹 ({{ lastResult.traces.length }})
              </div>
              <div class="space-y-2">
                <StepTraceNode
                  v-for="(trace, idx) in lastResult.traces"
                  :key="`${trace.stepId}-${idx}`"
                  :trace="trace"
                />
              </div>
            </div>
          </div>
        </div>
      </ScrollArea>

      <DialogFooter class="px-5 py-3 border-t bg-muted/10 gap-2">
        <Button
          type="button"
          variant="ghost"
          @click="emit('update:open', false)"
        >
          关闭
        </Button>
        <Button
          type="button"
          variant="secondary"
          class="gap-1.5"
          :disabled="running || !rule"
          @click="runTest(true)"
        >
          <Play class="size-3.5" />
          {{ running && lastWasDryRun ? '模拟中...' : '干跑模拟' }}
        </Button>
        <Button
          type="button"
          class="gap-1.5"
          :disabled="running || !rule"
          @click="runTest(false)"
        >
          <Send class="size-3.5" />
          {{ running && !lastWasDryRun ? '执行中...' : '真实执行一次' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
