<script setup lang="ts">
import { Check, Copy, IdCard, Loader2, ShieldCheck } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { updateFanCardSettings } from '@/api/fanProfile'
import { Button } from '@/shared/ui/button'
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
import { SettingRow } from '@/shared/ui/setting-row'
import { Textarea } from '@/shared/ui/textarea'

const props = defineProps<{
  open: boolean
  enableSelfCard: boolean
  selfCardPrompt: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [payload: { enableSelfCard: boolean; selfCardPrompt: string }]
}>()

const account = useAccount()

const localEnabled = ref(true)
const localPrompt = ref('')
const saving = ref(false)
const copied = ref(false)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      localEnabled.value = props.enableSelfCard
      localPrompt.value = props.selfCardPrompt || ''
      copied.value = false
    }
  },
)

const inviteUrl = computed(() => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'
  const slug = account.value?.name || account.value?.id || ''
  return slug ? `${origin}/@${slug}?fan-card=1` : ''
})

async function handleCopyInvite() {
  if (!inviteUrl.value) return
  try {
    await navigator.clipboard.writeText(inviteUrl.value)
    copied.value = true
    toast.success('已复制粉丝名片填写链接，可发在粉丝群或直播公告')
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    toast.error('复制失败，请手动复制输入框中的链接')
  }
}

async function handleSave() {
  if (saving.value) return
  saving.value = true
  try {
    const payload = {
      enableSelfCard: localEnabled.value,
      selfCardPrompt: localPrompt.value.trim(),
    }
    const res = await updateFanCardSettings(payload)
    if (res.code === 200) {
      emit('saved', payload)
      emit('update:open', false)
      toast.success('已保存粉丝自填名片设置')
    } else {
      toast.error(res.message || '保存设置失败')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[500px]">
      <DialogHeader>
        <DialogTitle class="text-sm flex items-center gap-1.5">
          <IdCard class="size-4 text-primary" />
          粉丝自填名片与邀请链接
        </DialogTitle>
        <DialogDescription class="text-xs">
          邀请粉丝自愿填写生日、读音与互动偏好，补充冷启动信息，随时可由粉丝自行修改或撤回。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3.5 py-1">
        <SettingRow
          v-model="localEnabled"
          type="switch"
          title="接收粉丝自填名片"
          description="开启后，观众可在你的个人展示页递交或更新粉丝名片"
        />

        <FormField
          label="专属邀请链接"
          description="可发在粉丝群、动态或直播间公告，粉丝打开后可直接通过弹幕认证填写"
        >
          <div class="flex items-center gap-2">
            <Input
              :model-value="inviteUrl"
              readonly
              class="font-mono flex-1"
            />
            <Button
              variant="secondary"
              :disabled="!inviteUrl"
              @click="handleCopyInvite"
            >
              <Check
                v-if="copied"
                class="size-3.5 mr-1 text-emerald-500"
              />
              <Copy
                v-else
                class="size-3.5 mr-1"
              />
              {{ copied ? '已复制' : '复制链接' }}
            </Button>
          </div>
        </FormField>

        <FormField
          label="填写页引导语（选填）"
          description="显示在粉丝打开名片弹窗顶部，最多 200 字"
        >
          <Textarea
            v-model="localPrompt"
            rows="3"
            maxlength="200"
            placeholder="例如：欢迎留下你希望我怎么称呼你，也可以选填生日（不公开其他观众看不到），想填的自由填写就好～"
          />
        </FormField>

        <div class="rounded-md border border-border bg-muted/30 p-3 space-y-1.5 text-xs text-muted-foreground">
          <div class="font-medium text-foreground flex items-center gap-1.5">
            <ShieldCheck class="size-3.5 text-emerald-500 shrink-0" />
            隐私与合并规则说明
          </div>
          <ul class="space-y-1 list-disc pl-4 leading-relaxed text-[11px]">
            <li>生日仅收集月/日且完全选填；粉丝向你递交后，你在后台和中控台始终可读（默认受防露屏打码保护）。</li>
            <li>粉丝勾选的「公开展示」仅决定其他观众在你的公开主页能否查看其名片或生日。</li>
            <li>自填数据独立存储，优先级低于你的手写备注，不会覆盖你已填写的称呼与笔记。</li>
          </ul>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          :disabled="saving"
          @click="handleSave"
        >
          <Loader2
            v-if="saving"
            class="size-3.5 mr-1.5 animate-spin"
          />
          保存设置
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
