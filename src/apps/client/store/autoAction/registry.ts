// Trigger × Action 能力注册表（单一真源，驱动列表、筛选、编辑器、条件构建器、测试与历史）

import type { AutoActionRule, FlowStep } from './types'
import { ActionType, KeywordMatchType, LIFECYCLE_TRIGGER_TYPES, TriggerType } from './types'

export type TriggerGroupId = 'interaction' | 'interactive_tools' | 'schedule_lifecycle' | 'manual'
export type ActionGroupId = 'danmaku' | 'notify' | 'vts' | 'obs' | 'moderation' | 'media'

export interface VariableDefinition {
  /** 变量路径，如 user.name / gift.totalPrice */
  path: string
  /** 占位符文本，如 {{user.name}} */
  placeholder: string
  label: string
  valueType: 'string' | 'number' | 'boolean' | 'any'
}

export interface TriggerMeta {
  type: TriggerType
  label: string
  shortLabel: string
  group: TriggerGroupId
  description: string
  defaultName: string
  defaultActionType: ActionType
  defaultTemplate: string
  hasUser: boolean
  hasEvent: boolean
  supportsBatching: boolean
  defaultOnlyDuringLive: boolean
  defaultPauseInTianXuan: boolean
  variables: VariableDefinition[]
}

export interface ActionMeta {
  type: ActionType
  label: string
  shortLabel: string
  group: ActionGroupId
  badgeClass: string
  requiresUser?: boolean
  requiresCookie?: boolean
  requiresDesktop?: boolean
  requiresObs?: boolean
  requiresVts?: boolean
  needsTemplate?: boolean
  templateTitle?: string
  templateDescription?: string
  supportsAutoRevert?: boolean
  supportsAccountOverride?: boolean
}

export const TRIGGER_GROUPS: Array<{ id: TriggerGroupId; label: string }> = [
  { id: 'interaction', label: '直播间互动' },
  { id: 'interactive_tools', label: '积分 / 歌单 / 排队 / 签到' },
  { id: 'schedule_lifecycle', label: '定时与状态告警' },
  { id: 'manual', label: '手动与快捷键' },
]

export const ACTION_GROUPS: Array<{ id: ActionGroupId; label: string }> = [
  { id: 'danmaku', label: '弹幕与私信' },
  { id: 'notify', label: '通知、播报与外部联动' },
  { id: 'media', label: '音效与形象' },
  { id: 'vts', label: 'VTube Studio' },
  { id: 'obs', label: 'OBS 与场景控制' },
  { id: 'moderation', label: '场控、动态与切片' },
]

export const COMMON_USER_VARIABLES: VariableDefinition[] = [
  { path: 'user.name', placeholder: '{{user.name}}', label: '用户昵称', valueType: 'string' },
  { path: 'user.uid', placeholder: '{{user.uid}}', label: '用户 UID', valueType: 'number' },
  { path: 'user.guardLevel', placeholder: '{{user.guardLevel}}', label: '大航海等级 (1总督/2提督/3舰长/0无)', valueType: 'number' },
  { path: 'user.hasMedal', placeholder: '{{user.hasMedal}}', label: '是否佩戴粉丝勋章', valueType: 'boolean' },
  { path: 'user.medalLevel', placeholder: '{{user.medalLevel}}', label: '粉丝勋章等级', valueType: 'number' },
  { path: 'user.medalName', placeholder: '{{user.medalName}}', label: '粉丝勋章名称', valueType: 'string' },
]

export const COMMON_SYSTEM_VARIABLES: VariableDefinition[] = [
  { path: 'live.isLive', placeholder: '{{live.isLive}}', label: '是否开播中', valueType: 'boolean' },
  { path: 'live.elapsedMinutes', placeholder: '{{live.elapsedMinutes}}', label: '已开播分钟数', valueType: 'number' },
  { path: 'live.title', placeholder: '{{live.title}}', label: '直播间标题', valueType: 'string' },
  { path: 'live.areaName', placeholder: '{{live.areaName}}', label: '直播分区名称', valueType: 'string' },
  { path: 'live.roomId', placeholder: '{{live.roomId}}', label: '直播间房间号', valueType: 'number' },
  { path: 'date.formatted', placeholder: '{{date.formatted}}', label: '当前日期时间', valueType: 'string' },
  { path: 'date.hour', placeholder: '{{date.hour}}', label: '当前小时 (0-23)', valueType: 'number' },
  { path: 'timeOfDay', placeholder: '{{timeOfDay}}', label: '当前时段 (早/午/晚)', valueType: 'string' },
]

