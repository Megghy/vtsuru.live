import { type APIRoot, getDefaultApiClient, unwrapOk } from '@vtsuru/api'

import { getViewerAuthHeaders } from './public-queries'
import type { PublicPointOrderResult, PublicVideoPreview, ViewerShippingAddress } from './types'

export async function toggleFollowStreamer(params: {
  targetId: number
  follow: boolean
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(
    `/api/following/${params.targetId}`,
    {
      method: 'POST',
      body: { isFollowing: params.follow },
    },
  )
  unwrapOk(resp, params.follow ? '关注失败' : '取消关注失败')
}

export async function addSongRequestFromWeb(params: {
  targetId: number
  songKey: string
  usePriority: boolean
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(
    '/api/live-request/add-from-web',
    {
      method: 'POST',
      params: {
        target: params.targetId,
        song: params.songKey,
        usePriority: params.usePriority,
      },
      headers: getViewerAuthHeaders(),
    },
  )
  unwrapOk(resp, '点歌失败')
}

export async function prioritySongRequestFromWeb(params: {
  targetId: number
  requestId: number
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(
    '/api/live-request/priority-from-web',
    {
      method: 'POST',
      params: {
        target: params.targetId,
        id: params.requestId,
      },
      headers: getViewerAuthHeaders(),
    },
  )
  unwrapOk(resp, '积分插队失败')
}

export async function cancelSongRequestFromWeb(params: {
  targetId: number
  requestId: number
  isDemo: boolean
}): Promise<{ pointRefunded: boolean; refundedAmount: number }> {
  if (params.isDemo) return { pointRefunded: false, refundedAmount: 0 }
  const resp = await getDefaultApiClient().request<
    APIRoot<{ pointRefunded?: boolean; refundedAmount?: number }>
  >('/api/live-request/cancel-from-web', {
    method: 'POST',
    params: {
      target: params.targetId,
      id: params.requestId,
    },
    headers: getViewerAuthHeaders(),
  })
  const data = unwrapOk(resp, '撤回点歌失败')
  return {
    pointRefunded: Boolean(data?.pointRefunded),
    refundedAmount: Number(data?.refundedAmount ?? 0),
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

  const dataStr = JSON.stringify({
    Target: payload.userId,
    IsAnonymous: payload.isAnonymous,
    Message: payload.message,
    Tag: payload.tag || null,
    AnonymousName: payload.anonymousName || undefined,
    AnonymousEmail: payload.anonymousEmail || undefined,
    AllowPublic: payload.allowPublic !== false,
  })
  const formData = new FormData()
  formData.append('data', dataStr)
  for (const file of payload.files ?? []) {
    formData.append('files', file)
  }

  const headers: Record<string, string> = {
    ...getViewerAuthHeaders(),
    ...(payload.captchaToken ? { Turnstile: payload.captchaToken } : {}),
  }

  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/qa/send', {
    method: 'POST',
    body: formData,
    headers,
  })
  unwrapOk(resp, '提交提问失败')
}

export async function likePublicQuestion(questionId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/qa/like', {
    method: 'POST',
    params: { id: questionId },
    headers: getViewerAuthHeaders(),
  })
  unwrapOk(resp, '点赞失败')
}

export async function buyPointGood(params: {
  vId: number
  goodsId: number
  count: number
  addressId?: string | null
  remark?: string
  selectedSubItems?: Array<{ subItemId: number; quantity: number }> | null
  serviceAnswers?: Record<string, string>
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
  const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
    '/api/point/buy',
    {
      method: 'POST',
      headers: getViewerAuthHeaders(),
      body: {
        vId: params.vId,
        goodsId: params.goodsId,
        count: params.count,
        addressId: params.addressId ?? null,
        remark: params.remark || null,
        selectedSubItems: params.selectedSubItems ?? null,
        serviceAnswers: params.serviceAnswers,
      },
    },
  )
  const data = unwrapOk(resp, '兑换失败') ?? {}
  const goods = (data.goods as Record<string, unknown> | undefined) ?? {}
  return {
    id: Number(data.id ?? Date.now()),
    point: Number(data.point ?? params.totalCost ?? 0),
    type: Number(data.type ?? params.goodsType ?? 0),
    status: Number(data.status ?? 0),
    remark: typeof data.remark === 'string' ? data.remark : null,
    createAt: Number(data.createAt ?? Date.now()),
    goodsName: String(goods.name ?? params.goodsName ?? '积分商品'),
    goodsContent: typeof goods.content === 'string' ? goods.content : null,
    virtualKeys: Array.isArray(goods.virtualKeys) ? goods.virtualKeys.map(String) : null,
  }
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
  const resp = await getDefaultApiClient().request<APIRoot<ViewerShippingAddress>>(
    '/api/point/user/update-address',
    {
      method: 'POST',
      headers: getViewerAuthHeaders(),
      body: address,
    },
  )
  return unwrapOk(resp, '保存收货地址失败')
}

