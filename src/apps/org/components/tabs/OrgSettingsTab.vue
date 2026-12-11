<script setup lang="ts">
import { Bell, CheckCircle2, Copy, ExternalLink, Globe, Send, Sparkles, XCircle } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'

import { unwrapOk } from '@/api/query'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SettingRow } from '@/shared/ui/setting-row'
import { Spin } from '@/shared/ui/spin'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'

import {
  getOrgSettings,
  postOrgPublicSettings,
  postOrgWebhook,
  postOrgWebhookSendSummary,
  postOrgWebhookTest,
} from '../../api'
import { useOrgContext } from '../../composables/useOrgContext'
import type { OrgWebhookResult } from '../../types'

const ctx = useOrgContext()

const loading = ref(false)
const error = ref<string | null>(null)

// 公开页表单
const isPublic = ref(false)
const slug = ref('')
const publicTagline = ref('')
const avatarUrl = ref('')
const bannerUrl = ref('')
const publicNotice = ref('')
const showPublicLiveStatus = ref(true)
const showPublicSchedule = ref(true)
const savingPublic = ref(false)

// 通知推送表单
const webhookUrl = ref('')
const webhookSecret = ref('')
const hasWebhookSecret = ref(false)
const clearSecret = ref(false)
const notifyLiveStart = ref(false)
const notifyLiveStop = ref(false)
const notifyDailySummary = ref(false)
const webhookRelayConfigured = ref(true)
const savingWebhook = ref(false)
const testingWebhook = ref(false)
const sendingSummary = ref(false)
const lastWebhookResult = ref<OrgWebhookResult | null>(null)

const publicPagePath = computed(() => {
  const s = slug.value.trim().toLowerCase()
  return `/o/${s || ctx.orgId.value}`
})

const publicPageFullUrl = computed(() => {
  if (typeof window === 'undefined') return publicPagePath.value
  return `${window.location.origin}${publicPagePath.value}`
})

async function load() {
  if (!ctx.orgId.value) return
  loading.value = true
  error.value = null
  try {
    const s = unwrapOk(await getOrgSettings(ctx.orgId.value), '加载组织设置失败')
    isPublic.value = s.isPublic
    slug.value = s.slug || ''
    publicTagline.value = s.publicTagline || ''
    avatarUrl.value = s.avatarUrl || ''
    bannerUrl.value = s.bannerUrl || ''
    publicNotice.value = s.publicNotice || ''
    showPublicLiveStatus.value = s.showPublicLiveStatus
    showPublicSchedule.value = s.showPublicSchedule

    webhookUrl.value = s.webhookUrl || ''
    hasWebhookSecret.value = s.hasWebhookSecret
    webhookSecret.value = ''
    clearSecret.value = false
    notifyLiveStart.value = s.webhookNotifyLiveStart
    notifyLiveStop.value = s.webhookNotifyLiveStop
    notifyDailySummary.value = s.webhookNotifyDailySummary
    webhookRelayConfigured.value = s.webhookRelayConfigured !== false
  } catch (err) {
    const msg = err instanceof Error ? err.message : '加载组织设置失败'
    error.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
  }
}

async function savePublicSettings() {
  savingPublic.value = true
  try {
    unwrapOk(
      await postOrgPublicSettings(ctx.orgId.value, {
        isPublic: isPublic.value,
        slug: slug.value.trim() || undefined,
        avatarUrl: avatarUrl.value.trim() || undefined,
        bannerUrl: bannerUrl.value.trim() || undefined,
        publicTagline: publicTagline.value.trim() || undefined,
        publicNotice: publicNotice.value.trim() || undefined,
        showPublicLiveStatus: showPublicLiveStatus.value,
        showPublicSchedule: showPublicSchedule.value,
      }),
      '保存公开页设置失败',
    )
    toast.success('公开展示页配置已保存')
    await Promise.all([load(), ctx.loadOrgInfo()])
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存公开页设置失败')
  } finally {
    savingPublic.value = false
  }
}

async function saveWebhook() {
  savingWebhook.value = true
  try {
    unwrapOk(
      await postOrgWebhook(ctx.orgId.value, {
        webhookUrl: webhookUrl.value.trim() || undefined,
        webhookSecret: webhookSecret.value.trim() || undefined,
        clearSecret: clearSecret.value,
        webhookNotifyLiveStart: notifyLiveStart.value,
        webhookNotifyLiveStop: notifyLiveStop.value,
        webhookNotifyDailySummary: notifyDailySummary.value,
      }),
      '保存推送配置失败',
    )
    toast.success('通知推送配置已保存')
    await load()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存推送配置失败')
  } finally {
    savingWebhook.value = false
  }
}

