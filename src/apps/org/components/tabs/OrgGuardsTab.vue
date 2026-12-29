<script setup lang="ts">
import { Crown, Download, RefreshCw, Search, Shield } from 'lucide-vue-next'
import { format } from 'date-fns'
import { computed, onMounted, ref, watch } from 'vue'

import { unwrapOk } from '@/api/query'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { getOrgGuards } from '../../api'
import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgGroups } from '../../composables/useOrgGroups'
import type { OrgGuardsOverviewModel } from '../../types'
import { exportCsv } from '../../utils'
import OrgUserAvatar from '../OrgUserAvatar.vue'

const ctx = useOrgContext()
const groupsStore = injectOrgGroups()

const loading = ref(false)
const error = ref<string | null>(null)
const data = ref<OrgGuardsOverviewModel | null>(null)
const groupFilter = ref('all')
const memberSearch = ref('')
const levelFilter = ref('all')
const innerTab = ref('streamers')

function guardLevelLabel(level: number): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  return '舰长'
}

function guardLevelClass(level: number): string {
  if (level === 1) return 'text-rose-600 border-rose-500/40 bg-rose-500/10'
  if (level === 2) return 'text-violet-600 border-violet-500/40 bg-violet-500/10'
  return 'text-sky-600 border-sky-500/40 bg-sky-500/10'
}

const filteredMembers = computed(() => {
  const list = data.value?.members ?? []
  const q = memberSearch.value.trim().toLowerCase()
  return list.filter((m) => {
    if (levelFilter.value !== 'all' && m.guardLevel !== Number(levelFilter.value)) return false
    if (q && !m.username.toLowerCase().includes(q) && !m.streamerName.toLowerCase().includes(q)) return false
    return true
  })
})

async function load() {
  if (!ctx.orgId.value) return
  loading.value = true
  error.value = null
  try {
    const gid = groupFilter.value === 'all' ? undefined : Number(groupFilter.value)
    data.value = unwrapOk(await getOrgGuards(ctx.orgId.value, { groupId: gid }), '加载大航海数据失败')
  } catch (err) {
    const msg = getUserErrorMessage(err, '加载大航海数据失败')
    error.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
  }
}

function exportMembersCsv() {
  exportCsv(
    `大航海名单_${ctx.orgName.value || ctx.orgId.value}_${format(Date.now(), 'yyyy-MM-dd')}.csv`,
    ['归属主播', '观众昵称', '等级', '陪伴天数', '最近同步时间'],
    filteredMembers.value.map((m) => [
      m.streamerName,
      m.username,
      guardLevelLabel(m.guardLevel),
      m.accompanyDays,
      format(m.lastUpdateTime, 'yyyy-MM-dd HH:mm'),
    ]),
  )
}

watch(groupFilter, () => {
  void load()
})

