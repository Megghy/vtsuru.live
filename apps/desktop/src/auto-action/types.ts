export enum TriggerType {
  DANMAKU = 'danmaku',
  GIFT = 'gift',
  GUARD = 'guard',
  FOLLOW = 'follow',
  ENTER = 'enter',
  SCHEDULED = 'scheduled',
  SUPER_CHAT = 'super_chat',
  POINT_REDEEM = 'point_redeem',
  SONG_REQUEST = 'song_request',
  SONG_START = 'song_start',
  QUEUE_JOIN = 'queue_join',
  QUEUE_NEXT_BATCH = 'queue_next_batch',
  LIVE_START = 'live_start',
  LIVE_END = 'live_end',
  DANMAKU_DISCONNECTED = 'danmaku_disconnected',
  COOKIE_INVALID = 'cookie_invalid',
}

export const LIFECYCLE_TRIGGER_TYPES: ReadonlySet<TriggerType> = new Set([
  TriggerType.LIVE_START,
  TriggerType.LIVE_END,
  TriggerType.DANMAKU_DISCONNECTED,
  TriggerType.COOKIE_INVALID,
])

export enum ActionType {
  SEND_DANMAKU = 'send_danmaku',
  SEND_PRIVATE_MSG = 'send_private_msg',
  EXECUTE_COMMAND = 'execute_command',
  SEND_NOTIFICATION = 'send_notification',
  OBS_NOTIFY = 'obs_notify',
  SPEAK_TTS = 'speak_tts',
  SEND_WEBHOOK = 'send_webhook',
  PLAY_AUDIO = 'play_audio',
  PNGTUBER_EXPRESSION = 'pngtuber_expression',
  VTS_HOTKEY = 'vts_hotkey',
  VTS_EXPRESSION = 'vts_expression',
  VTS_PRESET = 'vts_preset',
  VTS_DROP_ITEM = 'vts_drop_item',
  VTS_PARAM_ADD = 'vts_param_add',
  VTS_MACRO = 'vts_macro',
  VTS_ACCESSORY = 'vts_accessory',
  VTS_COLOR_TINT = 'vts_color_tint',
  VTS_POST_PROCESSING = 'vts_post_processing',
  OBS_SWITCH_SCENE = 'obs_switch_scene',
  OBS_SCENE_SWITCH = 'obs_scene_switch',
  OBS_SOURCE_VISIBLE = 'obs_source_visible',
  OBS_FILTER_ENABLED = 'obs_filter_enabled',
  OBS_SAVE_REPLAY = 'obs_save_replay',
  BAN_USER = 'ban_user',
  PUBLISH_DYNAMIC = 'publish_dynamic',
  DELETE_LIVE_DYNAMIC = 'delete_live_dynamic',
  SAVE_STREAM_CLIP = 'save_stream_clip',
}

type KeywordMatchType = 'full' | 'contains' | 'regex'

export interface TriggerConfig {
  onlyDuringLive?: boolean
  ignoreTianXuan?: boolean
  userFilterEnabled?: boolean
  requireMedal?: boolean
  requireCaptain?: boolean
  preventRepeat?: boolean
  keywords?: string[]
  keywordMatchType?: KeywordMatchType
  blockwords?: string[]
  blockwordMatchType?: KeywordMatchType
  filterMode?: 'none' | 'free' | 'value' | 'blacklist' | 'whitelist' | 'guard' | 'medal'
  filterGiftNames?: string[]
  minValue?: number
  enterMedalMinLevel?: number
  guardLevels?: Array<1 | 2 | 3>
  giftCodes?: Array<{ level: number; codes: string[] }>
  consumeGiftCode?: boolean
  useGlobalTimer?: boolean
  intervalSeconds?: number
  schedulingMode?: 'random' | 'sequential'
  scFilterMode?: 'none' | 'price'
  scMinPrice?: number
  scMaxPrice?: number
  pointGoodsIds?: number[]
  pointGoodsNameKeywords?: string[]
  pointIncludeFree?: boolean
}