export const TRIGGER_REGISTRY: Record<TriggerType, TriggerMeta> = {
  [TriggerType.DANMAKU]: {
    type: TriggerType.DANMAKU,
    label: '弹幕触发',
    shortLabel: '弹幕',
    group: 'interaction',
    description: '观众发送命中关键词、指令前缀或正则的弹幕时触发',
    defaultName: '弹幕自动回复',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '收到 {{user.name}} 的弹幕: {{message}}',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'message', placeholder: '{{message}}', label: '弹幕全文', valueType: 'string' },
      { path: 'cmd.name', placeholder: '{{cmd.name}}', label: '指令名（前缀匹配时）', valueType: 'string' },
      { path: 'cmd.args', placeholder: '{{cmd.args}}', label: '指令参数全文', valueType: 'string' },
      { path: 'cmd.arg1', placeholder: '{{cmd.arg1}}', label: '第 1 个指令参数', valueType: 'string' },
      { path: 'match.1', placeholder: '{{match.1}}', label: '正则第 1 捕获组', valueType: 'string' },
      { path: 'match.2', placeholder: '{{match.2}}', label: '正则第 2 捕获组', valueType: 'string' },
    ],
  },
  [TriggerType.GIFT]: {
    type: TriggerType.GIFT,
    label: '礼物感谢',
    shortLabel: '礼物',
    group: 'interaction',
    description: '收到直播间礼物时触发，支持价值过滤与连击聚合',
    defaultName: '礼物感谢',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '感谢 {{user.name}} 赠送的 {{gift.summary}}！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: true,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'gift.name', placeholder: '{{gift.name}}', label: '礼物名称', valueType: 'string' },
      { path: 'gift.count', placeholder: '{{gift.count}}', label: '礼物数量', valueType: 'number' },
      { path: 'gift.price', placeholder: '{{gift.price}}', label: '礼物单价 (元)', valueType: 'number' },
      { path: 'gift.totalPrice', placeholder: '{{gift.totalPrice}}', label: '礼物总价值 (元)', valueType: 'number' },
      { path: 'gift.summary', placeholder: '{{gift.summary}}', label: '礼物概要 (如 5个小花花)', valueType: 'string' },
      { path: 'batch.userNames', placeholder: '{{batch.userNames}}', label: '合并窗口内用户名单', valueType: 'string' },
      { path: 'batch.summary', placeholder: '{{batch.summary}}', label: '合并窗口内送礼汇总', valueType: 'string' },
      { path: 'batch.userCount', placeholder: '{{batch.userCount}}', label: '合并人数', valueType: 'number' },
    ],
  },
  [TriggerType.GUARD]: {
    type: TriggerType.GUARD,
    label: '上舰感谢',
    shortLabel: '上舰',
    group: 'interaction',
    description: '观众开通或续费舰长/提督/总督时触发，内置礼品码库',
    defaultName: '大航海感谢',
    defaultActionType: ActionType.SEND_PRIVATE_MSG,
    defaultTemplate: '感谢 {{user.name}} 开通{{guard.levelName}}！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [
      { path: 'guard.level', placeholder: '{{guard.level}}', label: '开通等级 (1总督/2提督/3舰长)', valueType: 'number' },
      { path: 'guard.levelName', placeholder: '{{guard.levelName}}', label: '开通等级名称', valueType: 'string' },
      { path: 'guard.giftCode', placeholder: '{{guard.giftCode}}', label: '抽取到的专属礼品码', valueType: 'string' },
      { path: 'guard.hasGiftCode', placeholder: '{{guard.hasGiftCode}}', label: '是否成功抽到礼品码', valueType: 'boolean' },
      { path: 'guard.giftCodeRemaining', placeholder: '{{guard.giftCodeRemaining}}', label: '当前等级剩余码数', valueType: 'number' },
    ],
  },
  [TriggerType.SUPER_CHAT]: {
    type: TriggerType.SUPER_CHAT,
    label: 'SC 感谢',
    shortLabel: 'SC',
    group: 'interaction',
    description: '收到醒目留言（SuperChat）时触发',
    defaultName: 'SC 感谢',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '感谢 {{user.name}} 的 ¥{{sc.price}} SC！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'sc.message', placeholder: '{{sc.message}}', label: 'SC 留言内容', valueType: 'string' },
      { path: 'sc.price', placeholder: '{{sc.price}}', label: 'SC 金额 (元)', valueType: 'number' },
    ],
  },
  [TriggerType.FOLLOW]: {
    type: TriggerType.FOLLOW,
    label: '关注感谢',
    shortLabel: '关注',
    group: 'interaction',
    description: '观众关注直播间时触发',
    defaultName: '关注感谢',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '感谢 {{user.name}} 的关注！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: true,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'batch.userNames', placeholder: '{{batch.userNames}}', label: '合并关注用户名单', valueType: 'string' },
      { path: 'batch.userCount', placeholder: '{{batch.userCount}}', label: '合并关注人数', valueType: 'number' },
    ],
  },
  [TriggerType.ENTER]: {
    type: TriggerType.ENTER,
    label: '入场欢迎',
    shortLabel: '入场',
    group: 'interaction',
    description: '观众进入直播间时触发，支持身份筛选与合并欢迎',
    defaultName: '入场欢迎',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '欢迎 {{user.name}} 来到直播间~',
    hasUser: true,
    hasEvent: true,
    supportsBatching: true,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'batch.userNames', placeholder: '{{batch.userNames}}', label: '合并入场用户名单', valueType: 'string' },
      { path: 'batch.userCount', placeholder: '{{batch.userCount}}', label: '合并入场人数', valueType: 'number' },
    ],
  },
  [TriggerType.CHECK_IN_SUCCESS]: {
    type: TriggerType.CHECK_IN_SUCCESS,
    label: '签到成功',
    shortLabel: '签到',
    group: 'interactive_tools',
    description: '观众弹幕签到成功时触发，可配合 live.elapsedMinutes 做早鸟分支',
    defaultName: '签到成功回复',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '@{{user.name}} 签到成功，获得 {{checkin.points}} 积分，连续签到 {{checkin.consecutiveDays}} 天',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [
      { path: 'checkin.points', placeholder: '{{checkin.points}}', label: '本次获得积分', valueType: 'number' },
      { path: 'checkin.consecutiveDays', placeholder: '{{checkin.consecutiveDays}}', label: '连续签到天数', valueType: 'number' },
      { path: 'checkin.todayRank', placeholder: '{{checkin.todayRank}}', label: '今日签到排名', valueType: 'number' },
    ],
  },
  [TriggerType.CHECK_IN_DUPLICATE]: {
    type: TriggerType.CHECK_IN_DUPLICATE,
    label: '重复签到',
    shortLabel: '重签',
    group: 'interactive_tools',
    description: '观众今日已签到过再次发送签到命令时触发',
    defaultName: '重复签到提醒',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '{{user.name}} 你今天已经签到过了，明天再来吧~',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [
      { path: 'checkin.points', placeholder: '{{checkin.points}}', label: '当前积分', valueType: 'number' },
      { path: 'checkin.consecutiveDays', placeholder: '{{checkin.consecutiveDays}}', label: '连续签到天数', valueType: 'number' },
      { path: 'checkin.todayRank', placeholder: '{{checkin.todayRank}}', label: '今日签到排名', valueType: 'number' },
    ],
  },
  [TriggerType.POINT_REDEEM]: {
    type: TriggerType.POINT_REDEEM,
    label: '积分兑换',
    shortLabel: '兑换',
    group: 'interactive_tools',
    description: '观众在积分商城兑换商品时触发',
    defaultName: '积分兑换互动',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '感谢 {{user.name}} 兑换了 {{pointOrder.goodsName}} x{{pointOrder.count}}！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'pointOrder.goodsName', placeholder: '{{pointOrder.goodsName}}', label: '商品名称', valueType: 'string' },
      { path: 'pointOrder.goodsId', placeholder: '{{pointOrder.goodsId}}', label: '商品 ID', valueType: 'number' },
      { path: 'pointOrder.count', placeholder: '{{pointOrder.count}}', label: '兑换数量', valueType: 'number' },
      { path: 'pointOrder.point', placeholder: '{{pointOrder.point}}', label: '消耗积分', valueType: 'number' },
      { path: 'pointOrder.isFree', placeholder: '{{pointOrder.isFree}}', label: '是否免费兑换', valueType: 'boolean' },
      { path: 'pointOrder.subItems', placeholder: '{{pointOrder.subItems}}', label: '规格款式', valueType: 'string' },
      { path: 'pointOrder.remark', placeholder: '{{pointOrder.remark}}', label: '下单备注', valueType: 'string' },
      { path: 'pointOrder.orderId', placeholder: '{{pointOrder.orderId}}', label: '订单 ID', valueType: 'number' },
    ],
  },
  [TriggerType.SONG_REQUEST]: {
    type: TriggerType.SONG_REQUEST,
    label: '收到点歌',
    shortLabel: '点歌',
    group: 'interactive_tools',
    description: '新点歌进入待唱队列时触发',
    defaultName: '点歌成功反馈',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '已收到 {{song.requester}} 点歌《{{song.name}}》，当前排第 {{song.queueCount}} 位！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'song.name', placeholder: '{{song.name}}', label: '曲目名称', valueType: 'string' },
      { path: 'song.author', placeholder: '{{song.author}}', label: '原唱歌手', valueType: 'string' },
      { path: 'song.requester', placeholder: '{{song.requester}}', label: '点歌观众', valueType: 'string' },
      { path: 'song.source', placeholder: '{{song.source}}', label: '点歌来源', valueType: 'string' },
      { path: 'song.price', placeholder: '{{song.price}}', label: '花费金额', valueType: 'number' },
      { path: 'song.queueCount', placeholder: '{{song.queueCount}}', label: '待唱队列长度', valueType: 'number' },
    ],
  },
  [TriggerType.SONG_START]: {
    type: TriggerType.SONG_START,
    label: '开始演唱',
    shortLabel: '开唱',
    group: 'interactive_tools',
    description: '歌单切到“正在演唱”时触发',
    defaultName: '开始演唱播报',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '现在开始演唱《{{song.name}}》（点歌：{{song.requester}}）',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'song.name', placeholder: '{{song.name}}', label: '正在演唱曲目', valueType: 'string' },
      { path: 'song.author', placeholder: '{{song.author}}', label: '原唱歌手', valueType: 'string' },
      { path: 'song.requester', placeholder: '{{song.requester}}', label: '点歌观众', valueType: 'string' },
      { path: 'song.keyShift', placeholder: '{{song.keyShift}}', label: '升降调备注', valueType: 'string' },
      { path: 'song.queueCount', placeholder: '{{song.queueCount}}', label: '剩余待唱曲目数', valueType: 'number' },
    ],
  },
  [TriggerType.QUEUE_JOIN]: {
    type: TriggerType.QUEUE_JOIN,
    label: '观众入队',
    shortLabel: '入队',
    group: 'interactive_tools',
    description: '新观众加入排队队列时触发',
    defaultName: '排队入队反馈',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '已收到 {{queue.userName}} 加入排队，当前队列共 {{queue.waitingCount}} 人！',
    hasUser: true,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'queue.userName', placeholder: '{{queue.userName}}', label: '入队观众昵称', valueType: 'string' },
      { path: 'queue.content', placeholder: '{{queue.content}}', label: '游戏 ID / 备注', valueType: 'string' },
      { path: 'queue.source', placeholder: '{{queue.source}}', label: '入队来源', valueType: 'string' },
      { path: 'queue.waitingCount', placeholder: '{{queue.waitingCount}}', label: '等待排队人数', valueType: 'number' },
      { path: 'queue.teamSize', placeholder: '{{queue.teamSize}}', label: '每车坑位数', valueType: 'number' },
    ],
  },
  [TriggerType.QUEUE_NEXT_BATCH]: {
    type: TriggerType.QUEUE_NEXT_BATCH,
    label: '新一队上车',
    shortLabel: '上车',
    group: 'interactive_tools',
    description: '拉取新一车排队观众上号时触发',
    defaultName: '新一车上号播报',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '新一车请上号：{{queue.names}}！下一车准备：{{queue.nextNames}}',
    hasUser: false,
    hasEvent: true,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [
      { path: 'queue.names', placeholder: '{{queue.names}}', label: '本车成员名单', valueType: 'string' },
      { path: 'queue.count', placeholder: '{{queue.count}}', label: '本车人数', valueType: 'number' },
      { path: 'queue.batchNo', placeholder: '{{queue.batchNo}}', label: '当前车次号', valueType: 'number' },
      { path: 'queue.content', placeholder: '{{queue.content}}', label: '本车备注汇总', valueType: 'string' },
      { path: 'queue.nextNames', placeholder: '{{queue.nextNames}}', label: '下一车待命人员', valueType: 'string' },
      { path: 'queue.waitingCount', placeholder: '{{queue.waitingCount}}', label: '剩余等待人数', valueType: 'number' },
    ],
  },
  [TriggerType.SCHEDULED]: {
    type: TriggerType.SCHEDULED,
    label: '定时任务',
    shortLabel: '定时',
    group: 'schedule_lifecycle',
    description: '按固定间隔或全局轮询周期定时触发',
    defaultName: '定时播报',
    defaultActionType: ActionType.SEND_DANMAKU,
    defaultTemplate: '这是一条定时公告，当前时间: {{date.formatted}}',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: true,
    defaultPauseInTianXuan: true,
    variables: [],
  },
  [TriggerType.LIVE_START]: {
    type: TriggerType.LIVE_START,
    label: '开播触发',
    shortLabel: '开播',
    group: 'schedule_lifecycle',
    description: '直播间检测到开播状态切换时触发',
    defaultName: '开播自动化',
    defaultActionType: ActionType.SEND_NOTIFICATION,
    defaultTemplate: '直播已开始：{{live.title}}（{{date.formatted}}）',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [{ path: 'system.reason', placeholder: '{{system.reason}}', label: '状态说明', valueType: 'string' }],
  },
  [TriggerType.LIVE_END]: {
    type: TriggerType.LIVE_END,
    label: '下播触发',
    shortLabel: '下播',
    group: 'schedule_lifecycle',
    description: '直播间检测到下播状态切换时触发',
    defaultName: '下播收尾',
    defaultActionType: ActionType.SEND_NOTIFICATION,
    defaultTemplate: '直播已结束（{{date.formatted}}）',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [{ path: 'system.reason', placeholder: '{{system.reason}}', label: '状态说明', valueType: 'string' }],
  },
  [TriggerType.DANMAKU_DISCONNECTED]: {
    type: TriggerType.DANMAKU_DISCONNECTED,
    label: '弹幕断连',
    shortLabel: '断连',
    group: 'schedule_lifecycle',
    description: '弹幕连接意外断开或进入重连时触发告警',
    defaultName: '弹幕断连告警',
    defaultActionType: ActionType.SEND_NOTIFICATION,
    defaultTemplate: '弹幕连接异常：{{system.reason}}',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [{ path: 'system.reason', placeholder: '{{system.reason}}', label: '断开原因', valueType: 'string' }],
  },
  [TriggerType.COOKIE_INVALID]: {
    type: TriggerType.COOKIE_INVALID,
    label: 'Cookie 失效',
    shortLabel: '凭据失效',
    group: 'schedule_lifecycle',
    description: '主账号 B 站 Cookie 检测失效时触发告警',
    defaultName: 'Cookie 失效告警',
    defaultActionType: ActionType.SEND_NOTIFICATION,
    defaultTemplate: '账号 {{system.accountName}} 的 B 站 Cookie 已失效，请及时重新登录',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [
      { path: 'system.accountName', placeholder: '{{system.accountName}}', label: '失效账号名', valueType: 'string' },
      { path: 'system.reason', placeholder: '{{system.reason}}', label: '失效原因', valueType: 'string' },
    ],
  },
  [TriggerType.MANUAL_SHORTCUT]: {
    type: TriggerType.MANUAL_SHORTCUT,
    label: '快捷键 / RPC 手动触发',
    shortLabel: '手动',
    group: 'manual',
    description: '通过工具箱全局热键、命令面板或本地 RPC（如 Stream Deck）手动触发',
    defaultName: '快捷整活流程',
    defaultActionType: ActionType.PLAY_AUDIO,
    defaultTemplate: '手动触发流程完成',
    hasUser: false,
    hasEvent: false,
    supportsBatching: false,
    defaultOnlyDuringLive: false,
    defaultPauseInTianXuan: false,
    variables: [
      { path: 'manual.source', placeholder: '{{manual.source}}', label: '触发来源 (shortcut/rpc/ui)', valueType: 'string' },
      { path: 'manual.eventKey', placeholder: '{{manual.eventKey}}', label: 'RPC 事件标识', valueType: 'string' },
    ],
  },
}

