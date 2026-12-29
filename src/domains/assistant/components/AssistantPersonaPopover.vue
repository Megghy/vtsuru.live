<script setup lang="ts">
import { UserRoundCog } from 'lucide-vue-next'
import { reactive, ref, watch } from 'vue'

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
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserErrorMessage, toast } from '@/shared/utils'

import type { AssistantPersona } from '../api/assistant'
import { useAssistantStore } from '../store/useAssistantStore'

const store = useAssistantStore()
const open = ref(false)
const saving = ref(false)

const form = reactive<AssistantPersona>({
  style: '',
  fanTitle: '',
  catchphrases: '',
  taboos: '',
  signature: '',
  customNotes: '',
})

function syncFromStore() {
  const p = store.persona
  form.style = p?.style ?? ''
  form.fanTitle = p?.fanTitle ?? ''
  form.catchphrases = p?.catchphrases ?? ''
  form.taboos = p?.taboos ?? ''
  form.signature = p?.signature ?? ''
  form.customNotes = p?.customNotes ?? ''
}

watch(open, async (val) => {
  if (!val) return
  if (!store.persona) {
    await store.loadPersona()
  }
  syncFromStore()
})

async function onSave() {
  saving.value = true
  try {
    await store.updatePersona({ ...form })
    toast.success('已保存主播人设偏好')
    open.value = false
  } catch (e) {
    toast.error(getUserErrorMessage(e, '保存失败'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <SimpleTooltip :content="store.hasPersona ? '主播人设与表达风格（已配置）' : '配置主播人设与表达风格'">
    <Button
      variant="ghost"
      size="icon-xs"
      class="relative text-muted-foreground hover:text-foreground"
      aria-label="主播人设偏好"
      @click="open = true"
    >
      <UserRoundCog class="size-3.5" />
      <span
        v-if="store.hasPersona"
        class="absolute top-1 right-1 size-1.5 rounded-full bg-brand"
      />
    </Button>
  </SimpleTooltip>

  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[480px] p-5 gap-4">
      <DialogHeader class="space-y-1">
        <DialogTitle class="text-sm font-semibold">主播人设与表达风格</DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          起草提问箱回复、舰礼感谢信、生日祝福或商品介绍时，助手会遵循以下设定。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="说话风格 / 人设">
            <Input
              v-model="form.style"
              placeholder="例如：温柔元气、偶尔傲娇"
            />
          </FormField>

          <FormField label="对粉丝称呼">
            <Input
              v-model="form.fanTitle"
              placeholder="例如：小伙伴、舰长大人"
            />
          </FormField>

          <FormField label="常用口癖 / 直播梗">
            <Input
              v-model="form.catchphrases"
              placeholder="逗号分隔，如：冲鸭、晚安"
            />
          </FormField>

          <FormField label="常用落款 / 签名">
            <Input
              v-model="form.signature"
              placeholder="例如：—— 你们的小星"
            />
          </FormField>
        </div>

        <FormField label="表达禁用词 / 雷区">
          <Input
            v-model="form.taboos"
            placeholder="不希望出现在回复中的词或话题"
          />
        </FormField>

        <FormField label="其他写作偏好">
          <Textarea
            v-model="form.customNotes"
            rows="3"
            class="text-xs"
            placeholder="例如：提问箱回复控制在 80 字以内，不要太正式"
          />
        </FormField>
      </div>

      <DialogFooter class="gap-1.5 pt-2 border-t border-border/70">
        <Button
          size="xs"
          variant="outline"
          @click="open = false"
        >
          取消
        </Button>
        <Button
          size="xs"
          :loading="saving"
          @click="onSave"
        >
          保存偏好
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
