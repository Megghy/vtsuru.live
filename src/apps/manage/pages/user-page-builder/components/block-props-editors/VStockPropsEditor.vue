<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { BlockNode } from '@/domains/user-page/block/schema'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import PropsGrid from '../editors/PropsGrid.vue'
import { useBlockPropsEditor } from './useBlockPropsEditor'

const props = defineProps<{ block: BlockNode }>()
const { blockProps } = useBlockPropsEditor(() => props.block)

const titleModel = computed({
  get: () => String(blockProps.value.title ?? 'VStock 实时行情'),
  set: (v: string) => {
    blockProps.value.title = v
  },
})

function formatStoredRoomId(raw: unknown): string {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? String(raw) : ''
}

const roomIdDraft = ref(formatStoredRoomId(blockProps.value.roomId))
const roomIdError = ref('')

watch(
  () => blockProps.value.roomId,
  (val) => {
    const formatted = formatStoredRoomId(val)
    if (!roomIdError.value && formatted !== roomIdDraft.value) {
      roomIdDraft.value = formatted
    }
  },
)

function handleRoomIdUpdate(value: string | number) {
  const raw = String(value)
  roomIdDraft.value = raw
  const trimmed = raw.trim()
  if (!trimmed) {
    roomIdError.value = ''
    blockProps.value.roomId = null
    return
  }
  if (!/^\d+$/.test(trimmed)) {
    roomIdError.value = '请输入正整数房间号'
    return
  }
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    roomIdError.value = '请输入有效的正整数房间号'
    return
  }
  roomIdError.value = ''
  blockProps.value.roomId = parsed
}

const layoutModel = computed({
  get: () => (blockProps.value.layout === 'compact' ? 'compact' : 'card'),
  set: (v: string) => {
    if (v === 'card' || v === 'compact') {
      blockProps.value.layout = v
    }
  },
})

const colorSchemeModel = computed({
  get: () => (blockProps.value.colorScheme === 'intl' ? 'intl' : 'cn'),
  set: (v: string) => {
    if (v === 'cn' || v === 'intl') {
      blockProps.value.colorScheme = v
    }
  },
})

const showSparklineModel = computed({
  get: () => blockProps.value.showSparkline !== false,
  set: (v: boolean) => {
    blockProps.value.showSparkline = v
  },
})

const showClubModel = computed({
  get: () => blockProps.value.showClub !== false,
  set: (v: boolean) => {
    blockProps.value.showClub = v
  },
})
</script>

<template>
  <PropsGrid>
    <FormField label="区块标题">
      <Input
        v-model="titleModel"
        maxlength="60"
      />
    </FormField>

    <FormField
      label="指定房间号（选填）"
      :error="roomIdError || undefined"
      :description="roomIdError ? undefined : '留空时自动使用当前主播绑定的 B 站直播间房间号'"
    >
      <Input
        :model-value="roomIdDraft"
        placeholder="留空自动读取绑定房间"
        @update:model-value="handleRoomIdUpdate"
      />
    </FormField>

    <FormField label="展示样式">
      <ToggleGroup
        v-model="layoutModel"
        type="single"
        class="grid grid-cols-2 w-full"
      >
        <ToggleGroupItem value="card">标准卡片</ToggleGroupItem>
        <ToggleGroupItem value="compact">紧凑横条</ToggleGroupItem>
      </ToggleGroup>
    </FormField>

    <FormField label="涨跌配色">
      <ToggleGroup
        v-model="colorSchemeModel"
        type="single"
        class="grid grid-cols-2 w-full"
      >
        <ToggleGroupItem value="cn">红涨绿跌</ToggleGroupItem>
        <ToggleGroupItem value="intl">绿涨红跌</ToggleGroupItem>
      </ToggleGroup>
    </FormField>

    <SettingRow
      v-model="showSparklineModel"
      type="switch"
      title="显示分时折线"
    />

    <SettingRow
      v-model="showClubModel"
      type="switch"
      title="显示股东会与应援"
    />
  </PropsGrid>
</template>
