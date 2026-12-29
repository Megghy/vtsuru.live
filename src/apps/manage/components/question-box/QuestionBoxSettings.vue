<script setup lang="ts">
import { Check, Eye, EyeOff, Info, Loader2, Mic, Settings, ShieldBan, Trash2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { PatchSetting, SaveSetting, useAccount } from '@/api/account'
import { DemoReadOnlyError } from '@/api/query'
import { SaftyLevels, ViolationTypes } from '@/api/generated/model'
import type { ResponseQABlockedSenders, SettingQuestionBox, SettingSendEmail } from '@/api/generated/model'
import {
  getApiQaBlockedSenders,
  postApiQaClearBlockedSenders,
  postApiQaUnblockBiliUid,
} from '@/api/generated/qa/qa'
import { useSettingDraft } from '@/shared/composables/useSettingDraft'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'
import { useQuestionBox } from '@/domains/question-box/useQuestionBox'

function normalizeQuestionBoxSetting(raw?: Partial<SettingQuestionBox> | null): SettingQuestionBox {
  return {
    allowUnregistedUser: raw?.allowUnregistedUser ?? true,
    allowAnonymous: raw?.allowAnonymous ?? true,
    saftyLevel: raw?.saftyLevel ?? SaftyLevels.Disabled,
    reviewImages: raw?.reviewImages ?? true,
    blockedTags: raw?.blockedTags ? [...raw.blockedTags] : null,
    allowImageUpload: raw?.allowImageUpload ?? true,
    allowVoiceUpload: raw?.allowVoiceUpload ?? false,
    allowUnregistedVoice: raw?.allowUnregistedVoice ?? false,
    voiceMaxDurationSeconds: Math.max(5, Math.min(120, Number(raw?.voiceMaxDurationSeconds || 60))),
    voiceRestrictToTags: raw?.voiceRestrictToTags ?? false,
    voiceAllowedTags: raw?.voiceAllowedTags ? [...raw.voiceAllowedTags] : null,
    showPublicReplies: raw?.showPublicReplies ?? true,
    defaultPublic: raw?.defaultPublic ?? true,
    allowFollowUp: raw?.allowFollowUp ?? false,
    maxFollowUps: Math.max(1, Math.min(10, Number(raw?.maxFollowUps || 3))),
    pauseAccepting: raw?.pauseAccepting ?? false,
    pauseMessage: raw?.pauseMessage ?? null,
    notice: raw?.notice ?? null,
    blockedKeywords: raw?.blockedKeywords ? [...raw.blockedKeywords] : null,
    cooldownSeconds: Math.max(5, Math.min(3600, Number(raw?.cooldownSeconds || 30))),
    maxMessageLength: Math.max(50, Math.min(10000, Number(raw?.maxMessageLength || 10000))),
  }
}

const accountInfo = useAccount()
const useQB = useQuestionBox()
const message = useMessage()

const { draft, canEdit, saveDraft, resetDraft } = useSettingDraft<SettingQuestionBox>({
  source: () => accountInfo.value?.settings?.questionBox,
  normalize: normalizeQuestionBoxSetting,
  canEdit: () => Boolean(accountInfo.value?.id),
  onSave: (payload) => SaveSetting('QuestionBox', payload),
})

const addTagName = ref('')
const saveState = ref<'idle' | 'saving' | 'saved'>('idle')
const isSavingEmail = ref(false)
const blockedSenders = ref<ResponseQABlockedSenders>({
  anonymousHashCount: 0,
  blockedBiliUids: [],
})
const isUpdatingBlocked = ref(false)

let saveTimer: number | undefined
let savedHintTimer: number | undefined

const sortedTags = computed(() => useQB.tags.toSorted((a, b) => b.createAt - a.createAt))

const voiceTagMode = computed({
  get: () => (draft.value.voiceRestrictToTags ? 'selected' : 'all'),
  set: (val: string) => {
    if (!val || !canEdit.value) return
    draft.value.voiceRestrictToTags = val === 'selected'
    scheduleSaveQuestionBoxSettings(100)
  },
})

function isVoiceTagAllowed(tagName: string): boolean {
  return Boolean(draft.value.voiceAllowedTags?.includes(tagName))
}

function toggleVoiceAllowedTag(tagName: string) {
  if (!canEdit.value) return
  const current = [...(draft.value.voiceAllowedTags ?? [])]
  const next = current.includes(tagName) ? current.filter((t) => t !== tagName) : [...current, tagName]
  draft.value.voiceAllowedTags = next.length > 0 ? next : null
  scheduleSaveQuestionBoxSettings(100)
}

const blockedKeywordsText = ref('')
watch(
  () => draft.value.blockedKeywords,
  (list) => {
    const joined = (list ?? []).join('\n')
    if (joined !== blockedKeywordsText.value) {
      blockedKeywordsText.value = joined
    }
  },
  { immediate: true },
)

const levels = [
  { level: 0, label: '无', desc: '完全关闭内容审查' },
  { level: 1, label: '宽松', desc: '仅拦截极端违规内容' },
  { level: 2, label: '一般', desc: '拦截明显冒犯性内容' },
  { level: 3, label: '严格', desc: '拦截可能引起不适的内容' },
]

const selectedSaftyLevel = computed({
  get: () => String(draft.value.saftyLevel ?? 0),
  set: (val: string) => {
    if (!val || !canEdit.value) return
    draft.value.saftyLevel = Number(val) as SaftyLevels
    scheduleSaveQuestionBoxSettings()
  },
})

const currentLevelDesc = computed(() => {
  const current = Number(selectedSaftyLevel.value)
  return levels.find((l) => l.level === current)?.desc ?? ''
})

interface BlockTagOption {
  type: ViolationTypes
  label: string
  desc: string
  defaultChecked: boolean
}

const availableBlockTags: BlockTagOption[] = [
  { type: ViolationTypes.THREAT, label: '现实威胁', desc: '线下跟踪、真实堵人、人肉开盒等严重恐吓', defaultChecked: true },
  { type: ViolationTypes.HATE, label: '恶毒辱骂', desc: '脏话诅咒、下流恶语、容貌智力羞辱', defaultChecked: true },
  { type: ViolationTypes.PORNOGRAPHY, label: '色情低俗', desc: '性骚扰、涉黄引流与露骨低俗', defaultChecked: true },
  { type: ViolationTypes.VIOLENCE, label: '暴力血腥', desc: '物理暴力、残害肢体等极端言论', defaultChecked: true },
  { type: ViolationTypes.ADVERTISING, label: '商业广告', desc: '垃圾推销、兼职刷单、外部账号导流', defaultChecked: true },
  { type: ViolationTypes.POLITICS, label: '政治敏感', desc: '违规涉政言论或时政攻击', defaultChecked: true },
  { type: ViolationTypes.AGGRESSION, label: '攻击敌意', desc: '明显恶意与恶语相向', defaultChecked: true },
  { type: ViolationTypes.PASSIVE_AGGRESSIVE, label: '阴阳怪气', desc: '无脏字软刀子、恶意拉踩对比、戳人痛处', defaultChecked: true },
  { type: ViolationTypes.TEASING, label: '黑称调侃', desc: '主播黑称、损友嘲弄、带刺打趣 (默认放行)', defaultChecked: false },
]

function isTagBlocked(tagType: ViolationTypes): boolean {
  const current = draft.value.blockedTags
  if (!current || current.length === 0) {
    return availableBlockTags.find((t) => t.type === tagType)?.defaultChecked ?? false
  }
  return current.includes(tagType)
}

function toggleBlockTag(tagType: ViolationTypes) {
  if (!canEdit.value) return
  let current = draft.value.blockedTags
    ? [...draft.value.blockedTags]
    : availableBlockTags.filter((t) => t.defaultChecked).map((t) => t.type)
  if (current.includes(tagType)) {
    current = current.filter((t) => t !== tagType)
  } else {
    current.push(tagType)
  }
  draft.value.blockedTags = current
  scheduleSaveQuestionBoxSettings()
}

function commitBlockedKeywords() {
  if (!canEdit.value) return
  const items = blockedKeywordsText.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 100)
  draft.value.blockedKeywords = items
  scheduleSaveQuestionBoxSettings(100)
}

