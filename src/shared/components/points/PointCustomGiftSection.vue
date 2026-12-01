<script setup lang="ts">
import Add24Filled from '@vicons/fluent/es/Add24Filled'
import Delete24Regular from '@vicons/fluent/es/Delete24Regular'
import Info24Filled from '@vicons/fluent/es/Info24Filled'
import Search24Regular from '@vicons/fluent/es/Search24Regular'
import { computed, ref } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

const props = defineProps<{
  giftPercentMap: Record<string, number>
  canEdit: boolean
  isSaving: boolean
  onSaveAll: () => Promise<boolean>
}>()

const emit = defineEmits<{
  'update-point': [name: string, point: number]
  'set-gift': [name: string, point: number]
  'remove-gift': [name: string]
}>()

const giftSearchKeyword = ref('')
const showAddGiftModal = ref(false)
const addGiftModel = ref<{ name: string; point: number; nameError: string; pointError: string }>({
  name: '',
  point: 1,
  nameError: '',
  pointError: '',
})

const totalCount = computed(() => Object.keys(props.giftPercentMap ?? {}).length)

const customGiftEntries = computed(() => {
  const keyword = giftSearchKeyword.value.trim().toLowerCase()
  const entries = Object.entries(props.giftPercentMap ?? {})
  if (!keyword) return entries
  return entries.filter(([name]) => name.toLowerCase().includes(keyword))
})

async function addGift() {
  addGiftModel.value.nameError = ''
  addGiftModel.value.pointError = ''
  const trimmedName = addGiftModel.value.name.trim()

  if (!trimmedName) {
    addGiftModel.value.nameError = '请输入礼物名称'
    return
  }
  if (props.giftPercentMap[trimmedName] !== undefined) {
    addGiftModel.value.nameError = '此礼物名称已存在'
    return
  }
  if (!addGiftModel.value.point || addGiftModel.value.point <= 0) {
    addGiftModel.value.pointError = '积分必须大于 0'
    return
  }

  emit('set-gift', trimmedName, addGiftModel.value.point)
  const ok = await props.onSaveAll()
  if (ok) {
    addGiftModel.value = { name: '', point: 1, nameError: '', pointError: '' }
    showAddGiftModal.value = false
  } else {
    emit('remove-gift', trimmedName)
  }
}

async function deleteGift(name: string) {
  const backup = props.giftPercentMap[name]
  emit('remove-gift', name)
  const ok = await props.onSaveAll()
  if (!ok && backup !== undefined) {
    emit('set-gift', name, backup)
  }
}

function handleAddGiftKeyDown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !props.isSaving) {
    void addGift()
  }
}
</script>

<template>
  <div class="space-y-2.5">
    <div class="flex-between flex-wrap gap-2">
      <div class="flex items-center gap-1.5 font-medium text-foreground">
        <span>自定义礼物固定积分</span>
        <Badge
          v-if="totalCount > 0"
          variant="secondary"
          size="xs"
        >
          {{ totalCount }}
        </Badge>
      </div>

      <div class="flex items-center gap-2">
        <div
          v-if="totalCount > 5"
          class="relative w-44"
        >
          <Search24Regular class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
          <Input
            v-model="giftSearchKeyword"
            placeholder="筛选礼物名称"
            class="pl-8"
          />
        </div>
        <Button
          variant="outline"
          :disabled="!canEdit"
          @click="showAddGiftModal = true"
        >
          <Add24Filled class="size-3.5 mr-1" />
          添加礼物
        </Button>
      </div>
    </div>

    <Empty
      v-if="customGiftEntries.length === 0"
      :description="giftSearchKeyword ? '没有匹配的自定义礼物' : '暂无自定义礼物'"
      class="py-5"
    />

    <div
      v-else
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
    >
      <SettingRow
        v-for="[giftName] in customGiftEntries"
        :key="giftName"
        :title="giftName"
        :description="`固定 ${giftPercentMap[giftName]} 积分`"
        class="bg-background"
      >
        <div class="flex items-center gap-1.5 shrink-0">
          <NumberField
            :model-value="giftPercentMap[giftName]"
            :disabled="!canEdit"
            :min="0"
            class="w-20"
            @update:model-value="(v) => emit('update-point', giftName, v ?? 0)"
          />
          <Popconfirm
            title="确定要删除这个礼物配置吗?"
            positive-text="删除"
            negative-text="取消"
            @positive-click="deleteGift(giftName)"
          >
            <template #trigger>
              <Button
                variant="ghost"
                size="icon-xs"
                class="text-destructive hover:bg-destructive/10"
                :disabled="!canEdit || isSaving"
              >
                <Delete24Regular class="size-3.5" />
              </Button>
            </template>
            确定要删除「{{ giftName }}」的积分配置吗?
          </Popconfirm>
        </div>
      </SettingRow>
    </div>

    <Dialog v-model:open="showAddGiftModal">
      <DialogContent class="sm:max-w-md p-4 space-y-3">
        <DialogHeader class="pb-2 border-b border-border/60">
          <DialogTitle class="text-sm flex items-center gap-1.5">
            <span>添加自定义礼物</span>
            <Tooltip>
              <TooltipTrigger as-child>
                <Info24Filled class="size-3.5 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent>此处填写的是收到该礼物时直接赠送的固定积分，而非比例。</TooltipContent>
            </Tooltip>
          </DialogTitle>
        </DialogHeader>

        <div class="space-y-3 text-xs">
          <FormField
            label="礼物名称"
            required
            :error="addGiftModel.nameError"
          >
            <Input
              v-model="addGiftModel.name"
              placeholder="请输入礼物名称（如：小花花）"
              @keydown="handleAddGiftKeyDown"
            />
          </FormField>

          <FormField
            label="给予积分"
            required
            :error="addGiftModel.pointError"
          >
            <NumberField
              v-model="addGiftModel.point"
              placeholder="请输入积分数量"
              :min="1"
              class="w-full"
              @keydown="handleAddGiftKeyDown"
            />
          </FormField>
        </div>

        <DialogFooter class="pt-2 border-t border-border/60">
          <Button
            variant="outline"
            @click="showAddGiftModal = false"
          >
            取消
          </Button>
          <Button
            :loading="isSaving"
            :disabled="!addGiftModel.name || !addGiftModel.point || addGiftModel.point <= 0"
            @click="addGift"
          >
            确定并保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
