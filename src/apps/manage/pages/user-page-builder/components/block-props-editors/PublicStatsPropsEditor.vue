<script setup lang="ts">
import { computed } from 'vue'

import type { BlockNode } from '@/domains/user-page/block/schema'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'

import PropsGrid from '../editors/PropsGrid.vue'
import { useBlockPropsEditor } from './useBlockPropsEditor'

const props = defineProps<{ block: BlockNode }>()
const { blockProps } = useBlockPropsEditor(() => props.block)

const blockType = computed(() => props.block.type)

const DEFAULT_TITLES: Record<string, string> = {
  liveStats: '直播统计概览',
  danmakuRanking: '弹幕活跃榜',
  medalRanking: '粉丝牌排行',
  guardList: '在舰名单',
  songRanking: '热歌点播榜',
  giftCatalog: '礼物目录',
}

const titleModel = computed({
  get: () => String(blockProps.value.title ?? DEFAULT_TITLES[blockType.value] ?? ''),
  set: (v: string) => {
    blockProps.value.title = v
  },
})

const daysModel = computed({
  get: () => Number(blockProps.value.days ?? 30),
  set: (v: number) => {
    blockProps.value.days = v
  },
})

const countModel = computed({
  get: () => Number(blockProps.value.count ?? (blockType.value === 'giftCatalog' ? 18 : 10)),
  set: (v: number) => {
    blockProps.value.count = v
  },
})

const limitModel = computed({
  get: () => Number(blockProps.value.limit ?? 50),
  set: (v: number) => {
    blockProps.value.limit = v
  },
})

const coinTypeModel = computed({
  get: () => {
    const v = blockProps.value.coinType
    return v === 'gold' || v === 'silver' ? v : 'all'
  },
  set: (v: string) => {
    blockProps.value.coinType = v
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
      v-if="blockType === 'liveStats' || blockType === 'danmakuRanking' || blockType === 'songRanking'"
      label="统计天数"
    >
      <NumberField
        v-model="daysModel"
        :min="7"
        :max="60"
      />
    </FormField>

    <FormField
      v-if="blockType === 'danmakuRanking' || blockType === 'medalRanking' || blockType === 'songRanking'"
      label="展示人数"
    >
      <NumberField
        v-model="countModel"
        :min="5"
        :max="50"
      />
    </FormField>

    <FormField
      v-if="blockType === 'guardList'"
      label="展示人数上限"
    >
      <NumberField
        v-model="limitModel"
        :min="10"
        :max="200"
      />
    </FormField>

    <FormField
      v-if="blockType === 'giftCatalog'"
      label="礼物分类"
    >
      <Select v-model="coinTypeModel">
        <SelectTrigger>
          <SelectValue placeholder="礼物分类" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部礼物</SelectItem>
          <SelectItem value="gold">付费礼物（金瓜子）</SelectItem>
          <SelectItem value="silver">免费礼物（银瓜子）</SelectItem>
        </SelectContent>
      </Select>
    </FormField>

    <FormField
      v-if="blockType === 'giftCatalog'"
      label="展示数量"
    >
      <NumberField
        v-model="countModel"
        :min="6"
        :max="60"
      />
    </FormField>

    <SettingRow
      v-if="blockType === 'liveStats'"
      title="显示每日趋势图"
      variant="none"
      class="py-1"
    >
      <Switch
        :model-value="blockProps.showDailyChart !== false"
        @update:model-value="(val) => (blockProps.showDailyChart = val)"
      />
    </SettingRow>

    <SettingRow
      v-if="blockType === 'liveStats'"
      title="显示收益趋势（需在隐私设置开启）"
      variant="none"
      class="py-1"
    >
      <Switch
        :model-value="blockProps.showIncomeCurve !== false"
        @update:model-value="(val) => (blockProps.showIncomeCurve = val)"
      />
    </SettingRow>

    <SettingRow
      v-if="blockType === 'guardList'"
      title="显示总督/提督/舰长统计标签"
      variant="none"
      class="py-1"
    >
      <Switch
        :model-value="blockProps.showLevelSummary !== false"
        @update:model-value="(val) => (blockProps.showLevelSummary = val)"
      />
    </SettingRow>

    <SettingRow
      v-if="blockType === 'giftCatalog'"
      title="包含盲盒礼物"
      variant="none"
      class="py-1"
    >
      <Switch
        :model-value="blockProps.showBlindBox !== false"
        @update:model-value="(val) => (blockProps.showBlindBox = val)"
      />
    </SettingRow>
  </PropsGrid>
</template>
