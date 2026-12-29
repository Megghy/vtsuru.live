<script setup lang="ts">
import { LogIn, Plus, RotateCw, Search, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { ACCOUNT, isLoadingAccount, isLoggedIn } from '@/api/account'
import { cookie } from '@/api/auth'
import type { SupportTicketDetail, SupportTicketSummary } from '@/api/client-types'
import type { CreateSupportTicketModel } from '@/api/generated/model'
import { SupportTicketStatus, SupportTicketType } from '@/api/generated/model'
import CommunityGroupBadge from '@/shared/components/CommunityGroupBadge.vue'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import {
  createSupportTicket,
  getMySupportTickets,
  getPublicSupportTickets,
  getSupportTicket,
} from '@/shared/services/supportTickets'
import {
  extractPastedImageFiles,
  filterSupportTickets,
  hasUnreadSupportTicket,
  SUPPORT_TICKET_MAX_IMAGES,
  supportTicketStatusOptions,
  supportTicketTypeOptions,
} from '@/shared/supportTicket'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import {
  createLocalImageItem,
  getPendingUploadFiles,
  ImageUpload,
  type UploadImageItem,
} from '@/shared/ui/image-upload'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserErrorMessage, toast } from '@/shared/utils'

import PublicTicketCard from './support-ticket/PublicTicketCard.vue'
import SupportTicketDetailView from './support-ticket/SupportTicketDetail.vue'
import SupportTicketListItem from './support-ticket/SupportTicketListItem.vue'

const route = useRoute()
const router = useRouter()

function resolveInitialView(): 'mine' | 'public' {
  if (route.query.view === 'public') return 'public'
  if (route.query.view === 'mine' && isLoggedIn.value) return 'mine'
  return isLoggedIn.value ? 'mine' : 'public'
}

const view = ref<'mine' | 'public'>(resolveInitialView())
const hasManualViewSwitch = ref(false)
const isAuthHydrating = computed(() => !isLoggedIn.value && isLoadingAccount.value && Boolean(cookie.value?.cookie))
const tickets = ref<SupportTicketSummary[]>([])
const selectedTicket = ref<SupportTicketDetail>()
const loadingList = ref(false)
const loadingDetail = ref(false)
const showCreate = ref(false)
const creating = ref(false)
const keyword = ref('')
const statusFilter = ref<string>('all')
const typeFilter = ref<string>('all')
const fileList = ref<UploadImageItem[]>([])
let listLoadSeq = 0
let detailLoadSeq = 0
const localReadWatermarks = new Map<number, number>()

const draft = ref<CreateSupportTicketModel>({
  title: '',
  content: '',
  type: SupportTicketType.Bug,
  isPublic: false,
  emailOnStaffReply: false,
  imageFileIds: [],
})

const selectedId = computed(() => {
  const value = Number(route.params.id)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
})
const isDetailRoute = computed(() => selectedId.value !== undefined)
const isPublicDetail = computed(() => view.value === 'public' && isDetailRoute.value)
const showPublicCards = computed(() => view.value === 'public' && !isDetailRoute.value)
const inManage = computed(() => route.path.startsWith('/manage'))
const hasVerifiedEmail = computed(() => Boolean(ACCOUNT.value?.isEmailVerified))

const editable = computed(() => {
  if (!isLoggedIn.value || !selectedId.value) return false
  if (selectedTicket.value?.id === selectedId.value && typeof selectedTicket.value.isOwner === 'boolean') {
    return selectedTicket.value.isOwner
  }
  return view.value === 'mine' && tickets.value.some((ticket) => ticket.id === selectedId.value)
})

const unreadCount = computed(() =>
  view.value === 'mine' ? tickets.value.filter((ticket) => hasUnreadSupportTicket(ticket)).length : 0,
)

const filtering = computed(() =>
  Boolean(keyword.value.trim() || statusFilter.value !== 'all' || typeFilter.value !== 'all'),
)

const filteredTickets = computed(() =>
  filterSupportTickets(tickets.value, {
    keyword: keyword.value,
    status: statusFilter.value === 'all' ? null : (Number(statusFilter.value) as SupportTicketStatus),
    type: typeFilter.value === 'all' ? null : (Number(typeFilter.value) as SupportTicketType),
  }),
)

