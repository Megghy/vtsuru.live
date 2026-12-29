<script setup lang="ts">
import { Loader2, Plus } from 'lucide-vue-next'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  createManualFanProfile,
  FAN_RELATION_STAGES,
  type FanDetailResponse,
} from '@/api/fanProfile'
import MonthDayPicker from '@/shared/components/MonthDayPicker.vue'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Textarea } from '@/shared/ui/textarea'
import { getUserErrorMessage } from '@/shared/utils'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  created: [detail: FanDetailResponse]
}>()

const creating = ref(false)
const uid = ref('')
const name = ref('')
const nickname = ref('')
const stage = ref<string>('')
const birthdayMonth = ref<number | null>(null)
const birthdayDay = ref<number | null>(null)
const starred = ref(true)
const likes = ref('')
const taboos = ref('')
const note = ref('')

function resetForm() {
  uid.value = ''
  name.value = ''
  nickname.value = ''
  stage.value = ''
  birthdayMonth.value = null
  birthdayDay.value = null
  starred.value = true
  likes.value = ''
  taboos.value = ''
  note.value = ''
}

async function handleCreate() {
  const uidNum = Number(uid.value.trim())
  if (!Number.isInteger(uidNum) || uidNum <= 0) {
    toast.warning('请输入有效的纯数字 B站 UID')
    return
  }
  creating.value = true
  try {
    const res = await createManualFanProfile({
      uId: uidNum,
      displayName: name.value.trim() || undefined,
      nickname: nickname.value.trim() || undefined,
      relationStage: stage.value || undefined,
      birthdayMonth: birthdayMonth.value,
      birthdayDay: birthdayDay.value,
      isStarred: starred.value,
      likes: likes.value.trim() || undefined,
      taboos: taboos.value.trim() || undefined,
      note: note.value.trim() || undefined,
    })
    if (res.code === 200 && res.data) {
      resetForm()
      emit('update:open', false)
      toast.success('已手动建档')
      broadcastFanProfileSync('updated', res.data.canonicalOUId)
      emit('created', res.data)
    } else {
      toast.error(getUserErrorMessage(res.message, '建档失败'))
    }
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[480px]">
      <DialogHeader>
        <DialogTitle class="text-sm flex items-center gap-1.5">
          <Plus class="size-4 text-primary" />
          手动添加粉丝档案
        </DialogTitle>
        <DialogDescription class="text-xs">
          输入 B站 UID 即可提前建档，尚未在直播间发过弹幕也能记录称呼、生日与注意事项，后续发言会自动合并。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3 py-1">
        <div class="grid grid-cols-2 gap-2.5">
          <FormField
            label="B站 UID"
            required
          >
            <Input
              v-model="uid"
              placeholder="例如：12345678"
            />
          </FormField>
          <FormField label="关系阶段">
            <Select v-model="stage">
              <SelectTrigger>
                <SelectValue placeholder="未分级" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="st in FAN_RELATION_STAGES"
                  :key="st.value || 'empty'"
                  :value="st.value"
                >
                  {{ st.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField label="B站昵称（选填）">
            <Input
              v-model="name"
              placeholder="原昵称"
            />
          </FormField>
          <FormField label="专属称呼（选填）">
            <Input
              v-model="nickname"
              placeholder="中控台优先显示"
            />
          </FormField>
        </div>

        <FormField label="生日（选填，仅月/日）">
          <MonthDayPicker
            v-model:month="birthdayMonth"
            v-model:day="birthdayDay"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-2.5">
          <FormField label="喜好 / 常聊话题（选填）">
            <Input
              v-model="likes"
              placeholder="例如：喜欢魂游、爱点日文歌"
            />
          </FormField>
          <FormField label="忌讳 / 注意事项（选填）">
            <Input
              v-model="taboos"
              placeholder="例如：潜水党别单点名"
            />
          </FormField>
        </div>

        <label class="flex items-center gap-2 text-xs cursor-pointer">
          <Checkbox
            :model-value="starred"
            @update:model-value="starred = Boolean($event)"
          />
          <span>设为重点粉丝（星标）</span>
        </label>

        <FormField label="手记备注（选填）">
          <Textarea
            v-model="note"
            rows="2"
            placeholder="记录称呼来源或认识契机（请勿填手机号或住址）"
          />
        </FormField>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          :disabled="creating || !uid.trim()"
          @click="handleCreate"
        >
          <Loader2
            v-if="creating"
            class="size-3.5 mr-1.5 animate-spin"
          />
          创建并打开档案
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
