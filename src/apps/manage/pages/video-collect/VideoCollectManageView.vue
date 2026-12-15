<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { format } from 'date-fns'
import {
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FolderOpen,
  MoreVertical,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Video,
} from 'lucide-vue-next'
import { computed, onActivated, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import type { RequestVideoTable, ResponseVideoCollectModel } from '@/api/generated/model'
import { FunctionTypes } from '@/api/generated/model'
import {
  getApiVideoCollectGetAll,
  postApiVideoCollectCreate,
  postApiVideoCollectDelete,
  postApiVideoCollectFinish,
  postApiVideoCollectUpdate,
} from '@/api/generated/video-collect/video-collect'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { CURRENT_HOST } from '@/shared/config'
import { buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, useMessage } from '@/shared/utils'
import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  normalizeTimestamp,
} from '@/shared/utils/videoCollect'

import VideoCollectFormModal from './VideoCollectFormModal.vue'

type StatusFilter = 'all' | 'active' | 'finished'

const message = useMessage()
const router = useRouter()
const accountInfo = useAccount()

const videoTables = ref<ResponseVideoCollectModel[]>([])
const isLoading = ref(false)
const isCreating = ref(false)
const createModalVisible = ref(false)
const editModalVisible = ref(false)
const currentEditingTable = ref<ResponseVideoCollectModel>()
const keyword = ref('')
const debouncedKeyword = refDebounced(keyword, 180)
const statusFilter = ref<StatusFilter>('all')

const deleteModalVisible = ref(false)
const tableToDelete = ref<ResponseVideoCollectModel | null>(null)
let loadSeq = 0

const videoCollectUrl = computed(() => buildUserPublicUrl(accountInfo.value, 'video-collect'))
const activeTables = computed(() => videoTables.value.filter(isActive))
const totalVideoCount = computed(() => videoTables.value.reduce((sum, table) => sum + table.videoCount, 0))
const metrics = computed(() => [
  { label: '全部征集', value: videoTables.value.length, icon: FolderOpen, color: '', filter: 'all', selected: statusFilter.value === 'all' },
  { label: '进行中 / 开放中', value: activeTables.value.length, icon: Clock, color: 'text-brand', filter: 'active', selected: statusFilter.value === 'active' },
  { label: '累计征集视频', value: totalVideoCount.value, icon: Video, color: '', filter: 'all', selected: false },
] as const)
const filteredTables = computed(() => {
  const search = debouncedKeyword.value.trim().toLocaleLowerCase()

  return videoTables.value
    .filter((table) => {
      if (statusFilter.value === 'active' && !isActive(table)) return false
      if (statusFilter.value === 'finished' && isActive(table)) return false
      if (!search) return true
      return `${table.name} ${table.description} ${table.shortId}`.toLocaleLowerCase().includes(search)
    })
    .toSorted((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.createAt - a.createAt)
})

const editInitialValue = computed<RequestVideoTable | undefined>(() => {
  if (!currentEditingTable.value) return undefined
  const t = currentEditingTable.value
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    startAt: t.startAt,
    endAt: t.endAt,
    maxVideoCount: t.maxVideoCount,
    minVideoDuration: t.minVideoDuration,
    maxVideoDuration: t.maxVideoDuration,
    allowedPartitions: [...(t.allowedPartitions ?? [])],
    allowUnregisteredUser: t.allowUnregisteredUser,
    maxVideoPerUser: t.maxVideoPerUser,
    requireDescription: t.requireDescription,
    duplicatePolicy: t.duplicatePolicy,
  }
})

void loadTables()
onActivated(() => {
  void loadTables()
})

function isActive(table: ResponseVideoCollectModel) {
  return getVideoCollectLifecycleState(table) !== 'finished'
}

function tableStatusLabel(table: ResponseVideoCollectModel) {
  return getVideoCollectLifecycleLabel(getVideoCollectLifecycleState(table))
}

function tableStatusVariant(table: ResponseVideoCollectModel) {
  const state = getVideoCollectLifecycleState(table)
  if (state === 'active') return 'secondary' as const
  if (state === 'upcoming' || state === 'full') return 'outline' as const
  return 'default' as const
}

function capacityPercentage(table: ResponseVideoCollectModel) {
  if (!table.maxVideoCount) return 0
  return Math.min(100, Math.round((table.videoCount / table.maxVideoCount) * 100))
}

async function loadTables() {
  const seq = ++loadSeq
  isLoading.value = true
  try {
    const response = await getApiVideoCollectGetAll()
    if (seq !== loadSeq) return
    if (response.code !== 200) throw new Error(response.message)
    videoTables.value = response.data ?? []
  } catch (error) {
    if (seq !== loadSeq) return
    console.error(error)
    message.error('视频征集列表加载失败')
  } finally {
    if (seq === loadSeq) isLoading.value = false
  }
}

