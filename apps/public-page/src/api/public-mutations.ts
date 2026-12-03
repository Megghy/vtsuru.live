import { unwrapOk } from '@vtsuru/api'
import {
  ForumTopicTypes,
  type CheckInResponse,
  type RequestBuyPointGoodsModel,
  type RequestSendQuestion,
} from '@vtsuru/api/generated'
import { postApiCheckinCheckIn } from '@vtsuru/api/generated/check-in'
import { postApiFollowingId } from '@vtsuru/api/generated/following'
import {
  postApiForumApply,
  postApiForumLikeComment,
  postApiForumLikeTopic,
  postApiForumPostComment,
  postApiForumPostReply,
  postApiForumPostTopic,
} from '@vtsuru/api/generated/forum'
import {
  postApiLiveRequestAddFromWeb,
  postApiLiveRequestCancelFromWeb,
  postApiLiveRequestPriorityFromWeb,
} from '@vtsuru/api/generated/live-request'
import { postApiPointBuy, postApiPointUserUpdateAddress } from '@vtsuru/api/generated/point'
import { postApiQaLike, postApiQaSend } from '@vtsuru/api/generated/qa'
import {
  postApiQueueCancelFromWeb,
  postApiQueueJoinFromWeb,
  postApiQueuePriorityFromWeb,
} from '@vtsuru/api/generated/queue'
import {
  postApiVideoCollectAdd,
  postApiVideoCollectResolveVideo,
  postApiVideoCollectWithdraw,
} from '@vtsuru/api/generated/video-collect'

import { toPublicPointOrder } from './public-adapters'
import { getViewerAuthHeaders } from './public-queries'
import type { PublicPointOrderResult, PublicVideoPreview, ViewerShippingAddress } from './types'