export const ACTION_REGISTRY: Record<ActionType, ActionMeta> = {
  [ActionType.SEND_DANMAKU]: {
    type: ActionType.SEND_DANMAKU,
    label: '发送直播间弹幕',
    shortLabel: '发弹幕',
    group: 'danmaku',
    badgeClass: 'border-sky-500/40 text-sky-600 dark:text-sky-400 bg-sky-500/10',
    requiresCookie: true,
    needsTemplate: true,
    templateTitle: '弹幕内容模板',
    templateDescription: '每行一条候选文案（随机或顺序抽取），支持变量与 JS 表达式',
    supportsAccountOverride: true,
  },
  [ActionType.SEND_PRIVATE_MSG]: {
    type: ActionType.SEND_PRIVATE_MSG,
    label: '发送 B 站私信',
    shortLabel: '发私信',
    group: 'danmaku',
    badgeClass: 'border-violet-500/40 text-violet-600 dark:text-violet-400 bg-violet-500/10',
    requiresUser: true,
    requiresCookie: true,
    needsTemplate: true,
    templateTitle: '私信内容模板',
    templateDescription: '发送给触发用户的私信内容，支持变量与上舰礼品码',
    supportsAccountOverride: true,
  },
  [ActionType.SEND_NOTIFICATION]: {
    type: ActionType.SEND_NOTIFICATION,
    label: '客户端桌面 / Toast 通知',
    shortLabel: '通知',
    group: 'notify',
    badgeClass: 'border-cyan-500/40 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10',
    needsTemplate: true,
    templateTitle: '通知正文模板',
    templateDescription: '桌面与应用内弹窗显示的正文内容',
  },
  [ActionType.OBS_NOTIFY]: {
    type: ActionType.OBS_NOTIFY,
    label: 'OBS 浮窗通知',
    shortLabel: 'OBS通知',
    group: 'notify',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    needsTemplate: true,
    templateTitle: 'OBS 浮窗消息模板',
    templateDescription: '推送到 OBS 悬浮通知组件展示的文本',
  },
  [ActionType.SPEAK_TTS]: {
    type: ActionType.SPEAK_TTS,
    label: 'TTS 语音播报',
    shortLabel: 'TTS',
    group: 'notify',
    badgeClass: 'border-teal-500/40 text-teal-600 dark:text-teal-400 bg-teal-500/10',
    needsTemplate: true,
    templateTitle: '朗读文本模板',
    templateDescription: '调用客户端语音引擎直接朗读的文本',
  },
  [ActionType.SEND_WEBHOOK]: {
    type: ActionType.SEND_WEBHOOK,
    label: '发送 Webhook HTTP 请求',
    shortLabel: 'Webhook',
    group: 'notify',
    badgeClass: 'border-orange-500/40 text-orange-600 dark:text-orange-400 bg-orange-500/10',
    needsTemplate: true,
    templateTitle: '默认载荷 message 模板',
    templateDescription: '未自定义请求体 JSON 时作为标准载荷的 message 字段',
  },
  [ActionType.PLAY_AUDIO]: {
    type: ActionType.PLAY_AUDIO,
    label: '播放本地 / URL 音效',
    shortLabel: '音效',
    group: 'media',
    badgeClass: 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10',
  },
  [ActionType.PNGTUBER_EXPRESSION]: {
    type: ActionType.PNGTUBER_EXPRESSION,
    label: 'PNGtuber：切换表情',
    shortLabel: 'PNGtuber',
    group: 'media',
    badgeClass: 'border-pink-500/40 text-pink-600 dark:text-pink-400 bg-pink-500/10',
  },
  [ActionType.OBS_WIDGET_ACTION]: {
    type: ActionType.OBS_WIDGET_ACTION,
    label: 'OBS 组件：执行互动动作',
    shortLabel: 'OBS 组件',
    group: 'obs',
    badgeClass: 'border-cyan-500/40 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10',
  },
  [ActionType.VTS_HOTKEY]: {
    type: ActionType.VTS_HOTKEY,
    label: 'VTS：触发热键',
    shortLabel: 'VTS热键',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
  },
  [ActionType.VTS_EXPRESSION]: {
    type: ActionType.VTS_EXPRESSION,
    label: 'VTS：切换表情',
    shortLabel: 'VTS表情',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
    supportsAutoRevert: true,
  },
  [ActionType.VTS_PRESET]: {
    type: ActionType.VTS_PRESET,
    label: 'VTS：应用机位预设',
    shortLabel: 'VTS机位',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
  },
  [ActionType.VTS_DROP_ITEM]: {
    type: ActionType.VTS_DROP_ITEM,
    label: 'VTS：掉落道具',
    shortLabel: 'VTS道具',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
  },
  [ActionType.VTS_PARAM_ADD]: {
    type: ActionType.VTS_PARAM_ADD,
    label: 'VTS：注入参数',
    shortLabel: 'VTS参数',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
  },
  [ActionType.VTS_MACRO]: {
    type: ActionType.VTS_MACRO,
    label: 'VTS：运行组合宏',
    shortLabel: 'VTS宏',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
  },
  [ActionType.VTS_ACCESSORY]: {
    type: ActionType.VTS_ACCESSORY,
    label: 'VTS：配饰显隐',
    shortLabel: 'VTS配饰',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
    supportsAutoRevert: true,
  },
  [ActionType.VTS_COLOR_TINT]: {
    type: ActionType.VTS_COLOR_TINT,
    label: 'VTS：模型染色',
    shortLabel: 'VTS染色',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
    supportsAutoRevert: true,
  },
  [ActionType.VTS_POST_PROCESSING]: {
    type: ActionType.VTS_POST_PROCESSING,
    label: 'VTS：后处理滤镜',
    shortLabel: 'VTS滤镜',
    group: 'vts',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    requiresDesktop: true,
    requiresVts: true,
    supportsAutoRevert: true,
  },
  [ActionType.OBS_SWITCH_SCENE]: {
    type: ActionType.OBS_SWITCH_SCENE,
    label: 'OBS：切换本地场景',
    shortLabel: 'OBS场景',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
  },
  [ActionType.OBS_SCENE_SWITCH]: {
    type: ActionType.OBS_SCENE_SWITCH,
    label: 'VTsuru 云端场景：切换子场景',
    shortLabel: '云端场景',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
  },
  [ActionType.OBS_SOURCE_VISIBLE]: {
    type: ActionType.OBS_SOURCE_VISIBLE,
    label: 'OBS：控制源显隐',
    shortLabel: 'OBS源',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
    supportsAutoRevert: true,
  },
  [ActionType.OBS_FILTER_ENABLED]: {
    type: ActionType.OBS_FILTER_ENABLED,
    label: 'OBS：控制滤镜开关',
    shortLabel: 'OBS滤镜',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
    supportsAutoRevert: true,
  },
  [ActionType.OBS_SET_MUTE]: {
    type: ActionType.OBS_SET_MUTE,
    label: 'OBS：音频静音控制',
    shortLabel: 'OBS静音',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
    supportsAutoRevert: true,
  },
  [ActionType.OBS_SET_VOLUME]: {
    type: ActionType.OBS_SET_VOLUME,
    label: 'OBS：设置音频音量',
    shortLabel: 'OBS音量',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
  },
  [ActionType.OBS_SET_TEXT]: {
    type: ActionType.OBS_SET_TEXT,
    label: 'OBS：修改文本源内容',
    shortLabel: 'OBS文本',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
    needsTemplate: true,
    templateTitle: 'OBS 文本源内容模板',
    templateDescription: '写入指定 OBS 文本（GDI+ / FreeType）源的文本，支持变量',
  },
  [ActionType.OBS_SAVE_REPLAY]: {
    type: ActionType.OBS_SAVE_REPLAY,
    label: 'OBS：保存高光回放缓存',
    shortLabel: 'OBS回放',
    group: 'obs',
    badgeClass: 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
    requiresObs: true,
  },
  [ActionType.BAN_USER]: {
    type: ActionType.BAN_USER,
    label: 'B 站场控：禁言触发用户',
    shortLabel: '禁言',
    group: 'moderation',
    badgeClass: 'border-rose-500/40 text-rose-600 dark:text-rose-400 bg-rose-500/10',
    requiresUser: true,
    requiresCookie: true,
  },
  [ActionType.PUBLISH_DYNAMIC]: {
    type: ActionType.PUBLISH_DYNAMIC,
    label: 'B 站动态：发布动态',
    shortLabel: '发动态',
    group: 'moderation',
    badgeClass: 'border-fuchsia-500/40 text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/10',
    requiresCookie: true,
    needsTemplate: true,
    templateTitle: 'B 站动态正文模板',
    templateDescription: '发布的动态文字内容，支持 {{live.title}}、{{date.formatted}} 等变量',
  },
  [ActionType.DELETE_LIVE_DYNAMIC]: {
    type: ActionType.DELETE_LIVE_DYNAMIC,
    label: 'B 站动态：删除本次开播动态',
    shortLabel: '删动态',
    group: 'moderation',
    badgeClass: 'border-fuchsia-500/40 text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/10',
    requiresCookie: true,
  },
  [ActionType.SAVE_STREAM_CLIP]: {
    type: ActionType.SAVE_STREAM_CLIP,
    label: '直播流：保存高能回溯切片',
    shortLabel: '存切片',
    group: 'moderation',
    badgeClass: 'border-rose-500/40 text-rose-600 dark:text-rose-400 bg-rose-500/10',
    requiresDesktop: true,
  },
  [ActionType.CALL_RULE]: {
    type: ActionType.CALL_RULE,
    label: '调用其他规则 (子流程)',
    shortLabel: '调规则',
    group: 'notify',
    badgeClass: 'border-cyan-500/40 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10',
  },
}

