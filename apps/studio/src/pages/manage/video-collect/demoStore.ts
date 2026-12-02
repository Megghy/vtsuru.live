import {
  DuplicateVideoPolicy,
  VideoFrom,
  VideoStatus,
  type ReponseVideoCollectVideo,
  type RequestAddVideo,
  type RequestVideoTable,
  type ResponseResolveVideo,
  type ResponseVideoCollectDetail,
  type ResponseVideoCollectModel,
} from '@vtsuru/api/generated'

import { extractBvidFromInput, extractPageFromInput, formatDurationLimitText } from './utils'

const DEMO_OWNER = {
  id: 10001,
  name: 'demo',
  isBiliAuthed: true,
  faceUrl: '',
}

function buildInitialDemoDetails(): Record<string, ResponseVideoCollectDetail> {
  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  const hour = 60 * 60 * 1000

  const detail1: ResponseVideoCollectDetail = {
    table: {
      id: 'demo-vc-1',
      shortId: 'demo-vc-1',
      owner: DEMO_OWNER,
      name: '周年庆二创与名场面切片征集',
      description: '欢迎投稿近半年直播高光切片、手书或翻唱混剪，审核通过后将在直播间鉴赏。',
      createAt: now - 5 * day,
      startAt: now - 3 * day,
      endAt: now + 10 * day,
      videoCount: 5,
      maxVideoCount: 50,
      minVideoDuration: 15,
      maxVideoDuration: 900,
      allowedPartitions: ['虚拟up主', '翻唱', '鬼畜调教', '动漫剪辑'],
      allowUnregisteredUser: true,
      maxVideoPerUser: 3,
      requireDescription: false,
      duplicatePolicy: DuplicateVideoPolicy.MergeRecommendations,
      isFinish: false,
    },
    videos: [
      {
        info: {
          bvid: 'BV1xx411c7mD',
          status: VideoStatus.Accepted,
          rejectReason: null,
          watched: true,
          page: 1,
          senders: [
            {
              sendAt: now - 14 * hour,
              from: VideoFrom.Collect,
              sender: '星尘剪辑组',
              senderId: 8899001,
              description: '已做好时间轴与双语字幕，重点看 02:15 高音名场面。',
            },
            {
              sendAt: now - 8 * hour,
              from: VideoFrom.Collect,
              sender: '青柠汽水',
              senderId: 4455661,
              description: '这段确实百看不厌！',
            },
          ],
        },
        video: {
          id: 'BV1xx411c7mD',
          title: '【高光切片】五分钟合集：高音挑战与突然破音名场面',
          description: '整理了最近三次歌回的高光片段，欢迎直播间一起回顾。',
          publistTime: now - 4 * day,
          ownerName: '星尘剪辑组',
          ownerUId: 8899001,
          cover: '',
          length: 312,
          partitionId: 2047,
          partitionName: '虚拟up主',
          createTime: new Date(now - 14 * hour).toISOString(),
          updateTime: new Date(now - 8 * hour).toISOString(),
          isDeleted: false,
          sort: 1,
        },
      },
      {
        info: {
          bvid: 'BV1yy411c9kA',
          status: VideoStatus.Pending,
          rejectReason: null,
          watched: false,
          page: 1,
          senders: [
            {
              sendAt: now - 2 * hour,
              from: VideoFrom.Collect,
              sender: '画画的白雾',
              senderId: 8899001,
              description: '画了两周的手书短片，请主播查收！',
            },
          ],
        },
        video: {
          id: 'BV1yy411c9kA',
          title: '【手书】周年纪念群像短片：星夜与约定',
          description: '一帧帧手绘的周年礼物。',
          publistTime: now - 1 * day,
          ownerName: '画画的白雾',
          ownerUId: 8899001,
          cover: '',
          length: 198,
          partitionId: 2037,
          partitionName: '同人动画',
          createTime: new Date(now - 2 * hour).toISOString(),
          updateTime: new Date(now - 2 * hour).toISOString(),
          isDeleted: false,
          sort: 2,
        },
      },
      {
        info: {
          bvid: 'BV1zz411c2pQ',
          status: VideoStatus.Accepted,
          rejectReason: null,
          watched: false,
          page: 2,
          senders: [
            {
              sendAt: now - 18 * hour,
              from: VideoFrom.Collect,
              sender: '晚风',
              senderId: 7788992,
              description: '从 P2 空降开始看，笑果极佳',
            },
          ],
        },
        video: {
          id: 'BV1zz411c2pQ',
          title: '【鬼畜调教】开播迟到五秒钟之歌',
          description: '纯属整活，无恶意。',
          publistTime: now - 6 * day,
          ownerName: '晚风',
          ownerUId: 7788992,
          cover: '',
          length: 145,
          partitionId: 2059,
          partitionName: '鬼畜调教',
          createTime: new Date(now - 18 * hour).toISOString(),
          updateTime: new Date(now - 18 * hour).toISOString(),
          isDeleted: false,
          sort: 3,
        },
      },
      {
        info: {
          bvid: 'BV1aa411c4rT',
          status: VideoStatus.Accepted,
          rejectReason: null,
          watched: false,
          page: 1,
          senders: [
            {
              sendAt: now - 26 * hour,
              from: VideoFrom.Collect,
              sender: '弦音',
              senderId: 3322114,
              description: '粉丝合唱企划成片，希望能上播鉴赏',
            },
          ],
        },
        video: {
          id: 'BV1aa411c4rT',
          title: '【粉丝大合唱】《群青》十人接力翻唱企划',
          description: '十位小伙伴历时一个月完成的合唱礼物。',
          publistTime: now - 3 * day,
          ownerName: '弦音',
          ownerUId: 3322114,
          cover: '',
          length: 264,
          partitionId: 2020,
          partitionName: '翻唱',
          createTime: new Date(now - 26 * hour).toISOString(),
          updateTime: new Date(now - 26 * hour).toISOString(),
          isDeleted: false,
          sort: 4,
        },
      },
      {
        info: {
          bvid: 'BV1bb411c8vW',
          status: VideoStatus.Pending,
          rejectReason: null,
          watched: false,
          page: 1,
          senders: [
            {
              sendAt: now - 35 * 60 * 1000,
              from: VideoFrom.Collect,
              sender: '夜航船',
              senderId: 6655443,
              description: '混剪卡点很带感',
            },
          ],
        },
        video: {
          id: 'BV1bb411c8vW',
          title: '【MAD/高燃】年度杂谈名场面节奏混剪',
          description: '踩点混剪测试稿。',
          publistTime: now - 2 * day,
          ownerName: '夜航船',
          ownerUId: 6655443,
          cover: '',
          length: 118,
          partitionId: 2041,
          partitionName: '动漫剪辑',
          createTime: new Date(now - 35 * 60 * 1000).toISOString(),
          updateTime: new Date(now - 35 * 60 * 1000).toISOString(),
          isDeleted: false,
          sort: 5,
        },
      },
      {
        info: {
          bvid: 'BV1cc411c3kN',
          status: VideoStatus.Rejected,
          rejectReason: '与本期主题不符',
          watched: false,
          page: 1,
          senders: [
            {
              sendAt: now - 2 * day,
              from: VideoFrom.Collect,
              sender: '路人甲',
              senderId: 8899001,
              description: '顺便推一个日常风景',
            },
          ],
        },
        video: {
          id: 'BV1cc411c3kN',
          title: '雨天城市随拍延时摄影',
          description: '普通日常记录。',
          publistTime: now - 10 * day,
          ownerName: '城市微光',
          ownerUId: 1122334,
          cover: '',
          length: 92,
          partitionId: 2194,
          partitionName: '中外生活vlog',
          createTime: new Date(now - 2 * day).toISOString(),
          updateTime: new Date(now - 2 * day).toISOString(),
          isDeleted: false,
          sort: 6,
        },
      },
    ],
  }

  const detail2: ResponseVideoCollectDetail = {
    table: {
      id: 'demo-vc-2',
      shortId: 'demo-vc-2',
      owner: DEMO_OWNER,
      name: '冬季歌回伴奏与翻唱推荐',
      description: '推荐适合冬季歌回演唱的歌曲视频或翻唱参考。',
      createAt: now - 30 * day,
      startAt: now - 28 * day,
      endAt: now - 12 * day,
      videoCount: 2,
      maxVideoCount: 30,
      minVideoDuration: 60,
      maxVideoDuration: 420,
      allowedPartitions: ['翻唱', '原创音乐'],
      allowUnregisteredUser: false,
      maxVideoPerUser: 2,
      requireDescription: true,
      duplicatePolicy: DuplicateVideoPolicy.Reject,
      isFinish: true,
    },
    videos: [
      {
        info: {
          bvid: 'BV1dd411c5mZ',
          status: VideoStatus.Accepted,
          rejectReason: null,
          watched: true,
          page: 1,
          senders: [
            {
              sendAt: now - 20 * day,
              from: VideoFrom.Collect,
              sender: '雪落',
              senderId: 9988771,
              description: '很适合冬夜安静唱的一首歌',
            },
          ],
        },
        video: {
          id: 'BV1dd411c5mZ',
          title: '【翻唱】冬日暖灯（伴奏版参考）',
          description: '伴奏参考视频',
          publistTime: now - 40 * day,
          ownerName: '冬青音乐',
          ownerUId: 5566778,
          cover: '',
          length: 238,
          partitionId: 2020,
          partitionName: '翻唱',
          createTime: new Date(now - 20 * day).toISOString(),
          updateTime: new Date(now - 20 * day).toISOString(),
          isDeleted: false,
          sort: 1,
        },
      },
      {
        info: {
          bvid: 'BV1ee411c6nX',
          status: VideoStatus.Accepted,
          rejectReason: null,
          watched: false,
          page: 1,
          senders: [
            {
              sendAt: now - 18 * day,
              from: VideoFrom.Collect,
              sender: '半夏',
              senderId: 9988772,
              description: '高潮部分情绪很饱满',
            },
          ],
        },
        video: {
          id: 'BV1ee411c6nX',
          title: '【原创音乐】初雪来信 Demo',
          description: '原创抒情曲',
          publistTime: now - 25 * day,
          ownerName: '半夏',
          ownerUId: 9988772,
          cover: '',
          length: 215,
          partitionId: 2016,
          partitionName: '原创音乐',
          createTime: new Date(now - 18 * day).toISOString(),
          updateTime: new Date(now - 18 * day).toISOString(),
          isDeleted: false,
          sort: 2,
        },
      },
    ],
  }

  return {
    'demo-vc-1': detail1,
    'demo-vc-2': detail2,
  }
}

