<script setup lang="ts">
import { format } from 'date-fns'
import { MessagesSquare, Plus, Search, ShieldCheck } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { isLoadingAccount, useAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import type { RequestPostTopic, ResponseForumTopicSimpleModel, ResponseUserInfo } from '@/api/generated/model'
import { ForumTopicSortTypes, ForumUserLevels } from '@/api/generated/model'
import CaptchaWidget from '@/domains/auth/CaptchaWidget.vue'
import { useForumStore } from '@/domains/forum/useForumStore'
import { refreshCaptcha } from '@/shared/captcha'
import RichTextEditor from '@/shared/components/RichTextEditor.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Separator } from '@/shared/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { toast } from '@/shared/utils'

import ForumPreviewItem from './ForumPreviewItem.vue'

const { userInfo } = defineProps<{
  userInfo: ResponseUserInfo | undefined
}>()

const route = useRoute()
const router = useRouter()
const accountInfo = useAccount()
const useForum = useForumStore()

const token = ref('')
const turnstile = ref()
const editorRef = ref<InstanceType<typeof RichTextEditor> | null>(null)
const isUploadingImage = ref(false)

const postTopicBackup = usePersistedStorage<Record<number, RequestPostTopic>>('Forum.PostTopic', {})
const showPostTopicModal = ref(false)
const currentPostTopicModel = ref<RequestPostTopic>({
  owner: -1,
  title: '',
  content: '',
} as RequestPostTopic)
const lastBackupTopic = ref<number | null>(null)

const ps = ref(20)
const pn = ref(1)
const sort = ref<ForumTopicSortTypes>(ForumTopicSortTypes.Time)
const sortTab = ref<'time' | 'like'>('time')
const keyword = ref('')

const forumInfo = ref<Awaited<ReturnType<typeof useForum.GetForumInfo>>>()
const forumLoading = ref(true)
const topicsLoading = ref(false)
const topics = ref<{ data: ResponseForumTopicSimpleModel[]; total: number; more: boolean }>()

const ownerId = computed(() => forumInfo.value?.owner.id ?? userInfo?.id ?? -1)

const canView = computed(() => {
  const info = forumInfo.value
  if (!info) return false
  if (info.isAdmin) return true
  if (info.settings.allowedViewerLevel > info.level) return false
  if (info.settings.requireApply && info.level < ForumUserLevels.Member) return false
  return true
})

const canPost = computed(() => {
  const info = forumInfo.value
  if (!info || !canView.value) return false
  if (info.isAdmin) return true
  if (accountInfo.value.id <= 0) return false
  if (!info.settings.allowPost) return false
  return info.level >= info.settings.allowedPostLevel
})

const needsJoinToPost = computed(() => {
  const info = forumInfo.value
  if (!info || info.isAdmin || accountInfo.value.id <= 0) return false
  return (
    info.level === ForumUserLevels.User &&
    info.settings.allowPost &&
    info.settings.allowedPostLevel >= ForumUserLevels.Member
  )
})

const filteredTopics = computed(() => {
  const list = topics.value?.data ?? []
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return list
  return list.filter((item) => {
    const title = item.title?.toLowerCase() ?? ''
    const author = item.user?.name?.toLowerCase() ?? ''
    return title.includes(kw) || author.includes(kw)
  })
})

const isAccountHydrating = computed(() => isLoadingAccount.value && Boolean(cookie.value?.cookie))

const forumViewState = computed(() => {
  if (forumLoading.value || (isAccountHydrating.value && (!forumInfo.value || !canView.value))) return 'loading'
  if (!forumInfo.value) return 'not-opened'
  if (!canView.value) return 'restricted'
  return 'ready'
})

const topicsSwapKey = computed(() => {
  if (topicsLoading.value) return 'loading'
  if (filteredTopics.value.length === 0) return 'empty'
  return `ready-${sortTab.value}-${pn.value}`
})

async function uploadForumImage(file: File) {
  const [result] = await uploadFiles(file, FileStore.Forum)
  if (!result?.path) throw new Error('图片上传结果缺少地址')
  return {
    src: result.path,
    alt: result.name || file.name,
  }
}

let forumLoadSeq = 0
let topicsLoadSeq = 0

async function loadTopics() {
  if (!forumInfo.value || !canView.value) return
  const seq = ++topicsLoadSeq
  topicsLoading.value = true
  try {
    const result = await useForum.GetTopics(forumInfo.value.owner.id ?? -1, pn.value, ps.value, sort.value)
    if (seq !== topicsLoadSeq) return
    topics.value = result
  } finally {
    if (seq === topicsLoadSeq) {
      topicsLoading.value = false
    }
  }
}

async function loadForum() {
  if (!userInfo?.id) return
  const seq = ++forumLoadSeq
  forumLoading.value = true
  try {
    const info = await useForum.GetForumInfo(userInfo.id)
    if (seq !== forumLoadSeq) return
    forumInfo.value = info
    if (forumInfo.value && canView.value) {
      await loadTopics()
      if (seq !== forumLoadSeq) return
      const saved = postTopicBackup.value[forumInfo.value.owner.id ?? -1]
      if (saved) {
        currentPostTopicModel.value = { ...saved }
      }
    }
  } finally {
    if (seq === forumLoadSeq) {
      forumLoading.value = false
    }
  }
}

async function applyToForum() {
  if (!forumInfo.value) return
  const requireApply = forumInfo.value.settings.requireApply
  const ok = await useForum.ApplyToForum(forumInfo.value.owner.id ?? -1, requireApply)
  if (!ok) return
  if (requireApply) {
    forumInfo.value.isApplied = true
  } else {
    await loadForum()
  }
}

function backupTopic() {
  if (!showPostTopicModal.value || ownerId.value <= 0) return
  postTopicBackup.value[ownerId.value] = { ...currentPostTopicModel.value }
  lastBackupTopic.value = Date.now()
}

async function postTopic() {
  const title = currentPostTopicModel.value.title?.trim() ?? ''
  if (!title) {
    toast.warning('请输入话题标题')
    return
  }
  const plainText = editorRef.value?.getText().trim() ?? ''
  const hasImg = editorRef.value?.hasImage() ?? false
  if (!plainText && !hasImg) {
    toast.warning('请输入话题内容')
    return
  }
  if (isUploadingImage.value) {
    toast.info('请等待图片上传完成')
    return
  }

  currentPostTopicModel.value.owner = ownerId.value
  currentPostTopicModel.value.title = title
  try {
    const topic = await useForum.PostTopic(currentPostTopicModel.value, token.value, () =>
      refreshCaptcha(turnstile.value),
    )
    if (topic) {
      currentPostTopicModel.value = { owner: ownerId.value, title: '', content: '' } as RequestPostTopic
      delete postTopicBackup.value[ownerId.value]
      showPostTopicModal.value = false
      pn.value = 1
      await loadTopics()
    }
  } finally {
    token.value = ''
    turnstile.value?.reset()
  }
}

function handleSortChange(val: string | number) {
  const next = val === 'like' ? 'like' : 'time'
  sortTab.value = next
  sort.value = next === 'like' ? ForumTopicSortTypes.Like : ForumTopicSortTypes.Time
  pn.value = 1
  void loadTopics()
}

function handlePageChange(nextPage: number) {
  pn.value = nextPage
  void loadTopics()
}

function handleTopicDeleted(id: number) {
  if (!topics.value) return
  topics.value.data = topics.value.data.filter((t) => t.id !== id)
  topics.value.total = Math.max(0, topics.value.total - 1)
}

let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void loadForum()
})