export interface ActionConfig {
  delaySeconds?: number
  cooldownSeconds?: number
  notificationTitle?: string
  notificationShowDesktop?: boolean
  notificationShowToast?: boolean
  notificationToastLevel?: 'info' | 'success' | 'warning' | 'error'
  notificationPlaySound?: boolean
  notificationSoundPreset?: 'chime' | 'alert' | 'soft'
  notificationBypassGlobalSwitch?: boolean
  obsNotifyType?: 'success' | 'failed'
  obsNotifyTitle?: string
  obsNotifySource?: string
  webhookUrl?: string
  webhookMethod?: 'POST' | 'PUT'
  webhookHeadersJson?: string
  webhookBodyTemplate?: string
  audioSource?: string
  audioVolume?: number
  audioWaitForEnd?: boolean
  pngtuberExpressionId?: string
  pngtuberDurationMs?: number
  pngtuberChannel?: string
  vtsHotkeyId?: string
  vtsExpressionFile?: string
  vtsExpressionActive?: boolean
  vtsPresetId?: string
  vtsItemFileName?: string
  vtsItemDropX?: number
  vtsItemDropSize?: number
  vtsItemRandomX?: boolean
  vtsParamId?: string
  vtsParamValue?: number
  vtsParamWeight?: number
  vtsParamMode?: 'add' | 'set'
  vtsMacroId?: string
  vtsAccessoryId?: string
  vtsAccessoryVisible?: boolean
  vtsTintColor?: string
  vtsTintRainbow?: boolean
  vtsTintReset?: boolean
  vtsPostProcessingEnabled?: boolean
  vtsPostProcessingPreset?: string
  vtsPostProcessingFadeTime?: number
  obsSceneName?: string
  obsSceneProjectId?: number
  obsSubSceneId?: string
  obsSourceName?: string
  obsSourceVisible?: boolean
  obsFilterName?: string
  obsFilterEnabled?: boolean
  banHours?: number
  banSkipGuard?: boolean
  dynamicPinOnPublish?: boolean
  dynamicRecordAsLivePost?: boolean
  clipDurationSeconds?: number
  clipLabel?: string
}

export interface AutoActionItem {
  id: string
  name: string
  description?: string
  enabled: boolean
  triggerType: TriggerType
  actionType: ActionType
  priority: number
  template: string
  logicalExpression: string
  ignoreCooldown: boolean
  triggerConfig: TriggerConfig
  actionConfig: ActionConfig
}

export type FlowNodeKind = 'trigger' | 'condition' | 'delay' | 'branch' | 'action'

export interface FlowNodeData extends Record<string, unknown> {
  kind: FlowNodeKind
  label: string
  triggerType?: TriggerType
  triggerConfig?: TriggerConfig
  userFilterEnabled?: boolean
  requireMedal?: boolean
  requireCaptain?: boolean
  logicalExpression?: string
  branchExpression?: string
  delaySeconds?: number
  cooldownSeconds?: number
  ignoreCooldown?: boolean
  priority?: number
  actionType?: ActionType
  template?: string
  actionConfig?: ActionConfig
}

export interface FlowGraphNode {
  id: string
  type: FlowNodeKind
  position: { x: number; y: number }
  data: FlowNodeData
}

export interface FlowGraphEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  label?: string
}

export interface AutoActionWorkflow {
  schemaVersion: 2
  id: string
  name: string
  description?: string
  enabled: boolean
  primaryTrigger: TriggerType
  nodes: FlowGraphNode[]
  edges: FlowGraphEdge[]
  legacyRule?: AutoActionItem
}

export interface CheckInConfig {
  enabled: boolean
  sendReply: boolean
  successAction: AutoActionItem
  cooldownAction: AutoActionItem
  earlyBird: {
    enabled: boolean
    successAction: AutoActionItem
  }
}

export interface ActionHistoryRecord {
  id: string
  category: 'danmaku' | 'privateMsg' | 'command'
  workflowId: string
  workflowName: string
  triggerType: TriggerType
  actionType: ActionType
  targetUser?: string
  renderedContent: string
  success: boolean
  error?: string
  timestamp: number
}

export const TRIGGER_META: ReadonlyArray<{
  type: TriggerType
  label: string
  group: '互动事件' | '直播玩法' | '系统生命周期'
}> = [
  { type: TriggerType.DANMAKU, label: '收到弹幕', group: '互动事件' },
  { type: TriggerType.GIFT, label: '收到礼物', group: '互动事件' },
  { type: TriggerType.GUARD, label: '开通大航海', group: '互动事件' },
  { type: TriggerType.SUPER_CHAT, label: '醒目留言 SC', group: '互动事件' },
  { type: TriggerType.FOLLOW, label: '关注直播间', group: '互动事件' },
  { type: TriggerType.ENTER, label: '观众入场', group: '互动事件' },
  { type: TriggerType.SCHEDULED, label: '定时触发', group: '直播玩法' },
  { type: TriggerType.POINT_REDEEM, label: '积分兑换', group: '直播玩法' },
  { type: TriggerType.SONG_REQUEST, label: '弹幕点歌', group: '直播玩法' },
  { type: TriggerType.SONG_START, label: '开始切歌', group: '直播玩法' },
  { type: TriggerType.QUEUE_JOIN, label: '加入排队', group: '直播玩法' },
  { type: TriggerType.QUEUE_NEXT_BATCH, label: '排队叫号', group: '直播玩法' },
  { type: TriggerType.LIVE_START, label: '直播开始', group: '系统生命周期' },
  { type: TriggerType.LIVE_END, label: '直播结束', group: '系统生命周期' },
  { type: TriggerType.DANMAKU_DISCONNECTED, label: '弹幕断连告警', group: '系统生命周期' },
  { type: TriggerType.COOKIE_INVALID, label: '凭据失效告警', group: '系统生命周期' },
]

