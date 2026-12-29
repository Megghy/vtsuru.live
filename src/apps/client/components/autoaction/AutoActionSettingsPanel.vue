<script setup lang="ts">
import {
  Bot,
  Database,
  Download,
  ExternalLink,
  FolderKanban,
  Gauge,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import { formatClientError } from '@/apps/client/utils/clientError'

import { TriggerType, useAutoAction } from '@/apps/client/store/useAutoAction'
import { useBiliAccountManager } from '@/apps/client/store/useBiliAccountManager'
import { useBiliFunction } from '@/apps/client/store/useBiliFunction'
import { useFilePicker } from '@/shared/composables/useFilePicker'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import DataManager from './DataManager.vue'
import GlobalScheduledSettings from './settings/GlobalScheduledSettings.vue'

type SettingsTab = 'account' | 'queue' | 'scheduled' | 'profiles' | 'data'

const props = defineProps<{
  activeTab?: SettingsTab
}>()

const emit = defineEmits<{
  (e: 'update:activeTab', value: SettingsTab): void
}>()

const router = useRouter()
const autoActionStore = useAutoAction()
const accountManager = useBiliAccountManager()
const biliFunc = useBiliFunction()

const internalTab = ref<SettingsTab>(props.activeTab ?? 'account')

const activeTab = computed<SettingsTab>({
  get: () => props.activeTab ?? internalTab.value,
  set: (val) => {
    internalTab.value = val
    emit('update:activeTab', val)
  },
})

watch(
  () => autoActionStore.uiMode,
  (mode) => {
    if (mode === 'simple' && (activeTab.value === 'profiles' || activeTab.value === 'data')) {
      activeTab.value = 'account'
    }
  },
)

// 账号路由
function handleDanmakuAccountChange(value: string) {
  accountManager.setDanmakuAccount(value === 'main' ? null : value)
  toast.success('已更新默认弹幕/私信发送账号')
}

function handleFallbackChange(checked: boolean) {
  accountManager.setFallbackToMain(checked)
}

// 顺序模式手动指定下一条
const targetNextActionId = ref<string>('')

const eligibleGlobalActions = computed(() =>
  autoActionStore.autoActions
    .filter(
      (rule) =>
        rule.triggerType === TriggerType.SCHEDULED &&
        autoActionStore.enabledTriggerTypes?.[TriggerType.SCHEDULED] &&
        rule.enabled &&
        rule.triggerConfig.useGlobalTimer,
    )
    .map((rule) => ({
      label: rule.name || '未命名规则',
      value: rule.id,
    })),
)

function confirmSetNextAction() {
  if (!targetNextActionId.value) return
  autoActionStore.setNextGlobalAction(targetNextActionId.value)
  toast.success('已指定下一轮顺序执行的定时规则')
}

// 场景方案管理
const newProfileName = ref('')
const newProfileDesc = ref('')

function addProfile() {
  const name = newProfileName.value.trim()
  if (!name) {
    toast.warning('请输入方案名称')
    return
  }
  const created = autoActionStore.addProfile(name, newProfileDesc.value.trim() || undefined)
  newProfileName.value = ''
  newProfileDesc.value = ''
  toast.success(`已创建场景方案「${created.name}」`)
}

function removeProfile(id: string) {
  autoActionStore.removeProfile(id)
  toast.success('已删除场景方案（原归属规则已重置为全部场景生效）')
}

// 全量导入 / 导出
const importMode = ref<'merge' | 'replace'>('merge')

function handleExportBundle() {
  const jsonText = autoActionStore.exportRulesBundle()
  const blob = new Blob([jsonText], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vtsuru-auto-actions-v2-${Date.now()}.json`
  a.click()
  URL.revokeObjectURL(url)
  toast.success(`已导出 ${autoActionStore.autoActions.length} 条自动操作规则`)
}

const { open: openImportBundle } = useFilePicker({
  accept: '.json',
  onSelect: async ([file]) => {
    try {
      const text = await file.text()
      const { importedRules } = autoActionStore.importRulesBundle(text, importMode.value)
      toast.success(
        importMode.value === 'replace'
          ? `已覆盖导入 ${importedRules} 条规则`
          : `已合并导入 ${importedRules} 条规则`,
      )
    } catch (err) {
      toast.error(formatClientError('导入失败', err))
    }
  },
})

function handleResetSessionStats() {
  autoActionStore.resetSessionStats()
  toast.success('已清零本场触发计数与防重记录')
}
</script>

<template>
  <Tabs
    v-model="activeTab"
    class="space-y-4"
  >
    <TabsList class="flex flex-wrap h-auto justify-start">
      <TabsTrigger
        value="account"
        class="gap-1.5"
      >
        <Bot class="size-3.5" />
        账号路由
      </TabsTrigger>
      <TabsTrigger
        value="queue"
        class="gap-1.5"
      >
        <Gauge class="size-3.5" />
        队列与限流
      </TabsTrigger>
      <TabsTrigger
        value="scheduled"
        class="gap-1.5"
      >
        <Timer class="size-3.5" />
        全局定时
      </TabsTrigger>
      <TabsTrigger
        v-if="autoActionStore.uiMode === 'advanced'"
        value="profiles"
        class="gap-1.5"
      >
        <FolderKanban class="size-3.5" />
        场景方案与备份
      </TabsTrigger>
      <TabsTrigger
        v-if="autoActionStore.uiMode === 'advanced'"
        value="data"
        class="gap-1.5"
      >
        <Database class="size-3.5" />
        脚本变量
      </TabsTrigger>
    </TabsList>

    <!-- 账号路由 -->
    <TabsContent
      value="account"
      class="space-y-4 max-w-2xl"
    >
      <Card>
        <CardHeader class="p-3 border-b flex flex-row items-center justify-between space-y-0">
          <CardTitle class="text-xs font-semibold">默认 B站发送账号路由</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="xs"
            class="gap-1"
            @click="router.push({ name: 'client-account-manage' })"
          >
            <ExternalLink class="size-3.5" />
            管理账号池
          </Button>
        </CardHeader>
        <CardContent class="p-3.5 space-y-3">
          <Alert
            v-if="accountManager.accounts.length === 0"
            size="sm"
            variant="warning"
          >
            <AlertTitle>尚未添加任何 B站账号</AlertTitle>
            <AlertDescription class="mt-0.5">
              请前往【账号与凭据】添加主账号或房管小号后再配置发送路由。
            </AlertDescription>
          </Alert>

          <template v-else>
            <SettingRow
              variant="compact"
              title="当前主账号"
              :description="
                accountManager.mainAccount
                  ? `UID ${accountManager.mainAccount.mid}${accountManager.mainAccount.alias ? ` · ${accountManager.mainAccount.alias}` : ''}`
                  : '未指定'
              "
            >
              <Badge
                variant="outline"
                size="xs"
                :class="
                  accountManager.mainAccount?.isValid
                    ? 'border-emerald-500/40 text-emerald-600 bg-emerald-500/10'
                    : 'border-destructive/40 text-destructive bg-destructive/10'
                "
              >
                {{ accountManager.mainAccount?.name || '未设置' }}
                ({{ accountManager.mainAccount?.isValid ? '有效' : '失效' }})
              </Badge>
            </SettingRow>

            <SettingRow
              variant="compact"
              title="默认弹幕 / 私信账号"
              description="单个动作步骤也可独立覆盖此账号（如普通回复用小号、上舰私信用主号）"
            >
              <div class="w-56">
                <Select
                  :model-value="accountManager.routing.danmakuAccountId || 'main'"
                  @update:model-value="handleDanmakuAccountChange(String($event))"
                >
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="选择发送账号" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="main">
                      跟随主账号 ({{ accountManager.mainAccount?.name || '未设置' }})
                    </SelectItem>
                    <SelectItem
                      v-for="acc in accountManager.accounts"
                      :key="acc.id"
                      :value="acc.id"
                    >
                      {{ acc.name }}{{ acc.alias ? ` (${acc.alias})` : '' }}{{ acc.isValid ? '' : ' [已失效]' }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </SettingRow>

            <SettingRow
              variant="compact"
              title="小号失效时自动回退主账号"
            >
              <Switch
                :checked="accountManager.routing.fallbackToMain"
                @update:checked="handleFallbackChange"
              />
            </SettingRow>
          </template>
        </CardContent>
      </Card>
    </TabsContent>

    <!-- 队列与限流 -->
    <TabsContent
      value="queue"
      class="space-y-4 max-w-2xl"
    >
      <Card>
        <CardHeader class="p-3 border-b">
          <CardTitle class="text-xs font-semibold">发送间隔与每分钟限流保护</CardTitle>
        </CardHeader>
        <CardContent class="p-3.5 space-y-3">
          <SettingRow
            variant="compact"
            title="弹幕队列最小间隔 (ms)"
            description="建议 1000ms 以上，避免连续发送被吞弹幕"
          >
            <NumberField
              :model-value="biliFunc.danmakuInterval"
              :min="100"
              :step="100"
              class="w-32"
              @update:model-value="biliFunc.setDanmakuInterval(Number($event) || 1000)"
            />
          </SettingRow>

          <SettingRow
            variant="compact"
            title="私信队列最小间隔 (ms)"
          >
            <NumberField
              :model-value="biliFunc.pmInterval"
              :min="1000"
              :step="500"
              class="w-32"
              @update:model-value="biliFunc.setPmInterval(Number($event) || 1000)"
            />
          </SettingRow>

          <div class="border-t pt-3 space-y-3">
            <SettingRow
              variant="compact"
              title="启用自动弹幕每分钟上限保护"
              description="超出窗口上限的自动弹幕将被安全拦截并记录到执行日志，防止刷屏封禁"
            >
              <Switch v-model:checked="autoActionStore.rateLimit.enabled" />
            </SettingRow>

            <SettingRow
              v-if="autoActionStore.rateLimit.enabled"
              variant="compact"
              title="每分钟最多自动发送弹幕数"
            >
              <NumberField
                :model-value="autoActionStore.rateLimit.maxDanmakuPerMinute"
                :min="1"
                :max="60"
                class="w-28"
                @update:model-value="autoActionStore.rateLimit.maxDanmakuPerMinute = Math.max(1, Number($event ?? 12))"
              />
            </SettingRow>
          </div>

          <div class="border-t pt-3 flex items-center justify-between gap-2">
            <span class="text-xs text-muted-foreground">
              清理当前会话的命中计数与「每人限一次」防重记录
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              class="gap-1"
              @click="handleResetSessionStats"
            >
              <RotateCcw class="size-3.5" />
              重置本场统计
            </Button>
          </div>
        </CardContent>
      </Card>
    </TabsContent>

    <!-- 全局定时 -->
    <TabsContent
      value="scheduled"
      class="space-y-4 max-w-2xl"
    >
      <GlobalScheduledSettings />

      <Card v-if="autoActionStore.globalSchedulingMode === 'sequential'">
        <CardHeader class="p-3 border-b">
          <CardTitle class="text-xs font-semibold">顺序轮播插队</CardTitle>
        </CardHeader>
        <CardContent class="p-3.5 space-y-2.5">
          <div class="flex items-center gap-2">
            <Select v-model="targetNextActionId">
              <SelectTrigger class="flex-1">
                <SelectValue placeholder="选择下一轮要执行的全局定时规则..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in eligibleGlobalActions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              :disabled="!targetNextActionId"
              @click="confirmSetNextAction"
            >
              设为下一条
            </Button>
          </div>
        </CardContent>
      </Card>
    </TabsContent>

    <!-- 场景方案与备份 -->
    <TabsContent
      value="profiles"
      class="space-y-4 max-w-2xl"
    >
      <Card>
        <CardHeader class="p-3 border-b">
          <CardTitle class="text-xs font-semibold">场景方案（Profile）</CardTitle>
        </CardHeader>
        <CardContent class="p-3.5 space-y-3">
          <p class="text-xs text-muted-foreground">
            为不同直播内容（如日常杂谈、歌回、联动、惩罚整活）划分规则集合；工作台顶栏可一键切换当前激活方案。
          </p>

          <div class="flex items-center gap-2 flex-wrap">
            <Input
              v-model="newProfileName"
              placeholder="方案名称，例如：歌回专场"
              class="w-44"
              @keyup.enter="addProfile"
            />
            <Input
              v-model="newProfileDesc"
              placeholder="简短备注（可选）"
              class="flex-1 min-w-[160px]"
              @keyup.enter="addProfile"
            />
            <Button
              type="button"
              class="gap-1"
              @click="addProfile"
            >
              <Plus class="size-3.5" />
              新增方案
            </Button>
          </div>

          <div class="space-y-2 pt-1">
            <div
              v-for="profile in autoActionStore.profiles"
              :key="profile.id"
              class="flex items-center justify-between gap-2 p-2.5 rounded-md border bg-card"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-medium text-foreground">{{ profile.name }}</span>
                  <Badge
                    v-if="autoActionStore.activeProfileId === profile.id"
                    variant="default"
                    size="xs"
                  >
                    当前激活
                  </Badge>
                </div>
                <p
                  v-if="profile.description"
                  class="text-xs text-muted-foreground truncate"
                >
                  {{ profile.description }}
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <Button
                  v-if="autoActionStore.activeProfileId !== profile.id"
                  type="button"
                  size="xs"
                  variant="outline"
                  @click="autoActionStore.activeProfileId = profile.id"
                >
                  切换激活
                </Button>
                <Popconfirm
                  :title="`确定删除方案「${profile.name}」吗？`"
                  @confirm="removeProfile(profile.id)"
                >
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    class="text-muted-foreground hover:text-destructive"
                    aria-label="删除方案"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </Popconfirm>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="p-3 border-b">
          <CardTitle class="text-xs font-semibold">规则包导入与导出 (JSON)</CardTitle>
        </CardHeader>
        <CardContent class="p-3.5 space-y-3">
          <FormField label="导入策略">
            <Select v-model="importMode">
              <SelectTrigger class="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="merge">合并导入（保留现有规则，追加副本）</SelectItem>
                <SelectItem value="replace">完全覆盖（替换当前全部规则与方案）</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <div class="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              class="gap-1.5"
              @click="handleExportBundle"
            >
              <Download class="size-3.5" />
              导出全部规则 ({{ autoActionStore.autoActions.length }})
            </Button>
            <Button
              type="button"
              variant="secondary"
              class="gap-1.5"
              @click="openImportBundle"
            >
              <Upload class="size-3.5" />
              从 JSON 导入
            </Button>
          </div>
        </CardContent>
      </Card>
    </TabsContent>

    <!-- 脚本变量 -->
    <TabsContent value="data">
      <DataManager />
    </TabsContent>
  </Tabs>
</template>
