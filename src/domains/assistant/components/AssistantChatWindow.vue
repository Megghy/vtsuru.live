<script setup lang="ts">
import {
  AlertCircle,
  ArrowDown,
  ArrowUpRight,
  CheckCheck,
  RefreshCw,
  Sparkles,
  UploadCloud,
} from 'lucide-vue-next'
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
  title: string
  prompt: string
  cat: string
}

const SUGGESTION_POOL: Suggestion[] = [
  // 日程
  { title: '查看本周直播日程', prompt: '帮我看看这周的直播日程', cat: 'schedule' },
  { title: '新增一场杂谈排期', prompt: '下周三晚上8点加一场杂谈', cat: 'schedule' },
  { title: '批量调整周末开播时间', prompt: '把这周末的直播都改到晚上9点', cat: 'schedule' },
  { title: '顺延复制上周周表', prompt: '把上周的日程顺延复制到下周', cat: 'schedule' },
  // 数据分析 & 语音转写复盘
  { title: '近 30 天粉丝增长趋势', prompt: '最近30天的粉丝增长怎么样', cat: 'analyze' },
  { title: '分析近 7 天直播数据', prompt: '分析一下最近7天的直播数据', cat: 'analyze' },
  { title: '复盘最近一场直播', prompt: '复盘一下我最近一场直播', cat: 'analyze' },
  { title: '生成录播时间轴章节', prompt: '根据最近一场语音转写，帮我生成录播时间轴章节', cat: 'analyze' },
  { title: '查看近期打赏排行', prompt: '谁给我打赏最多', cat: 'analyze' },
  { title: '检索近期热门弹幕', prompt: '查一下最近几天大家发了什么弹幕', cat: 'analyze' },
  // 粉丝档案
  { title: '近期粉丝生日与祝福灵感', prompt: '帮我看看近期有哪些粉丝过生日，顺便给我祝福灵感', cat: 'fan' },
  { title: '整理待确认的 AI 粉丝情报', prompt: '帮我看看哪些粉丝有待确认的新情报，并整理采纳建议', cat: 'fan' },
  { title: '排查 30 天未互动老粉', prompt: '查一下30天没来的沉睡老粉有哪些', cat: 'fan' },
  // 舰长 / 积分
  { title: '查看当前舰长概况', prompt: '看看我的舰长情况', cat: 'point' },
  { title: '查看积分商城商品', prompt: '积分商城现在有哪些商品', cat: 'point' },
  { title: '核对待处理兑换订单', prompt: '有没有待处理的积分兑换订单', cat: 'point' },
  { title: '上架一个积分新商品', prompt: '帮我上架一个积分新商品', cat: 'point' },
  // 提问箱
  { title: '查看未回复的提问', prompt: '提问箱里还有哪些没回复的', cat: 'qa' },
  { title: '按人设起草提问箱回复', prompt: '帮我按我的人设口吻起草一条提问箱回复', cat: 'qa' },
  // 视频征集
  { title: '发起本周视频征集', prompt: '发起一个本周视频征集', cat: 'video' },
  { title: '按时长与分区整理投稿', prompt: '看看视频征集收到哪些投稿，帮我按时长和分区整理', cat: 'video' },
  { title: '关闭当前视频征集', prompt: '关闭这周的视频征集', cat: 'video' },
  // 歌单
  { title: '筛选歌单中的日语歌', prompt: '我的歌单里有哪些日语歌', cat: 'song' },
  { title: '批量往歌单添加歌曲', prompt: '帮我往歌单里加几首歌', cat: 'song' },
  { title: '补全歌单原唱与语种', prompt: '检查我歌单里缺少原唱或语种的歌曲并帮我补全', cat: 'song' },
  // 上舰记录
  { title: '查看最近上舰记录', prompt: '看看最近的上舰记录', cat: 'guard' },
  { title: '补录一条舰长上舰记录', prompt: '帮我补录一条舰长上舰', cat: 'guard' },
  // 点歌队列
  { title: '查看当前点歌队列', prompt: '现在点歌队列有什么', cat: 'request' },
  { title: '统计今天已唱曲目', prompt: '今天唱了哪些歌', cat: 'request' },
  // 展示页装修
  { title: '诊断主页草稿排版', prompt: '读取我的展示页草稿，给我排版优化建议', cat: 'page' },
  { title: '添加直播状态与日程区块', prompt: '帮我往主页草稿加一个直播状态和日程区块', cat: 'page' },
  // OBS 组件
  { title: '生成大转盘整活奖池', prompt: '读取我的直播大转盘配置，帮我生成一套整活惩罚奖池', cat: 'obs' },
  { title: '配置耐久加钟目标进度条', prompt: '帮我配置一个耐久加钟目标进度条，舰长加30分钟', cat: 'obs' },
  // 客户端自动操作
  { title: '生成上提督感谢自动操作', prompt: '帮我生成一条自动操作规则：有人上提督时发感谢弹幕并语音播报', cat: 'auto_action' },
  // 设置
  { title: '调整签到积分与连签加成', prompt: '把签到基础积分调到20，顺便开启连续签到加成', cat: 'setting' },
  { title: '配置点歌冷却与粉丝牌门槛', prompt: '给点歌设置加个冷却时间并限制仅粉丝牌可点歌', cat: 'setting' },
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

const suggestions = ref<Suggestion[]>([])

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

  suggestions.value = picked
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
  void loadDigest()
  void applyPendingPrompt()
})

