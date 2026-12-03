import {
  EventDataTypes,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  PointFrom,
  PointOrderStatus,
  QueueFrom,
  QueueStatus,
  RewardGrantSource,
  RewardGrantStatus,
  ServiceFieldType,
  ServiceTimelineActor,
  ServiceTimelineType,
  SongRequestFrom,
  SongRequestStatus,
  VideoFrom,
  VideoStatus,
  VirtualKeySelectionMode,
  type ResponseAllPointsModel,
  type ResponseMyQueueModel,
  type ResponseMySongRequestModel,
  type ResponseMyVideoSubmissionModel,
  type ResponsePointHistoryModel,
  type ResponsePointOrder2UserModel,
  type ResponseQAInfo,
  type ShippingAddressInfo,
  type UserGrantRecordModel,
  type ViewerFanCardOverviewResponse,
  type ViewerStreamerSubmissionDto,
} from '@vtsuru/api/generated'
import type { ResponseMyForumActivityItem } from '@vtsuru/api/generated'

const NOW = Date.now()
const DAY_MS = 86_400_000

function demoOwner(id: number, name: string) {
  return { id, name, faceUrl: '', isBiliAuthed: true }
}

export function createDemoAddresses(): ShippingAddressInfo[] {
  return [
    {
      id: 'demo-addr-1',
      province: '上海市',
      city: '上海市',
      district: '徐汇区',
      street: '徐家汇街道',
      address: '漕溪北路 1200 号 1 号楼 802 室',
      phone: 13800138000,
      name: '林小星',
    },
  ]
}

export function createDemoPoints(): ResponseAllPointsModel[] {
  return [
    {
      owner: demoOwner(10001, '星野璃音'),
      points: 1420,
      lastCheckInAt: NOW - 2 * 3600_000,
      consecutiveCheckInDays: 14,
      totalCheckInDays: 42,
      recentCheckInDates: [
        NOW - 2 * 3600_000,
        NOW - DAY_MS,
        NOW - 2 * DAY_MS,
        NOW - 3 * DAY_MS,
        NOW - 4 * DAY_MS,
        NOW - 5 * DAY_MS,
      ],
    },
    {
      owner: demoOwner(10002, '白雾 Kirika'),
      points: 680,
      lastCheckInAt: NOW - DAY_MS,
      consecutiveCheckInDays: 5,
      totalCheckInDays: 18,
      recentCheckInDates: [NOW - DAY_MS, NOW - 2 * DAY_MS, NOW - 3 * DAY_MS],
    },
    {
      owner: demoOwner(10003, '苍空 Sora'),
      points: 350,
      lastCheckInAt: NOW - 3 * DAY_MS,
      consecutiveCheckInDays: 2,
      totalCheckInDays: 9,
      recentCheckInDates: [NOW - 3 * DAY_MS, NOW - 4 * DAY_MS],
    },
  ]
}

export function createDemoGrants(): UserGrantRecordModel[] {
  return [
    {
      id: 901,
      owner: demoOwner(10001, '星野璃音'),
      source: RewardGrantSource.GuardAuto,
      goodsId: 201,
      subItemId: 1,
      goodsName: '月度舰长实体纪念礼盒',
      subItemName: '冬季限定款',
      goodsDescription: '包含限定亚克力立牌与感谢手写卡。',
      goodsType: GoodsTypes.Physical,
      quantity: 1,
      needAddress: true,
      embedCollectUrl: false,
      hasPrivateAttachments: false,
      status: RewardGrantStatus.Unclaimed,
      remark: '感谢本月开通舰长支持',
      createAt: NOW - 2 * DAY_MS,
      expireAt: NOW + 18 * DAY_MS,
    },
    {
      id: 902,
      owner: demoOwner(10002, '白雾 Kirika'),
      source: RewardGrantSource.Manual,
      goodsId: 202,
      goodsName: '专属起床语音包',
      goodsDescription: '包含 3 条未压缩 WAV 语音文件与感谢壁纸。',
      goodsType: GoodsTypes.Virtual,
      quantity: 1,
      needAddress: false,
      embedCollectUrl: false,
      hasPrivateAttachments: true,
      status: RewardGrantStatus.Claimed,
      remark: '周年抽奖中奖发放',
      createAt: NOW - 10 * DAY_MS,
      expireAt: NOW + 20 * DAY_MS,
      claimedAt: NOW - 8 * DAY_MS,
      orderId: 5002,
    },
    {
      id: 903,
      owner: demoOwner(10003, '苍空 Sora'),
      source: RewardGrantSource.Manual,
      goodsId: 203,
      goodsName: '定制语音点歌祝福',
      goodsType: GoodsTypes.Service,
      quantity: 1,
      needAddress: false,
      embedCollectUrl: false,
      serviceConfig: {
        rules: '请填写希望在语音中提到的昵称和祝福内容，预计 5 个工作日内交付。',
        estimatedDays: 5,
        paused: false,
        fields: [
          {
            id: 'nickname',
            label: '希望称呼',
            type: ServiceFieldType.Text,
            required: true,
            options: [],
          },
          {
            id: 'style',
            label: '语音风格',
            type: ServiceFieldType.Select,
            required: true,
            options: ['元气早安', '温柔晚安', '节日祝福'],
          },
          {
            id: 'note',
            label: '台词需求',
            type: ServiceFieldType.Textarea,
            required: false,
            options: [],
          },
        ],
      },
      hasPrivateAttachments: false,
      status: RewardGrantStatus.Unclaimed,
      createAt: NOW - DAY_MS,
      expireAt: NOW + 12 * DAY_MS,
    },
  ]
}