export function getTriggerMeta(triggerType: TriggerType): TriggerMeta {
  return TRIGGER_REGISTRY[triggerType] ?? TRIGGER_REGISTRY[TriggerType.DANMAKU]
}

export function getActionMeta(actionType: ActionType): ActionMeta {
  return ACTION_REGISTRY[actionType] ?? ACTION_REGISTRY[ActionType.SEND_DANMAKU]
}

export function isActionCompatibleWithTrigger(triggerType: TriggerType, actionType: ActionType): boolean {
  const triggerMeta = getTriggerMeta(triggerType)
  const actionMeta = getActionMeta(actionType)
  if (actionMeta.requiresUser && !triggerMeta.hasUser) return false
  return true
}

export function getCompatibleActionsForTrigger(triggerType: TriggerType): ActionMeta[] {
  return Object.values(ACTION_REGISTRY).filter((meta) => isActionCompatibleWithTrigger(triggerType, meta.type))
}

/** 获取指定触发类型可用的全部变量定义（触发器专属 → 用户变量 → 通用直播/时间变量） */
export function getVariablesForTrigger(triggerType: TriggerType): VariableDefinition[] {
  const meta = getTriggerMeta(triggerType)
  const combined: VariableDefinition[] = [
    ...meta.variables,
    ...(meta.hasUser ? COMMON_USER_VARIABLES : []),
    ...COMMON_SYSTEM_VARIABLES,
  ]
  return Array.from(new Map(combined.map((v) => [v.path, v])).values())
}