async function runWebhookTest() {
  if (!webhookUrl.value.trim()) {
    toast.warning('请先填写通知接收地址')
    return
  }
  testingWebhook.value = true
  lastWebhookResult.value = null
  try {
    const res = unwrapOk(
      await postOrgWebhookTest(ctx.orgId.value, {
        webhookUrl: webhookUrl.value.trim(),
        webhookSecret: webhookSecret.value.trim() || undefined,
      }),
      '发送测试消息失败',
    )
    lastWebhookResult.value = res
    if (res.ok) {
      toast.success(`测试推送成功 (HTTP ${res.statusCode})`)
    } else {
      toast.error(`测试推送未通过: ${res.message || `HTTP ${res.statusCode}`}`)
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '发送测试消息失败')
  } finally {
    testingWebhook.value = false
  }
}

async function sendTodaySummary() {
  sendingSummary.value = true
  lastWebhookResult.value = null
  try {
    const res = unwrapOk(await postOrgWebhookSendSummary(ctx.orgId.value), '发送今日简报失败')
    lastWebhookResult.value = res
    if (res.ok) {
      toast.success('今日开播简报已推送')
    } else {
      toast.error(`简报推送失败: ${res.message || `HTTP ${res.statusCode}`}`)
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '发送今日简报失败')
  } finally {
    sendingSummary.value = false
  }
}

async function copyPublicUrl() {
  try {
    await navigator.clipboard.writeText(publicPageFullUrl.value)
    toast.success('公开页链接已复制')
  } catch {
    toast.error('复制失败，请手动选中复制')
  }
}

watch(() => ctx.refreshTick.value, () => void load())
onMounted(load)
</script>

