<script setup lang="ts">
import { Cake, IdCard, Loader2, Lock, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import {
  getViewerStreamerFanCard,
  submitViewerFanCard,
  type ViewerStreamerSubmission,
  withdrawViewerFanCard,
} from '@/api/fanProfile'
import MonthDayPicker from '@/shared/components/MonthDayPicker.vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { SettingRow } from '@/shared/ui/setting-row'
import { Skeleton } from '@/shared/ui/skeleton'
import { Textarea } from '@/shared/ui/textarea'
import { getUserErrorMessage } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const props = defineProps<{
  open: boolean
  streamerId?: number
  streamerName?: string
  streamerAvatar?: string | null
  selfCardPrompt?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submitted: [data: ViewerStreamerSubmission]
  withdrawn: []
}>()

const route = useRoute()
const router = useRouter()
const auth = useBiliAuth()

const loading = ref(false)
const saving = ref(false)
const withdrawing = ref(false)

const isSubmitted = ref(false)
const enableSelfCard = ref(true)
const promptText = ref('')
const resolvedStreamerId = ref(0)
const resolvedStreamerName = ref('')
const resolvedStreamerAvatar = ref<string | null>(null)

const preferredNickname = ref('')
const pronunciation = ref('')
const birthdayMonth = ref<number | null>(null)
const birthdayDay = ref<number | null>(null)
const likes = ref('')
const interactionPreference = ref('')
const bio = ref('')
const showCardPublicly = ref(false)
const showBirthdayPublicly = ref(false)
const saveAsTemplate = ref(true)

const targetKey = computed(() => props.streamerId || props.streamerName || '')

async function loadState() {
  await auth.sessionReady
  if (!auth.isAuthed || !targetKey.value) return
  loading.value = true
  try {
    const res = await getViewerStreamerFanCard(targetKey.value)
    if (res.code === 200 && res.data) {
      const d = res.data
      resolvedStreamerId.value = d.streamerId
      resolvedStreamerName.value = d.streamerName || props.streamerName || ''
      resolvedStreamerAvatar.value = d.streamerAvatar ?? props.streamerAvatar ?? null
      enableSelfCard.value = d.enableSelfCard
      promptText.value = d.selfCardPrompt || props.selfCardPrompt || ''
      isSubmitted.value = d.submitted

      preferredNickname.value = d.preferredNickname || ''
      pronunciation.value = d.pronunciation || ''
      birthdayMonth.value = d.birthdayMonth ?? null
      birthdayDay.value = d.birthdayDay ?? null
      likes.value = d.likes || ''
      interactionPreference.value = d.interactionPreference || ''
      bio.value = d.bio || ''
      showCardPublicly.value = Boolean(d.showCardPublicly)
      showBirthdayPublicly.value = Boolean(d.showBirthdayPublicly)
      saveAsTemplate.value = !d.submitted
    } else {
      toast.error(getUserErrorMessage(res.message, '加载粉丝名片信息失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '加载粉丝名片信息失败'))
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, targetKey.value],
  ([isOpen]) => {
    if (isOpen) {
      resolvedStreamerId.value = props.streamerId || 0
      resolvedStreamerName.value = props.streamerName || ''
      resolvedStreamerAvatar.value = props.streamerAvatar ?? null
      promptText.value = props.selfCardPrompt || ''
      void loadState()
    }
  },
)

function goBiliAuth() {
  emit('update:open', false)
  void router.push({
    name: 'bili-auth',
    query: { redirect: route.fullPath },
  })
}

async function handleSubmit() {
  const sid = resolvedStreamerId.value || props.streamerId
  if (!sid || saving.value) return
  saving.value = true
  try {
    const wasSubmitted = isSubmitted.value
    const res = await submitViewerFanCard({
      streamerId: sid,
      preferredNickname: preferredNickname.value.trim(),
      pronunciation: pronunciation.value.trim(),
      birthdayMonth: birthdayMonth.value,
      birthdayDay: birthdayDay.value,
      likes: likes.value.trim(),
      interactionPreference: interactionPreference.value.trim(),
      bio: bio.value.trim(),
      showCardPublicly: showCardPublicly.value,
      showBirthdayPublicly: showCardPublicly.value && showBirthdayPublicly.value,
      saveAsTemplate: saveAsTemplate.value,
    })
    if (res.code === 200 && res.data) {
      isSubmitted.value = true
      emit('submitted', res.data)
      emit('update:open', false)
      toast.success(wasSubmitted ? '已更新粉丝名片' : '已递交粉丝名片')
    } else {
      toast.error(getUserErrorMessage(res.message, '递交名片失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '递交名片失败'))
  } finally {
    saving.value = false
  }
}

async function handleWithdraw() {
  const sid = resolvedStreamerId.value || props.streamerId
  if (!sid || withdrawing.value) return
  withdrawing.value = true
  try {
    const res = await withdrawViewerFanCard(sid)
    if (res.code === 200) {
      isSubmitted.value = false
      emit('withdrawn')
      emit('update:open', false)
      toast.success('已撤回并清除在该主播处的粉丝名片')
    } else {
      toast.error(getUserErrorMessage(res.message, '撤回失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '撤回失败'))
  } finally {
    withdrawing.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[520px] p-0 gap-0 overflow-hidden">
      <div class="px-5 py-4 border-b border-border">
        <DialogHeader class="space-y-1 text-left">
          <DialogTitle class="text-sm flex items-center gap-2">
            <Avatar class="size-6 border border-border">
              <AvatarImage
                v-if="resolvedStreamerAvatar"
                :src="resolvedStreamerAvatar"
              />
              <AvatarFallback>{{ (resolvedStreamerName || 'V').slice(0, 1) }}</AvatarFallback>
            </Avatar>
            <span>向 {{ resolvedStreamerName || '主播' }} 递交粉丝名片</span>
            <Badge
              v-if="isSubmitted"
              variant="secondary"
              class="text-[10px]"
            >
              已递交
            </Badge>
          </DialogTitle>
          <DialogDescription class="text-xs">
            所有项目均为自愿选填，可随时修改或撤回；仅递交给当前主播，不会自动同步给其他直播间。
          </DialogDescription>
        </DialogHeader>
      </div>

      <!-- 未完成B站认证引导 -->
      <div
        v-if="!auth.isAuthed"
        class="p-6 space-y-4 text-center"
      >
        <div class="mx-auto size-10 rounded-full bg-primary/10 text-primary flex-center">
          <IdCard class="size-5" />
        </div>
        <div class="space-y-1">
          <div class="text-sm font-semibold text-foreground">先验证你的B站身份</div>
          <p class="text-xs text-muted-foreground leading-relaxed">
            发送一条指定弹幕即可完成验证，这样你在直播间发言时主播才能将名片与你的账号对应起来。
          </p>
        </div>
        <div class="flex justify-center gap-2">
          <Button
            variant="outline"
            @click="emit('update:open', false)"
          >
            稍后再说
          </Button>
          <Button @click="goBiliAuth">
            去完成B站弹幕验证
          </Button>
        </div>
      </div>

      <ScrollArea
        v-else
        class="max-h-[70vh] [&_[data-reka-scroll-area-viewport]>div]:!block"
      >
        <div
          v-if="loading"
          class="p-5 space-y-3"
        >
          <Skeleton class="h-12 rounded-md" />
          <Skeleton class="h-16 rounded-md" />
          <Skeleton class="h-24 rounded-md" />
        </div>

        <div
          v-else-if="!enableSelfCard"
          class="p-8 text-center space-y-2 text-xs text-muted-foreground"
        >
          <p class="text-sm font-medium text-foreground">该主播当前暂未开启接收粉丝名片</p>
          <p>你仍可前往「用户中心 → 我的粉丝名片」预先保存个人名片模板。</p>
        </div>

        <div
          v-else
          class="p-5 space-y-3.5"
        >
          <div
            v-if="promptText"
            class="rounded-md border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-foreground leading-relaxed"
          >
            {{ promptText }}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="希望主播怎么称呼我"
              description="选填，便于主播直播时准确叫出你"
            >
              <Input
                v-model="preferredNickname"
                maxlength="40"
                placeholder="例如：阿白 / 小林"
              />
            </FormField>

            <FormField
              label="名字读音 / 注音"
              description="生僻字、日文或外文 ID 建议标注"
            >
              <Input
                v-model="pronunciation"
                maxlength="60"
                placeholder="例如：りん (Rin)"
              />
            </FormField>
          </div>

          <FormField label="生日（仅月/日，介意可不填）">
            <MonthDayPicker
              v-model:month="birthdayMonth"
              v-model:day="birthdayDay"
            />
            <p class="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
              <Lock class="size-3 shrink-0" />
              一旦填写并递交，该主播始终可读取用于生日提醒；其他观众是否可见由下方公开开关决定。
            </p>
          </FormField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="常看内容 / 共同喜好（选填）">
              <Input
                v-model="likes"
                maxlength="120"
                placeholder="例如：爱听日文歌、常看杂谈回"
              />
            </FormField>

            <FormField label="互动偏好（选填）">
              <Input
                v-model="interactionPreference"
                maxlength="120"
                placeholder="例如：潜水听歌党 / 欢迎随时点名互动"
              />
            </FormField>
          </div>

          <FormField label="一句话自我介绍 / 入坑契机（选填）">
            <Textarea
              v-model="bio"
              rows="2"
              maxlength="200"
              placeholder="写一句认识契机或想让主播记住的小事（请勿填写手机号、住址等敏感信息）"
            />
          </FormField>

          <div class="space-y-2 pt-1">
            <div class="text-xs font-medium text-foreground flex items-center gap-1.5">
              <ShieldCheck class="size-3.5 text-emerald-500" />
              对其他观众的公开展示设置
            </div>

            <SettingRow
              v-model="showCardPublicly"
              type="switch"
              variant="compact"
              title="允许在本主页向其他观众展示我的名片"
              description="关闭时仅当前主播本人可见，其他观众无法查看"
            />

            <SettingRow
              v-if="showCardPublicly && birthdayMonth && birthdayDay"
              v-model="showBirthdayPublicly"
              type="switch"
              variant="compact"
              title="公开名片中同时展示我的生日（月/日）"
              description="关闭时其他观众只能看到称呼与自我介绍，看不到生日；主播本人仍可读取生日"
            />
          </div>

          <label class="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none pt-1">
            <Checkbox
              :model-value="saveAsTemplate"
              @update:model-value="saveAsTemplate = Boolean($event)"
            />
            <span>同时保存为我的默认名片模板，方便下次递交给其他主播</span>
          </label>
        </div>
      </ScrollArea>

      <DialogFooter
        v-if="auth.isAuthed && enableSelfCard"
        class="px-5 py-3 border-t border-border flex-between gap-2"
      >
        <div>
          <Popconfirm
            v-if="isSubmitted"
            title="确定撤回名片并清除自填内容吗？"
            @confirm="handleWithdraw"
          >
            <Button
              variant="ghost"
              size="xs"
              class="text-destructive"
              :disabled="withdrawing || saving"
            >
              <Trash2 class="size-3.5 mr-1" />
              撤回名片
            </Button>
          </Popconfirm>
        </div>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            @click="emit('update:open', false)"
          >
            取消
          </Button>
          <Button
            :disabled="saving || loading"
            @click="handleSubmit"
          >
            <Loader2
              v-if="saving"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <Cake
              v-else-if="birthdayMonth && birthdayDay"
              class="size-3.5 mr-1.5"
            />
            {{ isSubmitted ? '保存修改' : '递交名片' }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