function makeDemoGoods(
  overrides: Partial<ResponsePointOrder2UserModel['goods']>,
): ResponsePointOrder2UserModel['goods'] {
  return {
    id: 1,
    name: '示例商品',
    price: 300,
    originalPrice: 300,
    isOnDiscount: false,
    salePhase: 0,
    tags: [],
    images: [],
    status: GoodsStatus.Normal,
    type: GoodsTypes.Virtual,
    isPinned: false,
    isAllowRebuy: true,
    maxBuyCount: 5,
    createAt: NOW - 30 * DAY_MS,
    canFreeBuy: false,
    hasGuardFreePrivilege: false,
    allowGuardLevel: GuardLevel.None,
    grantOnly: false,
    purchasedCount: 1,
    soldCount: 12,
    hasPurchased: true,
    canPurchase: true,
    embedCollectUrl: false,
    keySelectionMode: VirtualKeySelectionMode.Random,
    setting: { grantOnly: false },
    ...overrides,
  }
}

export function createDemoOrders(): ResponsePointOrder2UserModel[] {
  return [
    {
      id: 5001,
      point: 500,
      type: GoodsTypes.Service,
      goods: makeDemoGoods({
        id: 301,
        name: '专属语音晚安祝福（星野璃音）',
        price: 500,
        originalPrice: 500,
        type: GoodsTypes.Service,
        serviceConfig: {
          rules: '支持指定称呼与 30 字以内祝福台词。',
          estimatedDays: 3,
          paused: false,
          fields: [
            { id: 'call', label: '称呼', type: ServiceFieldType.Text, required: true, options: [] },
            {
              id: 'script',
              label: '台词要求',
              type: ServiceFieldType.Textarea,
              required: false,
              options: [],
            },
          ],
        },
      }),
      status: PointOrderStatus.InProgress,
      remark: '希望语气温柔一点',
      createAt: NOW - 6 * 3600_000,
      serviceData: {
        answers: [
          { fieldId: 'call', label: '称呼', type: ServiceFieldType.Text, value: ['小星'] },
          {
            fieldId: 'script',
            label: '台词要求',
            type: ServiceFieldType.Textarea,
            value: ['祝考前顺利上岸'],
          },
        ],
        appointmentAt: new Date(NOW + 2 * DAY_MS).toISOString(),
        deliveryUrl: null,
        timeline: [
          {
            id: 't1',
            actor: ServiceTimelineActor.Buyer,
            type: ServiceTimelineType.Message,
            message: '已提交需求，辛苦老师！',
            createdAt: new Date(NOW - 5 * 3600_000).toISOString(),
          },
          {
            id: 't2',
            actor: ServiceTimelineActor.Owner,
            type: ServiceTimelineType.Status,
            message: '已接单，预计明晚直播后录制。',
            createdAt: new Date(NOW - 3 * 3600_000).toISOString(),
          },
        ],
      },
    },
    {
      id: 5002,
      point: 0,
      type: GoodsTypes.Virtual,
      goods: makeDemoGoods({
        id: 202,
        name: '专属起床语音包（白雾 Kirika）',
        price: 0,
        originalPrice: 300,
        type: GoodsTypes.Virtual,
        content: '兑换码：VTSURU-DEMO-2026-KIRI\n提取密码：kiri',
      }),
      status: PointOrderStatus.Completed,
      createAt: NOW - 8 * DAY_MS,
      selectedSubItems: [
        {
          subItemId: 11,
          nameSnapshot: '高清无损合集',
          priceSnapshot: 300,
          quantity: 1,
          typeSnapshot: GoodsTypes.Virtual,
          assignedVirtualKeys: ['KEY-KIRI-9910-ABCD'],
        },
      ],
      privateAttachments: [{ id: 88, name: 'Kirika_WakeUp_Pack_2026.zip', size: 15_420_000 }],
    },
    {
      id: 5003,
      point: 1200,
      type: GoodsTypes.Physical,
      address: createDemoAddresses()[0],
      goods: makeDemoGoods({
        id: 204,
        name: '一周年纪念亚克力立牌（星野璃音）',
        price: 1200,
        originalPrice: 1200,
        type: GoodsTypes.Physical,
      }),
      status: PointOrderStatus.Shipped,
      expressCompany: '顺丰速运',
      trackingNumber: 'SF1688990022113',
      createAt: NOW - 4 * DAY_MS,
    },
  ]
}

