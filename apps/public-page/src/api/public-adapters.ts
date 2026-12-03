import { getDefaultApiEndpoints } from '@vtsuru/api'
import { QueueSortType, QueueStatus } from '@vtsuru/api/generated'
import type {
  APIFileModel,
  ReponseVideoCollectVideo,
  ResponseBasePointGoodsModel,
  ResponseForumCommentBaseModel,
  ResponseForumTopicSimpleModel,
  ResponsePointGoodsModel,
  ResponsePointOrder2UserModel,
  ResponseQAInfo,
  ResponseQueueResponseAndSettings,
  ResponseUserInfo,
} from '@vtsuru/api/generated'
import { sortQueue, type QueueOrder } from '@vtsuru/danmaku/engines'

import type {
  PublicForumComment,
  PublicForumTopic,
  PublicPointGood,
  PublicPointOrderResult,
  PublicQuestionItem,
  PublicQueueState,
  PublicUserInfo,
  PublicVideoSubmission,
} from './types'

export function resolveFileUrl(input?: string | null): string {
  return input ? getDefaultApiEndpoints().resolveFileUrl(input) : ''
}

export function toPublicUserInfo(user: ResponseUserInfo): PublicUserInfo {
  return {
    id: user.id,
    name: user.name,
    biliId: user.biliId ?? undefined,
    biliRoomId: user.biliRoomId ?? undefined,
    faceUrl: user.faceUrl ?? undefined,
    streamerInfo: user.streamerInfo,
    liveReserve: user.liveReserve,
    extra: user.extra,
  }
}

function toQuestionImages(files?: APIFileModel[] | null) {
  return (files ?? [])
    .filter((file) => file.path)
    .map((file) => ({ path: resolveFileUrl(file.path) }))
}

export function toPublicQuestion(item: ResponseQAInfo): PublicQuestionItem {
  return {
    id: item.id,
    tag: item.tag,
    question: item.question,
    answer: item.answer?.message ? item.answer : null,
    sendAt: item.sendAt,
    isAnonymous: item.isAnonymous,
    senderName: item.isAnonymous
      ? item.anonymousName || '匿名'
      : item.senderBiliAuthInfo?.name || item.sender?.name || '匿名',
    likes: item.likeCount,
    liked: item.isLiked,
    questionImages: toQuestionImages(item.questionImages),
    answerImages: toQuestionImages(item.answerImages),
  }
}

export function toPublicPointGood(
  item: ResponseBasePointGoodsModel | ResponsePointGoodsModel,
): PublicPointGood {
  // The controller adds detail fields when the signed-in viewer owns the shop.
  const detail = 'setting' in item ? item : undefined
  return {
    ...item,
    description: item.description ?? '',
    content: detail?.content,
    coverUrl: item.cover?.path ? resolveFileUrl(item.cover.path) : null,
    cannotPurchaseReason: item.cannotPurchaseReason ?? null,
    subItems: item.subItems?.map((sub) => ({
      ...sub,
      coverUrl: sub.cover?.path ? resolveFileUrl(sub.cover.path) : null,
    })),
    serviceFields: detail?.serviceConfig?.fields,
  }
}

export function toPublicPointOrder(order: ResponsePointOrder2UserModel): PublicPointOrderResult {
  return {
    id: order.id,
    point: order.point,
    type: order.type,
    status: order.status,
    remark: order.remark,
    createAt: order.createAt,
    goodsName: order.goods.name,
    goodsContent: order.goods.content,
    virtualKeys: order.goods.virtualKeys,
  }
}

const queueOrders = {
  [QueueSortType.GuardFirst]: 'guard',
  [QueueSortType.PaymentFist]: 'price',
  [QueueSortType.TimeFirst]: 'time',
  [QueueSortType.FansMedalFirst]: 'medal',
} satisfies Record<QueueSortType, QueueOrder>

export function toPublicQueueState(data: ResponseQueueResponseAndSettings): PublicQueueState {
  const { setting, queue } = data
  const progressing = queue.filter((entry) => entry.status === QueueStatus.Progressing)
  const waiting = sortQueue(
    queue.filter((entry) => entry.status === QueueStatus.Waiting),
    queueOrders[setting.sortType],
    setting.isReverse,
    (entry) => ({
      createdAt: entry.createAt,
      guardLevel: entry.user?.guard_level,
      price: entry.giftPrice,
      medalLevel: entry.user?.fans_medal_level,
      wearingMedal: entry.user?.fans_medal_wearing_status,
      priorityLevel: entry.priorityLevel,
      sortOrder: entry.sortOrder,
      isPinned: entry.isPinned,
    }),
  )
  return {
    ...setting,
    maxSize: setting.queueMaxSize,
    items: [...progressing, ...waiting].map((entry, index) => ({
      id: entry.id,
      name: entry.user?.name || `观众 #${index + 1}`,
      avatar: entry.user?.face ? resolveFileUrl(entry.user.face) : undefined,
      status: entry.status,
      from: entry.from,
      joinAt: entry.createAt,
      note: entry.content ?? undefined,
      uid: entry.user?.uid ?? undefined,
      oid: entry.user?.oid ?? undefined,
      priorityLevel: entry.priorityLevel,
      pointCost: entry.pointCost ?? 0,
      batchNo: entry.batchNo,
    })),
  }
}

export function toPublicVideoSubmission({
  info,
  video,
}: ReponseVideoCollectVideo): PublicVideoSubmission {
  const sender = info.senders[0]
  return {
    bvid: info.bvid ?? video.id ?? '',
    title: video.title,
    cover: video.cover,
    status: info.status,
    createAt: sender?.sendAt ?? Date.parse(video.createTime),
    description: sender?.description,
    rejectReason: info.rejectReason,
  }
}

export function toPublicForumTopic(
  topic: ResponseForumTopicSimpleModel,
  contentHtml?: string,
): PublicForumTopic {
  return {
    id: topic.id,
    title: topic.title,
    contentHtml,
    authorName: topic.user.name,
    authorAvatar: topic.user.faceUrl ? resolveFileUrl(topic.user.faceUrl) : undefined,
    tags: topic.section ? [topic.section.name] : undefined,
    pinned: topic.isPinned,
    isLocked: topic.isLocked,
    liked: topic.isLiked,
    viewCount: topic.viewCount,
    replyCount: topic.commentCount,
    likeCount: topic.likeCount,
    createAt: topic.createAt,
  }
}

export function toPublicForumComment(comment: ResponseForumCommentBaseModel): PublicForumComment {
  const replyingTo = new Map(comment.replies.map((reply) => [reply.id, reply.user.name]))
  return {
    id: comment.id,
    authorName: comment.user.name,
    authorAvatar: comment.user.faceUrl ? resolveFileUrl(comment.user.faceUrl) : undefined,
    contentHtml: comment.content,
    createAt: comment.sendAt,
    likeCount: comment.likeCount,
    liked: comment.isLiked,
    replies: comment.replies.map((reply) => ({
      id: reply.id,
      authorName: reply.user.name,
      authorAvatar: reply.user.faceUrl ? resolveFileUrl(reply.user.faceUrl) : undefined,
      contentHtml: reply.content,
      createAt: reply.sendAt,
      replyToName: reply.replyTo == null ? undefined : replyingTo.get(reply.replyTo),
    })),
  }
}
