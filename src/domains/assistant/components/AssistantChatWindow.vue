<script setup lang="ts">
import { AlertCircle, CheckCheck, RefreshCw, Sparkles } from 'lucide-vue-next'
import { nextTick, onMounted, ref, watch } from 'vue'

import { Button } from '@/shared/ui/button'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Spin } from '@/shared/ui/spin'

import type { AssistantDigestItem, AssistantTextAttachment } from '../api/assistant'
import { getDigest } from '../api/assistant'
import { useAssistantStore } from '../store/useAssistantStore'
import AssistantComposer from './AssistantComposer.vue'
import AssistantMessageList from './AssistantMessageList.vue'

const store = useAssistantStore()
const scrollRef = ref<HTMLDivElement | null>(null)
const composerRef = ref<InstanceType<typeof AssistantComposer> | null>(null)

const digest = ref<AssistantDigestItem[]>([])
async function loadDigest() {
  try {
    digest.value = await getDigest()
  } catch (e) {
    console.warn('[assistant] 加载建议提示失败', e)
  }
}

interface Suggestion {
  text: string
  cat: string
}
const SUGGESTION_POOL: Suggestion[] = [
  // 日程
  { text: '帮我看看这周的直播日程', cat: 'schedule' },
  { text: '下周三晚上8点加一场杂谈', cat: 'schedule' },
  { text: '把这周末的直播都改到晚上9点', cat: 'schedule' },
  { text: '把上周的日程顺延复制到下周', cat: 'schedule' },
  // 数据分析 & 语音转写复盘
  { text: '最近30天的粉丝增长怎么样', cat: 'analyze' },
  { text: '分析一下最近7天的直播数据', cat: 'analyze' },
  { text: '复盘一下我最近一场直播', cat: 'analyze' },
  { text: '根据最近一场语音转写，帮我生成录播时间轴章节', cat: 'analyze' },
  { text: '谁给我打赏最多', cat: 'analyze' },
  { text: '查一下最近几天大家发了什么弹幕', cat: 'analyze' },
  // 粉丝档案
  { text: '帮我看看近期有哪些粉丝过生日，顺便给我祝福灵感', cat: 'fan' },
  { text: '帮我看看哪些粉丝有待确认的新情报，并整理采纳建议', cat: 'fan' },
  { text: '查一下30天没来的沉睡老粉有哪些', cat: 'fan' },
  // 舰长 / 积分
  { text: '看看我的舰长情况', cat: 'point' },
  { text: '积分商城现在有哪些商品', cat: 'point' },
  { text: '有没有待处理的积分兑换订单', cat: 'point' },
  { text: '帮我上架一个积分新商品', cat: 'point' },
  // 提问箱
  { text: '提问箱里还有哪些没回复的', cat: 'qa' },
  { text: '帮我按我的人设口吻起草一条提问箱回复', cat: 'qa' },
  // 视频征集
  { text: '发起一个本周视频征集', cat: 'video' },
  { text: '看看视频征集收到哪些投稿，帮我按时长和分区整理', cat: 'video' },
  { text: '关闭这周的视频征集', cat: 'video' },
  // 歌单
  { text: '我的歌单里有哪些日语歌', cat: 'song' },
  { text: '帮我往歌单里加几首歌', cat: 'song' },
  { text: '检查我歌单里缺少原唱或语种的歌曲并帮我补全', cat: 'song' },
  // 上舰记录
  { text: '看看最近的上舰记录', cat: 'guard' },
  { text: '帮我补录一条舰长上舰', cat: 'guard' },
  // 点歌队列
  { text: '现在点歌队列有什么', cat: 'request' },
  { text: '今天唱了哪些歌', cat: 'request' },
  // 展示页装修
  { text: '读取我的展示页草稿，给我排版优化建议', cat: 'page' },
  { text: '帮我往主页草稿加一个直播状态和日程区块', cat: 'page' },
  // OBS 组件
  { text: '读取我的直播大转盘配置，帮我生成一套整活惩罚奖池', cat: 'obs' },
  { text: '帮我配置一个耐久加钟目标进度条，舰长加30分钟', cat: 'obs' },
  // 客户端自动操作
  { text: '帮我生成一条自动操作规则：有人上提督时发感谢弹幕并语音播报', cat: 'auto_action' },
  // 设置
  { text: '把签到基础积分调到20，顺便开启连续签到加成', cat: 'setting' },
  { text: '给点歌设置加个冷却时间并限制仅粉丝牌可点歌', cat: 'setting' },
  // 联网
  { text: '帮我查一下这首歌的歌手资料', cat: 'web' },
]