let demoStore: Record<string, ResponseVideoCollectDetail> | null = null

function ensureDemoStore(): Record<string, ResponseVideoCollectDetail> {
  if (!demoStore) {
    demoStore = buildInitialDemoDetails()
  }
  return demoStore
}

export function isDemoTableId(id?: string | null): boolean {
  if (!id) return false
  const store = ensureDemoStore()
  return Boolean(store[id]) || Object.values(store).some((d) => d.table.shortId === id)
}

export function getDemoTables(): ResponseVideoCollectModel[] {
  const store = ensureDemoStore()
  return Object.values(store).map((d) => ({
    ...d.table,
    allowedPartitions: [...(d.table.allowedPartitions ?? [])],
  }))
}

export function getDemoDetail(idOrShortId: string): ResponseVideoCollectDetail | null {
  const store = ensureDemoStore()
  const found =
    store[idOrShortId] ?? Object.values(store).find((d) => d.table.shortId === idOrShortId) ?? null
  if (!found) return null
  return {
    table: {
      ...found.table,
      allowedPartitions: [...(found.table.allowedPartitions ?? [])],
    },
    videos: found.videos.map((v) => ({
      info: {
        ...v.info,
        senders: v.info.senders.map((s) => ({ ...s })),
      },
      video: { ...v.video },
    })),
  }
}