watch(
  () => ctx.refreshTick.value,
  () => {
    void load()
  },
)

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-4 text-xs">
    <div class="p-3 rounded-lg border border-border/80 bg-card flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex items-center gap-2 flex-wrap">
        <Select
          v-if="groupsStore.groups.value.length > 0"
          v-model="groupFilter"
        >
          <SelectTrigger class="w-36">
            <SelectValue placeholder="全部分组" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部分组</SelectItem>
            <SelectItem value="0">未分组</SelectItem>
            <SelectItem
              v-for="g in groupsStore.groups.value"
              :key="g.id"
              :value="String(g.id)"
            >
              {{ g.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5"
          :loading="loading"
          @click="load"
        >
          <RefreshCw class="size-3.5" />
          刷新
        </Button>
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5"
          :disabled="filteredMembers.length === 0"
          @click="exportMembersCsv"
        >
          <Download class="size-3.5" />
          导出大航海名单
        </Button>
      </div>
    </div>

    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ error }}</span>
        <Button
          variant="outline"
          size="xs"
          @click="load"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading && !data"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <template v-else-if="data">
      <!-- 顶部大航海汇总卡 -->
      <div
        class="grid grid-cols-2 gap-3"
        :class="ctx.canViewRevenue.value ? 'xl:grid-cols-5' : 'xl:grid-cols-4'"
      >
        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">当前在舰总数</span>
            <div class="text-xl font-semibold font-mono tabular-nums text-foreground">
              {{ data.summary.totalGuards }}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-rose-600 inline-flex items-center gap-1">
              <Crown class="size-3" /> 总督
            </span>
            <div class="text-xl font-semibold font-mono tabular-nums text-foreground">
              {{ data.summary.governorCount }}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-violet-600 inline-flex items-center gap-1">
              <Shield class="size-3" /> 提督
            </span>
            <div class="text-xl font-semibold font-mono tabular-nums text-foreground">
              {{ data.summary.admiralCount }}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-sky-600 inline-flex items-center gap-1">
              <Shield class="size-3" /> 舰长
            </span>
            <div class="text-xl font-semibold font-mono tabular-nums text-foreground">
              {{ data.summary.captainCount }}
            </div>
          </CardContent>
        </Card>
        <Card v-if="ctx.canViewRevenue.value">
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">本月大航海收入</span>
            <div class="text-xl font-semibold font-mono tabular-nums text-foreground">
              <span class="text-primary text-xs mr-0.5">¥</span>{{ data.summary.monthGuardIncome.toFixed(0) }}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs v-model="innerTab">
        <TabsList size="xs">
          <TabsTrigger value="streamers">按主播汇总 ({{ data.byStreamer.length }})</TabsTrigger>
          <TabsTrigger value="members">在舰名单 ({{ data.members.length }})</TabsTrigger>
        </TabsList>

        <TabsContent
          value="streamers"
          class="mt-3"
        >
          <Empty
            v-if="data.byStreamer.length === 0"
            description="暂无主播数据"
            class="py-10"
          />
          <div
            v-else
            class="rounded-lg border border-border/80 bg-card overflow-x-auto scrollbar-thin"
          >
            <Table>
              <TableHeader>
                <TableRow class="whitespace-nowrap">
                  <TableHead class="min-w-44">主播</TableHead>
                  <TableHead class="w-24">分组</TableHead>
                  <TableHead class="w-24 text-right">在舰总数</TableHead>
                  <TableHead class="w-20 text-right">总督</TableHead>
                  <TableHead class="w-20 text-right">提督</TableHead>
                  <TableHead class="w-20 text-right">舰长</TableHead>
                  <TableHead
                    v-if="ctx.canViewRevenue.value"
                    class="w-28 text-right"
                  >
                    本月航海收入
                  </TableHead>
                  <TableHead class="w-32 text-right">最近同步</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow
                  v-for="row in data.byStreamer"
                  :key="row.streamer.id"
                  class="whitespace-nowrap"
                >
                  <TableCell>
                    <div class="flex items-center gap-2">
                      <OrgUserAvatar
                        :face-url="row.streamer.faceUrl"
                        :size="26"
                      />
                      <span class="font-medium text-foreground">{{ row.streamer.name }}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      v-if="row.groupName"
                      variant="secondary"
                      size="xs"
                    >
                      {{ row.groupName }}
                    </Badge>
                    <span
                      v-else
                      class="text-muted-foreground"
                    >
                      未分组
                    </span>
                  </TableCell>
                  <TableCell class="text-right font-mono font-semibold tabular-nums">{{ row.totalGuards }}</TableCell>
                  <TableCell class="text-right font-mono tabular-nums text-rose-600">{{ row.governorCount }}</TableCell>
                  <TableCell class="text-right font-mono tabular-nums text-violet-600">{{ row.admiralCount }}</TableCell>
                  <TableCell class="text-right font-mono tabular-nums text-sky-600">{{ row.captainCount }}</TableCell>
                  <TableCell
                    v-if="ctx.canViewRevenue.value"
                    class="text-right font-mono font-semibold tabular-nums"
                  >
                    ¥{{ row.monthGuardIncome.toFixed(0) }}
                  </TableCell>
                  <TableCell class="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                    {{ row.lastSyncAt ? format(row.lastSyncAt, 'MM-dd HH:mm') : '-' }}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent
          value="members"
          class="mt-3"
        >
          <Card>
            <CardHeader class="p-3 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2">
              <CardTitle class="text-xs font-semibold">在舰成员列表 ({{ filteredMembers.length }})</CardTitle>
              <div class="flex items-center gap-2 flex-wrap">
                <div class="relative w-48 max-w-full">
                  <Input
                    v-model="memberSearch"
                    placeholder="搜索观众或主播"
                    class="pl-8"
                  />
                  <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <Select v-model="levelFilter">
                  <SelectTrigger class="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部等级</SelectItem>
                    <SelectItem value="1">总督</SelectItem>
                    <SelectItem value="2">提督</SelectItem>
                    <SelectItem value="3">舰长</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent class="p-0">
              <Empty
                v-if="filteredMembers.length === 0"
                description="暂无匹配的大航海成员"
                class="py-10"
              />
              <div
                v-else
                class="overflow-x-auto scrollbar-thin"
              >
                <Table>
                  <TableHeader>
                    <TableRow class="whitespace-nowrap">
                      <TableHead>观众</TableHead>
                      <TableHead>归属主播</TableHead>
                      <TableHead class="w-20">等级</TableHead>
                      <TableHead class="w-24 text-right">陪伴天数</TableHead>
                      <TableHead class="w-32 text-right">最近同步</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="(m, idx) in filteredMembers"
                      :key="`${m.streamerId}-${m.username}-${idx}`"
                      class="whitespace-nowrap"
                    >
                      <TableCell class="font-medium text-foreground">{{ m.username }}</TableCell>
                      <TableCell class="text-muted-foreground">{{ m.streamerName }}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          size="xs"
                          :class="guardLevelClass(m.guardLevel)"
                        >
                          {{ guardLevelLabel(m.guardLevel) }}
                        </Badge>
                      </TableCell>
                      <TableCell class="text-right font-mono tabular-nums">{{ m.accompanyDays }} 天</TableCell>
                      <TableCell class="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                        {{ format(m.lastUpdateTime, 'MM-dd HH:mm') }}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </template>
  </div>
</template>