<template>
  <div class="space-y-4 text-xs">
    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ error }}</span>
        <Button
          size="xs"
          variant="outline"
          @click="load"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <div
      v-else
      class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start"
    >
      <!-- 左：对外公开展示页 -->
      <Card>
        <CardHeader class="p-4 border-b border-border/60">
          <div class="flex-between gap-2 flex-wrap">
            <div>
              <CardTitle class="text-sm flex items-center gap-1.5">
                <Globe class="size-4 text-primary" />
                对外公开展示页
              </CardTitle>
              <CardDescription class="text-xs mt-0.5">
                向观众展示社团/公会简介、在播高亮、成员名单与本周联合日程，不含营收与内部备注。
              </CardDescription>
            </div>
            <Badge
              :variant="isPublic ? 'default' : 'secondary'"
              size="xs"
            >
              {{ isPublic ? '已公开' : '未公开' }}
            </Badge>
          </div>
        </CardHeader>

        <CardContent class="p-4 space-y-4">
          <SettingRow
            title="开启公开展示页"
            description="开启后访客无需登录即可通过专属链接浏览公会主页"
          >
            <Switch v-model:checked="isPublic" />
          </SettingRow>

          <FormField
            label="自定义短链标识"
            description="3-48 位小写字母、数字或连字符；留空则使用组织 ID"
          >
            <div class="flex items-center gap-2 flex-wrap">
              <div class="flex items-center flex-1 min-w-[200px]">
                <span class="px-2.5 h-8 inline-flex items-center rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground font-mono text-xs">
                  /o/
                </span>
                <Input
                  v-model="slug"
                  placeholder="例如：starlight-guild"
                  maxlength="48"
                  class="rounded-l-none font-mono"
                />
              </div>

              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                @click="copyPublicUrl"
              >
                <Copy class="size-3" />
                复制链接
              </Button>
              <Button
                v-if="isPublic"
                size="xs"
                variant="outline"
                class="gap-1"
                as="a"
                :href="publicPagePath"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink class="size-3" />
                打开预览
              </Button>
            </div>
          </FormField>

          <FormField label="一句话标语">
            <Input
              v-model="publicTagline"
              placeholder="简短介绍社团风格或定位（最多 120 字）"
              maxlength="120"
            />
          </FormField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="组织图标 URL">
              <Input
                v-model="avatarUrl"
                placeholder="https://..."
                maxlength="512"
              />
            </FormField>

            <FormField label="顶部横幅图 URL">
              <Input
                v-model="bannerUrl"
                placeholder="https://..."
                maxlength="512"
              />
            </FormField>
          </div>

          <FormField label="公开公告">
            <Textarea
              v-model="publicNotice"
              :rows="3"
              placeholder="活动预告、招募说明或联动通知（选填）"
              maxlength="1000"
            />
          </FormField>

          <div class="space-y-2 pt-1 border-t border-border/60">
            <SettingRow
              title="展示实时在播状态"
              description="优先高亮正在直播的成员及直播间入口"
              variant="none"
            >
              <Switch v-model:checked="showPublicLiveStatus" />
            </SettingRow>

            <SettingRow
              title="展示本周联合日程"
              description="在公开页汇总展示成员本周排班表"
              variant="none"
            >
              <Switch v-model:checked="showPublicSchedule" />
            </SettingRow>
          </div>

          <div class="pt-2 border-t border-border/60 flex justify-end">
            <Button
              :loading="savingPublic"
              @click="savePublicSettings"
            >
              保存公开页配置
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- 右：通知推送（Webhook） -->
      <Card>
        <CardHeader class="p-4 border-b border-border/60">
          <CardTitle class="text-sm flex items-center gap-1.5">
            <Bell class="size-4 text-primary" />
            群通知推送
          </CardTitle>
          <CardDescription class="text-xs mt-0.5">
            自动适配飞书、钉钉、企业微信、Discord 群机器人及自定义 HTTP Webhook，推送开播提醒与播报简报。
          </CardDescription>
        </CardHeader>

        <CardContent class="p-4 space-y-4">
          <Alert
            v-if="!webhookRelayConfigured"
            variant="warning"
            size="sm"
          >
            <AlertDescription>
              服务端尚未配置独立 Webhook 代发中转节点，当前可先保存配置，待中转节点接入后生效。
            </AlertDescription>
          </Alert>

          <FormField
            label="推送接收地址"
            description="仅允许公网 http / https 地址；留空并保存即停用推送"
          >
            <Input
              v-model="webhookUrl"
              placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
              maxlength="512"
              class="font-mono"
            />
          </FormField>

          <FormField
            label="签名密钥（选填）"
            :description="
              hasWebhookSecret
                ? '已配置签名密钥；留空保持不变，输入新值将覆盖'
                : '配置后请求头将附带 X-VTsuru-Signature (HMAC-SHA256)'
            "
          >
            <Input
              v-model="webhookSecret"
              type="password"
              :placeholder="hasWebhookSecret ? '已设置（留空不变）' : '可选，用于校验请求来源'"
              maxlength="128"
            />
          </FormField>

          <SettingRow
            v-if="hasWebhookSecret"
            title="清除已保存的签名密钥"
            variant="none"
          >
            <Switch v-model:checked="clearSecret" />
          </SettingRow>

          <div class="space-y-2 pt-1 border-t border-border/60">
            <SettingRow
              title="主播开播通知"
              description="组织内签约主播开播时自动推送标题与直播间链接"
              variant="none"
            >
              <Switch v-model:checked="notifyLiveStart" />
            </SettingRow>

            <SettingRow
              title="主播下播总结"
              description="下播后推送本场时长、弹幕数与互动人数（不含营收金额）"
              variant="none"
            >
              <Switch v-model:checked="notifyLiveStop" />
            </SettingRow>

            <SettingRow
              title="启用每日简报推送"
              description="标记开启每日简报，也可随时点击下方按钮手动触发"
              variant="none"
            >
              <Switch v-model:checked="notifyDailySummary" />
            </SettingRow>
          </div>

          <Alert
            v-if="lastWebhookResult"
            :variant="lastWebhookResult.ok ? 'default' : 'destructive'"
          >
            <AlertDescription class="flex items-start gap-2">
              <CheckCircle2
                v-if="lastWebhookResult.ok"
                class="size-4 text-emerald-600 shrink-0 mt-0.5"
              />
              <XCircle
                v-else
                class="size-4 shrink-0 mt-0.5"
              />
              <div class="min-w-0 space-y-0.5">
                <div class="font-medium">
                  {{ lastWebhookResult.ok ? '推送成功' : '推送失败' }}
                  <span
                    v-if="lastWebhookResult.statusCode"
                    class="font-mono ml-1"
                  >
                    HTTP {{ lastWebhookResult.statusCode }}
                  </span>
                </div>
                <div
                  v-if="lastWebhookResult.message"
                  class="text-[11px] opacity-80 break-all font-mono"
                >
                  {{ lastWebhookResult.message }}
                </div>
              </div>
            </AlertDescription>
          </Alert>

          <div class="pt-2 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 flex-wrap">
              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                :loading="testingWebhook"
                @click="runWebhookTest"
              >
                <Send class="size-3" />
                发送测试
              </Button>
              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                :loading="sendingSummary"
                :disabled="!webhookUrl.trim()"
                @click="sendTodaySummary"
              >
                <Sparkles class="size-3" />
                发送今日简报
              </Button>
            </div>

            <Button
              :loading="savingWebhook"
              @click="saveWebhook"
            >
              保存推送配置
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