export function createDemoHistories(): ResponsePointHistoryModel[] {
  return [
    {
      id: 1,
      point: -500,
      from: PointFrom.Use,
      createAt: NOW - 6 * 3600_000,
      extra: {
        user: { id: 10001, name: '星野璃音' },
        goods: makeDemoGoods({
          id: 301,
          name: '专属语音晚安祝福',
          price: 500,
          type: GoodsTypes.Service,
        }),
        remark: '希望语气温柔一点',
        balanceAfter: 1420,
      },
    },
    {
      id: 2,
      point: 16,
      from: PointFrom.CheckIn,
      createAt: NOW - 10 * 3600_000,
      extra: {
        user: { id: 10001, name: '星野璃音' },
        balanceAfter: 1920,
      },
    },
    {
      id: 3,
      point: 1380,
      type: EventDataTypes.Guard,
      from: PointFrom.Danmaku,
      createAt: NOW - DAY_MS,
      extra: {
        user: { id: 10002, name: '白雾 Kirika' },
        danmaku: { msg: '开通了 1 个月舰长' },
        balanceAfter: 680,
      },
    },
    {
      id: 4,
      point: 20,
      from: PointFrom.DailyFirstInteraction,
      createAt: NOW - 2 * DAY_MS,
      extra: {
        user: { id: 10003, name: '苍空 Sora' },
        danmaku: { msg: '晚上好呀！' },
        balanceAfter: 350,
      },
    },
  ]
}

export function createDemoQaList(): ResponseQAInfo[] {
  return [
    {
      id: 7001,
      threadRootId: null,
      canFollowUp: true,
      sender: demoOwner(10001, '演示观众'),
      target: demoOwner(10001, '星野璃音'),
      question: { message: '周末歌回会开放日语动漫曲目点歌吗？', createdAt: NOW - 5 * 3600_000 },
      answer: {
        message: '会的，周末歌回不限制语种，欢迎准时来点歌！',
        createdAt: NOW - 3 * 3600_000,
      },
      isEdited: false,
      sendAt: NOW - 5 * 3600_000,
      isAnonymous: true,
      isSenderBiliAuthed: true,
      tag: '歌回',
      isPinned: false,
      likeCount: 6,
      isLiked: false,
    },
    {
      id: 7002,
      threadRootId: 7001,
      canFollowUp: false,
      sender: demoOwner(10001, '演示观众'),
      target: demoOwner(10001, '星野璃音'),
      question: {
        message: '太好了！想点一首《君の知らない物語》～',
        createdAt: NOW - 2 * 3600_000,
      },
      isEdited: false,
      sendAt: NOW - 2 * 3600_000,
      isAnonymous: true,
      isSenderBiliAuthed: true,
      isPinned: false,
      likeCount: 0,
      isLiked: false,
    },
    {
      id: 7003,
      threadRootId: null,
      canFollowUp: false,
      sender: demoOwner(10001, '演示观众'),
      target: demoOwner(10002, '白雾 Kirika'),
      question: { message: '下周二晚上的杂谈会有新日程图公布吗？', createdAt: NOW - DAY_MS },
      isEdited: false,
      sendAt: NOW - DAY_MS,
      isAnonymous: false,
      isSenderBiliAuthed: true,
      isPinned: false,
      likeCount: 1,
      isLiked: false,
    },
  ]
}

