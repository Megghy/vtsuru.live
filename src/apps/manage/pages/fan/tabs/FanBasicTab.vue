<script setup lang="ts">
import {
  Check,
  FileText,
  GitMerge,
  History,
  Link2,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserRound,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  FAN_RELATION_STAGES,
  type FanCustomFieldItem,
  type FanDetailResponse,
  mergeFanProfiles,
  saveFanProfile,
} from '@/api/fanProfile'
import MonthDayPicker from '@/shared/components/MonthDayPicker.vue'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { getUserErrorMessage } from '@/shared/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    detail: FanDetailResponse
    wide?: boolean
  }>(),
  {
    wide: false,
  },
)

const emit = defineEmits<{
  refreshed: [detail: FanDetailResponse]
  dirtyChange: [dirty: boolean]
}>()

const { privacyMode, togglePrivacyMode } = useFanPrivacy()

const saving = ref(false)
const merging = ref(false)

const relationStage = ref<string>('none')
const nickname = ref('')
const pronunciation = ref('')
const manualBdayMonth = ref<number | null>(null)
const manualBdayDay = ref<number | null>(null)
const tags = ref<string[]>([])
const newTag = ref('')
const likes = ref('')
const taboos = ref('')
const note = ref('')
const customFields = ref<FanCustomFieldItem[]>([])
const newFieldKey = ref('')
const newFieldVal = ref('')
const nameHistory = ref<string[]>([])
const newOldName = ref('')
const mergeInput = ref('')

const snapshotJson = ref('')

function buildSnapshot() {
  return JSON.stringify({
    relationStage: relationStage.value,
    nickname: nickname.value.trim(),
    pronunciation: pronunciation.value.trim(),
    manualBdayMonth: manualBdayMonth.value,
    manualBdayDay: manualBdayDay.value,
    tags: tags.value,
    likes: likes.value.trim(),
    taboos: taboos.value.trim(),
    note: note.value.trim(),
    customFields: customFields.value,
    nameHistory: nameHistory.value,
  })
}

function syncFromDetail(d: FanDetailResponse) {
  relationStage.value = d.relationStage || 'none'
  nickname.value = d.nickname ?? ''
  pronunciation.value = d.pronunciation ?? ''
  if (d.birthdaySource === 'manual' && d.birthdayMonth && d.birthdayDay) {
    manualBdayMonth.value = d.birthdayMonth
    manualBdayDay.value = d.birthdayDay
  } else {
    manualBdayMonth.value = null
    manualBdayDay.value = null
  }
  tags.value = [...(d.tags ?? [])]
  likes.value = d.likes ?? ''
  taboos.value = d.taboos ?? ''
  note.value = d.note ?? ''
  customFields.value = (d.customFields ?? []).map((f) => ({ ...f }))
  nameHistory.value = [...(d.nameHistory ?? [])]
  snapshotJson.value = buildSnapshot()
  emit('dirtyChange', false)
}

watch(
  () => props.detail,
  (d) => syncFromDetail(d),
  { immediate: true },
)

const isDirty = computed(() => buildSnapshot() !== snapshotJson.value)
watch(isDirty, (val) => emit('dirtyChange', val))

const knownDays = computed(() => {
  if (!props.detail.firstActiveAt) return null
  const ms = Date.now() - new Date(props.detail.firstActiveAt).getTime()
  return ms >= 0 ? Math.max(1, Math.floor(ms / 86400000) + 1) : null
})

function adoptSelfProfileToEmpty() {
  const sp = props.detail.selfProfile
  if (!sp) return
  let changed = 0
  if (!nickname.value.trim() && sp.preferredNickname) {
    nickname.value = sp.preferredNickname
    changed++
  }
  if (!pronunciation.value.trim() && sp.pronunciation) {
    pronunciation.value = sp.pronunciation
    changed++
  }
  if (!manualBdayMonth.value && sp.birthdayMonth && sp.birthdayDay) {
    manualBdayMonth.value = sp.birthdayMonth
    manualBdayDay.value = sp.birthdayDay
    changed++
  }
  if (!likes.value.trim() && sp.likes) {
    likes.value = sp.likes
    changed++
  }
  if (!taboos.value.trim() && sp.interactionPreference) {
    taboos.value = sp.interactionPreference
    changed++
  }
  if (changed > 0) {
    toast.info(`已填充 ${changed} 项空白字段，点击「保存档案」即可固化`)
  } else {
    toast.info('当前对应手写项均已有内容，未覆盖')
  }
}

