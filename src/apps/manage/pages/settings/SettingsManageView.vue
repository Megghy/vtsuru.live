<script setup lang="ts">
import { computed, ref } from 'vue'

import {
  DEFAULT_PUBLIC_STATS_SETTING,
  PatchSetting,
  SetFunctionEnabled,
  type SettingPublicStats,
  useAccount,
} from '@/api/account'
import { FunctionTypes, type SettingSendEmail, type UserSetting } from '@/api/generated/model'
import { DemoReadOnlyError } from '@/api/query'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { Badge } from '@/shared/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { formatUserError, useMessage } from '@/shared/utils'

const accountInfo = useAccount()
const message = useMessage()

const isSaving = ref(false)

const functionList = [
  { type: FunctionTypes.SongList, label: '公开歌单', description: '在主页展示可搜索的歌单' },
  { type: FunctionTypes.QuestionBox, label: '提问箱', description: '接收观众的匿名或实名提问' },
  { type: FunctionTypes.Schedule, label: '直播日程', description: '公开每周排班与开播预告' },
  { type: FunctionTypes.SongRequest, label: '弹幕点播', description: '接收弹幕点歌并管理点播队列' },
  { type: FunctionTypes.Queue, label: '弹幕排队', description: '管理水友赛与连麦的排队顺序' },
  { type: FunctionTypes.Point, label: '积分商城', description: '让观众积累积分并兑换礼物' },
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
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('修改失败', err))
  } finally {
    isSaving.value = false
  }
}

const publicStatsOptions: ReadonlyArray<{
  key: keyof SettingPublicStats
  label: string
  description: string
  requiresSummary?: boolean
}> = [
  {
    key: 'enableLiveSummary',
    label: '公开直播统计概览',
    description: '允许在个人主页「直播统计概览」区块展示近期开播场次、时长与弹幕总量（默认关闭）',
  },
  {
    key: 'enableIncomeStats',
    label: '公开收益趋势与汇总',
    description: '独立隐私开关，默认关闭；仅在同时开启「公开直播统计概览」后生效',
    requiresSummary: true,
  },
  {
    key: 'enableGuardList',
    label: '公开在舰名单',
    description: '允许展示当前有效舰长 / 提督 / 总督列表与人数（默认关闭）',
  },
  {
    key: 'enableDanmakuRanking',
    label: '公开弹幕活跃榜',
    description: '允许展示近期弹幕互动次数排行（默认关闭）',
  },
  {
    key: 'enableMedalRanking',
    label: '公开粉丝牌排行',
    description: '允许展示已记录的粉丝牌等级排行（默认关闭）',
  },
  {
    key: 'enableSongRequestRanking',
    label: '公开热歌点播榜',
    description: '允许展示近期歌曲点播次数排行（默认关闭）',
  },
  {
    key: 'enableGiftCatalog',
    label: '公开礼物目录',
    description: '允许在个人主页渲染直播间可用礼物配置目录（默认开启）',
  },
]

const publicStatsSetting = computed<SettingPublicStats>(() => {
  const settings = accountInfo.value?.settings as (UserSetting & { publicStats?: SettingPublicStats }) | undefined
  return {
    ...DEFAULT_PUBLIC_STATS_SETTING,
    ...settings?.publicStats,
  }
})

async function updatePublicStatsFlag(key: keyof SettingPublicStats, checked: boolean) {
  if (!accountInfo.value || isSaving.value) return
  isSaving.value = true
  try {
    const patch: Partial<SettingPublicStats> =
      key === 'enableLiveSummary' && !checked ? { [key]: checked, enableIncomeStats: false } : { [key]: checked }
    await PatchSetting('PublicStats', patch)
    message.success('已保存')
  } catch (err) {
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('修改失败', err))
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
    if (err instanceof DemoReadOnlyError) return
    message.error(formatUserError('修改失败', err))
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <Card v-reveal="'section'">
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

    <Card v-reveal="'section'">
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

    <Card v-reveal="'section'">
      <CardHeader>
        <CardTitle>个人主页公开统计隐私开关</CardTitle>
        <p class="text-[11px] text-muted-foreground">
          控制个人主页统计区块能否展示对应数据；收益统计需在开启直播统计概览后单独开启。
        </p>
      </CardHeader>
      <CardContent class="grid gap-2 sm:grid-cols-2">
        <SettingRow
          v-for="option in publicStatsOptions"
          :key="option.key"
          :title="option.label"
          :description="option.description"
          class="min-w-0"
          variant="card"
        >
          <Switch
            :aria-label="option.label"
            :disabled="isSaving || Boolean(option.requiresSummary && !publicStatsSetting.enableLiveSummary)"
            :model-value="publicStatsSetting[option.key]"
            @update:model-value="updatePublicStatsFlag(option.key, $event)"
          />
        </SettingRow>
      </CardContent>
    </Card>
  </div>
</template>