export function createDemoVideoSubmissions(): ResponseMyVideoSubmissionModel[] {
  return [
    {
      tableId: 'demo-vc-1',
      shortId: 'demo1234',
      tableName: '周年庆二创切片征集',
      tableFinished: false,
      tableEndAt: NOW + 15 * DAY_MS,
      owner: demoOwner(10001, '星野璃音'),
      canWithdraw: true,
      video: {
        info: {
          bvid: 'BV1xx411c7mD',
          page: 1,
          status: VideoStatus.Pending,
          watched: false,
          senders: [
            {
              sender: '演示观众',
              senderId: 8899001,
              from: VideoFrom.Collect,
              sendAt: NOW - 4 * 3600_000,
              description: '高燃歌回高音合集切片，欢迎大家来看',
            },
          ],
        },
        video: {
          id: 'BV1xx411c7mD',
          title: '【星野璃音】周年歌回高能瞬间合集 4K60',
          cover: '',
          length: 272,
          ownerName: '星野切片组',
          ownerUId: 8899001,
          description: '',
          publistTime: NOW - 5 * DAY_MS,
          partitionId: 2047,
          partitionName: '虚拟up主',
          createTime: new Date(NOW - 5 * DAY_MS).toISOString(),
          updateTime: new Date(NOW - 5 * DAY_MS).toISOString(),
          isDeleted: false,
          sort: 0,
        },
      },
    },
    {
      tableId: 'demo-vc-2',
      shortId: 'demo5678',
      tableName: '日常沙雕杂谈回投稿',
      tableFinished: true,
      tableEndAt: NOW - 3 * DAY_MS,
      owner: demoOwner(10002, '白雾 Kirika'),
      canWithdraw: false,
      video: {
        info: {
          bvid: 'BV1yy411c7mE',
          page: 1,
          status: VideoStatus.Accepted,
          watched: true,
          senders: [
            {
              sender: '演示观众',
              senderId: 8899001,
              from: VideoFrom.Collect,
              sendAt: NOW - 7 * DAY_MS,
            },
          ],
        },
        video: {
          id: 'BV1yy411c7mE',
          title: '【白雾 Kirika】恐怖游戏尖叫名场面 Top5',
          cover: '',
          length: 375,
          ownerName: '雾里看花',
          ownerUId: 8899001,
          description: '',
          publistTime: NOW - 10 * DAY_MS,
          partitionId: 2077,
          partitionName: '休闲/小游戏',
          createTime: new Date(NOW - 10 * DAY_MS).toISOString(),
          updateTime: new Date(NOW - 10 * DAY_MS).toISOString(),
          isDeleted: false,
          sort: 0,
        },
      },
    },
  ]
}

export function createDemoSongRequests(): ResponseMySongRequestModel[] {
  return [
    {
      id: 3001,
      target: 10001,
      owner: demoOwner(10001, '星野璃音'),
      songName: '群青',
      status: SongRequestStatus.Waiting,
      from: SongRequestFrom.Web,
      pointCost: 100,
      pointRefunded: false,
      priorityLevel: 1,
      createAt: NOW - 25 * 60_000,
      canCancel: true,
    },
    {
      id: 3002,
      target: 10002,
      owner: demoOwner(10002, '白雾 Kirika'),
      songName: 'Lemon',
      status: SongRequestStatus.Finish,
      from: SongRequestFrom.Danmaku,
      pointRefunded: false,
      priorityLevel: 0,
      createAt: NOW - 2 * DAY_MS,
      canCancel: false,
    },
  ]
}

export function createDemoQueueRecords(): ResponseMyQueueModel[] {
  return [
    {
      id: 4001,
      target: 10003,
      owner: demoOwner(10003, '苍空 Sora'),
      status: QueueStatus.Waiting,
      from: QueueFrom.Web,
      content: '水友赛上单位置，ID：SoraFan',
      pointCost: 50,
      pointRefunded: false,
      priorityLevel: 0,
      batchNo: 2,
      createAt: NOW - 15 * 60_000,
      canCancel: true,
    },
    {
      id: 4002,
      target: 10001,
      owner: demoOwner(10001, '星野璃音'),
      status: QueueStatus.Finish,
      from: QueueFrom.Danmaku,
      content: '联动匹配车队',
      pointRefunded: false,
      priorityLevel: 1,
      batchNo: 1,
      createAt: NOW - 3 * DAY_MS,
      canCancel: false,
    },
  ]
}

