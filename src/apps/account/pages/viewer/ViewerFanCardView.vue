<script setup lang="ts">
import {
  BookOpenText,
  Cake,
  Crown,
  ExternalLink,
  Globe,
  IdCard,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { formatUserError, getUserErrorMessage, toast } from '@/shared/utils'

import {
  getViewerFanCardOverview,
  saveViewerFanCardTemplate,
  type ViewerFanCardOverviewResponse,
  type ViewerStreamerSubmission,
  type ViewerSuggestedStreamer,
  withdrawViewerFanCard,
} from '@/api/fanProfile'
import AccountPageHeader from '@/apps/account/components/AccountPageHeader.vue'
import FanCardSubmitDialog from '@/apps/user/components/FanCardSubmitDialog.vue'
import FanReviewJournalDialog from '@/domains/fan-journal/FanReviewJournalDialog.vue'
import MonthDayPicker from '@/shared/components/MonthDayPicker.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SettingRow } from '@/shared/ui/setting-row'
import { Textarea } from '@/shared/ui/textarea'

const loading = ref(false)
const savingTemplate = ref(false)
const overview = ref<ViewerFanCardOverviewResponse | null>(null)

// 模板表单状态
const preferredNickname = ref('')
const pronunciation = ref('')
const birthdayMonth = ref<number | null>(null)
const birthdayDay = ref<number | null>(null)
const likes = ref('')
const interactionPreference = ref('')
const bio = ref('')
const defaultShowCardPublicly = ref(false)
const defaultShowBirthdayPublicly = ref(false)
const syncExistingSubmissions = ref(false)

// 定向递交/修改弹窗
const submitDialogOpen = ref(false)
const targetStreamer = ref<{
  id: number
  name: string
  avatar?: string | null
  prompt?: string
} | null>(null)

// 观众回顾手账弹窗
const journalDialogOpen = ref(false)
const journalStreamer = ref<{
  id: number
  name: string
} | null>(null)

function openViewerJournal(streamerId: number, streamerName: string) {
  journalStreamer.value = { id: streamerId, name: streamerName }
  journalDialogOpen.value = true
}

async function loadOverview() {
  loading.value = true
  try {
    const res = await getViewerFanCardOverview()
    if (res.code === 200 && res.data) {
      overview.value = res.data
      const t = res.data.template
      preferredNickname.value = t.preferredNickname || ''
      pronunciation.value = t.pronunciation || ''
      birthdayMonth.value = t.birthdayMonth ?? null
      birthdayDay.value = t.birthdayDay ?? null
      likes.value = t.likes || ''
      interactionPreference.value = t.interactionPreference || ''
      bio.value = t.bio || ''
      defaultShowCardPublicly.value = Boolean(t.defaultShowCardPublicly)
      defaultShowBirthdayPublicly.value = Boolean(t.defaultShowBirthdayPublicly)
    } else {
      toast.error(getUserErrorMessage(res.message, '加载我的粉丝名片失败'))
    }
  } catch (err) {
    toast.error(formatUserError('加载我的粉丝名片失败', err))
  } finally {
    loading.value = false
  }
}

async function handleSaveTemplate() {
  if (savingTemplate.value) return
  savingTemplate.value = true
  try {
    const res = await saveViewerFanCardTemplate({
      preferredNickname: preferredNickname.value.trim(),
      pronunciation: pronunciation.value.trim(),
      birthdayMonth: birthdayMonth.value,
      birthdayDay: birthdayDay.value,
      likes: likes.value.trim(),
      interactionPreference: interactionPreference.value.trim(),
      bio: bio.value.trim(),
      defaultShowCardPublicly: defaultShowCardPublicly.value,
      defaultShowBirthdayPublicly: defaultShowCardPublicly.value && defaultShowBirthdayPublicly.value,
      syncExistingSubmissions: syncExistingSubmissions.value,
    })
    if (res.code === 200) {
      toast.success(
        syncExistingSubmissions.value
          ? '已保存模板并同步更新所有已递交名片'
          : '已保存默认粉丝名片模板',
      )
      syncExistingSubmissions.value = false
      void loadOverview()
    } else {
      toast.error(getUserErrorMessage(res.message, '保存模板失败'))
    }
  } catch (err) {
    toast.error(formatUserError('保存模板失败', err))
  } finally {
    savingTemplate.value = false
  }
}

function openEditSubmission(sub: ViewerStreamerSubmission) {
  targetStreamer.value = {
    id: sub.streamerId,
    name: sub.streamerName,
    avatar: sub.streamerAvatar,
    prompt: sub.selfCardPrompt,
  }
  submitDialogOpen.value = true
}

function openSubmitSuggested(st: ViewerSuggestedStreamer) {
  targetStreamer.value = {
    id: st.streamerId,
    name: st.streamerName,
    avatar: st.streamerAvatar,
  }
  submitDialogOpen.value = true
}

async function handleWithdraw(streamerId: number) {
  try {
    const res = await withdrawViewerFanCard(streamerId)
    if (res.code === 200) {
      toast.success('已撤回在该主播处的名片')
      void loadOverview()
    } else {
      toast.error(getUserErrorMessage(res.message, '撤回失败'))
    }
  } catch (err) {
    toast.error(formatUserError('撤回失败', err))
  }
}

function formatShortDate(iso?: string | null) {
  if (!iso) return ''
  return iso.slice(0, 10)
}

onMounted(() => {
  void loadOverview()
})
</script>

<template>
  <div class="space-y-4 w-full">
    <AccountPageHeader
      title="我的粉丝名片"
      subtitle="保存个人名片模板（生日、称呼读音、互动偏好），按主播主动投递，不跨直播间自动共享"
    >
      <template #actions>
        <Button
          variant="outline"
          :disabled="loading"
          @click="loadOverview"
        >
          <RefreshCw
            class="size-3.5 mr-1.5"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>
      </template>
    </AccountPageHeader>

    <MotionContentSwap
      :swap-key="loading && !overview ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading && !overview"
        variant="cards"
        :count="2"
        :columns="2"
      />

      <div
        v-else
        class="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-4 items-start"
      >
        <!-- 左栏：默认名片模板 -->
        <Card
          v-reveal="'section'"
          class="p-4 space-y-4"
        >
        <div class="flex-between gap-2 border-b border-border pb-3">
          <div>
            <h2 class="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <IdCard class="size-4 text-primary" />
              默认名片模板
            </h2>
            <p class="text-xs text-muted-foreground mt-0.5">
              向任意主播递交名片时会自动预填以下内容，也可针对单个主播单独定制。
            </p>
          </div>
          <Badge
            v-if="overview?.biliName"
            variant="secondary"
            class="text-[11px]"
          >
            {{ overview.biliName }}
          </Badge>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="希望怎么称呼我（选填）">
            <Input
              v-model="preferredNickname"
              maxlength="40"
              placeholder="例如：阿白 / 小林"
            />
          </FormField>
          <FormField label="名字读音 / 注音（选填）">
            <Input
              v-model="pronunciation"
              maxlength="60"
              placeholder="生僻字或外文 ID 读法"
            />
          </FormField>
        </div>

        <FormField
          label="生日（选填，仅月/日）"
          description="仅保存月/日，递交后对应主播可见"
        >
          <MonthDayPicker
            v-model:month="birthdayMonth"
            v-model:day="birthdayDay"
          />
        </FormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="常看内容 / 喜好（选填）">
            <Input
              v-model="likes"
              maxlength="120"
              placeholder="例如：歌回、恐怖游戏"
            />
          </FormField>
          <FormField label="互动偏好（选填）">
            <Input
              v-model="interactionPreference"
              maxlength="120"
              placeholder="例如：潜水听歌党 / 欢迎玩梗"
            />
          </FormField>
        </div>

        <FormField label="自我介绍 / 入坑契机（选填）">
          <Textarea
            v-model="bio"
            rows="2"
            maxlength="200"
            placeholder="写一句想让主播记住你的契机（请勿填写手机号或住址）"
          />
        </FormField>

        <div class="space-y-2 pt-1">
          <div class="text-xs font-medium text-foreground flex items-center gap-1.5">
            <ShieldCheck class="size-3.5 text-emerald-500" />
            默认对其他观众的公开范围
          </div>
          <SettingRow
            v-model="defaultShowCardPublicly"
            type="switch"
            variant="compact"
            title="默认允许在主播公开主页展示我的名片"
            description="关闭时仅你投递的主播本人可读，其他观众不可见"
          />
          <SettingRow
            v-if="defaultShowCardPublicly && birthdayMonth && birthdayDay"
            v-model="defaultShowBirthdayPublicly"
            type="switch"
            variant="compact"
            title="公开名片中默认展示我的生日"
            description="关闭时其他观众看不到生日，但已投递的主播本人仍可读取"
          />
        </div>

        <div class="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-3">
          <label
            v-if="(overview?.submissions.length ?? 0) > 0"
            class="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none"
          >
            <Checkbox
              :model-value="syncExistingSubmissions"
              @update:model-value="syncExistingSubmissions = Boolean($event)"
            />
            <span>同步覆盖已递交的 {{ overview?.submissions.length }} 份名片</span>
          </label>
          <span v-else />

          <Button
            :disabled="savingTemplate"
            @click="handleSaveTemplate"
          >
            <Loader2
              v-if="savingTemplate"
              class="size-3.5 mr-1.5 animate-spin"
            />
            保存默认模板
          </Button>
        </div>
      </Card>

      <!-- 右栏：已递交的主播 + 推荐快捷递交 -->
      <div class="space-y-4">
        <Card
          v-reveal="'section'"
          class="p-4 space-y-3"
        >
          <div class="flex-between">
            <h2 class="text-sm font-semibold text-foreground">
              已递交的主播（{{ overview?.submissions.length ?? 0 }}）
            </h2>
          </div>

          <div
            v-if="overview?.submissions.length"
            class="divide-y divide-border rounded-md border border-border"
          >
            <div
              v-for="sub in overview.submissions"
              :key="sub.streamerId"
              v-reveal="'row'"
              class="p-3 space-y-1.5 text-xs"
            >
              <div class="flex-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <Avatar class="size-7 border border-border shrink-0">
                    <AvatarImage
                      v-if="sub.streamerAvatar"
                      :src="sub.streamerAvatar"
                    />
                    <AvatarFallback>{{ sub.streamerName.slice(0, 1) }}</AvatarFallback>
                  </Avatar>
                  <RouterLink
                    :to="`/@${sub.streamerName}`"
                    class="font-semibold text-foreground hover:text-primary inline-flex items-center gap-1 truncate"
                  >
                    <span>{{ sub.streamerName }}</span>
                    <ExternalLink class="size-3 text-muted-foreground shrink-0" />
                  </RouterLink>
                  <Badge
                    variant="outline"
                    class="text-[10px] gap-0.5"
                  >
                    <Globe
                      v-if="sub.showCardPublicly"
                      class="size-2.5 text-emerald-500"
                    />
                    <Lock
                      v-else
                      class="size-2.5 text-muted-foreground"
                    />
                    {{ sub.showCardPublicly ? '主页公开' : '仅主播可见' }}
                  </Badge>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  <Button
                    size="xs"
                    variant="outline"
                    @click="openViewerJournal(sub.streamerId, sub.streamerName)"
                  >
                    <BookOpenText class="size-3 mr-1 text-primary" />
                    我的回顾手账
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    @click="openEditSubmission(sub)"
                  >
                    <Pencil class="size-3 mr-1" />
                    修改
                  </Button>
                  <Popconfirm
                    title="确定撤回向该主播递交的名片吗？"
                    positive-text="确认撤回"
                    negative-text="取消"
                    @confirm="handleWithdraw(sub.streamerId)"
                  >
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground hover:text-destructive"
                      aria-label="撤回名片"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </Popconfirm>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span v-if="sub.preferredNickname">称呼：{{ sub.preferredNickname }}</span>
                <span v-if="sub.pronunciation">[{{ sub.pronunciation }}]</span>
                <span
                  v-if="sub.birthdayMonth && sub.birthdayDay"
                  class="inline-flex items-center gap-0.5 text-foreground"
                >
                  <Cake class="size-3 text-amber-500" />
                  {{ sub.birthdayMonth }}月{{ sub.birthdayDay }}日
                  <span class="text-muted-foreground">
                    ({{ sub.showCardPublicly && sub.showBirthdayPublicly ? '生日公开' : '仅主播可读' }})
                  </span>
                </span>
                <span
                  v-if="sub.updatedAt"
                  class="ml-auto tabular-nums"
                >
                  更新于 {{ formatShortDate(sub.updatedAt) }}
                </span>
              </div>
            </div>
          </div>

          <Empty
            v-else
            description="尚未向任何主播递交过粉丝名片"
          />
        </Card>

        <Card
          v-if="overview?.suggestedStreamers.length"
          v-reveal="'section'"
          class="p-4 space-y-3"
        >
          <div>
            <h2 class="text-sm font-semibold text-foreground">快捷递交（互动过的频道）</h2>
            <p class="text-xs text-muted-foreground mt-0.5">
              根据你的大航海与签到积分记录整理，可直接按默认模板递交。
            </p>
          </div>

          <div class="divide-y divide-border rounded-md border border-border">
            <div
              v-for="st in overview.suggestedStreamers.filter((s) => !s.hasSubmitted)"
              :key="st.streamerId"
              v-reveal="'row'"
              class="px-3 py-2.5 flex-between gap-2 text-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <Avatar class="size-7 border border-border shrink-0">
                  <AvatarImage
                    v-if="st.streamerAvatar"
                    :src="st.streamerAvatar"
                  />
                  <AvatarFallback>{{ st.streamerName.slice(0, 1) }}</AvatarFallback>
                </Avatar>
                <span class="font-medium text-foreground truncate">{{ st.streamerName }}</span>
                <Badge
                  v-if="st.isActiveGuard"
                  variant="secondary"
                  class="text-[10px] gap-0.5"
                >
                  <Crown class="size-3 text-amber-500" />
                  在舰
                </Badge>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <Button
                  size="xs"
                  variant="outline"
                  @click="openViewerJournal(st.streamerId, st.streamerName)"
                >
                  <BookOpenText class="size-3 mr-1 text-primary" />
                  回顾手账
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  :disabled="!st.enableSelfCard"
                  @click="openSubmitSuggested(st)"
                >
                  <Send class="size-3 mr-1" />
                  {{ st.enableSelfCard ? '递交名片' : '暂未开放' }}
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
    </MotionContentSwap>

    <FanCardSubmitDialog
      v-model:open="submitDialogOpen"
      :streamer-id="targetStreamer?.id"
      :streamer-name="targetStreamer?.name"
      :streamer-avatar="targetStreamer?.avatar"
      :self-card-prompt="targetStreamer?.prompt"
      @submitted="loadOverview"
      @withdrawn="loadOverview"
    />

    <FanReviewJournalDialog
      v-model:open="journalDialogOpen"
      mode="viewer"
      :streamer-id="journalStreamer?.id"
      :initial-title-name="journalStreamer?.name"
    />
  </div>
</template>