const listRouteName = computed(() => (inManage.value ? 'manage-feedback' : 'feedback'))
const detailRouteName = computed(() => (inManage.value ? 'manage-feedback-detail' : 'feedback-detail'))

function sortTickets(items: SupportTicketSummary[]) {
  return items.toSorted((a, b) => {
    if (a.status === SupportTicketStatus.Resolved && b.status !== SupportTicketStatus.Resolved) return 1
    if (a.status !== SupportTicketStatus.Resolved && b.status === SupportTicketStatus.Resolved) return -1
    return b.lastMessageTime - a.lastMessageTime
  })
}

function applyLocalReadWatermarks(items: SupportTicketSummary[]) {
  return items.map((item) => {
    const watermark = localReadWatermarks.get(item.id)
    if (!watermark || watermark <= (item.userLastReadMessageId ?? 0)) return item
    return {
      ...item,
      userLastReadMessageId: watermark,
    }
  })
}

async function loadTickets() {
  const targetView = view.value
  if (targetView === 'mine' && (isLoadingAccount.value || !isLoggedIn.value)) {
    return
  }
  const seq = ++listLoadSeq
  loadingList.value = true
  try {
    const raw = targetView === 'mine' ? await getMySupportTickets() : await getPublicSupportTickets()
    if (seq !== listLoadSeq || view.value !== targetView) return
    tickets.value = sortTickets(applyLocalReadWatermarks(raw))
  } catch (error) {
    if (seq !== listLoadSeq || view.value !== targetView) return
    tickets.value = []
    toast.error(getUserErrorMessage(error, '加载工单列表失败'))
  } finally {
    if (seq === listLoadSeq) {
      loadingList.value = false
    }
  }
}

async function loadDetail() {
  const seq = ++detailLoadSeq
  const id = selectedId.value
  if (!id) {
    selectedTicket.value = undefined
    loadingDetail.value = false
    return
  }
  loadingDetail.value = true
  try {
    const detail = await getSupportTicket(id)
    if (seq !== detailLoadSeq || selectedId.value !== id) return
    selectedTicket.value = detail

    // 后端 Detail 已对本人标记已读，写入本地水位并同步列表，避免并行列表响应覆盖已读态
    const latestMessageId = detail.messages?.at(-1)?.id ?? detail.lastMessageId ?? undefined
    const isMineTicket = detail.isOwner
    if (isMineTicket && latestMessageId) {
      localReadWatermarks.set(detail.id, Math.max(localReadWatermarks.get(detail.id) ?? 0, latestMessageId))
    }

    const idx = tickets.value.findIndex((item) => item.id === detail.id)
    if (idx !== -1) {
      const current = tickets.value[idx]
      const updated: SupportTicketSummary = {
        ...current,
        title: detail.title,
        status: detail.status,
        isPublic: detail.isPublic,
        lastMessageTime: detail.lastMessageTime,
        lastMessageId: latestMessageId ?? current.lastMessageId,
        messageCount: detail.messageCount ?? current.messageCount,
        preview: detail.preview ?? current.preview,
        userLastReadMessageId: isMineTicket
          ? Math.max(current.userLastReadMessageId ?? 0, latestMessageId ?? 0) || current.userLastReadMessageId
          : current.userLastReadMessageId,
      }
      tickets.value = tickets.value.with(idx, updated)
    }
  } catch (error) {
    if (seq !== detailLoadSeq || selectedId.value !== id) return
    selectedTicket.value = undefined
    toast.error(getUserErrorMessage(error, '加载工单详情失败'))
  } finally {
    if (seq === detailLoadSeq && selectedId.value === id) {
      loadingDetail.value = false
    }
  }
}

async function switchView(nextView: 'mine' | 'public') {
  if (nextView === view.value) return
  hasManualViewSwitch.value = true
  tickets.value = []
  view.value = nextView
  const nextQuery = nextView === 'public' ? { view: 'public' } : undefined
  if (isDetailRoute.value) {
    await router.push({ name: listRouteName.value, query: nextQuery })
  } else {
    await router.replace({ name: listRouteName.value, query: nextQuery })
  }
}

