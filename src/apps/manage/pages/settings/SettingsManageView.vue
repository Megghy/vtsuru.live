<script setup lang="ts">
import { computed, ref } from 'vue'

import { PatchSetting, SetFunctionEnabled, useAccount } from '@/api/account'
import { FunctionTypes, type SettingSendEmail } from '@/api/generated/model'
import AssistantTriggerButton from '@/apps/assistant/components/AssistantTriggerButton.vue'
import { Badge } from '@/shared/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { useMessage } from '@/shared/utils'

const accountInfo = useAccount()
const message = useMessage()

const isSaving = ref(false)

const functionList = [
  { type: FunctionTypes.SongList, label: '公开歌单', description: '在主页展示可搜索的歌单' },
  { type: FunctionTypes.QuestionBox, label: '提问箱（棉花糖）', description: '接收观众的匿名或实名提问' },
  { type: FunctionTypes.Schedule, label: '直播日程', description: '公开每周排班与开播预告' },
  { type: FunctionTypes.SongRequest, label: '弹幕点播', description: '接收弹幕点歌并管理点播队列' },
  { type: FunctionTypes.Queue, label: '弹幕排队', description: '管理水友赛与连麦的排队顺序' },
  { type: FunctionTypes.Point, label: '积分和礼物', description: '让观众积累积分并兑换礼物' },
  { type: FunctionTypes.VideoCollect, label: '视频征集', description: '征集并审核观众的视频投稿' },
  { type: FunctionTypes.CheckInRanking, label: '签到排行', description: '展示直播间观众的签到排名' },
]

const emailOptions = [
  { key: 'recieveQA', label: '提问箱收到新提问' },
  { key: 'recieveQAReply', label: '我的提问收到回复' },
  { key: 'receiveOrder', label: '观众兑换积分礼物' },
] as const satisfies ReadonlyArray<{ key: keyof SettingSendEmail; label: string }>

const enabledCount = computed(() => functionList.filter((item) => isFunctionEnabled(item.type)).length)

function isFunctionEnabled(fn: FunctionTypes): boolean {
  return accountInfo.value?.settings?.enableFunctions?.includes(fn) ?? false
}

async function toggleFunction(fn: FunctionTypes, checked: boolean) {
  if (!accountInfo.value || isSaving.value) return
  isSaving.value = true
  try {
    const ok = await SetFunctionEnabled(fn, checked)
    if (!ok) {
      message.error('修改失败')
    }
  } catch (err) {
    message.error(`修改失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    isSaving.value = false
  }
}

async function updateEmailFlag(key: keyof SettingSendEmail, checked: boolean) {
  if (!accountInfo.value?.settings?.sendEmail || isSaving.value) return
  isSaving.value = true
  try {
    await PatchSetting('SendEmail', { [key]: checked })
    message.success('已保存')
  } catch (err) {
    message.error(`修改失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <Card>
      <CardHeader class="flex-row items-center justify-between gap-2 space-y-0">
        <div class="flex items-center gap-2">
          <CardTitle>启用功能</CardTitle>
          <Badge variant="secondary">已启用 {{ enabledCount }} / {{ functionList.length }}</Badge>
        </div>
        <AssistantTriggerButton
          label="AI 改设置"
          tooltip="用自然语言一次批量调整功能开关、邮件通知、点播或积分规则"
          prompt="请帮我查看当前系统与功能设置，我想用自然语言批量调整以下配置："
          entity-type="setting"
          entity-id="system"
          entity-label="系统设置"
          display-mode="dock"
        />
      </CardHeader>
      <CardContent class="grid gap-2 sm:grid-cols-2">
        <SettingRow
          v-for="item in functionList"
          :key="item.type"
          :title="item.label"
          :description="item.description"
          class="min-w-0"
          variant="card"
        >
          <Switch
            :aria-label="item.label"
            :model-value="isFunctionEnabled(item.type)"
            :disabled="isSaving || !accountInfo?.settings?.enableFunctions"
            @update:model-value="toggleFunction(item.type, $event)"
          />
        </SettingRow>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>邮件通知</CardTitle>
        <p class="text-[11px] text-muted-foreground">接收邮件提醒前，请先在「账号安全」验证邮箱。</p>
      </CardHeader>
      <CardContent v-if="accountInfo?.settings?.sendEmail">
        <SettingRow
          v-for="option in emailOptions"
          :key="option.key"
          :title="option.label"
          variant="line"
        >
          <Switch
            :aria-label="option.label"
            :disabled="isSaving"
            :model-value="accountInfo.settings.sendEmail[option.key]"
            @update:model-value="updateEmailFlag(option.key, $event)"
          />
        </SettingRow>
      </CardContent>
    </Card>
  </div>
</template>