function addTag() {
  const val = newTag.value.trim()
  if (!val) return
  if (!tags.value.includes(val) && tags.value.length < 20) {
    tags.value.push(val)
  }
  newTag.value = ''
}

function removeTag(tag: string) {
  tags.value = tags.value.filter((t) => t !== tag)
}

function addCustomField() {
  const k = newFieldKey.value.trim()
  const v = newFieldVal.value.trim()
  if (!k || !v) {
    toast.warning('请填写字段名与内容')
    return
  }
  const existingIdx = customFields.value.findIndex((f) => f.key.toLowerCase() === k.toLowerCase())
  if (existingIdx >= 0) {
    customFields.value[existingIdx].value = v
  } else if (customFields.value.length < 20) {
    customFields.value.push({ key: k, value: v })
  }
  newFieldKey.value = ''
  newFieldVal.value = ''
}

function removeCustomField(idx: number) {
  customFields.value.splice(idx, 1)
}

function addOldName() {
  const n = newOldName.value.trim()
  if (!n) return
  if (!nameHistory.value.includes(n) && nameHistory.value.length < 30) {
    nameHistory.value.push(n)
  }
  newOldName.value = ''
}

function removeOldName(n: string) {
  nameHistory.value = nameHistory.value.filter((x) => x !== n)
}

async function handleSave() {
  if (saving.value) return
  saving.value = true
  try {
    const res = await saveFanProfile({
      oUId: props.detail.canonicalOUId,
      uId: props.detail.uId ?? undefined,
      latestKnownName: props.detail.latestKnownName || undefined,
      isStarred: props.detail.isStarred,
      relationStage: relationStage.value === 'none' ? '' : relationStage.value,
      nickname: nickname.value.trim(),
      pronunciation: pronunciation.value.trim(),
      birthdayMonth: manualBdayMonth.value && manualBdayDay.value ? manualBdayMonth.value : null,
      birthdayDay: manualBdayMonth.value && manualBdayDay.value ? manualBdayDay.value : null,
      tags: tags.value,
      likes: likes.value.trim(),
      taboos: taboos.value.trim(),
      note: note.value.trim(),
      customFields: customFields.value,
      nameHistory: nameHistory.value,
    })
    if (res.code === 200 && res.data) {
      emit('refreshed', res.data)
      broadcastFanProfileSync('updated', res.data.canonicalOUId)
      toast.success('粉丝档案已保存')
    } else {
      toast.error(getUserErrorMessage(res.message, '保存失败'))
    }
  } finally {
    saving.value = false
  }
}

async function handleMerge() {
  if (!mergeInput.value.trim() || merging.value) return
  const raw = mergeInput.value.trim()
  const isNumericUid = /^\d+$/.test(raw)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
  if (!isNumericUid && !isUuid) {
    toast.warning('请输入要合并的 B站纯数字 UID 或开放平台 ID')
    return
  }
  merging.value = true
  try {
    const res = await mergeFanProfiles({
      targetOUId: props.detail.canonicalOUId,
      sourceUId: isNumericUid ? Number(raw) : undefined,
      sourceOUId: isUuid ? raw : undefined,
    })
    if (res.code === 200 && res.data) {
      mergeInput.value = ''
      emit('refreshed', res.data)
      broadcastFanProfileSync('updated', res.data.canonicalOUId)
      toast.success('账号档案已合并，历史弹幕与统计将自动聚合')
    } else {
      toast.error(getUserErrorMessage(res.message, '合并失败'))
    }
  } finally {
    merging.value = false
  }
}