async function openTicket(id: number) {
  await router.push({ name: detailRouteName.value, params: { id }, query: { view: view.value } })
}

async function closeDetail() {
  await router.push({ name: listRouteName.value, query: view.value === 'public' ? { view: 'public' } : undefined })
}

function resetFilters() {
  keyword.value = ''
  statusFilter.value = 'all'
  typeFilter.value = 'all'
}

function resetDraft() {
  draft.value = {
    title: '',
    content: '',
    type: SupportTicketType.Bug,
    isPublic: false,
    emailOnStaffReply: false,
    imageFileIds: [],
  }
  fileList.value = []
}

function handleDraftPaste(event: ClipboardEvent) {
  if (creating.value) return
  const { files, truncated } = extractPastedImageFiles(event, fileList.value.length, SUPPORT_TICKET_MAX_IMAGES)
  if (!files.length) {
    if (truncated) toast.warning(`最多上传 ${SUPPORT_TICKET_MAX_IMAGES} 张图片`)
    return
  }
  event.preventDefault()
  fileList.value = [...fileList.value, ...files.map((file) => createLocalImageItem(file))]
  if (truncated) {
    toast.warning(`已粘贴 ${files.length} 张图片，超出上限（最多 ${SUPPORT_TICKET_MAX_IMAGES} 张）的部分已忽略`)
  }
}

function goLogin() {
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
}

async function submitTicket() {
  const title = draft.value.title.trim()
  const content = draft.value.content.trim()
  if (!title || !content) {
    toast.error('请填写标题和详细内容')
    return
  }
  creating.value = true
  try {
    const files = getPendingUploadFiles(fileList.value)
    const uploaded = files.length ? await uploadFiles(files, FileStore.Tickets) : []
    const ticket = await createSupportTicket({
      ...draft.value,
      title,
      content,
      imageFileIds: uploaded.map((file) => file.id),
    })
    resetDraft()
    showCreate.value = false
    view.value = 'mine'
    await loadTickets()
    await openTicket(ticket.id)
    toast.success(`工单 #${ticket.id} 已创建`)
  } catch (error) {
    toast.error(getUserErrorMessage(error, '提交工单失败'))
  } finally {
    creating.value = false
  }
}

async function refreshDetail() {
  await Promise.all([loadTickets(), loadDetail()])
}

watch(isLoggedIn, (loggedIn) => {
  if (loggedIn && !route.query.view && !hasManualViewSwitch.value && view.value !== 'mine') {
    view.value = 'mine'
  }
})
watch(
  [view, isLoggedIn, isLoadingAccount],
  async ([nextView, loggedIn, loadingAuth], [prevView]) => {
    if (nextView !== prevView) {
      tickets.value = []
    }
    if (nextView === 'mine' && (loadingAuth || !loggedIn)) return
    await loadTickets()
  },
  { immediate: true },
)
watch(selectedId, loadDetail, { immediate: true })
watch(
  () => route.query.view,
  (routeView) => {
    const nextView =
      routeView === 'public'
        ? 'public'
        : routeView === 'mine' && isLoggedIn.value
          ? 'mine'
          : isLoggedIn.value
            ? 'mine'
            : 'public'
    if (nextView !== view.value) {
      view.value = nextView
    }
  },
)
</script>