export const ACTION_META: ReadonlyArray<{
  type: ActionType
  label: string
  group: '消息' | '通知与回调' | '形象与媒体' | 'VTS 控制' | 'OBS 控制' | '场控与录制'
}> = [
  { type: ActionType.SEND_DANMAKU, label: '发送直播弹幕', group: '消息' },
  { type: ActionType.SEND_PRIVATE_MSG, label: '发送 B 站私信', group: '消息' },
  { type: ActionType.SEND_NOTIFICATION, label: '桌面通知/提示音', group: '通知与回调' },
  { type: ActionType.OBS_NOTIFY, label: 'OBS 挂件通知', group: '通知与回调' },
  { type: ActionType.SPEAK_TTS, label: 'TTS 语音朗读', group: '通知与回调' },
  { type: ActionType.SEND_WEBHOOK, label: '发送 Webhook', group: '通知与回调' },
  { type: ActionType.PLAY_AUDIO, label: '播放本地/远程音效', group: '形象与媒体' },
  { type: ActionType.PNGTUBER_EXPRESSION, label: '切换 PNGtuber 表情', group: '形象与媒体' },
  { type: ActionType.VTS_HOTKEY, label: 'VTS 触发热键', group: 'VTS 控制' },
  { type: ActionType.VTS_EXPRESSION, label: 'VTS 开关表情', group: 'VTS 控制' },
  { type: ActionType.VTS_PRESET, label: 'VTS 切换机位预设', group: 'VTS 控制' },
  { type: ActionType.VTS_MACRO, label: 'VTS 执行宏', group: 'VTS 控制' },
  { type: ActionType.VTS_DROP_ITEM, label: 'VTS 掉落整活道具', group: 'VTS 控制' },
  { type: ActionType.VTS_PARAM_ADD, label: 'VTS 注入参数', group: 'VTS 控制' },
  { type: ActionType.VTS_COLOR_TINT, label: 'VTS 模型染色', group: 'VTS 控制' },
  { type: ActionType.VTS_ACCESSORY, label: 'VTS 配饰切换', group: 'VTS 控制' },
  { type: ActionType.VTS_POST_PROCESSING, label: 'VTS 后处理滤镜', group: 'VTS 控制' },
  { type: ActionType.OBS_SWITCH_SCENE, label: 'OBS 切换本地场景', group: 'OBS 控制' },
  { type: ActionType.OBS_SCENE_SWITCH, label: '切换云端 OBS 子场景', group: 'OBS 控制' },
  { type: ActionType.OBS_SOURCE_VISIBLE, label: 'OBS 控制源显隐', group: 'OBS 控制' },
  { type: ActionType.OBS_FILTER_ENABLED, label: 'OBS 开关源滤镜', group: 'OBS 控制' },
  { type: ActionType.OBS_SAVE_REPLAY, label: 'OBS 保存回放缓存', group: 'OBS 控制' },
  { type: ActionType.BAN_USER, label: '直播间禁言用户', group: '场控与录制' },
  { type: ActionType.PUBLISH_DYNAMIC, label: '发布 B 站动态', group: '场控与录制' },
  { type: ActionType.DELETE_LIVE_DYNAMIC, label: '清理开播动态', group: '场控与录制' },
  { type: ActionType.SAVE_STREAM_CLIP, label: '保存高能切片', group: '场控与录制' },
]

export const TEMPLATE_EXAMPLES: ReadonlyArray<{
  title: string
  trigger: TriggerType
  template: string
}> = [
  {
    title: '感谢礼物（按总价分层）',
    trigger: TriggerType.GIFT,
    template: '感谢 {{user.name}} 的 {{gift.count}} 个 {{gift.name}}~',
  },
  {
    title: '欢迎入场（带牌子区分）',
    trigger: TriggerType.ENTER,
    template:
      '{{js: hasMedal ? `欢迎 ${medalLevel} 级牌子 ${user.name} 回家！` : `欢迎 ${user.name} 来到直播间~`}}',
  },
  {
    title: '上舰感谢与私信领奖',
    trigger: TriggerType.GUARD,
    template: '非常感谢 {{user.name}} 老板开通{{gift.name}}！请注意查收私信礼物码~',
  },
  {
    title: '定时报时播报',
    trigger: TriggerType.SCHEDULED,
    template: '现在是 {{time.hour}}:{{time.minute}}，喜欢主播的话记得点点关注哦~',
  },
]
