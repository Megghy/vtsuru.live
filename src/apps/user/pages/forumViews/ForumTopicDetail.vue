<script setup lang="ts">
import { format, formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import {
  CircleArrowLeft as ArrowCircleLeft12Regular,
  Eye as Eye24Regular,
  Heart,
  MessageSquare as Comment24Regular,
  Pin,
  PinOff,
} from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type {
  PaginationResponseOfListOfResponseForumCommentBaseModel,
  ResponseForumTopicModel,
  ResponseUserInfo,
} from '@/api/generated/model'
import { ForumCommentSortTypes } from '@/api/generated/model'
import router from '@/app/router'
import CaptchaWidget from '@/domains/auth/CaptchaWidget.vue'
import { useForumStore } from '@/domains/forum/useForumStore'
import { sanitizeForumHtml } from '@/domains/user-page/block/richTextSanitizer'
import { refreshCaptcha } from '@/shared/captcha'
import RichTextEditor from '@/shared/components/RichTextEditor.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { transformHtmlImages } from '@/shared/services/imageTransform'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { ImageLightbox, useHtmlImagePreview } from '@/shared/ui/image-preview'
import { Pagination } from '@/shared/ui/pagination'
import { Separator } from '@/shared/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserAvatarUrl, toast } from '@/shared/utils'

import ForumActionBar from './ForumActionBar.vue'
import ForumCommentItem from './ForumCommentItem.vue'
import ForumReplyItem from './ForumReplyItem.vue'

import '@/assets/forumContentStyle.css'

interface PostCommentModel {
  content: string
  topic: number
}
interface PostReplyModel {
  content: string
  comment: number
  replyTo?: number
}

const { userInfo } = defineProps<{
  userInfo: ResponseUserInfo | undefined
}>()

const route = useRoute()
const accountInfo = useAccount()

const topicId = ref(-1)
const useForum = useForumStore()

const commentToken = ref('')
const replyToken = ref('')
const commentCaptcha = ref()
const replyCaptcha = ref()
const editorRef = ref<InstanceType<typeof RichTextEditor> | null>(null)
const isUploadingImage = ref(false)

const showCommentModal = ref(false)
const currentCommentContent = ref<PostCommentModel>({ content: '', topic: -1 })
const currentReplyContent = ref<PostReplyModel>({ content: '', comment: -1 })

const comments = ref<PaginationResponseOfListOfResponseForumCommentBaseModel>()
const topic = ref<ResponseForumTopicModel>({} as ResponseForumTopicModel)
const isLoading = ref(true)

const sort = ref<ForumCommentSortTypes>(ForumCommentSortTypes.Time)
const sortTab = ref<'time' | 'like'>('time')
const pn = ref(1)
const ps = ref(10)

const commentTotal = computed(() => comments.value?.total ?? 0)

const canOperate = computed(() => !topic.value.isLocked && accountInfo.value.id > 0)

const safeTopicHtml = computed(() => transformHtmlImages(sanitizeForumHtml(topic.value?.content)))
const topicImagePreview = useHtmlImagePreview()

async function uploadForumImage(file: File) {
  const [result] = await uploadFiles(file, FileStore.Forum)
  if (!result?.path) throw new Error('图片上传结果缺少地址')
  return {
    src: result.path,
    alt: result.name || file.name,
  }
}

async function refreshComments() {
  if (topicId.value <= 0) return
  comments.value = await useForum.GetComments(topicId.value, pn.value, ps.value, sort.value)
}

async function postComment() {
  if (!commentToken.value) {
    toast.error('请先完成人机验证')
    return
  }
  const plainText = editorRef.value?.getText().trim() ?? ''
  const hasImg = editorRef.value?.hasImage() ?? false
  if (!plainText && !hasImg) {
    toast.warning('请输入评论内容')
    return
  }
  if (isUploadingImage.value) {
    toast.info('请等待图片上传完成')
    return
  }

  currentCommentContent.value.topic = topicId.value
  const result = await useForum.PostComment(currentCommentContent.value, commentToken.value, () =>
    refreshCaptcha(commentCaptcha.value),
  )
  if (result) {
    showCommentModal.value = false
    currentCommentContent.value = { content: '', topic: topicId.value }
    commentToken.value = ''
    topic.value.commentCount = (topic.value.commentCount ?? 0) + 1
    await refreshComments()
  } else {
    refreshCaptcha(commentCaptcha.value)
  }
}

async function postReply() {
  if (!replyToken.value) {
    toast.error('请先完成人机验证')
    return
  }
  if (!currentReplyContent.value.content?.trim()) {
    toast.warning('请输入回复内容')
    return
  }

  currentReplyContent.value.comment = useForum.replyingComment!.id
  currentReplyContent.value.replyTo = useForum.replyingReply?.id
  const result = await useForum.PostReply(currentReplyContent.value, replyToken.value, () =>
    refreshCaptcha(replyCaptcha.value),
  )
  if (result) {
    useForum.showReplyModal = false
    currentReplyContent.value = { content: '', comment: -1 }
    replyToken.value = ''
    await refreshComments()
  } else {
    refreshCaptcha(replyCaptcha.value)
  }
}

function handleCommentSortChange(val: string | number) {
  const next = val === 'like' ? 'like' : 'time'
  sortTab.value = next
  sort.value = next === 'like' ? ForumCommentSortTypes.Like : ForumCommentSortTypes.Time
  pn.value = 1
  void refreshComments()
}

function onDeleteComment(id: number) {
  if (comments.value?.data) {
    comments.value.data = comments.value.data.filter((c) => c.id !== id)
    topic.value.commentCount = Math.max(0, (topic.value.commentCount ?? 1) - 1)
  }
}

async function toggleTopicPin() {
  const next = !topic.value.isPinned
  const ok = await useForum.SetTopicTop(topic.value.id, next)
  if (ok) {
    topic.value.isPinned = next
  }
}

async function delTopic(id: number) {
  const success = await useForum.DelTopic(id)
  if (success) {
    await router.push({ name: 'user-forum', params: { id: route.params.id ?? userInfo?.name } })
  }
}

async function restoreTopic(id: number) {
  const success = await useForum.RestoreTopic(id)
  if (success) {
    topic.value.isDeleted = false
  }
}

function formatRelativeTime(time: number) {
  try {
    return formatDistanceToNow(new Date(time), { addSuffix: true, locale: zhCN })
  } catch {
    return String(time)
  }
}

function formatFullTime(time: number) {
  try {
    return format(new Date(time), 'yyyy-MM-dd HH:mm:ss')
  } catch {
    return String(time)
  }
}

async function loadTopicDetail(rawTopicId: unknown) {
  const id = Number(rawTopicId)
  if (!Number.isFinite(id) || id <= 0) {
    topicId.value = -1
    topic.value = { id: -1 } as ResponseForumTopicModel
    comments.value = undefined
    isLoading.value = false
    return
  }
  isLoading.value = true
  topicId.value = id
  try {
    topic.value = (await useForum.GetTopicDetail(id)) ?? ({ id: -1 } as ResponseForumTopicModel)
    if (topic.value.id > 0) {
      await refreshComments()
    } else {
      comments.value = undefined
    }
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void loadTopicDetail(route.params.topicId)
})
</script>

<template>
  <div class="forum-topic-detail max-w-4xl mx-auto min-w-0 py-4 px-2">
    <MotionContentSwap :swap-key="isLoading ? 'loading' : topic.id > 0 ? 'ready' : 'empty'">
      <PageSkeleton
        v-if="isLoading"
        variant="detail"
        :count="4"
      />

      <div
        v-else-if="topic.id > 0"
        class="space-y-4"
      >
        <Card
          v-reveal="'section'"
          class="shadow-xs"
        >
          <CardHeader class="p-3">
            <div class="flex items-center gap-2 text-xs flex-wrap min-w-0">
              <Button
                variant="ghost"
                class="flex items-center gap-1 text-muted-foreground"
                @click="$router.push({ name: 'user-forum', params: { id: route.params.id ?? userInfo?.name } })"
              >
                <ArrowCircleLeft12Regular class="size-4" />
                返回讨论区
              </Button>
              <Separator
                orientation="vertical"
                class="h-4"
              />
              <Badge
                v-if="topic.isPinned"
                variant="secondary"
                size="xs"
                class="gap-1 shrink-0"
              >
                <Pin class="size-3" />
                置顶
              </Badge>
              <Badge
                v-if="topic.isDeleted"
                variant="destructive"
                size="xs"
                class="shrink-0"
              >
                已删除
              </Badge>
              <h1 class="m-0 text-sm font-semibold text-foreground truncate min-w-0 flex-1">
                {{ topic.title }}
              </h1>
            </div>
          </CardHeader>
        </Card>

        <Card
          v-reveal="'section'"
          class="shadow-xs"
        >
          <CardHeader class="p-4 border-b border-border/60 flex flex-row items-center justify-between space-y-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <Avatar class="size-8 shrink-0">
                <AvatarImage
                  :src="getUserAvatarUrl(topic?.user?.id)"
                  referrerpolicy="no-referrer"
                />
                <AvatarFallback>{{ topic.user?.name?.charAt(0) }}</AvatarFallback>
              </Avatar>
              <div class="flex items-center gap-1.5 min-w-0">
                <strong class="text-xs font-medium text-foreground truncate">{{ topic.user?.name }}</strong>
                <Badge
                  v-if="topic.user?.isAdmin"
                  variant="secondary"
                  size="xs"
                >
                  管理员
                </Badge>
              </div>
            </div>
            <SimpleTooltip :content="formatFullTime(topic.createAt)">
              <span class="text-[11px] text-muted-foreground cursor-help shrink-0 tabular-nums">
                {{ formatRelativeTime(topic.createAt) }}
              </span>
            </SimpleTooltip>
          </CardHeader>

          <CardContent class="p-4 pt-3 space-y-4 text-sm">
            <div
              class="editor-content-view leading-relaxed text-foreground break-words min-h-24"
              v-html="safeTopicHtml"
              @click="topicImagePreview.handleHtmlClick"
            />
            <ImageLightbox
              v-model:open="topicImagePreview.open.value"
              :imgs="topicImagePreview.imgs.value"
              :index="topicImagePreview.index.value"
            />

            <div
              v-if="topic.sampleLikedBy?.length"
              class="flex items-center -space-x-1.5 pt-2"
            >
              <Avatar
                v-for="uid in topic.sampleLikedBy.slice(0, 8)"
                :key="uid"
                class="size-6 border border-background ring-1 ring-border"
              >
                <AvatarImage
                  :src="getUserAvatarUrl(uid)"
                  referrerpolicy="no-referrer"
                />
                <AvatarFallback class="text-[9px]">U</AvatarFallback>
              </Avatar>
            </div>
          </CardContent>

          <CardFooter class="p-3 pt-2 border-t border-border/50 flex-between flex-wrap gap-3 text-xs">
            <div class="flex items-center gap-2">
              <SimpleTooltip content="浏览量">
                <div class="inline-flex items-center gap-1 text-muted-foreground px-2 py-1 text-xs tabular-nums">
                  <Eye24Regular class="size-3.5" />
                  <span>{{ topic.viewCount }}</span>
                </div>
              </SimpleTooltip>

              <SimpleTooltip content="点赞">
                <Button
                  variant="outline"
                  class="flex items-center gap-1 tabular-nums"
                  :class="{ 'text-destructive border-destructive/30': topic.isLiked }"
                  :disabled="!canOperate || useForum.isLikeLoading"
                  @click="
                    useForum.LikeTopic(topic.id, !topic.isLiked).then((success) => {
                      if (success) {
                        topic.isLiked = !topic.isLiked
                        topic.likeCount += topic.isLiked ? 1 : -1
                      }
                    })
                  "
                >
                  <Heart
                    class="size-3.5"
                    :class="{ 'fill-current': topic.isLiked }"
                  />
                  <span>{{ topic.likeCount }}</span>
                </Button>
              </SimpleTooltip>

              <SimpleTooltip content="评论">
                <Button
                  variant="outline"
                  class="flex items-center gap-1 tabular-nums"
                  :disabled="!canOperate"
                  @click="showCommentModal = true"
                >
                  <Comment24Regular class="size-3.5" />
                  <span>{{ topic.commentCount }}</span>
                </Button>
              </SimpleTooltip>
            </div>

            <div class="flex items-center gap-1.5">
              <SimpleTooltip
                v-if="topic.isAdmin && !topic.isDeleted"
                :content="topic.isPinned ? '取消置顶' : '置顶话题'"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  :disabled="useForum.isLoading"
                  :aria-label="topic.isPinned ? '取消置顶' : '置顶话题'"
                  @click="toggleTopicPin"
                >
                  <PinOff
                    v-if="topic.isPinned"
                    class="size-3.5 text-primary"
                  />
                  <Pin
                    v-else
                    class="size-3.5"
                  />
                </Button>
              </SimpleTooltip>

              <ForumActionBar
                :can-operate="canOperate"
                :can-manage="topic?.user?.id === accountInfo.id || topic.isAdmin"
                :is-deleted="topic.isDeleted"
                :is-admin="topic.isAdmin"
                delete-confirm="确定删除这个话题吗？"
                hard-delete-confirm="确定永久删除这个话题吗？删除后无法恢复。"
                restore-confirm="确定恢复这个话题吗？"
                @delete="delTopic(topic.id)"
                @restore="restoreTopic(topic.id)"
              />
            </div>
          </CardFooter>
        </Card>

        <Card
          v-reveal="'section'"
          class="shadow-xs"
        >
          <CardHeader class="p-3 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
            <div class="flex items-center gap-3">
              <strong class="text-xs font-semibold tabular-nums">评论 ({{ commentTotal }})</strong>
              <Tabs
                :model-value="sortTab"
                @update:model-value="handleCommentSortChange"
              >
                <TabsList>
                  <TabsTrigger value="time">最新</TabsTrigger>
                  <TabsTrigger value="like">最热</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <Button
              :disabled="!canOperate"
              @click="showCommentModal = true"
            >
              发送评论
            </Button>
          </CardHeader>

          <CardContent class="p-4 space-y-3 text-xs">
            <div
              v-if="commentTotal > ps"
              class="flex justify-center pb-2"
            >
              <Pagination
                :total="commentTotal"
                :items-per-page="ps"
                :page="pn"
                @update:page="((pn = $event), refreshComments())"
              />
            </div>

            <Empty
              v-if="!comments || !comments.data || comments.data.length === 0"
              description="暂无评论"
              class="py-10"
            />

            <div
              v-else
              class="space-y-1"
            >
              <ForumCommentItem
                v-for="item in comments.data"
                :key="item.id"
                v-reveal="'row'"
                :item="item as any"
                :topic="topic"
                @delete="onDeleteComment"
              />
            </div>

            <div
              v-if="commentTotal > ps"
              class="flex justify-center pt-3"
            >
              <Pagination
                :total="commentTotal"
                :items-per-page="ps"
                :page="pn"
                @update:page="((pn = $event), refreshComments())"
              />
            </div>
          </CardContent>
        </Card>

        <Dialog v-model:open="showCommentModal">
          <DialogContent class="sm:max-w-3xl max-h-[90vh] flex flex-col p-4 gap-3">
            <DialogHeader>
              <DialogTitle class="text-sm">发送评论</DialogTitle>
            </DialogHeader>

            <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-3">
              <RichTextEditor
                ref="editorRef"
                v-model="currentCommentContent.content"
                profile="forum"
                placeholder="写下你的评论..."
                :max-length="1111"
                min-height="180px"
                max-height="360px"
                aria-label="评论正文"
                multiple-images
                :upload-image="uploadForumImage"
                @uploading-change="(v) => (isUploadingImage = v)"
              />
              <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
                <CaptchaWidget
                  v-if="showCommentModal"
                  ref="commentCaptcha"
                  v-model="commentToken"
                  class="forum-captcha"
                />
                <Button
                  :disabled="!commentToken || useForum.isLoading || isUploadingImage"
                  @click="postComment"
                >
                  发布
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog v-model:open="useForum.showReplyModal">
          <DialogContent class="sm:max-w-xl flex flex-col p-4 gap-3">
            <DialogHeader>
              <DialogTitle class="text-sm">发送回复</DialogTitle>
            </DialogHeader>

            <div class="space-y-3 text-xs">
              <div
                v-if="useForum.replyingReply && useForum.replyingComment"
                class="p-2.5 rounded-lg border border-border/80 bg-muted/30"
              >
                <small class="text-[10px] text-muted-foreground block mb-1">正在回复:</small>
                <ForumReplyItem
                  :item="useForum.replyingReply"
                  :comment="useForum.replyingComment"
                  :topic="topic"
                  :show-reply-button="false"
                />
              </div>

              <Textarea
                v-model="currentReplyContent.content"
                placeholder="回复内容..."
                maxlength="233"
                rows="3"
                class="resize-none"
              />

              <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
                <CaptchaWidget
                  v-if="useForum.showReplyModal"
                  ref="replyCaptcha"
                  v-model="replyToken"
                  class="forum-captcha"
                />
                <Button
                  :disabled="!replyToken || useForum.isLoading"
                  @click="postReply"
                >
                  发布
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card
        v-else
        class="shadow-xs"
      >
        <CardContent class="p-8">
          <Empty description="未找到该话题，可能已被删除">
            <template #extra>
              <Button
                variant="outline"
                @click="$router.push({ name: 'user-forum', params: { id: route.params.id ?? userInfo?.name } })"
              >
                返回讨论区
              </Button>
            </template>
          </Empty>
        </CardContent>
      </Card>
    </MotionContentSwap>
  </div>
</template>