<template>
  <div class="flex flex-col min-h-0 w-full gap-3">
    <header class="flex-between gap-3 pb-3 border-b border-border/60 flex-wrap">
      <div v-if="isLoggedIn">
        <ToggleGroup
          type="single"
          :model-value="view"
          @update:model-value="
            (v) => {
              if (v) void switchView(v as 'mine' | 'public')
            }
          "
        >
          <ToggleGroupItem
            value="mine"
            class="gap-1.5"
          >
            <span>我的工单</span>
            <Badge
              v-if="unreadCount > 0"
              variant="brand"
              size="xs"
              class="tabular-nums"
            >
              {{ unreadCount }}
            </Badge>
          </ToggleGroupItem>
          <ToggleGroupItem value="public"> 公开工单 </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div
        v-else
        class="flex items-center gap-2"
      >
        <strong class="text-sm font-semibold text-foreground">公开工单</strong>
        <span class="text-xs text-muted-foreground tabular-nums">({{ tickets.length }})</span>
      </div>

      <div class="flex items-center gap-2">
        <SimpleTooltip content="刷新列表">
          <Button
            variant="ghost"
            size="icon-sm"
            class="text-muted-foreground"
            aria-label="刷新"
            :disabled="loadingList"
            @click="loadTickets"
          >
            <RotateCw
              class="size-3.5"
              :class="{ 'animate-spin': loadingList }"
            />
          </Button>
        </SimpleTooltip>

        <Button
          v-if="isLoggedIn"
          class="gap-1.5"
          @click="showCreate = true"
        >
          <Plus class="size-3.5" />
          <span>新建工单</span>
        </Button>
        <Button
          v-else-if="!isAuthHydrating"
          variant="outline"
          class="gap-1.5"
          @click="goLogin"
        >
          <LogIn class="size-3.5" />
          <span>登录后提交工单</span>
        </Button>
      </div>
    </header>

    <CommunityGroupBadge
      v-if="!isPublicDetail"
      variant="banner"
      hint="日常疑问、配置排查或闲聊可直接进群，可追踪的 Bug 反馈与功能建议请提工单；个人势 / 小 V 也可查看免费技术支持说明。"
      show-support-action
    />

    <div
      v-if="!isPublicDetail && (tickets.length || filtering)"
      class="flex flex-wrap items-center gap-2"
    >
      <div class="relative w-full sm:w-56">
        <Search class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <Input
          v-model="keyword"
          placeholder="搜索标题、正文或编号"
          class="pl-8"
        />
      </div>
      <Select v-model="statusFilter">
        <SelectTrigger class="w-28">
          <SelectValue placeholder="状态" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部状态</SelectItem>
          <SelectItem
            v-for="opt in supportTicketStatusOptions"
            :key="opt.value"
            :value="String(opt.value)"
          >
            {{ opt.label }}
          </SelectItem>
        </SelectContent>
      </Select>
      <Select v-model="typeFilter">
        <SelectTrigger class="w-28">
          <SelectValue placeholder="类型" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部类型</SelectItem>
          <SelectItem
            v-for="opt in supportTicketTypeOptions"
            :key="opt.value"
            :value="String(opt.value)"
          >
            {{ opt.label }}
          </SelectItem>
        </SelectContent>
      </Select>
      <Button
        v-if="filtering"
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground"
        @click="resetFilters"
      >
        <X class="size-3.5" />
        <span>重置</span>
      </Button>
      <span
        v-if="filtering"
        class="text-xs text-muted-foreground tabular-nums ml-auto"
      >
        匹配 {{ filteredTickets.length }} / {{ tickets.length }} 条
      </span>
    </div>

    <div v-if="showPublicCards">
      <div
        v-if="loadingList && !tickets.length"
        class="py-16 flex-center"
      >
        <Spin />
      </div>
      <Empty
        v-else-if="!filteredTickets.length"
        class="py-16"
        :description="filtering ? '没有符合条件的工单' : '暂无公开工单'"
      />
      <div
        v-else
        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
      >
        <PublicTicketCard
          v-for="ticket in filteredTickets"
          :key="ticket.id"
          :ticket="ticket"
          @open="openTicket(ticket.id)"
        />
      </div>
    </div>

    <div
      v-else-if="view === 'mine' && !loadingList && !tickets.length && !filtering && !isDetailRoute"
      class="flex-center min-h-[360px] rounded-lg border border-border/80 bg-card"
    >
      <Empty description="还没有提交过工单">
        <template #extra>
          <div class="flex items-center justify-center gap-2">
            <Button
              size="xs"
              class="gap-1"
              @click="showCreate = true"
            >
              <Plus class="size-3.5" />
              <span>创建第一个工单</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              @click="void switchView('public')"
            >
              浏览公开工单
            </Button>
          </div>
        </template>
      </Empty>
    </div>

    <div
      v-else-if="view === 'mine'"
      class="grid grid-cols-1 md:grid-cols-[minmax(280px,350px)_1fr] gap-3 min-h-[520px] md:h-[calc(100vh-16rem)] md:max-h-[820px]"
    >
      <aside
        class="flex flex-col min-h-0 overflow-hidden rounded-lg border border-border/80 bg-card"
        :class="isDetailRoute ? 'hidden md:flex' : 'flex'"
      >
        <div
          v-if="loadingList && !tickets.length"
          class="flex-1 py-12 flex-center"
        >
          <Spin />
        </div>
        <Empty
          v-else-if="!filteredTickets.length"
          class="flex-1 py-12"
          :description="filtering ? '没有符合条件的工单' : '还没有提交过工单'"
        >
          <template
            v-if="!filtering"
            #extra
          >
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              @click="showCreate = true"
            >
              <Plus class="size-3.5" />
              <span>创建第一个工单</span>
            </Button>
          </template>
        </Empty>
        <div
          v-else
          class="flex-1 min-h-0 overflow-y-auto"
        >
          <SupportTicketListItem
            v-for="ticket in filteredTickets"
            :key="ticket.id"
            :ticket="ticket"
            :active="ticket.id === selectedId"
            @click="openTicket(ticket.id)"
          />
        </div>
      </aside>

      <SupportTicketDetailView
        :class="isDetailRoute ? 'flex min-h-[520px]' : 'hidden md:flex'"
        :ticket="selectedTicket"
        :loading="loadingDetail"
        :editable="editable"
        @back="closeDetail"
        @refresh="refreshDetail"
      />
    </div>

    <div
      v-else
      class="min-h-[520px] md:h-[calc(100vh-10rem)] md:max-h-[820px]"
    >
      <SupportTicketDetailView
        :ticket="selectedTicket"
        :loading="loadingDetail"
        :editable="editable"
        :always-show-back="true"
        @back="closeDetail"
        @refresh="refreshDetail"
      />
    </div>

    <Dialog v-model:open="showCreate">
      <DialogContent class="sm:max-w-lg p-4 space-y-3">
        <DialogHeader class="pb-2 border-b border-border/60">
          <DialogTitle class="text-sm">新建工单</DialogTitle>
        </DialogHeader>

        <div class="space-y-3 text-xs">
          <FormField
            label="类型"
            required
          >
            <Select
              :model-value="String(draft.type)"
              @update:model-value="draft.type = Number($event) as SupportTicketType"
            >
              <SelectTrigger class="w-full">
                <SelectValue placeholder="选择类型" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in supportTicketTypeOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="标题"
            required
          >
            <Input
              v-model="draft.title"
              maxlength="160"
              placeholder="用一句话概括问题或建议"
            />
          </FormField>

          <FormField
            label="详细内容"
            required
          >
            <Textarea
              v-model="draft.content"
              rows="5"
              maxlength="5000"
              placeholder="说明发生了什么、如何复现以及期望结果（支持直接粘贴截图）"
              class="resize-none"
              @paste="handleDraftPaste"
            />
          </FormField>

          <FormField :label="`图片附件 (最多 ${SUPPORT_TICKET_MAX_IMAGES} 张)`">
            <ImageUpload
              v-model="fileList"
              :max-files="SUPPORT_TICKET_MAX_IMAGES"
              :disabled="creating"
              size="sm"
              placeholder="添加"
            />
          </FormField>

          <div class="space-y-2 pt-1">
            <div class="flex flex-wrap items-center gap-4">
              <label class="flex items-center gap-1.5 cursor-pointer text-xs">
                <Checkbox v-model:checked="draft.isPublic" />
                <span>公开此工单（隐藏个人身份）</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer text-xs">
                <Checkbox v-model:checked="draft.emailOnStaffReply" />
                <span>站长回复时发送邮件</span>
              </label>
            </div>
            <p
              v-if="draft.emailOnStaffReply && !hasVerifiedEmail"
              class="m-0 text-[11px] text-amber-600 dark:text-amber-400"
            >
              当前账号尚未验证邮箱，提交后请先在账号设置中验证邮箱以接收邮件提醒。
            </p>
          </div>
        </div>

        <DialogFooter class="pt-2 border-t border-border/60">
          <Button
            variant="outline"
            :disabled="creating"
            @click="showCreate = false"
          >
            取消
          </Button>
          <Button
            :disabled="creating || !draft.title.trim() || !draft.content.trim()"
            @click="submitTicket"
          >
            创建工单
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