watch(() => store.context.routeName, rollSuggestions)
watch(
  () => store.visible,
  (visible) => {
    if (visible && !store.messages.length) {
      void loadDigest()
    }
  },
)
watch(
  () => store.pendingPromptNonce,
  () => {
    void applyPendingPrompt()
  },
)

const stick = ref(true)
const showScrollBottom = ref(false)
const STICK_THRESHOLD = 80

function onScroll(e: Event) {
  const el = e.target as HTMLElement
  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
  stick.value = distFromBottom <= STICK_THRESHOLD
  showScrollBottom.value = distFromBottom > 180
}

async function scrollToBottom(smooth = false) {
  await nextTick()
  const el = scrollRef.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}

function jumpToBottom() {
  stick.value = true
  showScrollBottom.value = false
  void scrollToBottom(true)
}

watch(
  () =>
    store.messages
      .map(
        (m) =>
          `${m.id}:${m.text.length}:${m.usage?.totalTokens ?? 0}:${m.process.map((s) => (s.kind === 'reasoning' ? `r${s.text.length}` : `t${s.tool.id}:${s.tool.status}:${s.tool.summary?.length ?? 0}:${s.tool.error?.length ?? 0}`)).join('|')}:${m.actions.length}`,
      )
      .join(),
  () => {
    if (!stick.value) return
    void scrollToBottom(false)
  },
)

function onSend(text: string, images: string[], attachments: AssistantTextAttachment[]) {
  stick.value = true
  showScrollBottom.value = false
  void store.send(text, images, attachments)
}

function onTriggerPrompt(prompt: string) {
  if (store.sending) {
    void composerRef.value?.fill(prompt)
    return
  }
  onSend(prompt, [], [])
}

// 全工作区文件拖拽上传
const draggingFiles = ref(false)
let dragDepth = 0

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth++
  draggingFiles.value = true
}

function onDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function onDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) draggingFiles.value = false
}

function onDrop(e: DragEvent) {
  dragDepth = 0
  draggingFiles.value = false
  if (!e.dataTransfer?.files?.length) return
  e.preventDefault()
  void composerRef.value?.handleDroppedFiles(Array.from(e.dataTransfer.files))
}
</script>