async function createTable(model: RequestVideoTable) {
  isCreating.value = true
  try {
    const response = await postApiVideoCollectCreate(model)
    if (response.code !== 200) throw new Error(response.message)
    videoTables.value.unshift(response.data)
    createModalVisible.value = false
    message.success('征集已创建')
  } catch (error) {
    console.error(error)
    message.error(error instanceof Error ? error.message : '创建失败')
  } finally {
    isCreating.value = false
  }
}

async function updateTable(model: RequestVideoTable) {
  if (!currentEditingTable.value) return
  isCreating.value = true
  try {
    const response = await postApiVideoCollectUpdate({
      ...model,
      id: currentEditingTable.value.id,
    })
    if (response.code !== 200) throw new Error(response.message)
    const idx = videoTables.value.findIndex((t) => t.id === currentEditingTable.value?.id)
    if (idx !== -1) videoTables.value[idx] = response.data
    editModalVisible.value = false
    message.success('征集规则已更新')
  } catch (error) {
    console.error(error)
    message.error(error instanceof Error ? error.message : '更新失败')
  } finally {
    isCreating.value = false
  }
}

function copyShareLink(table: ResponseVideoCollectModel) {
  const url = `${CURRENT_HOST}video-collect/${table.shortId}`
  copyToClipboard(url)
  message.success('已复制投稿页面链接')
}

function openResultPage(table: ResponseVideoCollectModel) {
  router.push({ name: 'video-collect-list', params: { id: table.id } })
}

function openEditModal(table: ResponseVideoCollectModel) {
  currentEditingTable.value = table
  editModalVisible.value = true
}

async function toggleFinish(table: ResponseVideoCollectModel) {
  const finish = !table.isFinish
  try {
    const response = await postApiVideoCollectFinish({ id: table.id, finish })
    if (response.code !== 200) throw new Error(response.message)
    table.isFinish = finish
    message.success(finish ? '征集已结束' : '征集已重新开启')
  } catch (error) {
    console.error(error)
    message.error(error instanceof Error ? error.message : '操作失败')
  }
}

function promptDelete(table: ResponseVideoCollectModel) {
  tableToDelete.value = table
  deleteModalVisible.value = true
}