function recalcDemoVideoCount(detail: ResponseVideoCollectDetail) {
  detail.table.videoCount = detail.videos.filter(
    (v) => v.info.status !== VideoStatus.Rejected,
  ).length
}

export function demoCreateTable(req: RequestVideoTable): ResponseVideoCollectModel {
  const store = ensureDemoStore()
  const id = `demo-vc-${Date.now()}`
  const table: ResponseVideoCollectModel = {
    id,
    shortId: id,
    owner: DEMO_OWNER,
    name: req.name,
    description: req.description ?? '',
    createAt: Date.now(),
    startAt: req.startAt,
    endAt: req.endAt,
    videoCount: 0,
    maxVideoCount: req.maxVideoCount,
    minVideoDuration: req.minVideoDuration,
    maxVideoDuration: req.maxVideoDuration,
    allowedPartitions: [...(req.allowedPartitions ?? [])],
    allowUnregisteredUser: req.allowUnregisteredUser,
    maxVideoPerUser: req.maxVideoPerUser,
    requireDescription: req.requireDescription,
    duplicatePolicy: req.duplicatePolicy,
    isFinish: false,
  }
  store[id] = { table, videos: [] }
  return { ...table }
}

export function demoUpdateTable(req: RequestVideoTable): ResponseVideoCollectModel | null {
  const store = ensureDemoStore()
  const key = req.id ?? ''
  const target = store[key]
  if (!target) return null
  target.table = {
    ...target.table,
    name: req.name,
    description: req.description ?? '',
    startAt: req.startAt,
    endAt: req.endAt,
    maxVideoCount: req.maxVideoCount,
    minVideoDuration: req.minVideoDuration,
    maxVideoDuration: req.maxVideoDuration,
    allowedPartitions: [...(req.allowedPartitions ?? [])],
    allowUnregisteredUser: req.allowUnregisteredUser,
    maxVideoPerUser: req.maxVideoPerUser,
    requireDescription: req.requireDescription,
    duplicatePolicy: req.duplicatePolicy,
  }
  return { ...target.table }
}