export async function toggleFollowStreamer(params: {
  targetId: number
  follow: boolean
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiFollowingId(params.targetId, { following: params.follow })
  unwrapOk(resp, params.follow ? '关注失败' : '取消关注失败')
}

export async function addSongRequestFromWeb(params: {
  targetId: number
  songKey: string
  usePriority: boolean
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiLiveRequestAddFromWeb(
    { target: params.targetId, song: params.songKey, usePriority: params.usePriority },
    { headers: getViewerAuthHeaders() },
  )
  unwrapOk(resp, '点歌失败')
}

export async function prioritySongRequestFromWeb(params: {
  targetId: number
  requestId: number
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiLiveRequestPriorityFromWeb(
    { target: params.targetId, id: params.requestId },
    { headers: getViewerAuthHeaders() },
  )
  unwrapOk(resp, '积分插队失败')
}

export async function cancelSongRequestFromWeb(params: {
  targetId: number
  requestId: number
  isDemo: boolean
}): Promise<{ pointRefunded: boolean; refundedAmount: number }> {
  if (params.isDemo) return { pointRefunded: false, refundedAmount: 0 }
  const resp = await postApiLiveRequestCancelFromWeb(
    { target: params.targetId, id: params.requestId },
    { headers: getViewerAuthHeaders() },
  )
  const data = unwrapOk(resp, '撤回点歌失败')
  return {
    pointRefunded: data?.pointRefunded ?? false,
    refundedAmount: data?.refundedAmount ?? 0,
  }
}

export async function sendPublicQuestion(payload: {
  userId: number
  message: string
  tag?: string
  anonymousName?: string
  anonymousEmail?: string
  isAnonymous: boolean
  allowPublic?: boolean
  files?: File[]
  captchaToken?: string
  isDemo: boolean
}): Promise<void> {
  if (payload.isDemo) return

  // The multipart data field contains JSON deserialized by QAController.Send.
  const question: RequestSendQuestion = {
    target: payload.userId,
    isAnonymous: payload.isAnonymous,
    message: payload.message,
    tag: payload.tag || null,
    anonymousName: payload.anonymousName || undefined,
    anonymousEmail: payload.anonymousEmail || undefined,
    allowPublic: payload.allowPublic !== false,
  }
  const headers = {
    ...getViewerAuthHeaders(),
    ...(payload.captchaToken ? { Turnstile: payload.captchaToken } : {}),
  }
  const resp = await postApiQaSend(
    { data: JSON.stringify(question), files: payload.files },
    { headers },
  )
  unwrapOk(resp, '提交提问失败')
}

export async function likePublicQuestion(questionId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await postApiQaLike({ id: questionId }, { headers: getViewerAuthHeaders() })
  unwrapOk(resp, '点赞失败')
}

export async function buyPointGood(params: {
  vId: number
  goodsId: number
  count: number
  addressId?: string | null
  remark?: string
  selectedSubItems?: RequestBuyPointGoodsModel['selectedSubItems']
  serviceAnswers?: RequestBuyPointGoodsModel['serviceAnswers']
  goodsName?: string
  goodsContent?: string | null
  totalCost?: number
  goodsType?: number
  isDemo: boolean
}): Promise<PublicPointOrderResult> {
  if (params.isDemo) {
    return {
      id: Date.now(),
      point: params.totalCost ?? 0,
      type: params.goodsType ?? 1,
      status: 1,
      remark: params.remark,
      createAt: Date.now(),
      goodsName: params.goodsName ?? '积分商品',
      goodsContent: params.goodsContent ?? null,
    }
  }
  const resp = await postApiPointBuy(
    {
      vId: params.vId,
      goodsId: params.goodsId,
      count: params.count,
      addressId: params.addressId ?? null,
      remark: params.remark || null,
      selectedSubItems: params.selectedSubItems ?? null,
      serviceAnswers: params.serviceAnswers,
    },
    { headers: getViewerAuthHeaders() },
  )
  const order = unwrapOk(resp, '兑换失败')
  if (!order) throw new Error('兑换结果缺少订单信息')
  return toPublicPointOrder(order)
}

export async function saveViewerAddress(
  address: ViewerShippingAddress,
  isDemo: boolean,
): Promise<ViewerShippingAddress> {
  if (isDemo) {
    return {
      ...address,
      id: address.id || `addr-demo-${Date.now()}`,
    }
  }
  const resp = await postApiPointUserUpdateAddress(address, { headers: getViewerAuthHeaders() })
  return unwrapOk(resp, '保存收货地址失败')
}

export async function performViewerCheckIn(params: {
  vId: number
  isDemo: boolean
}): Promise<CheckInResponse> {
  if (params.isDemo) {
    return {
      success: true,
      message: '签到成功，连续签到 +1 天，获得 50 积分',
      points: 2900,
      consecutiveDays: 7,
      todayRank: 4,
    }
  }
  const resp = await postApiCheckinCheckIn({ vId: params.vId }, { headers: getViewerAuthHeaders() })
  return unwrapOk(resp, '签到失败')
}

export async function joinQueueFromWeb(params: {
  targetId: number
  usePriority: boolean
  content?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiQueueJoinFromWeb(
    {
      target: params.targetId,
      usePriority: params.usePriority,
      content: params.content?.trim() || undefined,
    },
    { headers: getViewerAuthHeaders() },
  )
  unwrapOk(resp, '加入排队失败')
}

export async function priorityQueueFromWeb(params: {
  targetId: number
  entryId: number | string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiQueuePriorityFromWeb(
    { target: params.targetId, id: Number(params.entryId) },
    { headers: getViewerAuthHeaders() },
  )
  unwrapOk(resp, '排队插队失败')
}

export async function cancelQueueFromWeb(params: {
  targetId: number
  entryId: number | string
  isDemo: boolean
}): Promise<{ pointRefunded: boolean; refundedAmount: number }> {
  if (params.isDemo) return { pointRefunded: false, refundedAmount: 0 }
  const resp = await postApiQueueCancelFromWeb(
    { target: params.targetId, id: Number(params.entryId) },
    { headers: getViewerAuthHeaders() },
  )
  const data = unwrapOk(resp, '撤回排队失败')
  return {
    pointRefunded: data?.pointRefunded ?? false,
    refundedAmount: data?.refundedAmount ?? 0,
  }
}

export async function resolveVideoCollectPreview(params: {
  video: string
  tableId?: string
  isDemo: boolean
  signal?: AbortSignal
}): Promise<PublicVideoPreview> {
  if (params.isDemo) {
    const clean = params.video.trim()
    const bvidMatch = clean.match(/BV[0-9A-Za-z]+/i)
    const bvid = bvidMatch ? bvidMatch[0] : 'BV1demo123456'
    return {
      bvid,
      title: `【演示解析】${bvid} 精选剪辑投稿`,
      cover: '',
      ownerName: '星尘观测员',
      duration: 145,
      tname: '音乐',
      eligible: true,
      alreadyExists: false,
    }
  }
  const resp = await postApiVideoCollectResolveVideo(
    { video: params.video, tableId: params.tableId },
    { signal: params.signal },
  )
  const data = unwrapOk(resp, '解析视频信息失败')
  const video = data.video
  return {
    bvid: video.id ?? '',
    title: video.title,
    cover: video.cover,
    ownerName: video.ownerName,
    duration: video.length,
    tname: video.partitionName,
    eligible: data.eligible,
    ruleError: data.ruleError,
    alreadyExists: data.alreadyExists,
  }
}

export async function submitVideoCollectEntry(params: {
  tableId: string
  video: string
  name?: string
  uId?: number
  description?: string
  captchaToken?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiVideoCollectAdd(
    {
      id: params.tableId,
      video: params.video,
      name: params.name?.trim() || undefined,
      uId: params.uId,
      description: params.description?.trim() || undefined,
    },
    {
      headers: {
        ...getViewerAuthHeaders(),
        ...(params.captchaToken ? { Turnstile: params.captchaToken } : {}),
      },
    },
  )
  unwrapOk(resp, '视频投稿失败')
}

export async function withdrawVideoSubmission(params: {
  tableId: string
  bvid: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiVideoCollectWithdraw(
    { id: params.tableId, bvid: params.bvid },
    { headers: getViewerAuthHeaders() },
  )
  unwrapOk(resp, '撤回投稿失败')
}

export async function applyToForum(ownerId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await postApiForumApply({ owner: ownerId })
  unwrapOk(resp, '加入讨论区申请失败')
}

export async function postForumTopic(params: {
  ownerId: number
  title: string
  content: string
  captchaToken?: string
  isDemo: boolean
}): Promise<{ id: number }> {
  if (params.isDemo) return { id: Date.now() }
  const resp = await postApiForumPostTopic(
    {
      owner: params.ownerId,
      title: params.title,
      content: params.content,
      type: ForumTopicTypes.Default,
    },
    { headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined },
  )
  const topic = unwrapOk(resp, '发布话题失败')
  if (!topic) throw new Error('发布结果缺少话题信息')
  return { id: topic.id }
}

export async function postForumComment(params: {
  topicId: number
  content: string
  captchaToken?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiForumPostComment(
    { topic: params.topicId, content: params.content },
    { headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined },
  )
  unwrapOk(resp, '发表评论失败')
}

export async function postForumReply(params: {
  commentId: number
  content: string
  replyTo?: number | null
  captchaToken?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await postApiForumPostReply(
    { comment: params.commentId, content: params.content, replyTo: params.replyTo ?? null },
    { headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined },
  )
  unwrapOk(resp, '回复失败')
}

export async function likeForumTopic(
  topicId: number,
  like: boolean,
  isDemo: boolean,
): Promise<void> {
  if (isDemo) return
  const resp = await postApiForumLikeTopic({ topic: topicId, like })
  unwrapOk(resp, like ? '点赞失败' : '取消点赞失败')
}

export async function likeForumComment(
  commentId: number,
  like: boolean,
  isDemo: boolean,
): Promise<void> {
  if (isDemo) return
  const resp = await postApiForumLikeComment({ comment: commentId, like })
  unwrapOk(resp, like ? '点赞失败' : '取消点赞失败')
}
