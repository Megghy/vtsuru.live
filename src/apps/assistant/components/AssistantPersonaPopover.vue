<script setup lang="ts">
import { UserRoundCog } from 'lucide-vue-next'
import { reactive, ref, watch } from 'vue'

import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { toast } from '@/shared/utils'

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
  if (val) {
    if (!store.persona) {
      await store.loadPersona()
    }
    syncFromStore()
  }
})

async function onSave() {
  saving.value = true
  try {
    await store.updatePersona({ ...form })
    toast.success('已保存人设与表达风格偏好')
    open.value = false
  } catch (e) {
    toast.error(e instanceof Error ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <span class="inline-flex">
        <SimpleTooltip content="主播人设与表达风格偏好">
          <Button
            variant="ghost"
            size="icon-xs"
            class="text-muted-foreground"
            aria-label="主播人设偏好"
          >
            <UserRoundCog class="size-3.5" />
          </Button>
        </SimpleTooltip>
      </span>
    </PopoverTrigger>
    <PopoverContent
      align="end"
      class="w-[420px] max-w-[92vw] space-y-3"
    >
      <div class="space-y-0.5">
        <div class="text-xs font-semibold text-foreground">主播人设与表达风格</div>
        <p class="text-[11px] text-muted-foreground leading-relaxed">
          起草提问箱回复、舰礼感谢信、生日祝福或商品介绍时，助手会自动遵循以下偏好。
        </p>
      </div>

      <div class="space-y-2.5">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
            rows="2"
            placeholder="例如：提问箱回复控制在 80 字以内，不要太正式"
          />
        </FormField>
      </div>

      <div class="flex justify-end gap-1.5 pt-1 border-t border-border/70">
        <Button
          size="xs"
          variant="outline"
          @click="open = false"
        >
          取消
        </Button>
        <Button
          size="xs"
          :disabled="saving"
          @click="onSave"
        >
          {{ saving ? '保存中…' : '保存偏好' }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
