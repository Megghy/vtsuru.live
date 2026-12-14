<script setup lang="ts">
import { Volume2 } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { playNotificationTone } from '@/apps/client/data/notificationSound'
import type { ActionStep, TriggerType } from '@/apps/client/store/autoAction/types'
import { ActionType } from '@/apps/client/store/autoAction/types'
import { useSettings } from '@/apps/client/store/useSettings'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Textarea } from '@/shared/ui/textarea'

import TemplateEditor from '../TemplateEditor.vue'

const props = defineProps<{
  step: ActionStep
  triggerType: TriggerType
}>()

const router = useRouter()
const settingsStore = useSettings()

const showDesktopModel = computed({
  get: () => props.step.config.notificationShowDesktop ?? true,
  set: (val: boolean) => {
    props.step.config.notificationShowDesktop = val
  },
})

const showToastModel = computed({
  get: () => props.step.config.notificationShowToast ?? true,
  set: (val: boolean) => {
    props.step.config.notificationShowToast = val
  },
})

const playSoundModel = computed({
  get: () => props.step.config.notificationPlaySound ?? true,
  set: (val: boolean) => {
    props.step.config.notificationPlaySound = val
  },
})

const toastLevelModel = computed({
  get: () => props.step.config.notificationToastLevel ?? 'info',
  set: (val: string) => {
    props.step.config.notificationToastLevel = val as 'info' | 'success' | 'warning' | 'error'
  },
})

const soundPresetModel = computed({
  get: () => props.step.config.notificationSoundPreset ?? 'chime',
  set: (val: string) => {
    props.step.config.notificationSoundPreset = val as 'chime' | 'alert' | 'soft'
  },
})

const bypassGlobalModel = computed({
  get: () => Boolean(props.step.config.notificationBypassGlobalSwitch),
  set: (val: boolean) => {
    props.step.config.notificationBypassGlobalSwitch = val
  },
})

const obsNotifyTypeModel = computed({
  get: () => props.step.config.obsNotifyType ?? 'success',
  set: (val: string) => {
    props.step.config.obsNotifyType = val as 'success' | 'failed'
  },
})

const webhookMethodModel = computed({
  get: () => props.step.config.webhookMethod ?? 'POST',
  set: (val: string) => {
    props.step.config.webhookMethod = val as 'POST' | 'PUT'
  },
})

const toastLevelOptions = [
  { label: '普通信息', value: 'info' },
  { label: '成功提示', value: 'success' },
  { label: '警告提醒', value: 'warning' },
  { label: '异常告警', value: 'error' },
]

const soundPresetOptions = [
  { label: '清脆提示音', value: 'chime' },
  { label: '告警提示音', value: 'alert' },
  { label: '柔和提示音', value: 'soft' },
]

function previewTone() {
  const volume = settingsStore.settings.notificationSettings?.soundVolume ?? 0.5
  void playNotificationTone(soundPresetModel.value, volume)
}
</script>

<template>
  <div class="space-y-3">
    <!-- 1. 客户端桌面 / 应用内通知 -->
    <template v-if="step.actionType === ActionType.SEND_NOTIFICATION">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="通知标题（可选，支持变量）">
          <Input
            v-model="step.config.notificationTitle"
            placeholder="留空则使用规则名称"
          />
        </FormField>

        <FormField
          type="select"
          label="Toast 样式"
          :options="toastLevelOptions"
          v-model="toastLevelModel"
        />
      </div>

      <FormField label="通知正文">
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          placeholder="例如：{{user.name}} 发送了 {{sc.price}} 元醒目留言"
          @update:model-value="step.template = $event"
        />
      </FormField>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <SettingRow
          type="switch"
          variant="compact"
          title="系统桌面通知"
          v-model="showDesktopModel"
        />
        <SettingRow
          type="switch"
          variant="compact"
          title="应用内 Toast"
          v-model="showToastModel"
        />
        <SettingRow
          type="switch"
          variant="compact"
          title="忽略桌面通知总开关"
          v-model="bypassGlobalModel"
        />
        <SettingRow
          type="switch"
          variant="compact"
          title="播放提示音"
          v-model="playSoundModel"
        />
      </div>

      <div
        v-if="playSoundModel"
        class="flex items-end gap-2"
      >
        <FormField
          label="提示音音色"
          class="w-44"
        >
          <Select v-model="soundPresetModel">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in soundPresetOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <Button
          variant="secondary"
          class="gap-1.5"
          @click="previewTone"
        >
          <Volume2 class="size-3.5" />
          试听
        </Button>
      </div>
    </template>

    <!-- 2. OBS 浮窗通知 -->
    <template v-else-if="step.actionType === ActionType.OBS_NOTIFY">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <FormField
          type="select"
          label="通知类型"
          :options="[
            { label: '成功 / 普通', value: 'success' },
            { label: '告警 / 失败', value: 'failed' },
          ]"
          v-model="obsNotifyTypeModel"
        />
        <FormField label="通知标题（可选）">
          <Input
            v-model="step.config.obsNotifyTitle"
            placeholder="默认使用规则名称"
          />
        </FormField>
        <FormField label="Source 标识">
          <Input
            v-model="step.config.obsNotifySource"
            placeholder="auto-action"
          />
        </FormField>
      </div>

      <FormField label="浮窗内容">
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          placeholder="例如：感谢 {{user.name}} 送出 {{gift.name}}"
          @update:model-value="step.template = $event"
        />
      </FormField>
    </template>

    <!-- 3. TTS 语音播报 -->
    <template v-else-if="step.actionType === ActionType.SPEAK_TTS">
      <FormField label="朗读文本模板">
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          placeholder="例如：感谢 {{user.name}} 的醒目留言：{{sc.message}}"
          @update:model-value="step.template = $event"
        />
      </FormField>
      <Alert size="sm">
        <Volume2 class="size-4" />
        <AlertTitle>使用客户端内置 TTS 引擎直接朗读</AlertTitle>
        <AlertDescription class="flex-between gap-2 mt-1">
          <span>无需开启读弹幕监听即可播报。</span>
          <Button
            variant="outline"
            size="xs"
            @click="router.push({ name: 'client-speech' })"
          >
            语音设置
          </Button>
        </AlertDescription>
      </Alert>
    </template>

    <!-- 4. Webhook -->
    <template v-else-if="step.actionType === ActionType.SEND_WEBHOOK">
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <FormField
          label="方法"
          class="sm:col-span-1"
        >
          <Select v-model="webhookMethodModel">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="POST">POST</SelectItem>
              <SelectItem value="PUT">PUT</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="目标 URL（支持变量）"
          class="sm:col-span-3"
          :error="!step.config.webhookUrl?.trim() ? '请填写 Webhook 地址' : undefined"
        >
          <Input
            v-model="step.config.webhookUrl"
            placeholder="https://example.com/webhook"
          />
        </FormField>
      </div>

      <FormField label="自定义请求头 JSON（可选）">
        <Textarea
          v-model="step.config.webhookHeadersJson"
          :rows="2"
          placeholder='{"Authorization": "Bearer token"}'
          class="font-mono text-xs"
        />
      </FormField>

      <FormField label="自定义请求体模板（可选，留空发送标准事件 JSON）">
        <Textarea
          v-model="step.config.webhookBodyTemplate"
          :rows="3"
          placeholder='{"text": "{{user.name}}: {{message}}"}'
          class="font-mono text-xs"
        />
      </FormField>
    </template>
  </div>
</template>