export async function performViewerCheckIn(params: { vId: number; isDemo: boolean }): Promise<{
  success: boolean
  message: string
  points: number
  consecutiveDays: number
  todayRank: number
}> {
  if (params.isDemo) {
    return {
      success: true,
      message: '签到成功，连续签到 +1 天，获得 50 积分',
      points: 2900,
      consecutiveDays: 7,
      todayRank: 4,
    }
  }
  const resp = await getDefaultApiClient().request<
    APIRoot<{
      success: boolean
      message: string
      points: number
      consecutiveDays: number
      todayRank: number
    }>
  >('/api/checkin/check-in', {
    method: 'POST',
    params: { vId: params.vId },
    headers: getViewerAuthHeaders(),
  })
  return unwrapOk(resp, '签到失败')
}

export async function joinQueueFromWeb(params: {
  targetId: number
  usePriority: boolean
  content?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/queue/join-from-web', {
    method: 'POST',
    params: {
      target: params.targetId,
      usePriority: params.usePriority,
      content: params.content?.trim() || undefined,
    },
    headers: getViewerAuthHeaders(),
  })
  unwrapOk(resp, '加入排队失败')
}

export async function priorityQueueFromWeb(params: {
  targetId: number
  entryId: number | string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(
    '/api/queue/priority-from-web',
    {
      method: 'POST',
      params: {
        target: params.targetId,
        id: Number(params.entryId),
      },
      headers: getViewerAuthHeaders(),
    },
  )
  unwrapOk(resp, '排队插队失败')
}

export async function cancelQueueFromWeb(params: {
  targetId: number
  entryId: number | string
  isDemo: boolean
}): Promise<{ pointRefunded: boolean; refundedAmount: number }> {
  if (params.isDemo) return { pointRefunded: false, refundedAmount: 0 }
  const resp = await getDefaultApiClient().request<
    APIRoot<{ pointRefunded?: boolean; refundedAmount?: number }>
  >('/api/queue/cancel-from-web', {
    method: 'POST',
    params: {
      target: params.targetId,
      id: Number(params.entryId),
    },
    headers: getViewerAuthHeaders(),
  })
  const data = unwrapOk(resp, '撤回排队失败')
  return {
    pointRefunded: Boolean(data?.pointRefunded),
    refundedAmount: Number(data?.refundedAmount ?? 0),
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
  const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
    '/api/video-collect/resolve-video',
    {
      method: 'POST',
      body: { video: params.video, tableId: params.tableId },
      signal: params.signal,
    },
  )
  const d = unwrapOk(resp, '解析视频信息失败')
  const v = (d.video as Record<string, unknown> | undefined) ?? {}
  return {
    bvid: String(v.bvid ?? ''),
    title: String(v.title ?? ''),
    cover: typeof v.pic === 'string' ? v.pic : typeof v.cover === 'string' ? v.cover : '',
    ownerName: String(v.author ?? v.ownerName ?? ''),
    duration: Number(v.duration ?? 0),
    tname: String(v.tname ?? v.partition ?? ''),
    eligible: d.eligible !== false,
    ruleError: typeof d.ruleError === 'string' ? d.ruleError : null,
    alreadyExists: Boolean(d.alreadyExists),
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
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/video-collect/add', {
    method: 'POST',
    headers: {
      ...getViewerAuthHeaders(),
      ...(params.captchaToken ? { Turnstile: params.captchaToken } : {}),
    },
    body: {
      id: params.tableId,
      video: params.video,
      name: params.name?.trim() || undefined,
      uId: params.uId ?? undefined,
      description: params.description?.trim() || undefined,
    },
  })
  unwrapOk(resp, '视频投稿失败')
}

export async function withdrawVideoSubmission(params: {
  tableId: string
  bvid: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(
    '/api/video-collect/withdraw',
    {
      method: 'POST',
      params: { id: params.tableId, bvid: params.bvid },
      headers: getViewerAuthHeaders(),
    },
  )
  unwrapOk(resp, '撤回投稿失败')
}

export async function applyToForum(ownerId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/forum/apply', {
    method: 'POST',
    params: { id: ownerId },
  })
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
  const resp = await getDefaultApiClient().request<APIRoot<{ id: number }>>(
    '/api/forum/post-topic',
    {
      method: 'POST',
      headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined,
      body: {
        owner: params.ownerId,
        title: params.title,
        content: params.content,
        type: 0,
      },
    },
  )
  const data = unwrapOk(resp, '发布话题失败')
  return { id: Number(data?.id ?? Date.now()) }
}

export async function postForumComment(params: {
  topicId: number
  content: string
  captchaToken?: string
  isDemo: boolean
}): Promise<void> {
  if (params.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/forum/post-comment', {
    method: 'POST',
    headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined,
    body: {
      topic: params.topicId,
      content: params.content,
    },
  })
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
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/forum/post-reply', {
    method: 'POST',
    headers: params.captchaToken ? { Turnstile: params.captchaToken } : undefined,
    body: {
      comment: params.commentId,
      content: params.content,
      replyTo: params.replyTo ?? null,
    },
  })
  unwrapOk(resp, '回复失败')
}

export async function likeForumTopic(topicId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/forum/like-topic', {
    method: 'POST',
    params: { id: topicId },
  })
  unwrapOk(resp, '点赞失败')
}

export async function likeForumComment(commentId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/forum/like-comment', {
    method: 'POST',
    params: { id: commentId },
  })
  unwrapOk(resp, '点赞失败')
}
