<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { ArrowLeft, Check, Copy, ExternalLink, LogIn } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onMounted, onUnmounted, provide, ref, shallowReactive, shallowRef, watch } from 'vue'
import { obsWorkbenchKey, type ObsWorkbenchContext } from '../../sync/previewContext'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/domains/assistant/events/assistantEvents'
import { createSampleAlertPayload, type AlertBoxAction } from '@/apps/obs-store/components/alert-box/types'
import type { EmoteHypeAction } from '@/apps/obs-store/components/emote-hype/types'
import { computeGoalEventDelta } from '@/apps/obs-store/components/goal/goalEngine'
import { DEFAULT_GOAL_STATE, type GoalAction, type GoalState } from '@/apps/obs-store/components/goal/types'
import type { MysteryBoxAction } from '@/apps/obs-store/components/mystery-box/types'
import ObsChannelSwitcher from '@/apps/obs-store/components/store/ObsChannelSwitcher.vue'
import type { TypingCatAction } from '@/apps/obs-store/components/typing-cat/types'
import { getCategoryMeta } from '@/apps/obs-store/registry'
import type { ObsComponentDefinition } from '@/apps/obs-store/registry'
import { parseObsSyncChannel, resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { trackGrowthEvent } from '@/shared/services/analytics'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = defineProps<{
  component: ObsComponentDefinition
  channelId?: string
  guestPreview?: boolean
}>()

const emit = defineEmits<{
  back: []
  changeChannel: [channel: string]
  requestLogin: [reason?: string]
}>()

const activeComponentLoader = shallowRef<ReturnType<typeof defineAsyncComponent> | null>(null)
const isLoading = ref(false)

watch(
  () => props.component,
  (comp) => {
    if (!comp || !comp.manageComponent) {
      activeComponentLoader.value = null
      isLoading.value = false
      return
    }

    isLoading.value = true
    const load = comp.manageComponent
    activeComponentLoader.value = defineAsyncComponent({
      loader: async () => {
        try {
          return await load()
        } finally {
          isLoading.value = false
        }
      },
      delay: 100,
      timeout: 20_000,
      onError(_error, retry, fail, attempts) {
        if (attempts <= 2) retry()
        else {
          isLoading.value = false
          fail()
        }
      },
    })
  },
  { immediate: true },
)

const account = useAccount()
const workbench = shallowReactive<ObsWorkbenchContext>({})
provide(obsWorkbenchKey, workbench)
const { copy, isSupported: isCopySupported } = useClipboard()
const copied = ref(false)

const isReady = computed(() => props.component.status === 'ready')
const statusLabel = computed(() => (props.component.status === 'beta' ? '内测' : isReady.value ? '已就绪' : '规划中'))
const categoryMeta = computed(() => getCategoryMeta(props.component.category))
const AI_SUPPORTED_OBS_COMPONENTS = new Set(['wheel', 'mystery-box', 'goal'])
const supportsAiConfig = computed(() => AI_SUPPORTED_OBS_COMPONENTS.has(props.component.id))
const workbenchReloadKey = ref(0)

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  offAssistantProposal = onAssistantProposalExecuted('obs_store', () => {
    workbenchReloadKey.value += 1
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
})

const channelId = computed(() => resolveObsSyncChannel(props.channelId))
const channelDraft = ref(channelId.value)
watch(channelId, (value) => {
  channelDraft.value = value
})

function changeChannel() {
  const channel = parseObsSyncChannel(channelDraft.value)
  if (!channel) {
    toast.warning('频道名仅支持字母、数字、下划线和短横线')
    return
  }
  channelDraft.value = channel
  emit('changeChannel', channel)
}

const events = {
  danmaku: { label: '模拟弹幕', type: EventDataTypes.Message, price: 0 },
  gift: { label: '模拟礼物 (¥10)', type: EventDataTypes.Gift, price: 10 },
  sc: { label: '模拟 SC (¥30)', type: EventDataTypes.SC, price: 30 },
  guard: { label: '模拟上舰', type: EventDataTypes.Guard, price: 198 },
  follow: { label: '模拟关注', type: EventDataTypes.Follow, price: 0 },
  like: { label: '模拟点赞', type: EventDataTypes.Like, price: 0 },
} as const
type TestEvent = keyof typeof events
type WidgetAction = AlertBoxAction | EmoteHypeAction | TypingCatAction | MysteryBoxAction

function createTestDispatcher(id: string): (kind: TestEvent) => boolean {
  const options = { componentId: id, channelId, persist: false }
  if (id === 'goal') {
    const bridge = useObsBridge<GoalState, GoalAction>({ ...options, defaultState: DEFAULT_GOAL_STATE })
    return (kind) => {
      const event = events[kind]
      const delta = computeGoalEventDelta(bridge.state.value, {
        type: event.type,
        priceYuan: event.price,
        guardLevel: GuardLevel.Jianzhang,
        giftName: bridge.state.value.targetGiftName,
        num: 1,
      })
      if (!delta) return false
      bridge.sendAction(
        delta.addedSeconds
          ? { type: 'DELTA_TIME', seconds: delta.addedSeconds, label: delta.deltaText }
          : { type: 'DELTA_PROGRESS', amount: delta.addedProgress, label: delta.deltaText },
      )
      return true
    }
  }
  if (!['alert-box', 'typing-cat', 'mystery-box', 'emote-hype'].includes(id)) return () => false
  const { sendAction } = useObsBridge<Record<string, never>, WidgetAction>({ ...options, defaultState: {} })
  return (kind) => {
    if (id === 'alert-box' && kind !== 'danmaku' && kind !== 'like') {
      const payload = createSampleAlertPayload(kind)
      sendAction({ type: 'TRIGGER_ALERT', payload: { ...payload, price: events[kind].price, count: 1 } })
    } else if (id === 'typing-cat' && kind !== 'like' && kind !== 'follow') {
      if (kind === 'danmaku') sendAction({ type: 'KEY_TAP', code: 'KeyA' })
      else if (kind === 'gift') {
        sendAction({ type: 'PET' })
        sendAction({ type: 'SPIN' })
      } else {
        sendAction({ type: 'SPIN' })
        sendAction({ type: 'POUNCE' })
      }
    } else if (id === 'emote-hype' && kind !== 'guard' && kind !== 'follow') {
      const gain = { danmaku: 4, gift: 18, sc: 36, like: 2.4 }
      sendAction({ type: 'HYPE_ADD', delta: gain[kind], isHot: kind === 'gift' || kind === 'sc' })
    } else if (id === 'mystery-box' && kind === 'gift') {
      sendAction({
        type: 'PULL_FLASH',
        pull: {
          id: crypto.randomUUID(),
          uname: '测试观众',
          boxName: '测试盲盒',
          giftName: '小花花',
          num: 1,
          cost: 10,
          value: 10,
          profit: 0,
          timestamp: Date.now(),
        },
      })
    } else return false
    return true
  }
}

const dispatchTest = createTestDispatcher(props.component.id)
function testEvent(kind: TestEvent) {
  if (!account.value.id && !props.guestPreview) {
    toast.info('请登录后测试频道联动')
    return
  }
  if (workbench.simulate) workbench.simulate(kind)
  else if (!dispatchTest(kind)) {
    toast.info('此事件不推进当前目标')
    return
  }
  if (props.guestPreview) {
    toast.success(`已在本地预览中触发${events[kind].label.slice(2)}`)
    return
  }
  toast.success(`已向频道 ${channelId.value} 发送${events[kind].label.slice(2)}测试`)
}

const needsLoginForObsUrl = computed(() => Boolean(props.guestPreview && props.component.requiresAccount && !account.value.id))

const absoluteObsUrl = computed(() => {
  if (workbench.sourceUrl) return workbench.sourceUrl
  if (!props.component.obsPath || typeof window === 'undefined') return ''
  return buildObsSourceUrl({
    path: props.component.obsPath,
    host: window.location.origin,
    credential: props.component.requiresAccount ? 'public-id' : 'none',
    userId: props.component.requiresAccount ? account.value.id : undefined,
    params: props.component.requiresAccount ? { channel: channelId.value } : undefined,
  })
})

async function handleCopy() {
  if (needsLoginForObsUrl.value) {
    trackGrowthEvent('obs_store_auth_prompt', {
      component: props.component.id,
      trigger: 'workbench_copy',
    })
    emit('requestLogin', 'copy_url')
    return
  }

  if (!absoluteObsUrl.value) {
    toast.warning(props.component.requiresAccount ? '请登录后生成 OBS 浏览器源链接' : '当前组件暂不可用')
    return
  }

  if (!isCopySupported.value) {
    toast.warning('当前环境不支持直接写入剪贴板，请手动复制')
    return
  }

  try {
    await copy(absoluteObsUrl.value)
    copied.value = true
    trackGrowthEvent('obs_store_copy_url', {
      component: props.component.id,
      source: 'workbench',
      is_logged_in: Boolean(account.value.id),
    })
    toast.success(`已复制 ${props.component.name} 的 OBS 浏览器源链接`)
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    toast.error('复制失败，请手动复制')
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 w-full animate-fade-in">
    <!-- 工作台顶部综合导航条 -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-card/60 border border-border/80 rounded-[var(--radius)] backdrop-blur-sm"
    >
      <!-- 左侧：返回与组件信息面包屑 -->
      <div class="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          class="gap-1.5 text-muted-foreground shrink-0"
          @click="emit('back')"
        >
          <ArrowLeft class="size-4" />
          返回组件库
        </Button>

        <Separator
          orientation="vertical"
          class="h-4 shrink-0"
        />

        <div class="flex-center size-8 rounded-lg bg-brand-soft text-brand shrink-0">
          <component
            :is="props.component.icon"
            class="size-4.5"
          />
        </div>

        <div class="flex flex-col min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-sm font-semibold text-foreground m-0 truncate">
              {{ props.component.name }}
            </h1>
            <Badge
              :variant="props.component.status === 'beta' ? 'warning' : isReady ? 'success' : 'outline'"
              size="xs"
              :class="!isReady && props.component.status !== 'beta' ? 'text-muted-foreground' : undefined"
            >
              {{ statusLabel }}
            </Badge>
            <span
              v-if="categoryMeta"
              class="text-xs text-muted-foreground"
            >
              {{ categoryMeta.name }}
            </span>
          </div>
          <span class="text-xs text-muted-foreground truncate hidden md:inline-block">
            {{ props.component.shortDescription }}
          </span>
        </div>
      </div>

      <!-- 右侧：快捷工具与 OBS 链接操作 -->
      <div class="flex flex-wrap items-center gap-2">
        <ObsChannelSwitcher
          v-if="props.component.requiresAccount && !props.component.managesOwnObsUrl && !guestPreview"
          v-model="channelDraft"
          @submit="changeChannel"
        />
        <AssistantTriggerButton
          v-if="supportsAiConfig && !guestPreview"
          label="AI 配组件"
          tooltip="让 AI 读取当前组件配置，直接生成奖池、盲盒或目标进度方案并一键更新"
          :prompt="`请先读取我当前的「${props.component.name}」（${props.component.id}）组件配置，我想按下面的主题和预算调整：`"
          entity-type="obs_store"
          :entity-id="props.component.id"
          :entity-label="props.component.name"
        />

        <div
          v-if="props.component.defaultResolution"
          class="hidden xl:flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/70 px-2 py-1 rounded"
        >
          <span class="opacity-75">推荐源尺寸:</span>
          <span class="font-medium text-foreground">
            {{ props.component.defaultResolution.width }} × {{ props.component.defaultResolution.height }} px
          </span>
        </div>

        <SimpleTooltip
          v-if="props.component.obsPath && !props.component.managesOwnObsUrl"
          :content="needsLoginForObsUrl ? '登录后可云端保存配置并生成专属 OBS 浏览器源链接' : '复制直接粘贴进 OBS 浏览器源的完整 URL'"
        >
          <Button
            :variant="needsLoginForObsUrl ? 'default' : 'secondary'"
            class="gap-1.5"
            :disabled="!needsLoginForObsUrl && !absoluteObsUrl"
            @click="handleCopy"
          >
            <LogIn
              v-if="needsLoginForObsUrl"
              class="size-4"
            />
            <Check
              v-else-if="copied"
              class="size-4"
            />
            <Copy
              v-else
              class="size-4"
            />
            <span class="hidden sm:inline">{{ needsLoginForObsUrl ? '登录获取 OBS 链接' : '复制 OBS 源链接' }}</span>
            <span class="sm:hidden">{{ needsLoginForObsUrl ? '登录复制' : '复制链接' }}</span>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="props.component.obsPath && !props.component.managesOwnObsUrl && !needsLoginForObsUrl"
          content="在新标签页打开 OBS 浏览器源渲染画面"
        >
          <Button
            variant="outline"
            class="gap-1.5"
            as-child
            :disabled="!absoluteObsUrl"
          >
            <a
              :href="absoluteObsUrl || undefined"
              target="_blank"
              rel="noopener"
            >
              <ExternalLink class="size-4" />
              <span class="hidden sm:inline">OBS 画面预览</span>
            </a>
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="props.component.managePath && !guestPreview"
          content="在新标签页打开独立全屏控制台"
        >
          <Button
            variant="outline"
            class="gap-1.5"
            as-child
          >
            <a
              :href="props.component.requiresAccount && !props.component.managesOwnObsUrl ? `${props.component.managePath}${props.component.managePath.includes('?') ? '&' : '?'}channel=${channelId}` : props.component.managePath"
              target="_blank"
              rel="noopener"
            >
              <ExternalLink class="size-4" />
              <span class="hidden md:inline">独立窗口</span>
            </a>
          </Button>
        </SimpleTooltip>
      </div>
    </div>

    <Alert
      v-if="guestPreview"
      class="border-brand/25 bg-brand/5"
    >
      <AlertDescription class="flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <span class="text-foreground">
          当前为免登录交互预览，可直接调整参数并触发模拟动效；登录后即可云端保存配置并生成专属 OBS 浏览器源链接。
        </span>
        <Button
          size="xs"
          class="gap-1.5 shrink-0"
          @click="
            () => {
              trackGrowthEvent('obs_store_auth_prompt', { component: props.component.id, trigger: 'workbench_banner' })
              emit('requestLogin', 'banner')
            }
          "
        >
          <LogIn class="size-3.5" />
          登录 / 免费注册
        </Button>
      </AlertDescription>
    </Alert>

    <section
      v-if="props.component.liveEvents?.length"
      class="panel-surface flex flex-wrap items-center gap-2 p-3"
      aria-label="直播事件联动测试"
    >
      <h2 class="text-xs font-semibold">直播事件联动测试</h2>
      <div class="flex flex-wrap gap-1.5">
        <Button
          v-for="kind in props.component.liveEvents"
          :key="kind"
          :disabled="isLoading"
          size="xs"
          variant="outline"
          @click="testEvent(kind)"
        >
          {{ events[kind].label }}
        </Button>
      </div>
    </section>
    <div class="w-full">
      <Spin :show="isLoading">
        <component
          :is="activeComponentLoader"
          v-if="activeComponentLoader"
          :channel-id="channelId"
          :key="`${props.component.id}-${workbenchReloadKey}`"
        />
        <div
          v-else-if="!isLoading"
          class="flex-center min-h-[320px] border border-dashed border-border rounded-[var(--radius)] bg-card/40"
        >
          <span class="text-sm text-muted-foreground"> 该组件尚在开发规划中，暂无可用的配置控制台。 </span>
        </div>
      </Spin>
    </div>
  </div>
</template>

<style scoped>
.animate-fade-in {
  animation: fadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