export function demoFinishTable(id: string, finish: boolean): void {
  const target = ensureDemoStore()[id]
  if (target) {
    target.table.isFinish = finish
  }
}

export function demoDeleteTable(id: string): void {
  const store = ensureDemoStore()
  delete store[id]
}

export function demoSetVideoStatus(
  id: string,
  bvids: string[],
  status: VideoStatus,
  rejectReason?: string,
): { updated: number; skipped: number; failed: string[] } {
  const detail = ensureDemoStore()[id]
  if (!detail) return { updated: 0, skipped: 0, failed: bvids }
  let updated = 0
  for (const v of detail.videos) {
    if (v.info.bvid && bvids.includes(v.info.bvid)) {
      v.info.status = status
      v.info.rejectReason = status === VideoStatus.Rejected ? rejectReason || null : null
      updated++
    }
  }
  recalcDemoVideoCount(detail)
  return { updated, skipped: 0, failed: [] }
}

export function demoRemoveVideo(id: string, bvid: string): void {
  const detail = ensureDemoStore()[id]
  if (!detail) return
  detail.videos = detail.videos.filter((v) => v.info.bvid !== bvid)
  recalcDemoVideoCount(detail)
}

export function demoRemoveSender(id: string, bvid: string, senderIndex: number): void {
  const detail = ensureDemoStore()[id]
  if (!detail) return
  const target = detail.videos.find((v) => v.info.bvid === bvid)
  if (!target) return
  target.info.senders.splice(senderIndex, 1)
  if (target.info.senders.length === 0) {
    detail.videos = detail.videos.filter((v) => v.info.bvid !== bvid)
  }
  recalcDemoVideoCount(detail)
}

export function demoSetWatched(id: string, bvids: string[], watched: boolean): void {
  const detail = ensureDemoStore()[id]
  if (!detail) return
  for (const v of detail.videos) {
    if (v.info.bvid && bvids.includes(v.info.bvid)) {
      v.info.watched = watched
    }
  }
}

export function demoBatchImport(
  id: string,
  bvids: string[],
): { imported: number; skipped: number; failed: string[] } {
  const detail = ensureDemoStore()[id]
  if (!detail) return { imported: 0, skipped: 0, failed: bvids }
  let imported = 0
  let skipped = 0
  const now = Date.now()
  for (const bvid of bvids) {
    if (detail.videos.some((v) => v.info.bvid === bvid)) {
      skipped++
      continue
    }
    const item: ReponseVideoCollectVideo = {
      info: {
        bvid,
        status: VideoStatus.Pending,
        rejectReason: null,
        watched: false,
        page: 1,
        senders: [
          {
            sendAt: now,
            from: VideoFrom.Collect,
            sender: '收藏夹导入',
            senderId: 2233001,
            description: '从 B 站收藏夹/合集批量导入',
          },
        ],
      },
      video: {
        id: bvid,
        title: `演示导入视频（${bvid}）`,
        description: '批量导入演示视频数据',
        publistTime: now - 86400_000,
        ownerName: '演示 UP 主',
        ownerUId: 10086,
        cover: '',
        length: 185,
        partitionId: 2047,
        partitionName: '虚拟up主',
        createTime: new Date(now).toISOString(),
        updateTime: new Date(now).toISOString(),
        isDeleted: false,
        sort: detail.videos.length + 1,
      },
    }
    detail.videos.unshift(item)
    imported++
  }
  recalcDemoVideoCount(detail)
  return { imported, skipped, failed: [] }
}

