<script setup lang="ts">
import { CalendarPlus, Download, ExternalLink, RefreshCw, Search } from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { format, formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { saveAs } from 'file-saver'
import { computed, onMounted, ref, watch } from 'vue'

import { SetFunctionEnabled, useAccount } from '@/api/account'
import {
  getApiCheckinAdminUsers,
  postApiCheckinBatchCheckIn,
  postApiCheckinCheckInFor,
} from '@/api/generated/check-in/check-in'
import { FunctionTypes, type ResponseUserCheckInModel } from '@/api/generated/model'
import BiliUserSelector from '@/shared/components/BiliUserSelector.vue'
import { CURRENT_HOST } from '@/shared/config'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Switch } from '@/shared/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, getUserErrorMessage, objectsToCSV, toast } from '@/shared/utils'

type CheckInSortKey = 'consecutive' | 'total' | 'monthly' | 'recent'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const accountInfo = useAccount()
const isLoading = ref(false)
const hasLoadedOnce = ref(false)
const isSavingPublic = ref(false)
const records = ref<ResponseUserCheckInModel[]>([])
const searchKeyword = ref('')
const debouncedKeyword = ref('')
const sortBy = ref<CheckInSortKey>('consecutive')
const page = ref(1)
const pageSize = 30

// 手动 / 批量补签弹窗
const showBackfillDialog = ref(false)
const backfillMode = ref<'single' | 'batch'>('single')
const singleUid = ref<number>()
const singleUserName = ref<string>()
const batchRawTargets = ref('')
const backfillSubmitting = ref(false)

const isRankingPublic = computed(() =>
  Boolean(accountInfo.value?.settings?.enableFunctions?.includes(FunctionTypes.CheckInRanking)),
)

const publicRankingUrl = computed(() =>
  accountInfo.value?.name ? `${CURRENT_HOST}@${accountInfo.value.name}/checkin-ranking` : '',
)

const updateSearch = useDebounceFn((v: string) => {
  debouncedKeyword.value = v
  page.value = 1
}, 250)

watch(searchKeyword, (v) => updateSearch(v))
watch(sortBy, () => {
  page.value = 1
})

const stats = computed(() => {
  const list = records.value
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayCount = list.filter((u) => u.lastCheckInTime >= todayStart.getTime()).length
  const maxStreak = list.reduce((max, u) => Math.max(max, u.consecutiveDays), 0)
  const totalCheckIns = list.reduce((sum, u) => sum + u.totalCheckInCount, 0)
  return {
    users: list.length,
    todayCount,
    maxStreak,
    totalCheckIns,
  }
})

const filteredRecords = computed(() => {
  const kw = debouncedKeyword.value.trim().toLowerCase()
  return records.value
    .filter((item) => !kw || item.name?.toLowerCase().includes(kw))
    .toSorted((a, b) => {
      switch (sortBy.value) {
        case 'total':
          return b.totalCheckInCount - a.totalCheckInCount
        case 'monthly':
          return b.monthlyCheckInCount - a.monthlyCheckInCount
        case 'recent':
          return b.lastCheckInTime - a.lastCheckInTime
        case 'consecutive':
        default:
          return b.consecutiveDays - a.consecutiveDays || b.totalCheckInCount - a.totalCheckInCount
      }
    })
})

const pagedRecords = computed(() => {
  const start = (page.value - 1) * pageSize
  return filteredRecords.value.slice(start, start + pageSize)
})

async function loadRecords() {
  isLoading.value = true
  try {
    const res = await getApiCheckinAdminUsers()
    if (res.code === 200 && res.data) {
      records.value = res.data
    } else {
      toast.error(getUserErrorMessage(res.message, '加载签到记录失败'))
    }
  } catch (err) {
    toast.error(formatUserError('加载签到记录失败', err))
  } finally {
    isLoading.value = false
    hasLoadedOnce.value = true
  }
}

async function togglePublicRanking(enabled: boolean) {
  if (!accountInfo.value?.settings || isSavingPublic.value) return
  isSavingPublic.value = true
  try {
    const ok = await SetFunctionEnabled(FunctionTypes.CheckInRanking, enabled)
    if (!ok) {
      toast.error('更新失败')
      return
    }
    toast.success(enabled ? '已开启公开签到排行榜' : '已关闭公开签到排行榜')
  } catch (err) {
    toast.error(formatUserError('更新失败', err))
  } finally {
    isSavingPublic.value = false
  }
}

function openBackfillDialog() {
  backfillMode.value = 'single'
  singleUid.value = undefined
  singleUserName.value = undefined
  batchRawTargets.value = ''
  showBackfillDialog.value = true
}

