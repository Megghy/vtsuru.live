<script setup lang="ts">
import { BellRing } from 'lucide-vue-next'
import { computed } from 'vue'

import type { ObsListContentConfig, ObsWidgetModuleId } from '@/apps/obs/core/obsWidgetConfig'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  moduleId: ObsWidgetModuleId
}>()

const emit = defineEmits<{
  'preview-feedback': [tone: 'danger' | 'success']
}>()

const content = defineModel<ObsListContentConfig>({ required: true })

const supportsFeedback = computed(
  () => props.moduleId === 'live-request' || props.moduleId === 'music-request' || props.moduleId === 'queue',
)

const indexStyles = [
  { value: 'badge', label: '徽标' },
  { value: 'hash', label: '#号' },
  { value: 'number', label: '数字' },
  { value: 'none', label: '隐藏' },
] as const

const feedbackModes = [
  { value: 'off', label: '关闭' },
  { value: 'failed', label: '仅失败' },
  { value: 'all', label: '全部' },
] as const
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">结构模块开关</div>

      <FormField
        label="自定义标题覆盖"
        description="留空时沿用模块设置中的标题"
      >
        <Input
          v-model="content.customTitle"
          placeholder="例如：今日歌单 / 车队排队"
        />
      </FormField>

      <SettingRow
        v-model="content.showHeader"
        type="switch"
        variant="none"
        title="显示顶部标题栏"
      />

      <div
        v-if="content.showHeader"
        class="pl-3 space-y-2 border-l border-border"
      >
        <SettingRow
          v-model="content.showStatusDot"
          type="switch"
          variant="none"
          title="显示状态指示点"
        />
        <SettingRow
          v-model="content.showCount"
          type="switch"
          variant="none"
          title="显示数量角标"
        />
      </div>

      <SettingRow
        v-model="content.showCurrent"
        type="switch"
        variant="none"
        title="显示当前进行中焦点区"
      />

      <div
        v-if="content.showCurrent"
        class="pl-3 space-y-2 border-l border-border"
      >
        <SettingRow
          v-model="content.showCurrentAvatar"
          type="switch"
          variant="none"
          title="显示当前项头像 / 封面"
        />
        <SettingRow
          v-if="props.moduleId === 'live-request' || props.moduleId === 'music-request'"
          v-model="content.showCurrentProgress"
          type="switch"
          variant="none"
          title="显示当前播放进度条"
        />
        <SettingRow
          v-if="props.moduleId === 'music-request'"
          v-model="content.showCurrentLyric"
          type="switch"
          variant="none"
          title="显示当前播放歌词"
        />
      </div>

      <SettingRow
        v-model="content.showEmptyState"
        type="switch"
        variant="none"
        title="无队列项时显示空占位文案"
        description="纯文字无框场景下可关闭以保持画面整洁"
      />
    </div>

    <Separator />

    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">列表行内容字段</div>

      <FormField label="序号风格">
        <ToggleGroup
          v-model="content.indexStyle"
          type="single"
          class="w-full grid grid-cols-4"
        >
          <ToggleGroupItem
            v-for="idx in indexStyles"
            :key="idx.value"
            :value="idx.value"
          >
            {{ idx.label }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <SettingRow
        v-model="content.showSecondary"
        type="switch"
        variant="none"
        title="显示副文本"
        description="如歌曲原唱、点歌备注或排队附加说明"
      />

      <SettingRow
        v-model="content.showBadges"
        type="switch"
        variant="none"
        title="显示标签徽章"
        description="如点歌人、粉丝牌、SC 金额与置顶标记"
      />

      <FormField
        v-if="content.showBadges"
        label="徽章排布位置"
      >
        <ToggleGroup
          v-model="content.badgePosition"
          type="single"
          class="w-full grid grid-cols-2"
        >
          <ToggleGroupItem value="inline">同行右侧</ToggleGroupItem>
          <ToggleGroupItem value="below">换行次行</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <SettingRow
        v-if="props.moduleId === 'live-request-today'"
        v-model="content.showTimestamp"
        type="switch"
        variant="none"
        title="显示完成时间"
      />

      <template v-if="props.moduleId === 'live-request' || props.moduleId === 'queue'">
        <Separator />
        <SettingRow
          v-model="content.showFooterRules"
          type="switch"
          variant="none"
          title="显示底部参与规则"
        />
        <FormField
          v-if="content.showFooterRules"
          label="规则展示形式"
        >
          <ToggleGroup
            v-model="content.footerRuleStyle"
            type="single"
            class="w-full grid grid-cols-2"
          >
            <ToggleGroupItem value="tags">标签块</ToggleGroupItem>
            <ToggleGroupItem value="inline">行内分隔文字</ToggleGroupItem>
          </ToggleGroup>
        </FormField>
      </template>
      <template v-if="supportsFeedback">
        <Separator />
        <div class="space-y-3">
          <div class="flex-between gap-2">
            <span class="text-xs font-semibold text-foreground">状态反馈提示</span>
            <Button
              v-if="content.feedbackMode !== 'off'"
              size="xs"
              variant="outline"
              class="gap-1"
              @click="emit('preview-feedback', 'danger')"
            >
              <BellRing class="size-3.5" />
              测试提示
            </Button>
          </div>
          <FormField
            label="显示范围"
            description="在组件内联展示冷却、门槛不足等回执"
          >
            <ToggleGroup
              v-model="content.feedbackMode"
              type="single"
              class="w-full grid grid-cols-3"
            >
              <ToggleGroupItem
                v-for="mode in feedbackModes"
                :key="mode.value"
                :value="mode.value"
              >
                {{ mode.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </div>
      </template>
    </div>
  </div>
</template>