function scheduleSaveQuestionBoxSettings(delayMs = 350) {
  if (!canEdit.value) return
  window.clearTimeout(saveTimer)
  saveState.value = 'saving'
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined
    void persistQuestionBoxDraft()
  }, delayMs)
}

async function persistQuestionBoxDraft() {
  if (!canEdit.value) return
  saveState.value = 'saving'
  try {
    const ok = await saveDraft()
    if (!ok) {
      saveState.value = 'idle'
      resetDraft()
      return
    }
    saveState.value = 'saved'
    window.clearTimeout(savedHintTimer)
    savedHintTimer = window.setTimeout(() => {
      if (saveState.value === 'saved') saveState.value = 'idle'
    }, 2200)
  } catch (err) {
    saveState.value = 'idle'
    resetDraft()
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('保存设置失败', err))
  }
}

async function updateNotificationFlag(key: keyof SettingSendEmail, checked: boolean) {
  if (!accountInfo.value?.settings?.sendEmail || isSavingEmail.value) return
  isSavingEmail.value = true
  try {
    await PatchSetting('SendEmail', { [key]: checked })
    message.success('通知设置已保存')
  } catch (err) {
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('修改通知设置失败', err))
  } finally {
    isSavingEmail.value = false
  }
}

async function fetchBlockedSenders() {
  if (!accountInfo.value?.id) return
  try {
    const res = await getApiQaBlockedSenders()
    if (res.code === 200 && res.data) {
      blockedSenders.value = res.data
    }
  } catch (err) {
    console.warn('[QuestionBoxSettings] 获取拉黑来源失败:', err)
  }
}