export function createDemoForumActivities(): Record<
  'topics' | 'comments',
  ResponseMyForumActivityItem[]
> {
  return {
    topics: [
      {
        kind: 'topic',
        id: 801,
        forumId: 101,
        forumName: '星野璃音粉丝讨论区',
        forumOwner: { id: 10001, name: '星野璃音', faceUrl: '', isBiliAuthed: true },
        topicId: 801,
        topicTitle: '整理了最近一个月歌回的曲目时间戳目录',
        contentPreview: '按日期和语种整理了最近十场歌回的完整歌曲列表，方便大家回放跳转。',
        createAt: NOW - 2 * DAY_MS,
        likeCount: 28,
        commentCount: 9,
        isPinned: true,
        isLocked: false,
      },
    ],
    comments: [
      {
        kind: 'comment',
        id: 8201,
        forumId: 102,
        forumName: '白雾 Kirika 粉丝讨论区',
        forumOwner: { id: 10002, name: '白雾 Kirika', faceUrl: '', isBiliAuthed: true },
        topicId: 512,
        topicTitle: '周末恐怖游戏联机路线讨论',
        contentPreview: '第二章地下室钥匙在配电箱后面的抽屉里，记得先开手电筒。',
        createAt: NOW - 12 * 3600_000,
        likeCount: 5,
        commentCount: 0,
        isPinned: false,
        isLocked: false,
      },
    ],
  }
}

export function createDemoFanCardOverview(): ViewerFanCardOverviewResponse {
  return {
    biliUserId: 8899001,
    biliName: '演示观众',
    biliAvatar: '',
    template: {
      preferredNickname: '小星',
      pronunciation: 'Xiǎo Xīng',
      birthdayMonth: 8,
      birthdayDay: 15,
      likes: '日语歌回、像素独立游戏',
      interactionPreference: '欢迎点名聊歌回选曲',
      bio: '从去年夏季歌回开始常驻直播间。',
      defaultShowBirthdayPublicly: false,
      defaultShowCardPublicly: true,
      updatedAt: new Date(NOW - 3 * DAY_MS).toISOString(),
    },
    submissions: [
      {
        streamerId: 10001,
        streamerName: '星野璃音',
        streamerAvatar: '',
        enableSelfCard: true,
        selfCardPrompt: '欢迎写下希望我如何称呼你，以及喜欢的直播内容。',
        submitted: true,
        preferredNickname: '小星',
        pronunciation: 'Xiǎo Xīng',
        birthdayMonth: 8,
        birthdayDay: 15,
        showBirthdayPublicly: false,
        showCardPublicly: true,
        likes: '日语歌回、像素独立游戏',
        interactionPreference: '欢迎点名聊歌回选曲',
        bio: '从去年夏季歌回开始常驻直播间。',
        updatedAt: new Date(NOW - 2 * DAY_MS).toISOString(),
      },
    ],
    suggestedStreamers: [
      {
        streamerId: 10002,
        streamerName: '白雾 Kirika',
        streamerAvatar: '',
        enableSelfCard: true,
        hasSubmitted: false,
        isActiveGuard: true,
        point: 680,
      },
      {
        streamerId: 10003,
        streamerName: '苍空 Sora',
        streamerAvatar: '',
        enableSelfCard: false,
        hasSubmitted: false,
        isActiveGuard: false,
        point: 350,
      },
    ],
  }
}

export function createDemoStreamerFanCard(
  targetId: number,
  name: string,
  template: ViewerFanCardOverviewResponse['template'],
  existing?: ViewerStreamerSubmissionDto,
): ViewerStreamerSubmissionDto {
  if (existing) return existing
  return {
    streamerId: targetId,
    streamerName: name,
    streamerAvatar: '',
    enableSelfCard: true,
    selfCardPrompt: '欢迎填写自我介绍，方便主播在直播间认识你。',
    submitted: false,
    preferredNickname: template.preferredNickname,
    pronunciation: template.pronunciation,
    birthdayMonth: template.birthdayMonth,
    birthdayDay: template.birthdayDay,
    showBirthdayPublicly: template.defaultShowBirthdayPublicly,
    showCardPublicly: template.defaultShowCardPublicly,
    likes: template.likes,
    interactionPreference: template.interactionPreference,
    bio: template.bio,
  }
}