export function demoResolveVideo(
  videoInput: string,
  tableId?: string | null,
): ResponseResolveVideo {
  const detail = tableId ? getDemoDetail(tableId) : null
  const bvid = extractBvidFromInput(videoInput) || 'BV1demo99999'
  const page = extractPageFromInput(videoInput)
  const existing = detail?.videos.find((v) => v.info.bvid?.toLowerCase() === bvid.toLowerCase())
  const duration = 210
  let ruleError: string | null = null
  if (detail) {
    if (detail.table.minVideoDuration > 0 && duration < detail.table.minVideoDuration) {
      ruleError = `视频时长需不少于 ${formatDurationLimitText(detail.table.minVideoDuration)}`
    } else if (detail.table.maxVideoDuration > 0 && duration > detail.table.maxVideoDuration) {
      ruleError = `视频时长不能超过 ${formatDurationLimitText(detail.table.maxVideoDuration)}`
    } else if (existing && detail.table.duplicatePolicy === DuplicateVideoPolicy.Reject) {
      ruleError = '该视频已被推荐，当前征集不允许重复投稿'
    }
  }
  return {
    video: existing?.video ?? {
      id: bvid,
      title: `演示解析视频 · ${bvid}`,
      description: '用于演示站内解析与多 P 选择的示例视频。',
      publistTime: Date.now() - 2 * 86400_000,
      ownerName: '示例创作者',
      ownerUId: 2233445,
      cover: '',
      length: duration,
      partitionId: 2047,
      partitionName: detail?.table.allowedPartitions[0] || '虚拟up主',
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString(),
      isDeleted: false,
      sort: 1,
    },
    page,
    pageCount: 3,
    eligible: !ruleError,
    ruleError,
    alreadyExists: Boolean(existing),
  }
}

export function demoAddVideo(payload: RequestAddVideo): void {
  const store = ensureDemoStore()
  const detail =
    store[payload.id] ?? Object.values(store).find((d) => d.table.shortId === payload.id)
  if (!detail) return
  const bvid = extractBvidFromInput(payload.video) || `BV1demo${String(Date.now()).slice(-5)}`
  const page = extractPageFromInput(payload.video)
  const existing = detail.videos.find((v) => v.info.bvid?.toLowerCase() === bvid.toLowerCase())
  const senderEntry = {
    sendAt: Date.now(),
    from: VideoFrom.Collect,
    sender: payload.name || '演示观众',
    senderId: payload.uId ?? 8899001,
    description: payload.description || null,
  }
  if (existing) {
    if (detail.table.duplicatePolicy === DuplicateVideoPolicy.Reject) {
      throw new Error('该视频已被推荐，当前征集不允许重复投稿')
    }
    existing.info.senders.push(senderEntry)
    return
  }
  detail.videos.unshift({
    info: {
      bvid,
      status: VideoStatus.Pending,
      rejectReason: null,
      watched: false,
      page,
      senders: [senderEntry],
    },
    video: {
      id: bvid,
      title: `演示投稿视频 · ${bvid}`,
      description: payload.description || '观众推荐投稿示例',
      publistTime: Date.now() - 86400_000,
      ownerName: payload.name || '示例创作者',
      ownerUId: payload.uId ?? 2233445,
      cover: '',
      length: 210,
      partitionId: 2047,
      partitionName: detail.table.allowedPartitions[0] || '虚拟up主',
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString(),
      isDeleted: false,
      sort: detail.videos.length + 1,
    },
  })
  recalcDemoVideoCount(detail)
}

export function demoGetMySubmissions(id: string, uid?: number | null): ReponseVideoCollectVideo[] {
  const detail = getDemoDetail(id)
  if (!detail) return []
  const targetUid = uid ?? 8899001
  return detail.videos.filter((v) => v.info.senders.some((s) => s.senderId === targetUid))
}

export function demoWithdrawSubmission(id: string, bvid: string, uid?: number | null): void {
  const detail = ensureDemoStore()[id]
  if (!detail) return
  const targetUid = uid ?? 8899001
  const item = detail.videos.find((v) => v.info.bvid === bvid)
  if (!item) return
  item.info.senders = item.info.senders.filter((s) => s.senderId !== targetUid)
  if (item.info.senders.length === 0) {
    detail.videos = detail.videos.filter((v) => v.info.bvid !== bvid)
  }
  recalcDemoVideoCount(detail)
}