async function removeBlockedBiliUid(uid: number) {
  if (isUpdatingBlocked.value) return
  isUpdatingBlocked.value = true
  try {
    const res = await postApiQaUnblockBiliUid({ uid })
    if (res.code === 200 && res.data) {
      blockedSenders.value = res.data
      message.success(`已解除 UID ${uid} 的拉黑`)
    } else {
      message.error(getUserErrorMessage(res.message, '解除拉黑失败'))
    }
  } catch (err) {
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('解除拉黑失败', err))
  } finally {
    isUpdatingBlocked.value = false
  }
}

async function clearBlockedSenderHashes() {
  if (isUpdatingBlocked.value) return
  isUpdatingBlocked.value = true
  try {
    const res = await postApiQaClearBlockedSenders()
    if (res.code === 200 && res.data) {
      blockedSenders.value = res.data
      message.success('已清空匿名来源拉黑名单')
    } else {
      message.error(getUserErrorMessage(res.message, '清空失败'))
    }
  } catch (err) {
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('清空失败', err))
  } finally {
    isUpdatingBlocked.value = false
  }
}

function addTag() {
  if (!addTagName.value.trim()) return
  void useQB.addTag(addTagName.value.trim())
  addTagName.value = ''
}

onMounted(() => {
  void fetchBlockedSenders()
})

