<script setup lang="ts">
import { ref, watch } from 'vue'

import { PatchSetting, SetFunctionEnabled, useAccount } from '@/api/account'
import { FunctionTypes, type SettingSendEmail } from '@/api/generated/model'
import AssistantTriggerButton from '@/apps/assistant/components/AssistantTriggerButton.vue'
import { useRouteQueryParam } from '@/composables/useRouteQueryParam'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { useMessage } from '@/shared/utils'

import BlackListPane from './BlackListPane.vue'

const accountInfo = useAccount()
const message = useMessage()

const isSaving = ref(false)

const selectedTab = useRouteQueryParam('setting', 'general', { transform: String })
watch(
  selectedTab,
  (v) => {
    if (v === 'index') selectedTab.value = 'general'
  },
  { immediate: true },
)

const functionList: { type: FunctionTypes; label: string }[] = [
  { type: FunctionTypes.SongList, label: '歌单' },
  { type: FunctionTypes.QuestionBox, label: '提问箱（棉花糖）' },
  { type: FunctionTypes.Schedule, label: '日程' },
  { type: FunctionTypes.SongRequest, label: '点播' },
  { type: FunctionTypes.Queue, label: '排队' },
  { type: FunctionTypes.Point, label: '积分和礼物' },
  { type: FunctionTypes.VideoCollect, label: '视频征集' },
  { type: FunctionTypes.CheckInRanking, label: '签到排行' },
]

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
  <Card>
    <CardHeader class="p-3.5 flex-row items-center justify-between gap-2 space-y-0">
      <CardTitle> 系统设置 </CardTitle>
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

    <CardContent>
      <Tabs
        v-model="selectedTab"
        class="w-full"
      >
        <TabsList class="grid w-full grid-cols-2 max-w-xs mb-3">
          <TabsTrigger value="general"> 常规 </TabsTrigger>
          <TabsTrigger value="blacklist"> 黑名单 </TabsTrigger>
        </TabsList>

        <!-- 常规设置 -->
        <TabsContent value="general" class="space-y-4">
          <!-- 启用功能 -->
          <div class="space-y-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">启用功能</span>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-md border border-border/60 bg-muted/20">
              <label
                v-for="item in functionList"
                :key="item.type"
                class="flex items-center gap-2 cursor-pointer text-xs font-medium select-none text-foreground hover:text-primary transition-colors"
              >
                <Checkbox
                  :model-value="isFunctionEnabled(item.type)"
                  :disabled="isSaving"
                  @update:model-value="(val) => toggleFunction(item.type, Boolean(val))"
                />
                <span>{{ item.label }}</span>
              </label>
            </div>
          </div>

          <Separator />

          <!-- 通知设置 -->
          <div class="space-y-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">邮件通知</span>
            <div
              v-if="accountInfo?.settings?.sendEmail"
              class="flex flex-col gap-2"
            >
              <SettingRow
                type="switch"
                title="收到新提问时发送邮件"
                variant="compact"
                :disabled="isSaving"
                :model-value="accountInfo.settings.sendEmail.recieveQA"
                @change="(val) => updateEmailFlag('recieveQA', Boolean(val))"
              />

              <SettingRow
                type="switch"
                title="提问收到回复时发送邮件"
                variant="compact"
                :disabled="isSaving"
                :model-value="accountInfo.settings.sendEmail.recieveQAReply"
                @change="(val) => updateEmailFlag('recieveQAReply', Boolean(val))"
              />

              <SettingRow
                type="switch"
                title="积分礼物有新用户兑换时发送邮件"
                variant="compact"
                :disabled="isSaving"
                :model-value="accountInfo.settings.sendEmail.receiveOrder"
                @change="(val) => updateEmailFlag('receiveOrder', Boolean(val))"
              />
            </div>
          </div>
        </TabsContent>

        <!-- 黑名单设置 -->
        <TabsContent value="blacklist">
          <BlackListPane />
        </TabsContent>
      </Tabs>
    </CardContent>
  </Card>
</template>