<template>
  <div
    class="relative flex flex-col h-full min-h-0"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- 拖拽文件覆盖提示 -->
    <div
      v-if="draggingFiles"
      class="absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-brand bg-background/90 backdrop-blur-xs flex-center pointer-events-none"
    >
      <div class="flex flex-col items-center gap-2 text-center">
        <span class="size-11 rounded-xl bg-brand/12 text-brand inline-flex-center">
          <UploadCloud class="size-5" />
        </span>
        <div class="text-sm font-semibold text-foreground">松开添加图片或文本表格</div>
        <div class="text-xs text-muted-foreground">支持常见图片格式及 CSV / TXT / JSON / MD 文件</div>
      </div>
    </div>

    <!-- 主滚动区 -->
    <div
      ref="scrollRef"
      class="flex-1 min-h-0 overflow-y-auto scrollbar-thin"
      @scroll="onScroll"
    >
      <div class="max-w-[760px] mx-auto w-full px-5 max-sm:px-3.5">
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
          class="flex-center py-24"
        >
          <Spin />
        </div>

        <!-- 精简欢迎空态 -->
        <div
          v-else
          class="flex flex-col items-center justify-center min-h-[min(520px,56vh)] py-10 gap-6"
        >
          <div class="flex flex-col items-center gap-2.5 text-center">
            <div class="size-11 rounded-2xl bg-brand/12 text-brand flex-center">
              <Sparkles class="size-5" />
            </div>
            <h2 class="text-lg font-semibold text-foreground tracking-tight m-0">
              有什么可以帮你的？
            </h2>
          </div>

          <!-- 后台待办主动提醒 -->
          <div
            v-if="digest.length"
            class="w-full max-w-[600px] flex flex-col gap-1.5"
          >
            <button
              v-for="d in digest"
              :key="d.kind + d.text"
              type="button"
              class="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-amber-500/25 bg-amber-500/6 hover:bg-amber-500/10 text-left text-xs text-foreground transition-colors cursor-pointer"
              :disabled="store.sending"
              @click="onTriggerPrompt(d.prompt)"
            >
              <AlertCircle class="size-4 text-amber-500 shrink-0" />
              <span class="flex-1 min-w-0 leading-relaxed">{{ d.text }}</span>
              <ArrowUpRight class="size-3.5 text-muted-foreground shrink-0" />
            </button>
          </div>

          <!-- 2x2 情境建议卡片 -->
          <div class="w-full max-w-[600px] space-y-2">
            <div class="flex items-center justify-between px-0.5">
              <span class="text-xs font-medium text-muted-foreground">快捷提问</span>
              <Button
                variant="ghost"
                size="xs"
                class="gap-1 text-muted-foreground hover:text-foreground"
                :disabled="store.sending"
                @click="rollSuggestions"
              >
                <RefreshCw class="size-3" />
                换一批
              </Button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                v-for="s in suggestions"
                :key="s.prompt"
                type="button"
                class="group flex flex-col gap-1 p-3 rounded-xl border border-border/80 bg-card hover:bg-muted/45 hover:border-border text-left transition-colors cursor-pointer"
                :disabled="store.sending"
                @click="onTriggerPrompt(s.prompt)"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-foreground truncate">{{ s.title }}</span>
                  <ArrowUpRight
                    class="size-3.5 text-muted-foreground/60 group-hover:text-foreground shrink-0 transition-colors"
                  />
                </div>
                <span class="text-[11px] text-muted-foreground line-clamp-1">{{ s.prompt }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 底部悬浮区：回到底部按钮 + 跨消息待确认条 + 输入盒 -->
    <div class="relative shrink-0 bg-background">
      <div
        v-if="showScrollBottom && store.messages.length"
        class="absolute -top-11 left-1/2 -translate-x-1/2 z-10"
      >
        <Button
          variant="outline"
          size="xs"
          class="rounded-full shadow-md bg-background/95 backdrop-blur-xs gap-1"
          @click="jumpToBottom"
        >
          <ArrowDown class="size-3.5" />
          回到底部
        </Button>
      </div>

      <div
        v-if="store.pendingMessageCount >= 2"
        class="border-t border-border/70 bg-muted/40"
      >
        <div class="max-w-[760px] mx-auto w-full px-5 max-sm:px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <span class="text-muted-foreground tabular-nums">
            当前对话共有 {{ store.pendingActionsCount }} 项待确认操作
          </span>
          <Popconfirm
            v-if="store.hasHighRiskPending"
            title="确认全部执行"
            description="其中包含高风险操作，请确认后继续。"
            positive-text="确认全部执行"
            negative-text="取消"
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
      </div>

      <div class="max-w-[760px] mx-auto w-full px-5 max-sm:px-3.5 pt-2 pb-4">
        <AssistantComposer
          ref="composerRef"
          :loading="store.sending"
          @send="onSend"
          @stop="store.abortPending"
        />
      </div>
    </div>
  </div>
</template>