async function confirmDelete() {
  if (!tableToDelete.value) return
  const id = tableToDelete.value.id
  try {
    const response = await postApiVideoCollectDelete({ id })
    if (response.code !== 200) throw new Error(response.message)
    videoTables.value = videoTables.value.filter((t) => t.id !== id)
    message.success('征集已删除')
  } catch (error) {
    console.error(error)
    message.error(error instanceof Error ? error.message : '删除失败')
  } finally {
    deleteModalVisible.value = false
    tableToDelete.value = null
  }
}
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      title="视频征集"
      subtitle="征集活动管理与投稿审核"
      :function-type="FunctionTypes.VideoCollect"
      :links="[{ label: '公开展示页', value: videoCollectUrl, openable: true }]"
    >
      <template #action>
        <div class="flex items-center gap-2 flex-wrap">
          <Button as-child variant="outline">
            <RouterLink :to="{ name: 'obs-store-video-collect-manage' }">视频征集 OBS 挂件</RouterLink>
          </Button>
          <Button
            variant="outline"
            :loading="isLoading"
            @click="loadTables"
          >
            <RefreshCw class="size-3.5 mr-1" />
            刷新
          </Button>
          <Button
            variant="brand"
            @click="createModalVisible = true"
          >
            <Plus class="size-3.5 mr-1" />
            新建征集
          </Button>
        </div>
      </template>
    </ManagePageHeader>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <button
        v-for="metric in metrics"
        :key="metric.label"
        v-reveal="'pop'"
        type="button"
        class="rounded-lg border bg-card p-3 text-left shadow-sm transition-colors hover:border-brand/40 focus-visible:outline-brand"
        :class="{ 'border-brand bg-brand-soft/20': metric.selected }"
        @click="statusFilter = metric.filter"
      >
        <span class="flex-between text-xs text-muted-foreground">
          {{ metric.label }}
          <component :is="metric.icon" class="size-4" :class="metric.color" />
        </span>
        <span class="mt-1 block text-2xl font-bold font-mono tabular-nums" :class="metric.color">
          {{ metric.value }}
        </span>
      </button>
    </div>

    <!-- 工具栏 -->
    <Card
      v-reveal="'section'"
      class="p-3 flex-between flex-wrap gap-2.5"
    >
      <div class="relative w-full sm:w-72">
        <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <Input
          v-model="keyword"
          placeholder="搜索征集名称、说明或短码..."
          class="pl-8"
        />
      </div>

      <div class="w-full sm:w-44">
        <Select v-model="statusFilter">
          <SelectTrigger class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="active">仅进行中 / 开放中</SelectItem>
            <SelectItem value="finished">仅已结束</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </Card>

    <!-- 列表区 -->
    <MotionContentSwap
      :swap-key="isLoading && !videoTables.length ? 'loading' : !filteredTables.length ? 'empty' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="isLoading && !videoTables.length"
        variant="rows"
        :count="3"
      />

      <Card
        v-else-if="!filteredTables.length"
        class="p-10"
      >
        <Empty :description="videoTables.length === 0 ? '暂无视频征集活动' : '没有符合条件的征集'">
          <Button
            v-if="videoTables.length === 0"
            variant="brand"
            class="mt-2"
            @click="createModalVisible = true"
          >
            立即创建第一个征集
          </Button>
        </Empty>
      </Card>

      <div
        v-else
        class="space-y-2.5"
      >
        <div
          v-for="table in filteredTables"
          :key="table.id"
          v-reveal="'row'"
          class="p-3 rounded-lg border border-border bg-card/60 hover:bg-muted/40 cursor-pointer transition-colors flex-between flex-wrap gap-3"
        @click="router.push({ name: 'manage-videoCollect-Detail', params: { id: table.id } })"
      >
        <!-- 主体信息 -->
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex items-center gap-2 min-w-0">
            <Badge
              :variant="tableStatusVariant(table)"
              size="xs"
              class="shrink-0"
            >
              {{ tableStatusLabel(table) }}
            </Badge>
            <SimpleTooltip :content="table.name">
              <strong class="text-sm font-semibold truncate text-foreground hover:text-brand transition-colors">
                {{ table.name }}
              </strong>
            </SimpleTooltip>
          </div>
          <SimpleTooltip :content="table.description || ''">
            <p class="text-xs text-muted-foreground line-clamp-1">
              {{ table.description || '未填写征集说明' }}
            </p>
          </SimpleTooltip>
        </div>

        <!-- 时间与进度 -->
        <div class="flex items-center justify-between sm:justify-end flex-wrap gap-3 sm:gap-6 text-xs text-muted-foreground min-w-0 w-full sm:w-auto sm:shrink-0">
          <div class="min-w-0">
            <div class="text-[11px]">
              {{ tableStatusLabel(table) === '未开始' ? '开放时间' : '截止时间' }}
            </div>
            <div class="font-mono tabular-nums text-xs text-foreground mt-0.5">
              {{
                format(
                  normalizeTimestamp(tableStatusLabel(table) === '未开始' ? table.startAt : table.endAt),
                  'yyyy-MM-dd HH:mm',
                )
              }}
            </div>
          </div>

          <div class="w-24 sm:w-28 space-y-1 shrink-0">
            <div class="flex-between text-[11px]">
              <span>名额占用</span>
              <strong class="font-mono tabular-nums text-foreground">
                {{ table.videoCount }} / {{ table.maxVideoCount }}
              </strong>
            </div>
            <Progress
              :model-value="capacityPercentage(table)"
              class="h-1.5"
            />
          </div>

          <!-- 行内操作 -->
          <div
            class="flex items-center gap-1 ml-auto sm:ml-0"
            @click.stop
          >
            <SimpleTooltip content="复制观众投稿链接">
              <Button
                size="xs"
                variant="outline"
                aria-label="复制投稿页面链接"
                @click.stop="copyShareLink(table)"
              >
                <Copy class="size-3.5 mr-1" />
                复制投稿链接
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="打开结果展示与鉴赏工作台">
              <Button
                size="xs"
                variant="outline"
                aria-label="查看展示结果页"
                @click.stop="openResultPage(table)"
              >
                <ExternalLink class="size-3.5 mr-1" />
                查看征集结果
              </Button>
            </SimpleTooltip>

            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="更多操作"
                >
                  <MoreVertical class="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem @click="openEditModal(table)">
                  <Edit3 class="size-3.5 mr-1.5" />
                  编辑规则
                </DropdownMenuItem>
                <DropdownMenuItem @click="toggleFinish(table)">
                  <Power class="size-3.5 mr-1.5" />
                  {{ isActive(table) ? '结束征集' : '重新开启' }}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  class="text-destructive"
                  @click="promptDelete(table)"
                >
                  <Trash2 class="size-3.5 mr-1.5" />
                  删除征集
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <ChevronRight class="size-4 text-muted-foreground ml-0.5 hidden sm:inline" />
          </div>
        </div>
      </div>
    </div>
    </MotionContentSwap>

    <!-- 新建弹窗 -->
    <VideoCollectFormModal
      v-model:show="createModalVisible"
      title="新建视频征集"
      :loading="isCreating"
      @submit="createTable"
    />

    <!-- 编辑弹窗 -->
    <VideoCollectFormModal
      v-model:show="editModalVisible"
      title="编辑视频征集规则"
      :initial-value="editInitialValue"
      :loading="isCreating"
      @submit="updateTable"
    />

    <!-- 删除确认对话框 -->
    <AlertDialog
      :open="deleteModalVisible"
      @update:open="(val) => (deleteModalVisible = val)"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除视频征集</AlertDialogTitle>
          <AlertDialogDescription>
            确定删除“{{ tableToDelete?.name }}”吗？此操作无法撤销。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel @click="deleteModalVisible = false">取消</AlertDialogCancel>
          <AlertDialogAction @click="confirmDelete">确定删除</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