defineExpose({
  save: handleSave,
})
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- 顶部关键节点轻速览眉条（降噪退后，不抢主表单视觉焦点） -->
    <div class="rounded-lg border border-border/70 bg-muted/25 px-3 py-2 grid grid-cols-3 divide-x divide-border/70">
      <div class="pr-3 min-w-0">
        <div class="text-[11px] text-muted-foreground">相识天数</div>
        <div class="text-xs font-semibold tabular-nums mt-0.5 truncate">
          {{ knownDays ? `${knownDays} 天` : '暂无互动记录' }}
        </div>
      </div>
      <div class="px-3 min-w-0">
        <div class="text-[11px] text-muted-foreground flex items-center gap-1">
          <span>距离生日</span>
          <Badge
            v-if="detail.birthdaySource === 'self'"
            variant="outline"
            class="text-[10px] px-1 py-0"
          >
            自填
          </Badge>
        </div>
        <div class="text-xs font-semibold tabular-nums mt-0.5 truncate">
          <template v-if="detail.daysUntilBirthday !== null && detail.daysUntilBirthday !== undefined">
            {{ detail.daysUntilBirthday === 0 ? '今天生日' : `${detail.daysUntilBirthday} 天后` }}
          </template>
          <template v-else>未设置</template>
        </div>
      </div>
      <div class="pl-3 min-w-0">
        <div class="text-[11px] text-muted-foreground">大航海 / 签到</div>
        <div class="text-xs font-semibold tabular-nums mt-0.5 truncate">
          <template v-if="detail.guard?.accompanyDays">陪伴 {{ detail.guard.accompanyDays }} 天</template>
          <template v-else-if="detail.point?.totalCheckInDays">签到 {{ detail.point.totalCheckInDays }} 天</template>
          <template v-else>未上舰</template>
        </div>
      </div>
    </div>

    <!-- 宽屏双列主体：左列高权重核心档案卡片 / 右列柔和次级对照与账号维护 -->
    <div :class="wide ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 items-start' : 'space-y-4'">
      <!-- 左列：主播核心手写档案（视觉主角） -->
      <div class="space-y-4 min-w-0">
        <!-- 主卡片 1：身份资料与偏好 -->
        <div class="rounded-lg border border-border bg-card overflow-hidden">
          <div class="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex-between gap-2">
            <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <UserRound class="size-3.5 text-primary" />
              <span>核心资料与偏好</span>
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="isDirty"
                class="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400"
              >
                <span class="size-1.5 rounded-full bg-amber-500" />
                未保存
              </span>
              <Button
                size="xs"
                :variant="isDirty ? 'default' : 'secondary'"
                :disabled="saving"
                @click="handleSave"
              >
                <Loader2
                  v-if="saving"
                  class="size-3 mr-1 animate-spin"
                />
                <Save
                  v-else
                  class="size-3 mr-1"
                />
                保存档案
              </Button>
            </div>
          </div>

          <div class="p-4 space-y-4">
            <!-- 称呼、分级与生日 -->
            <div class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <FormField
                  label="关系阶段"
                  description="用于分层筛选"
                  class="min-w-0"
                >
                  <Select v-model="relationStage">
                    <SelectTrigger class="w-full">
                      <SelectValue placeholder="未分级" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">未分级</SelectItem>
                      <SelectItem
                        v-for="s in FAN_RELATION_STAGES.filter((x) => x.value)"
                        :key="s.value"
                        :value="s.value"
                      >
                        {{ s.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="专属称呼"
                  description="弹幕流优先显示"
                  class="min-w-0"
                >
                  <Input
                    v-model="nickname"
                    :placeholder="detail.selfProfile?.preferredNickname ? `自填：${detail.selfProfile.preferredNickname}` : '如：小张 / 狗哥'"
                  />
                </FormField>

                <FormField
                  label="读音注音"
                  description="生僻字或外文念法"
                  class="min-w-0"
                >
                  <Input
                    v-model="pronunciation"
                    :placeholder="detail.selfProfile?.pronunciation ? `自填：${detail.selfProfile.pronunciation}` : '如：读作 mì'"
                  />
                </FormField>
              </div>

              <FormField
                label="手写生日覆盖（月 / 日，默认打码保护）"
                :description="
                  detail.selfProfile?.birthdayMonth && !manualBdayMonth
                    ? '当前未手写覆盖，自动采用粉丝自填生日并计入日程提醒'
                    : undefined
                "
                class="min-w-0"
              >
                <div
                  v-if="privacyMode"
                  class="rounded-md border border-dashed border-border bg-muted/40 px-3 py-1.5 flex-between text-xs text-muted-foreground"
                >
                  <span>已开启防露屏模式：{{ detail.birthdayMonth ? '••月••日' : '未设置' }}</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    @click="togglePrivacyMode"
                  >
                    临时关闭防露屏
                  </Button>
                </div>
                <MonthDayPicker
                  v-else
                  v-model:month="manualBdayMonth"
                  v-model:day="manualBdayDay"
                />
              </FormField>
            </div>

            <Separator />

            <!-- 喜好、忌讳与自定义标签 -->
            <div class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <FormField
                  label="喜好 / 常聊话题"
                  description="置顶在卡片头部方便找话题"
                  class="min-w-0"
                >
                  <div
                    v-if="privacyMode"
                    class="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
                  >
                    {{ likes ? '已开启防露屏遮罩（••••••）' : '未设置' }}
                  </div>
                  <Input
                    v-else
                    v-model="likes"
                    placeholder="如：喜欢J-POP、打麻将、猫派"
                  />
                </FormField>

                <FormField
                  label="忌讳 / 注意事项"
                  description="在中控台醒目高亮防踩雷"
                  class="min-w-0"
                >
                  <div
                    v-if="privacyMode"
                    class="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
                  >
                    {{ taboos ? '已开启防露屏遮罩（••••••）' : '未设置' }}
                  </div>
                  <Input
                    v-else
                    v-model="taboos"
                    placeholder="如：社恐别单点名 / 不开年龄玩笑"
                  />
                </FormField>
              </div>

              <FormField label="自定义标签">
                <div class="space-y-2">
                  <div class="flex gap-1.5">
                    <Input
                      v-model="newTag"
                      placeholder="输入标签回车添加（如：画师、老舰长、歌单党）"
                      @keyup.enter.prevent="addTag"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      @click="addTag"
                    >
                      <Plus class="size-3.5 mr-1" />
                      添加
                    </Button>
                  </div>
                  <div
                    v-if="tags.length > 0"
                    class="flex flex-wrap gap-1.5"
                  >
                    <Badge
                      v-for="tag in tags"
                      :key="tag"
                      variant="secondary"
                      class="gap-1 pr-1"
                    >
                      {{ tag }}
                      <Button
                        type="button"
                        variant="ghost"
                        size="none"
                        class="size-4 rounded-sm hover:text-destructive"
                        :aria-label="`移除标签 ${tag}`"
                        @click="removeTag(tag)"
                      >
                        <X class="size-3" />
                      </Button>
                    </Badge>
                  </div>
                </div>
              </FormField>
            </div>
          </div>
        </div>

        <!-- 主卡片 2：主播自由备注 -->
        <div class="rounded-lg border border-border bg-card overflow-hidden">
          <div class="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex-between gap-2">
            <div class="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <FileText class="size-3.5 text-primary" />
              <span>主播备忘录</span>
            </div>
            <span class="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <ShieldCheck class="size-3 text-emerald-500 shrink-0" />
              仅主播可见
            </span>
          </div>

          <div class="p-4 space-y-3">
            <div
              v-if="privacyMode"
              class="min-h-[88px] rounded-md border border-dashed border-border bg-muted/40 p-3 text-xs text-muted-foreground"
            >
              {{ note ? '已开启防露屏遮罩，关闭防露屏后可查看与编辑备注' : '暂无备注' }}
            </div>
            <Textarea
              v-else
              v-model="note"
              rows="4"
              placeholder="记录这位粉丝的背景、舰礼偏好、聊过的话题等（AI 与粉丝自填均不会覆盖此区）"
            />

            <div class="flex-between gap-2">
              <span
                v-if="isDirty"
                class="text-[11px] text-amber-600 dark:text-amber-400"
              >
                有未保存的资料修改
              </span>
              <span
                v-else
                class="text-[11px] text-muted-foreground"
              >
                手写资料绝不透出到公开主页或 OBS
              </span>
              <Button
                :disabled="saving"
                @click="handleSave"
              >
                <Loader2
                  v-if="saving"
                  class="size-3.5 mr-1.5 animate-spin"
                />
                <Save
                  v-else
                  class="size-3.5 mr-1.5"
                />
                保存档案
              </Button>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列：粉丝自填名片对照 + 柔和退后的低频维护工具区 -->
      <div class="space-y-3.5 min-w-0">
        <!-- 粉丝本人递交的自填名片（并列对照，不自动覆盖主播手写） -->
        <div
          v-if="detail.selfProfile"
          class="rounded-lg border border-brand/35 bg-brand-soft/25 p-3.5 space-y-2"
        >
          <div class="flex-between gap-2 flex-wrap">
            <div class="text-xs font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
              <UserCheck class="size-3.5 text-brand" />
              <span>粉丝自填名片</span>
              <Badge
                variant="outline"
                class="text-[10px] px-1.5 py-0"
              >
                {{ detail.selfProfile.showCardPublicly ? '允许公开名片' : '仅主播可见' }}
              </Badge>
              <Badge
                v-if="detail.selfProfile.birthdayMonth"
                variant="outline"
                class="text-[10px] px-1.5 py-0"
              >
                {{ detail.selfProfile.showBirthdayPublicly ? '生日公开' : '生日仅主播可见' }}
              </Badge>
            </div>
            <Button
              size="xs"
              variant="secondary"
              @click="adoptSelfProfileToEmpty"
            >
              <Check class="size-3 mr-1" />
              填入空白项
            </Button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div v-if="detail.selfProfile.preferredNickname || detail.selfProfile.pronunciation">
              <span class="text-muted-foreground">希望称呼：</span>
              <span class="font-medium">{{ detail.selfProfile.preferredNickname || '-' }}</span>
              <span
                v-if="detail.selfProfile.pronunciation"
                class="text-muted-foreground ml-1"
              >
                ({{ detail.selfProfile.pronunciation }})
              </span>
            </div>
            <div v-if="detail.selfProfile.birthdayMonth && detail.selfProfile.birthdayDay">
              <span class="text-muted-foreground">自填生日：</span>
              <span class="font-medium tabular-nums">
                {{ privacyMode ? '••月••日' : `${detail.selfProfile.birthdayMonth}月${detail.selfProfile.birthdayDay}日` }}
              </span>
            </div>
            <div
              v-if="detail.selfProfile.likes"
              class="sm:col-span-2"
            >
              <span class="text-muted-foreground">喜好话题：</span>
              <span>{{ privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.likes }}</span>
            </div>
            <div
              v-if="detail.selfProfile.interactionPreference"
              class="sm:col-span-2"
            >
              <span class="text-muted-foreground">互动偏好：</span>
              <span>{{ privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.interactionPreference }}</span>
            </div>
            <div
              v-if="detail.selfProfile.bio"
              class="sm:col-span-2 text-muted-foreground bg-background/60 rounded px-2 py-1 mt-0.5 wrap-anywhere"
            >
              {{ privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.bio }}
            </div>
          </div>
        </div>

        <!-- 次级卡片 1：自定义扩展属性 -->
        <div class="space-y-2.5 rounded-lg border border-border/70 bg-muted/15 p-3.5">
          <div class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Sparkles class="size-3.5 text-muted-foreground" />
            自定义扩展属性（{{ customFields.length }}）
          </div>
          <div
            v-if="!privacyMode && customFields.length > 0"
            class="grid grid-cols-1 sm:grid-cols-2 gap-1.5"
          >
            <div
              v-for="(field, idx) in customFields"
              :key="field.key"
              class="rounded-md border border-border/80 bg-card px-2.5 py-1.5 flex-between gap-2 text-xs min-w-0"
            >
              <div class="min-w-0 truncate">
                <span class="text-muted-foreground">{{ field.key }}：</span>
                <span class="font-medium text-foreground">{{ field.value }}</span>
              </div>
              <SimpleTooltip content="删除该字段">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="删除字段"
                  class="text-muted-foreground hover:text-destructive shrink-0"
                  @click="removeCustomField(idx)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
          <div
            v-else-if="privacyMode && customFields.length > 0"
            class="text-xs text-muted-foreground"
          >
            已开启防露屏遮罩（已隐藏 {{ customFields.length }} 项扩展属性）
          </div>
          <div
            v-if="!privacyMode"
            class="space-y-1.5"
          >
            <div class="grid grid-cols-2 gap-1.5">
              <Input
                v-model="newFieldKey"
                placeholder="属性名（如：游戏ID）"
              />
              <Input
                v-model="newFieldVal"
                placeholder="属性值"
                @keyup.enter.prevent="addCustomField"
              />
            </div>
            <div class="flex justify-end">
              <Button
                type="button"
                size="xs"
                variant="outline"
                @click="addCustomField"
              >
                <Plus class="size-3 mr-1" />
                添加属性
              </Button>
            </div>
          </div>
        </div>

        <!-- 次级卡片 2：账号轨迹与合号（合并两项低频维护工具，减少右侧碎片感） -->
        <div class="space-y-3.5 rounded-lg border border-border/70 bg-muted/15 p-3.5">
          <!-- 曾用名轨迹 -->
          <div class="space-y-2">
            <div class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <History class="size-3.5" />
              曾用名记录
            </div>
            <div
              v-if="nameHistory.length > 0"
              class="flex flex-wrap gap-1.5"
            >
              <Badge
                v-for="n in nameHistory"
                :key="n"
                variant="outline"
                class="text-[11px] gap-1 pr-1 bg-background/60"
              >
                {{ n }}
                <Button
                  type="button"
                  variant="ghost"
                  size="none"
                  class="size-3.5 rounded-sm hover:text-destructive"
                  :aria-label="`移除曾用名 ${n}`"
                  @click="removeOldName(n)"
                >
                  <X class="size-2.5" />
                </Button>
              </Badge>
            </div>
            <div class="flex gap-1.5">
              <Input
                v-model="newOldName"
                placeholder="补充曾用名，回车添加"
                @keyup.enter.prevent="addOldName"
              />
              <Button
                type="button"
                variant="outline"
                @click="addOldName"
              >
                添加
              </Button>
            </div>
          </div>

          <Separator />

          <!-- 合并小号 / 关联开放平台 ID -->
          <div class="space-y-2">
            <div class="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <GitMerge class="size-3.5" />
              合号 / 关联小号与开放平台 ID
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed">
              将同一粉丝的小号 UID 或不同通道的开放平台 ID 并入当前档案，弹幕与统计将自动合并。
            </p>
            <div class="flex gap-1.5">
              <Input
                v-model="mergeInput"
                placeholder="输入小号 UID 或开放平台 ID"
              />
              <Button
                variant="outline"
                :disabled="merging || !mergeInput.trim()"
                @click="handleMerge"
              >
                <Loader2
                  v-if="merging"
                  class="size-3.5 mr-1 animate-spin"
                />
                合并
              </Button>
            </div>
            <div
              v-if="detail.aliasOUIds.length > 0"
              class="flex flex-wrap gap-1 pt-0.5"
            >
              <Badge
                v-for="alias in detail.aliasOUIds"
                :key="alias"
                variant="outline"
                class="text-[11px] gap-1 font-mono bg-background/60"
              >
                <Link2 class="size-3" />
                {{ alias.slice(0, 12) }}…
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