/** 遍历规则所有步骤，收集所有实际引用的 ActionType */
export function collectStepActionTypes(steps: FlowStep[]): ActionType[] {
  const result: ActionType[] = []
  const visit = (list: FlowStep[]) => {
    for (const step of list) {
      if (step.kind === 'action') {
        result.push(step.actionType)
      } else if (step.kind === 'condition') {
        for (const br of step.branches) visit(br.steps)
        visit(step.elseSteps)
      } else if (step.kind === 'random') {
        for (const br of step.branches) visit(br.steps)
      } else if (step.kind === 'repeat') {
        visit(step.steps)
      }
    }
  }
  visit(steps)
  return result
}

export function hasControlFlowSteps(steps: FlowStep[]): boolean {
  return steps.some((s) => s.kind !== 'action')
}

export function countTotalSteps(steps: FlowStep[]): number {
  let total = 0
  const visit = (list: FlowStep[]) => {
    for (const step of list) {
      total++
      if (step.kind === 'condition') {
        for (const br of step.branches) visit(br.steps)
        visit(step.elseSteps)
      } else if (step.kind === 'random') {
        for (const br of step.branches) visit(br.steps)
      } else if (step.kind === 'repeat') {
        visit(step.steps)
      }
    }
  }
  visit(steps)
  return total
}