const ROUTE_CATEGORY: Record<string, string> = {
  schedule: 'schedule',
  analyze: 'analyze',
  history: 'analyze',
  liveDetail: 'analyze',
  live: 'analyze',
  fans: 'fan',
  point: 'point',
  questionBox: 'qa',
  videoCollect: 'video',
  songList: 'song',
  musicRequest: 'request',
  liveRequest: 'request',
  event: 'guard',
  userPageBuilder: 'page',
  obsStore: 'obs',
  obs: 'obs',
  autoAction: 'auto_action',
}

function preferredCategory(): string | null {
  const name = store.context.routeName ?? ''
  for (const key in ROUTE_CATEGORY) {
    if (name.toLowerCase().includes(key.toLowerCase())) return ROUTE_CATEGORY[key]
  }
  return null
}

const suggestions = ref<string[]>([])

function rollSuggestions() {
  function shuffle<T>(arr: T[]): T[] {
    return [...arr].toSorted(() => Math.random() - 0.5)
  }
  const cat = preferredCategory()
  const picked: Suggestion[] = []

  if (cat) {
    picked.push(...shuffle(SUGGESTION_POOL.filter((s) => s.cat === cat)).slice(0, 2))
  }
  const rest = shuffle(SUGGESTION_POOL.filter((s) => !picked.includes(s)))
  picked.push(...rest.slice(0, 4 - picked.length))

  suggestions.value = shuffle(picked).map((s) => s.text)
}

async function applyPendingPrompt() {
  const pending = store.consumePendingPrompt()
  if (!pending) return
  await nextTick()
  if (pending.autoSend && !store.sending) {
    stick.value = true
    void store.send(pending.prompt)
  } else {
    void composerRef.value?.fill(pending.prompt)
  }
}

onMounted(() => {
  rollSuggestions()
  loadDigest()
  void applyPendingPrompt()
})

watch(() => store.context.routeName, rollSuggestions)
watch(() => store.pendingPromptNonce, () => {
  void applyPendingPrompt()
})

const stick = ref(true)
const STICK_THRESHOLD = 80

function onScroll(e: Event) {
  const el = e.target as HTMLElement
  stick.value = el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_THRESHOLD
}

async function scrollToBottom() {
  await nextTick()
  if (!stick.value) return
  scrollRef.value?.scrollTo({ top: 999999, behavior: 'smooth' })
}

watch(
  () =>
    store.messages
      .map(
        (m) =>
          `${m.id}:${m.text.length}:${m.usage?.totalTokens ?? 0}:${m.process.map((s) => (s.kind === 'reasoning' ? `r${s.text.length}` : `t${s.tool.id}:${s.tool.status}:${s.tool.summary?.length ?? 0}:${s.tool.error?.length ?? 0}`)).join('|')}:${m.actions.length}`,
      )
      .join(),
  scrollToBottom,
)

function onSend(text: string, images: string[], attachments: AssistantTextAttachment[]) {
  stick.value = true
  void store.send(text, images, attachments)
}