watch(
  () => userInfo?.id,
  (nextId, prevId) => {
    if (nextId && nextId !== prevId) {
      pn.value = 1
      void loadForum()
    }
  },
)

watch(
  () => accountInfo.value.id,
  (nextId, prevId) => {
    if (nextId !== prevId && userInfo?.id) {
      pn.value = 1
      void loadForum()
    }
  },
)

watch(showPostTopicModal, (open) => {
  if (open) {
    token.value = ''
    lastBackupTopic.value = null
    timer = setInterval(backupTopic, 10000)
  } else if (timer) {
    clearInterval(timer)
    timer = undefined
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="w-full min-w-0">
    <MotionContentSwap :swap-key="forumViewState">
      <div
        v-if="forumViewState === 'loading'"
        class="w-full max-w-5xl mx-auto min-w-0 py-4 px-2"
      >
        <PageSkeleton
          variant="forum"
          :count="6"
        />
      </div>

      <Card
        v-else-if="!forumInfo"
        class="max-w-2xl mx-auto shadow-xs"
      >
        <CardContent class="p-6">
          <Empty description="该主播尚未开通粉丝讨论区" />
        </CardContent>
      </Card>

      <Card
        v-else-if="!canView"
        class="max-w-2xl mx-auto shadow-xs"
      >
        <CardHeader class="p-4 border-b border-border/60">
          <CardTitle class="flex items-center gap-2 text-base font-bold text-foreground">
            <MessagesSquare class="size-4 text-primary shrink-0" />
            <span class="truncate">{{ forumInfo.name }}</span>
          </CardTitle>
          <p
            v-if="forumInfo.description"
            class="m-0 text-xs text-muted-foreground"
          >
            {{ forumInfo.description }}
          </p>
        </CardHeader>
        <CardContent class="p-6 space-y-4">
          <Alert>
            <AlertDescription>
              当前账号暂无法查看「{{ forumInfo.name }}」的内容。
            </AlertDescription>
          </Alert>

          <Alert
            v-if="forumInfo.isApplied"
            variant="success"
          >
            <AlertDescription> 已提交入区申请，正在等待管理员审核。 </AlertDescription>
          </Alert>

          <template v-else-if="!accountInfo.id">
            <Alert variant="destructive">
              <AlertDescription> 请先登录站内账号后再访问或加入讨论区。 </AlertDescription>
            </Alert>
            <Button @click="router.push({ name: 'login' })">前往登录</Button>
          </template>

          <Alert v-else-if="forumInfo.level >= ForumUserLevels.Member">
            <AlertDescription>
              <template v-if="forumInfo.settings.allowedViewerLevel >= ForumUserLevels.Admin">
                该讨论区仅限管理员访问。
              </template>
              <template v-else-if="forumInfo.settings.allowedViewerLevel === ForumUserLevels.AuthedMember">
                该讨论区仅限已绑定 B 站账号的成员访问。
              </template>
              <template v-else>
                当前成员身份暂未满足该讨论区的访问要求。
              </template>
            </AlertDescription>
          </Alert>

          <div
            v-else
            class="space-y-3 rounded-[var(--radius)] border border-border bg-muted/30 p-4"
          >
            <p class="m-0 text-xs text-muted-foreground">
              <template v-if="forumInfo.settings.requireApply">
                提交申请后，经由管理员通过即可成为讨论区成员。
              </template>
              <template v-else>
                该讨论区开放直接加入，加入后即可参与互动。
              </template>
              <span v-if="forumInfo.settings.requireAuthedToJoin">（需要已绑定 B 站账号）</span>
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                :disabled="useForum.isLoading"
                @click="applyToForum"
              >
                {{ forumInfo.settings.requireApply ? '申请加入讨论区' : '加入讨论区' }}
              </Button>
              <Button
                variant="outline"
                :disabled="useForum.isLoading"
                @click="loadForum"
              >
                刷新状态
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div
        v-else
        class="forum-container w-full max-w-5xl mx-auto min-w-0 space-y-4 py-4 px-2"
      >
        <Card
          v-reveal="'section'"
          class="shadow-xs"
        >
          <CardHeader class="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0 space-y-1">
              <div class="flex items-center gap-2 min-w-0">
                <MessagesSquare class="size-4 text-primary shrink-0" />
                <CardTitle class="text-base font-bold text-foreground truncate">
                  {{ forumInfo.name }}
                </CardTitle>
                <Badge
                  variant="secondary"
                  size="xs"
                  class="shrink-0 tabular-nums"
                >
                  {{ topics?.total ?? forumInfo.topicCount }} 话题
                </Badge>
                <Badge
                  v-if="forumInfo.isAdmin"
                  variant="outline"
                  size="xs"
                  class="shrink-0 gap-1"
                >
                  <ShieldCheck class="size-3" />
                  管理员
                </Badge>
              </div>
              <p
                v-if="forumInfo.description"
                class="m-0 text-xs text-muted-foreground break-words"
              >
                {{ forumInfo.description }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                v-if="canPost"
                @click="showPostTopicModal = true"
              >
                <Plus class="size-3.5" />
                发布话题
              </Button>
              <Button
                v-else-if="needsJoinToPost && !forumInfo.isApplied"
                variant="outline"
                :disabled="useForum.isLoading"
                @click="applyToForum"
              >
                {{ forumInfo.settings.requireApply ? '申请加入以发帖' : '加入讨论区' }}
              </Button>
              <Badge
                v-else-if="forumInfo.isApplied"
                variant="secondary"
                size="xs"
              >
                入区申请审核中
              </Badge>
            </div>
          </CardHeader>
        </Card>

        <Card
          v-reveal="'section'"
          class="shadow-xs"
        >
          <CardContent class="p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div class="relative min-w-44 flex-1">
              <Search class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                v-model="keyword"
                placeholder="筛选当前页标题或作者..."
                aria-label="筛选讨论区话题"
                class="pl-8"
              />
            </div>
            <Tabs
              :model-value="sortTab"
              @update:model-value="handleSortChange"
            >
              <TabsList>
                <TabsTrigger value="time">最新</TabsTrigger>
                <TabsTrigger value="like">最热</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardContent>
        </Card>

        <Card class="forum-topics shadow-xs">
          <CardContent class="p-0">
            <MotionContentSwap :swap-key="topicsSwapKey">
              <PageSkeleton
                v-if="topicsLoading"
                variant="forum"
                :count="6"
                class="p-3"
              />
              <Empty
                v-else-if="filteredTopics.length === 0"
                :description="keyword.trim() ? '当前页没有匹配的话题' : '讨论区暂无话题'"
                class="py-16"
              />
              <div
                v-else
                class="divide-y divide-border/50"
              >
                <div
                  v-for="item in filteredTopics"
                  :key="item.id"
                  v-reveal="'row'"
                  class="topic-row flex items-center gap-2 p-3 hover:bg-muted/30 transition-colors min-w-0"
                >
                  <RouterLink
                    class="block min-w-0 flex-1 text-inherit no-underline"
                    :to="{ name: 'user-forum-topic-detail', params: { id: route.params.id, topicId: item.id } }"
                  >
                    <ForumPreviewItem
                      :item="item"
                      :forum="forumInfo"
                      @deleted="handleTopicDeleted"
                    />
                  </RouterLink>
                </div>
              </div>
            </MotionContentSwap>

            <div
              v-if="(topics?.total ?? 0) > ps"
              class="flex justify-center border-t border-border/50 p-3"
            >
              <Pagination
                :total="topics?.total ?? 0"
                :items-per-page="ps"
                :page="pn"
                @update:page="handlePageChange"
              />
            </div>
          </CardContent>
        </Card>

        <Dialog v-model:open="showPostTopicModal">
          <DialogContent class="sm:max-w-3xl max-h-[90vh] flex flex-col p-4 gap-3">
            <DialogHeader class="pb-2 border-b border-border/60">
              <div class="flex items-center gap-2">
                <DialogTitle class="text-sm">发布话题</DialogTitle>
                <template v-if="lastBackupTopic !== null">
                  <Separator
                    orientation="vertical"
                    class="h-3.5"
                  />
                  <span class="text-[11px] text-muted-foreground font-mono tabular-nums">
                    草稿保存于 {{ format(lastBackupTopic, 'HH:mm:ss') }}
                  </span>
                </template>
              </div>
            </DialogHeader>

            <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-3">
              <Input
                v-model="currentPostTopicModel.title"
                placeholder="话题标题（1-50 字）"
                maxlength="50"
              />
              <RichTextEditor
                ref="editorRef"
                v-model="currentPostTopicModel.content"
                profile="forum"
                placeholder="写下你想讨论的内容..."
                :max-length="2333"
                min-height="220px"
                max-height="420px"
                aria-label="话题正文"
                multiple-images
                :upload-image="uploadForumImage"
                @uploading-change="(v) => (isUploadingImage = v)"
              />
              <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
                <CaptchaWidget
                  v-if="showPostTopicModal"
                  ref="turnstile"
                  v-model="token"
                  class="forum-captcha"
                />
                <Button
                  :disabled="!token || useForum.isLoading || isUploadingImage"
                  @click="postTopic"
                >
                  发布
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </MotionContentSwap>
  </div>
</template>