export function summarizeRuleTrigger(rule: AutoActionRule): string {
  const cfg = rule.triggerConfig
  const parts: string[] = []

  switch (rule.triggerType) {
    case TriggerType.DANMAKU: {
      const kws = cfg.keywords?.filter(Boolean) ?? []
      const modeText =
        cfg.keywordMatchType === KeywordMatchType.Regex
          ? '正则'
          : cfg.keywordMatchType === KeywordMatchType.Full
            ? '完全'
            : cfg.keywordMatchType === KeywordMatchType.Prefix
              ? '指令'
              : '包含'
      if (kws.length > 0) {
        const preview = kws.slice(0, 3).join('、')
        parts.push(`${modeText}: ${preview}${kws.length > 3 ? ` +${kws.length - 3}` : ''}`)
      } else {
        parts.push('未设关键词')
      }
      if (cfg.blockwords?.length) parts.push(`屏蔽 ${cfg.blockwords.length} 词`)
      break
    }
    case TriggerType.GIFT: {
      if (cfg.filterMode === 'free') parts.push('排除免费礼物')
      else if (cfg.filterMode === 'blacklist') parts.push(`黑名单 (${cfg.filterGiftNames?.length ?? 0})`)
      else if (cfg.filterMode === 'whitelist') parts.push(`白名单 (${cfg.filterGiftNames?.length ?? 0})`)
      else if (cfg.filterMode === 'value') {
        const min = cfg.minValue ?? 0
        const max = cfg.maxValue
        parts.push(max ? `¥${min}~¥${max}` : `≥ ¥${min}`)
      } else {
        parts.push('全部礼物')
      }
      break
    }
    case TriggerType.ENTER: {
      const names = cfg.enterUserNames ?? cfg.filterGiftNames ?? []
      if (cfg.filterMode === 'guard') parts.push('仅大航海')
      else if (cfg.filterMode === 'medal') parts.push(`勋章 ≥ ${cfg.enterMedalMinLevel ?? 0} 级`)
      else if (cfg.filterMode === 'blacklist') parts.push(`排除 ${names.length} 人`)
      else if (cfg.filterMode === 'whitelist') parts.push(`白名单 ${names.length} 人`)
      else parts.push('全部入场')
      break
    }
    case TriggerType.GUARD: {
      if (cfg.guardLevels?.length) {
        const map: Record<number, string> = { 1: '总督', 2: '提督', 3: '舰长' }
        parts.push(cfg.guardLevels.map((l) => map[l] || String(l)).join('/'))
      } else {
        parts.push('全部大航海')
      }
      const codeTotal = cfg.giftCodes?.reduce((sum, g) => sum + g.codes.length, 0) ?? 0
      if (codeTotal > 0) parts.push(`余码 ${codeTotal}`)
      break
    }
    case TriggerType.SUPER_CHAT: {
      if (cfg.scFilterMode === 'price') {
        const min = cfg.scMinPrice ?? 0
        const max = cfg.scMaxPrice
        parts.push(max ? `¥${min}~¥${max}` : `≥ ¥${min}`)
      } else {
        parts.push('全部 SC')
      }
      break
    }
    case TriggerType.SCHEDULED: {
      if (cfg.useGlobalTimer) parts.push('全局定时器')
      else parts.push(`每 ${cfg.intervalSeconds || 300}s`)
      break
    }
    case TriggerType.POINT_REDEEM: {
      if (cfg.pointIncludeFree === false) parts.push('仅付费积分')
      if (cfg.pointGoodsIds?.length) parts.push(`ID: ${cfg.pointGoodsIds.join(',')}`)
      if (cfg.pointGoodsNameKeywords?.length) parts.push(`含: ${cfg.pointGoodsNameKeywords.slice(0, 2).join('、')}`)
      if (parts.length === 0) parts.push('全部商品')
      break
    }
    case TriggerType.MANUAL_SHORTCUT: {
      parts.push(cfg.rpcEventKey ? `RPC: ${cfg.rpcEventKey}` : '快捷键 / 手动触发')
      break
    }
    default: {
      parts.push(getTriggerMeta(rule.triggerType).description.split('，')[0])
    }
  }

  if (rule.policy.batching?.enabled) parts.push(`合并 ${Math.round(rule.policy.batching.windowMs / 1000)}s`)
  if (rule.policy.cooldownMode !== 'none' && rule.policy.cooldownSeconds > 0) {
    parts.push(`${rule.policy.cooldownMode === 'user' ? '单人' : ''}冷却 ${rule.policy.cooldownSeconds}s`)
  }
  if (rule.policy.stopPropagation) parts.push('命中阻断')
  if (rule.policy.onlyDuringLive && !LIFECYCLE_TRIGGER_TYPES.has(rule.triggerType)) parts.push('仅开播')

  return parts.join(' · ')
}
