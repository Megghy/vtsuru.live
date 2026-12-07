<script setup lang="ts">
import type { ObsLotteryContentConfig } from '@/apps/obs/core/obsWidgetConfig'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'

const content = defineModel<ObsLotteryContentConfig>({ required: true })
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">抽奖信息展示</div>

      <FormField
        label="抽奖标题 / 奖品说明"
        description="留空时显示默认的「直播抽奖 / 中奖结果」"
      >
        <Input
          v-model="content.customTitle"
          placeholder="例如：月卡抽奖 x2"
        />
      </FormField>

      <FormField
        label="参与口令 / 规则提示"
        description="在等待参与阶段向观众展示的提示语"
      >
        <Input
          v-model="content.triggerHint"
          placeholder="例如：发送【抽奖】参与本轮"
        />
      </FormField>
    </div>

    <Separator />

    <div class="space-y-3">
      <div class="text-xs font-semibold text-foreground">元素显隐开关</div>

      <SettingRow
        v-model="content.showHeader"
        type="switch"
        variant="none"
        title="显示顶部标题栏"
      />

      <SettingRow
        v-model="content.showCount"
        type="switch"
        variant="none"
        title="显示参与 / 中奖人数"
      />

      <SettingRow
        v-model="content.showAvatar"
        type="switch"
        variant="none"
        title="显示观众头像"
      />

      <SettingRow
        v-model="content.showFansMedal"
        type="switch"
        variant="none"
        title="显示粉丝牌徽章"
      />

      <SettingRow
        v-model="content.hideParticipantsWhenWaiting"
        type="switch"
        variant="none"
        title="等待阶段隐藏参与者列表"
        description="仅显示人数与口令，避免刷屏，开奖时直接揭晓"
      />

      <SettingRow
        v-model="content.showEmptyState"
        type="switch"
        variant="none"
        title="无人参与时显示提示文案"
      />
    </div>
  </div>
</template>