function onPickSuggestion(text: string) {
  void composerRef.value?.fill(text)
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <div
      ref="scrollRef"
      class="flex-1 min-h-0 overflow-y-auto scrollbar-thin"
      @scroll="onScroll"
    >
      <AssistantMessageList
        v-if="store.messages.length"
        :messages="store.messages"
        :busy="store.sending"
        @retry="store.retry"
        @rerun="store.rerun"
        @edit-user="store.editAndRerun"
        @confirm="store.confirmAction"
        @confirm-all="store.confirmAllActions"
        @reject="store.rejectActionById"
        @rollback="store.rollbackActionById"
        @save="store.saveActionEdit"
        @schedule="store.scheduleActionById"
        @cancel-schedule="store.cancelScheduleById"
      />
      <div
        v-else-if="store.messagesLoading"
        class="flex-center py-16 px-4"
      >
        <Spin />
      </div>
      <div
        v-else
        class="flex flex-col items-center gap-2 pt-10 px-4 pb-6 text-center"
      >
        <div class="flex-center size-12 rounded-xl bg-brand-soft text-brand mb-1">
          <Sparkles class="size-6" />
        </div>
        <div class="text-base font-semibold text-foreground">有什么可以帮你的？</div>
        <div class="text-xs text-muted-foreground max-w-[380px]">
          用自然语言管理日程、审核投稿、维护粉丝档案、复盘转写，或上传截图与 CSV 表格处理批量任务
        </div>
        <div
          v-if="digest.length"
          class="flex flex-col gap-1.5 w-full max-w-[440px] mt-2"
        >
          <Button
            v-for="d in digest"
            :key="d.kind + d.text"
            variant="outline"
            size="xs"
            class="h-auto py-2 px-3 justify-start gap-2 bg-muted/60 border-border text-left font-normal"
            :disabled="store.sending"
            @click="onPickSuggestion(d.prompt)"
          >
            <AlertCircle class="size-3.5 text-amber-500 shrink-0" />
            <span>{{ d.text }}</span>
          </Button>
        </div>
        <div class="flex flex-wrap gap-2 justify-center max-w-[520px] mt-3">
          <Button
            v-for="s in suggestions"
            :key="s"
            variant="outline"
            size="xs"
            class="rounded-full bg-muted/60 border-border font-normal"
            :disabled="store.sending"
            @click="onPickSuggestion(s)"
          >
            {{ s }}
          </Button>
          <Button
            variant="outline"
            size="xs"
            class="rounded-full bg-muted/60 border-border gap-1 text-muted-foreground"
            :disabled="store.sending"
            aria-label="换一批"
            @click="rollSuggestions"
          >
            <RefreshCw class="size-3.5" />
            换一批
          </Button>
        </div>
      </div>
    </div>

    <div
      v-if="store.pendingMessageCount >= 2"
      class="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-t border-border bg-muted/50 text-xs"
    >
      <span class="text-muted-foreground tabular-nums">
        当前对话有 {{ store.pendingActionsCount }} 项待确认方案
      </span>
      <Popconfirm
        v-if="store.hasHighRiskPending"
        title="其中包含高风险操作，确认全部执行？"
        positive-text="确认全部执行"
        type="warning"
        @positive-click="store.confirmAllPendingInConversation()"
      >
        <template #trigger>
          <Button
            size="xs"
            :loading="store.confirmingAllPending"
            :disabled="store.sending"
          >
            <CheckCheck class="size-3.5 mr-1" />
            全部执行
          </Button>
        </template>
      </Popconfirm>
      <Button
        v-else
        size="xs"
        :loading="store.confirmingAllPending"
        :disabled="store.sending"
        @click="store.confirmAllPendingInConversation()"
      >
        <CheckCheck class="size-3.5 mr-1" />
        全部执行
      </Button>
    </div>

    <div class="shrink-0 pt-2.5 mt-1.5 border-t border-border">
      <AssistantComposer
        ref="composerRef"
        :loading="store.sending"
        @send="onSend"
        @stop="store.abortPending"
      />
    </div>
  </div>
</template>