onBeforeUnmount(() => {
  if (saveTimer !== undefined) {
    window.clearTimeout(saveTimer)
    saveTimer = undefined
    void persistQuestionBoxDraft()
  }
  window.clearTimeout(savedHintTimer)
})
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
    <!-- 左栏：收件状态、基础设定、内容审查、通知设置 -->
    <div class="space-y-4">
      <Card v-if="canEdit">
        <CardHeader class="py-3 px-4 border-b flex flex-row items-center justify-between space-y-0">
          <div class="flex items-center gap-2">
            <CardTitle class="text-xs">收件状态与公告</CardTitle>
            <span
              v-if="saveState === 'saving'"
              class="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
            >
              <Loader2 class="size-3 animate-spin" />
              保存中
            </span>
            <span
              v-else-if="saveState === 'saved'"
              class="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400"
            >
              <Check class="size-3" />
              已保存
            </span>
          </div>
          <Settings class="size-4 text-muted-foreground" />
        </CardHeader>
        <CardContent class="p-4 space-y-3">
          <SettingRow
            v-model="draft.pauseAccepting"
            type="switch"
            variant="compact"
            title="暂停接收新提问"
            description="开启后仍保留公开已回复列表，但不接受新的提问投稿"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />

          <FormField
            v-if="draft.pauseAccepting"
            label="暂停收件提示语"
            description="展示给访问提问页的观众（留空使用默认文案）"
          >
            <Input
              :model-value="draft.pauseMessage ?? ''"
              maxlength="200"
              placeholder="例如：近期闭关准备新歌回，下周重新开放提问箱~"
              @update:model-value="draft.pauseMessage = String($event)"
              @blur="scheduleSaveQuestionBoxSettings(100)"
            />
          </FormField>

          <FormField
            label="提问箱顶部公告 / 投稿须知"
            description="固定展示在提问输入框上方，最多 500 字"
          >
            <Textarea
              :model-value="draft.notice ?? ''"
              maxlength="500"
              :rows="3"
              placeholder="例如：欢迎投递杂谈话题、歌曲推荐，不接受节奏与引战内容"
              @update:model-value="draft.notice = String($event)"
              @blur="scheduleSaveQuestionBoxSettings(100)"
            />
          </FormField>

          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <FormField
              label="发件冷却 (秒)"
              description="5–3600 秒"
              class="min-w-0"
            >
              <NumberField
                :model-value="draft.cooldownSeconds || 30"
                :min="5"
                :max="3600"
                @update:model-value="
                  (val) => {
                    draft.cooldownSeconds = Number(val) || 30
                    scheduleSaveQuestionBoxSettings()
                  }
                "
              />
            </FormField>
            <FormField
              label="单条字数上限"
              description="50–10000 字"
              class="min-w-0"
            >
              <NumberField
                :model-value="draft.maxMessageLength || 10000"
                :min="50"
                :max="10000"
                :step="100"
                @update:model-value="
                  (val) => {
                    draft.maxMessageLength = Number(val) || 10000
                    scheduleSaveQuestionBoxSettings()
                  }
                "
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card v-if="canEdit">
        <CardHeader class="py-3 px-4 border-b">
          <CardTitle class="text-xs">基础权限与展示</CardTitle>
        </CardHeader>
        <CardContent class="p-4 space-y-2">
          <SettingRow
            v-model="draft.allowUnregistedUser"
            type="switch"
            variant="compact"
            title="允许未注册/未登录用户提问"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />
          <SettingRow
            v-model="draft.allowAnonymous"
            type="switch"
            variant="compact"
            title="允许已登录用户隐藏身份"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />
          <SettingRow
            v-model="draft.allowImageUpload"
            type="switch"
            variant="compact"
            title="允许上传图片"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />
          <SettingRow
            v-model="draft.allowVoiceUpload"
            type="switch"
            variant="compact"
            title="允许语音留言"
            description="提问者可通过浏览器录制语音（支持纯语音投稿，默认关闭）"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />
          <div
            v-if="draft.allowVoiceUpload"
            class="pl-3 ml-1 border-l-2 border-border/70 space-y-3 py-1"
          >
            <SettingRow
              v-model="draft.allowUnregistedVoice"
              type="switch"
              variant="compact"
              title="允许未登录用户发送语音"
              description="关闭时仅已登录或已完成 B站认证的用户可录语音"
              @change="scheduleSaveQuestionBoxSettings(100)"
            />
            <SettingRow
              v-model="draft.voiceMaxDurationSeconds"
              type="number"
              variant="compact"
              title="单条语音最长时长 (秒)"
              description="5–120 秒"
              :min="5"
              :max="120"
              :step="5"
              @change="scheduleSaveQuestionBoxSettings()"
            />
            <FormField label="允许语音的话题范围">
              <ToggleGroup
                v-model="voiceTagMode"
                type="single"
                class="w-full grid grid-cols-2"
              >
                <ToggleGroupItem
                  value="all"
                  class="w-full"
                >
                  全部可收
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="selected"
                  class="w-full"
                >
                  仅指定话题
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>
            <div
              v-if="draft.voiceRestrictToTags"
              class="space-y-2"
            >
              <div
                v-if="sortedTags.length > 0"
                class="flex items-center gap-1.5 flex-wrap"
              >
                <Button
                  v-for="tag in sortedTags"
                  :key="tag.name"
                  type="button"
                  size="xs"
                  :variant="isVoiceTagAllowed(tag.name) ? 'default' : 'outline'"
                  class="gap-1 rounded-full"
                  :aria-pressed="isVoiceTagAllowed(tag.name)"
                  @click="toggleVoiceAllowedTag(tag.name)"
                >
                  <Mic
                    v-if="isVoiceTagAllowed(tag.name)"
                    class="size-3"
                  />
                  #{{ tag.name }}
                </Button>
              </div>
              <p
                v-else
                class="text-[11px] text-muted-foreground m-0"
              >
                暂无可选话题，请先在右侧添加话题标签。
              </p>
              <p
                v-if="sortedTags.length > 0 && !(draft.voiceAllowedTags?.length)"
                class="text-[11px] text-amber-600 dark:text-amber-400 m-0"
              >
                尚未勾选话题，当前将无法发送语音留言。
              </p>
            </div>
          </div>
          <SettingRow
            type="switch"
            variant="compact"
            title="在提问页显示公开回复"
            :model-value="draft.showPublicReplies !== false"
            @change="
              (checked) => {
                draft.showPublicReplies = Boolean(checked)
                scheduleSaveQuestionBoxSettings(100)
              }
            "
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="新提问默认公开展示"
            :model-value="draft.defaultPublic !== false"
            @change="
              (checked) => {
                draft.defaultPublic = Boolean(checked)
                scheduleSaveQuestionBoxSettings(100)
              }
            "
          />
          <SettingRow
            v-model="draft.allowFollowUp"
            type="switch"
            variant="compact"
            title="允许有身份的提问者在回复后追问"
            @change="scheduleSaveQuestionBoxSettings(100)"
          />
          <SettingRow
            v-if="draft.allowFollowUp"
            v-model="draft.maxFollowUps"
            type="number"
            variant="compact"
            title="每条提问最多追问次数"
            :min="1"
            :max="10"
            @change="scheduleSaveQuestionBoxSettings()"
          />
        </CardContent>
      </Card>

      <Card v-if="canEdit">
        <CardHeader class="py-3 px-4 border-b">
          <CardTitle class="text-xs">内容审查与屏蔽词</CardTitle>
        </CardHeader>
        <CardContent class="p-4 space-y-4">
          <FormField
            label="AI 过滤强度"
            :extra="currentLevelDesc"
          >
            <ToggleGroup
              v-model="selectedSaftyLevel"
              type="single"
              class="w-full grid grid-cols-4"
            >
              <ToggleGroupItem
                v-for="item in levels"
                :key="item.level"
                :value="String(item.level)"
                class="w-full"
              >
                {{ item.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <div
            v-if="Number(selectedSaftyLevel) > 0"
            class="pt-3 border-t border-border/60 space-y-3"
          >
            <FormField
              label="自选拦截分类"
              extra="勾选你希望自动拦截的类型"
            >
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div
                  v-for="tag in availableBlockTags"
                  :key="tag.type"
                  class="flex items-start gap-2 p-2 rounded-md border border-border/50 hover:bg-muted/40 transition-colors cursor-pointer"
                  @click="toggleBlockTag(tag.type)"
                >
                  <Checkbox
                    :checked="isTagBlocked(tag.type)"
                    class="mt-0.5 pointer-events-none"
                  />
                  <div class="flex-1 min-w-0">
                    <div class="text-xs font-medium text-foreground leading-none">{{ tag.label }}</div>
                    <div class="text-[11px] text-muted-foreground mt-1 line-clamp-1">{{ tag.desc }}</div>
                  </div>
                </div>
              </div>
            </FormField>

            <SettingRow
              type="switch"
              variant="compact"
              title="审查提问附带的图片"
              description="多模态识别全部配图中的违规内容"
              :model-value="draft.reviewImages !== false"
              @change="
                (checked) => {
                  draft.reviewImages = Boolean(checked)
                  scheduleSaveQuestionBoxSettings(100)
                }
              "
            />
          </div>

          <FormField
            label="自定义屏蔽词"
            description="每行一个关键词，支持 /正则/，优先于 AI 审查直接移入已过滤且不发通知"
          >
            <Textarea
              v-model="blockedKeywordsText"
              :rows="3"
              placeholder="每行输入一个屏蔽词，例如：&#10;广告词&#10;/代练|刷单/"
              @blur="commitBlockedKeywords"
            />
          </FormField>
        </CardContent>
      </Card>

      <Card v-if="accountInfo?.settings?.sendEmail">
        <CardHeader class="py-3 px-4 border-b">
          <CardTitle class="text-xs">邮件通知设置</CardTitle>
        </CardHeader>
        <CardContent class="p-4 space-y-2">
          <p v-if="!accountInfo.bindEmail || !accountInfo.isEmailVerified" class="text-sm text-muted-foreground">
            {{ accountInfo.bindEmail ? '邮箱尚未验证' : '尚未绑定邮箱' }}，
            <RouterLink class="text-primary hover:underline" :to="{ name: 'manage-index', query: { tab: 'security' } }">前往安全设置</RouterLink>
          </p>
          <SettingRow
            type="switch"
            variant="compact"
            title="收到新提问时发送邮件通知"
            :disabled="isSavingEmail"
            :model-value="accountInfo.settings.sendEmail.recieveQA"
            @change="(val) => updateNotificationFlag('recieveQA', Boolean(val))"
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="我发送的提问收到回复时发送邮件通知"
            :disabled="isSavingEmail"
            :model-value="accountInfo.settings.sendEmail.recieveQAReply"
            @change="(val) => updateNotificationFlag('recieveQAReply', Boolean(val))"
          />
        </CardContent>
      </Card>
    </div>

    <!-- 右栏：标签/话题管理 + 已拉黑来源 -->
    <div class="space-y-4">
      <Card class="flex flex-col">
        <CardHeader class="py-3 px-4 border-b flex flex-row items-center justify-between space-y-0">
          <CardTitle class="text-xs">标签/话题管理</CardTitle>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger as-child>
                <Info class="size-4 text-muted-foreground/70 cursor-help" />
              </TooltipTrigger>
              <TooltipContent>
                <p class="text-xs">用于对收到的提问进行分类，或让提问者选择相关话题。</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </CardHeader>
        <CardContent class="p-4 flex-1 flex flex-col space-y-3">
          <div class="flex items-center gap-2">
            <Input
              v-model="addTagName"
              placeholder="输入新标签名称..."
              maxlength="20"
              class="flex-1"
              @keydown.enter="addTag"
            />
            <Button
              :disabled="!addTagName.trim()"
              @click="addTag"
            >
              添加
            </Button>
          </div>

          <Empty
            v-if="sortedTags.length === 0"
            description="暂无标签，添加后提问者可选择分类"
            class="py-8"
          />

          <div
            v-else
            class="space-y-1.5 overflow-y-auto scrollbar-thin max-h-[420px] pr-1"
          >
            <div
              v-for="item in sortedTags"
              :key="item.name"
              class="flex-between p-2 rounded-md border border-border bg-card hover:bg-muted/30 transition-colors text-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <Tag
                  :type="item.visiable ? 'primary' : 'default'"
                  size="small"
                >
                  #{{ item.name }}
                </Tag>
                <span
                  v-if="!item.visiable"
                  class="text-[11px] text-muted-foreground"
                >
                  (已隐藏)
                </span>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  class="text-muted-foreground"
                  :aria-label="item.visiable ? '在提问页隐藏该话题' : '在提问页显示该话题'"
                  @click="useQB.changeTagVisiable(item.name, !item.visiable)"
                >
                  <Eye
                    v-if="item.visiable"
                    class="size-3.5"
                  />
                  <EyeOff
                    v-else
                    class="size-3.5"
                  />
                </Button>

                <Popconfirm
                  title="确认删除话题？"
                  :description="`确认删除话题「${item.name}」吗？`"
                  @confirm="useQB.delTag(item.name)"
                >
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    class="text-muted-foreground hover:text-destructive"
                    aria-label="删除话题"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </Popconfirm>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card v-if="canEdit">
        <CardHeader class="py-3 px-4 border-b flex flex-row items-center justify-between space-y-0">
          <CardTitle class="text-xs">已拉黑的提问来源</CardTitle>
          <ShieldBan class="size-4 text-muted-foreground" />
        </CardHeader>
        <CardContent class="p-4 space-y-3 text-xs">
          <div class="flex-between">
            <span class="text-muted-foreground">匿名来源黑名单</span>
            <div class="flex items-center gap-2">
              <Badge
                variant="secondary"
                size="xs"
                class="tabular-nums"
              >
                {{ blockedSenders.anonymousHashCount }} 条
              </Badge>
              <Popconfirm
                v-if="blockedSenders.anonymousHashCount > 0"
                title="清空匿名黑名单？"
                description="清空后之前被拉黑的匿名来源将恢复投稿权限。"
                @confirm="clearBlockedSenderHashes"
              >
                <Button
                  size="xs"
                  variant="outline"
                  :disabled="isUpdatingBlocked"
                >
                  清空
                </Button>
              </Popconfirm>
            </div>
          </div>

          <div
            v-if="blockedSenders.blockedBiliUids.length"
            class="space-y-1.5 pt-2 border-t border-border/60"
          >
            <div class="text-[11px] text-muted-foreground">已拉黑的 B站 UID</div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <Badge
                v-for="uid in blockedSenders.blockedBiliUids"
                :key="uid"
                variant="outline"
                class="gap-1 pr-1 tabular-nums"
              >
                UID {{ uid }}
                <button
                  type="button"
                  aria-label="解除拉黑"
                  class="hover:text-destructive disabled:opacity-50"
                  :disabled="isUpdatingBlocked"
                  @click="removeBlockedBiliUid(uid)"
                >
                  ×
                </button>
              </Badge>
            </div>
          </div>
          <p
            v-else
            class="text-[11px] text-muted-foreground m-0"
          >
            站内注册账号黑名单请在「系统设置 → 黑名单」管理。
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