async function submitBackfill() {
  backfillSubmitting.value = true
  try {
    if (backfillMode.value === 'single') {
      if (!singleUid.value || singleUid.value <= 0) {
        toast.warning('请选择或输入有效的 B站 UID')
        return
      }
      const res = await postApiCheckinCheckInFor({
        uId: singleUid.value,
        name: singleUserName.value || undefined,
      })
      if (res.code === 200 && res.data) {
        if (res.data.success) {
          const pts = Number(res.data.points ?? 0)
          toast.success(pts > 0 ? `补签成功，发放 ${pts} 积分` : '补签成功')
          showBackfillDialog.value = false
          void loadRecords()
        } else {
          toast.warning(getUserErrorMessage(res.data.message, '该观众今日已签到或无法补签'))
        }
      } else {
        toast.error(getUserErrorMessage(res.message, '补签失败'))
      }
      return
    }

    const lines = batchRawTargets.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const uIds: number[] = []
    const oIds: string[] = []
    for (const line of lines) {
      if (/^\d+$/.test(line)) {
        const uid = Number(line)
        if (uid > 0 && !uIds.includes(uid)) uIds.push(uid)
      } else if (UUID_RE.test(line) && !oIds.includes(line)) {
        oIds.push(line)
      }
    }
    if (!uIds.length && !oIds.length) {
      toast.warning('请输入至少一个有效的 UID 或开放平台 ID')
      return
    }

    const res = await postApiCheckinBatchCheckIn({ authIds: [], uIds, oIds })
    if (res.code === 200) {
      toast.success(`批量补签完成，本次成功补签 ${res.data ?? 0} 位观众`)
      showBackfillDialog.value = false
      void loadRecords()
    } else {
      toast.error(getUserErrorMessage(res.message, '批量补签失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '补签失败'))
  } finally {
    backfillSubmitting.value = false
  }
}

function exportCsv() {
  if (!filteredRecords.value.length) {
    toast.warning('暂无可导出的签到记录')
    return
  }
  const csv = objectsToCSV(
    filteredRecords.value.map((item, idx) => ({
      排名: idx + 1,
      观众昵称: item.name || '未知用户',
      认证状态: item.isAuthed ? '已认证' : '未认证',
      连续签到天数: item.consecutiveDays,
      本月次数: item.monthlyCheckInCount,
      累计次数: item.totalCheckInCount,
      当前积分: Number((item.points ?? 0).toFixed(1)),
      最近签到时间: item.lastCheckInTime ? format(item.lastCheckInTime, 'yyyy-MM-dd HH:mm:ss') : '',
    })),
  )
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  saveAs(
    new Blob([bom, new TextEncoder().encode(csv)], { type: 'text/csv;charset=utf-8;' }),
    `签到记录_${accountInfo.value?.name ?? ''}_${format(Date.now(), 'yyyy-MM-dd_HHmm')}.csv`,
  )
  toast.success(`已导出 ${filteredRecords.value.length} 条签到记录`)
}

function formatRecent(ts: number) {
  if (!ts) return '未记录'
  try {
    return `${format(ts, 'MM-dd HH:mm')} (${formatDistanceToNow(ts, { addSuffix: true, locale: zhCN })})`
  } catch {
    return String(ts)
  }
}

onMounted(() => {
  void loadRecords()
})
</script>

<template>
  <div class="space-y-3.5">
    <!-- 汇总与公开榜控制 -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">累计签到观众</span>
          <span class="text-lg font-bold font-mono text-foreground">{{ stats.users }}</span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">今日已签到</span>
          <span class="text-lg font-bold font-mono text-emerald-500">{{ stats.todayCount }}</span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">最高连续天数</span>
          <span class="text-lg font-bold font-mono text-primary">{{ stats.maxStreak }} 天</span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">总签到次数</span>
          <span class="text-lg font-bold font-mono text-blue-500">{{ stats.totalCheckIns }}</span>
        </CardContent>
      </Card>
    </div>

    <!-- 工具栏 + 公开排行切换 -->
    <div class="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="relative w-52 max-w-full">
          <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
          <Input
            v-model="searchKeyword"
            placeholder="搜索观众昵称"
            class="pl-8"
          />
        </div>

        <Select v-model="sortBy">
          <SelectTrigger class="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="consecutive">按连续签到天数</SelectItem>
            <SelectItem value="total">按累计签到次数</SelectItem>
            <SelectItem value="monthly">按本月签到次数</SelectItem>
            <SelectItem value="recent">按最近签到时间</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <div class="flex items-center gap-2 px-2.5 py-1 rounded-md border border-border/70 bg-muted/20">
          <span class="text-foreground">公开签到排行榜</span>
          <Switch
            :checked="isRankingPublic"
            :disabled="isSavingPublic"
            @update:checked="togglePublicRanking"
          />
          <Button
            v-if="isRankingPublic && publicRankingUrl"
            variant="ghost"
            size="xs"
            as="a"
            :href="publicRankingUrl"
            target="_blank"
            class="gap-1 text-primary"
          >
            <ExternalLink class="size-3.5" />
            查看公开榜
          </Button>
        </div>

        <Button
          variant="outline"
          @click="openBackfillDialog"
        >
          <CalendarPlus class="size-3.5 mr-1" />
          手动补签
        </Button>

        <Button
          variant="outline"
          @click="exportCsv"
        >
          <Download class="size-3.5 mr-1" />
          导出 CSV
        </Button>

        <Button
          variant="outline"
          :loading="isLoading"
          @click="loadRecords"
        >
          <RefreshCw class="size-3.5 mr-1" />
          刷新
        </Button>
      </div>
    </div>

    <!-- 签到榜单 -->
    <Card v-reveal="'section'">
      <CardContent class="p-0">
        <MotionContentSwap
          :swap-key="isLoading && !hasLoadedOnce ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="isLoading && !hasLoadedOnce"
            variant="table"
            class="p-4"
          />
          <Empty
            v-else-if="filteredRecords.length === 0"
            description="暂无签到用户记录"
            class="py-12"
          />
          <div v-else>
            <div class="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead class="w-16 text-center">排名</TableHead>
                    <TableHead>观众</TableHead>
                    <TableHead class="w-28 text-right">连续签到</TableHead>
                    <TableHead class="w-28 text-right">本月次数</TableHead>
                    <TableHead class="w-28 text-right">累计次数</TableHead>
                    <TableHead class="w-28 text-right">当前积分</TableHead>
                    <TableHead class="w-52">最近签到</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="(item, idx) in pagedRecords"
                    :key="`${item.ouId ?? item.name}-${idx}`"
                    v-reveal="'row'"
                    class="hover:bg-muted/30"
                  >
                    <TableCell class="text-center font-mono font-semibold text-xs">
                      <Badge
                        v-if="(page - 1) * pageSize + idx < 3"
                        :variant="(page - 1) * pageSize + idx === 0 ? 'warning' : 'secondary'"
                        size="xs"
                      >
                        #{{ (page - 1) * pageSize + idx + 1 }}
                      </Badge>
                      <span
                        v-else
                        class="text-muted-foreground"
                      >
                        {{ (page - 1) * pageSize + idx + 1 }}
                      </span>
                    </TableCell>
                    <TableCell class="text-xs">
                      <div class="flex items-center gap-1.5">
                        <span class="font-medium text-foreground">{{ item.name || '未知用户' }}</span>
                        <Badge
                          v-if="item.isAuthed"
                          variant="success"
                          size="xs"
                        >
                          已认证
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell class="text-right font-mono font-semibold text-primary text-xs">
                      {{ item.consecutiveDays }} 天
                    </TableCell>
                    <TableCell class="text-right font-mono text-xs">{{ item.monthlyCheckInCount }}</TableCell>
                    <TableCell class="text-right font-mono text-xs">{{ item.totalCheckInCount }}</TableCell>
                    <TableCell class="text-right font-mono text-xs">
                      {{ Number((item.points ?? 0).toFixed(1)) }}
                    </TableCell>
                    <TableCell class="text-xs text-muted-foreground">
                      {{ formatRecent(item.lastCheckInTime) }}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div
              v-if="filteredRecords.length > pageSize"
              class="flex-between px-4 py-3 border-t text-xs"
            >
              <span class="text-muted-foreground">共 {{ filteredRecords.length }} 位观众</span>
              <Pagination
                :total="filteredRecords.length"
                :items-per-page="pageSize"
                :page="page"
                @update:page="page = $event"
              />
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 手动 / 批量补签弹窗 -->
    <Dialog v-model:open="showBackfillDialog">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm font-semibold">为观众手动补签</DialogTitle>
          <DialogDescription class="text-xs text-muted-foreground">
            按当前签到积分规则为指定观众补录今日签到；今日已签到的观众会自动跳过。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2 text-xs">
          <ToggleGroup
            type="single"
            :model-value="backfillMode"
            @update:model-value="(v) => v && (backfillMode = v as 'single' | 'batch')"
          >
            <ToggleGroupItem value="single">单人补签</ToggleGroupItem>
            <ToggleGroupItem value="batch">批量补签</ToggleGroupItem>
          </ToggleGroup>

          <FormField
            v-if="backfillMode === 'single'"
            label="目标观众 (B站 UID)"
          >
            <BiliUserSelector
              v-model:value="singleUid"
              placeholder="输入 B站 UID"
              @user-info-loaded="(u) => (singleUserName = u?.name)"
            />
          </FormField>

          <FormField
            v-else
            label="批量 UID / 开放平台 ID 列表"
            hint="每行一个 B站 UID 或开放平台 ID"
          >
            <Textarea
              v-model="batchRawTargets"
              placeholder="123456&#10;789012"
              rows="5"
              class="font-mono text-xs"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            :disabled="backfillSubmitting"
            @click="showBackfillDialog = false"
          >
            取消
          </Button>
          <Button
            :loading="backfillSubmitting"
            @click="submitBackfill"
          >
            确认补签
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
