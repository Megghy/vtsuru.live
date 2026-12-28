// V2 自动操作核心类型定义（支持多步骤流水线与结构化控制流）

import type { EventModel } from '@/api/client-types'
import type { GuardLevel } from '@/api/generated/model'

// 触发条件类型
export enum TriggerType {
  DANMAKU = 'danmaku', // 弹幕
  GIFT = 'gift', // 礼物
  GUARD = 'guard', // 上舰
  FOLLOW = 'follow', // 关注
  ENTER = 'enter', // 进入直播间
  SCHEDULED = 'scheduled', // 定时触发
  SUPER_CHAT = 'super_chat', // SC
  POINT_REDEEM = 'point_redeem', // 积分商品兑换
  SONG_REQUEST = 'song_request', // 收到点歌
  SONG_START = 'song_start', // 开始演唱
  QUEUE_JOIN = 'queue_join', // 观众入队
  QUEUE_NEXT_BATCH = 'queue_next_batch', // 新一队上车
  CHECK_IN_SUCCESS = 'check_in_success', // 弹幕签到成功
  CHECK_IN_DUPLICATE = 'check_in_duplicate', // 弹幕重复签到
  LIVE_START = 'live_start', // 开播时
  LIVE_END = 'live_end', // 下播时
  DANMAKU_DISCONNECTED = 'danmaku_disconnected', // 弹幕服务断开/异常
  COOKIE_INVALID = 'cookie_invalid', // B站 Cookie 失效
  MANUAL_SHORTCUT = 'manual_shortcut', // 手动 / 全局快捷键 / RPC 触发
}

// 执行动作类型
export enum ActionType {
  SEND_DANMAKU = 'send_danmaku', // 发送弹幕
  SEND_PRIVATE_MSG = 'send_private_msg', // 发送私信
  PLAY_AUDIO = 'play_audio', // 播放本地/URL 音效（不依赖 VTS）
  SEND_NOTIFICATION = 'send_notification', // 发送客户端桌面/应用内通知
  OBS_NOTIFY = 'obs_notify', // 发送 OBS 浮窗通知
  SPEAK_TTS = 'speak_tts', // TTS 语音播报
  SEND_WEBHOOK = 'send_webhook', // 发送 HTTP Webhook 请求
  PNGTUBER_EXPRESSION = 'pngtuber_expression', // 切换 PNGtuber 表情
  OBS_WIDGET_ACTION = 'obs_widget_action', // 触发 OBS 商店组件动作
  VTS_HOTKEY = 'vts_hotkey', // 触发 VTS hotkey
  VTS_EXPRESSION = 'vts_expression', // 切换 VTS 表情
  VTS_PRESET = 'vts_preset', // 应用 VTS 机位预设
  VTS_DROP_ITEM = 'vts_drop_item', // 掉落 VTS 道具
  VTS_PARAM_ADD = 'vts_param_add', // 注入 VTS 参数
  VTS_MACRO = 'vts_macro', // 运行 VTS 宏
  VTS_ACCESSORY = 'vts_accessory', // 配饰显隐
  VTS_COLOR_TINT = 'vts_color_tint', // 模型染色
  VTS_POST_PROCESSING = 'vts_post_processing', // 后处理滤镜
  OBS_SWITCH_SCENE = 'obs_switch_scene', // OBS 切换场景
  OBS_SCENE_SWITCH = 'obs_scene_switch', // VTsuru 云端场景切换子场景 (obs-scene)
  OBS_SOURCE_VISIBLE = 'obs_source_visible', // OBS 源显隐
  OBS_FILTER_ENABLED = 'obs_filter_enabled', // OBS 源滤镜开关
  OBS_SAVE_REPLAY = 'obs_save_replay', // OBS 保存回放缓存
  OBS_SET_MUTE = 'obs_set_mute', // OBS 音频源静音控制
  OBS_SET_VOLUME = 'obs_set_volume', // OBS 音频源音量设置
  OBS_SET_TEXT = 'obs_set_text', // OBS 文本源修改内容
  BAN_USER = 'ban_user', // 直播间禁言触发用户
  PUBLISH_DYNAMIC = 'publish_dynamic', // 发布 B 站动态
  DELETE_LIVE_DYNAMIC = 'delete_live_dynamic', // 删除本次开播自动发布的动态
  SAVE_STREAM_CLIP = 'save_stream_clip', // 保存直播流本地高能回溯切片
  CALL_RULE = 'call_rule', // 调用其他规则（子流程复用）
}

export const LIFECYCLE_TRIGGER_TYPES = new Set<TriggerType>([
  TriggerType.LIVE_START,
  TriggerType.LIVE_END,
  TriggerType.DANMAKU_DISCONNECTED,
  TriggerType.COOKIE_INVALID,
])

export const NOTIFICATION_ACTION_TYPES = new Set<ActionType>([
  ActionType.SEND_NOTIFICATION,
  ActionType.OBS_NOTIFY,
  ActionType.SPEAK_TTS,
  ActionType.SEND_WEBHOOK,
])

export const VTS_ACTION_TYPES = new Set<ActionType>([
  ActionType.VTS_HOTKEY,
  ActionType.VTS_EXPRESSION,
  ActionType.VTS_PRESET,
  ActionType.VTS_DROP_ITEM,
  ActionType.VTS_PARAM_ADD,
  ActionType.VTS_MACRO,
  ActionType.VTS_ACCESSORY,
  ActionType.VTS_COLOR_TINT,
  ActionType.VTS_POST_PROCESSING,
])

export const OBS_ACTION_TYPES = new Set<ActionType>([
  ActionType.OBS_SWITCH_SCENE,
  ActionType.OBS_SCENE_SWITCH,
  ActionType.OBS_SOURCE_VISIBLE,
  ActionType.OBS_FILTER_ENABLED,
  ActionType.OBS_SAVE_REPLAY,
  ActionType.OBS_SET_MUTE,
  ActionType.OBS_SET_VOLUME,
  ActionType.OBS_SET_TEXT,
])

// 关键词匹配类型
export enum KeywordMatchType {
  Full = 'full', // 完全匹配
  Contains = 'contains', // 包含匹配
  Regex = 'regex', // 正则匹配
  Prefix = 'prefix', // 指令前缀匹配（自动提取 args）
}

// 优先级
export enum Priority {
  HIGHEST = 0,
  HIGH = 1,
  NORMAL = 2,
  LOW = 3,
  LOWEST = 4,
}

// --- 条件构建器类型 ---

export type ConditionOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'regex'
  | 'is_true'
  | 'is_false'
  | 'is_empty'
  | 'not_empty'

export interface ConditionPredicate {
  id: string
  field: string // 支持上下文路径（如 gift.totalPrice / user.guardLevel）或 vars.<key> / storage.<key>
  operator: ConditionOperator
  value?: string | number | boolean
}

export interface ConditionGroup {
  mode: 'visual' | 'expression'
  combinator: 'and' | 'or'
  rules: ConditionPredicate[]
  expression?: string
}

// --- 执行动作配置 ---

export interface ActionStepConfig {
  // --- 独立音效播放配置 ---
  audioSource?: string
  audioVolume?: number
  audioWaitForEnd?: boolean

  // --- PNGtuber 配置 ---
  pngtuberExpressionId?: string
  pngtuberDurationMs?: number
  pngtuberChannel?: string

  // --- VTS 动作配置 ---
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

  // --- OBS / obs-scene 动作配置 ---
  obsSceneName?: string
  obsSourceName?: string
  obsSourceVisible?: boolean
  obsFilterName?: string
  obsFilterEnabled?: boolean
  obsSceneProjectId?: number
  obsSubSceneId?: string
  obsInputName?: string // 音频源或文本源名称
  obsMuteMode?: 'mute' | 'unmute' | 'toggle'
  obsVolumePercent?: number // 0 ~ 100
  obsTextSourceName?: string

  // --- 通知 / TTS / Webhook 动作配置 ---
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

  // --- B 站场控 / 动态 / 直播流切片配置 ---
  banHours?: number // -1 永久, 0 本场, 1-720 小时
  banSkipGuard?: boolean // 默认 true，跳过大航海用户
  dynamicPinOnPublish?: boolean // 发布后置顶
  dynamicRecordAsLivePost?: boolean // 标记为开播动态，供下播自动删除
  clipDurationSeconds?: number // 本地回溯切片保存时长（秒）
  clipLabel?: string // 切片文件标签

  // --- OBS 商店组件联动配置 ---
  obsWidgetComponent?: string
  obsWidgetChannel?: string
  obsWidgetActionId?: string
  obsWidgetAmount?: number
  obsWidgetLabel?: string
  obsWidgetAlertKind?: 'guard' | 'sc' | 'gift' | 'point_redeem' | 'checkin' | 'follow' | 'enter'
  obsWidgetAlertUser?: string
  obsWidgetAlertExtra?: string

  // --- 弹幕/私信模板策略 ---
  templateMode?: 'random' | 'sequential'

  // --- 调用其他规则（子流程）配置 ---
  targetRuleId?: string
  /** 默认 true：目标规则停用时跳过；设为 false 可强制调用已停用的子流程 */
  callRuleRespectEnabled?: boolean
}

// --- 控制流步骤（最多 2 层嵌套） ---

export interface BaseFlowStep {
  id: string
  enabled: boolean
  label?: string
}

export interface ActionStep extends BaseFlowStep {
  kind: 'action'
  actionType: ActionType
  template?: string
  /** 覆盖发弹幕/私信账号：'global'（默认跟随全局）| 'main' | 账号池 accountId */
  accountId?: string
  /** 可选自动还原秒数（仅对支持还原的 VTS 表情/染色/配饰/后处理、OBS 源显隐/滤镜/静音 生效） */
  autoRevertSeconds?: number
  config: ActionStepConfig
}

export interface ConditionBranch {
  id: string
  label?: string
  condition: ConditionGroup
  steps: FlowStep[]
}

export interface ConditionStep extends BaseFlowStep {
  kind: 'condition'
  branches: ConditionBranch[]
  elseSteps: FlowStep[]
}

export interface WaitStep extends BaseFlowStep {
  kind: 'wait'
  seconds: number
}

export interface RandomBranch {
  id: string
  label?: string
  weight: number
  steps: FlowStep[]
}

export interface RandomStep extends BaseFlowStep {
  kind: 'random'
  branches: RandomBranch[]
}

export interface SetVarStep extends BaseFlowStep {
  kind: 'set_var'
  scope: 'runtime' | 'persistent'
  key: string
  operation: 'set' | 'increment' | 'delete'
  valueType: 'string' | 'number' | 'boolean' | 'template'
  value?: string | number | boolean
}

export interface StopStep extends BaseFlowStep {
  kind: 'stop'
  /** 是否同时阻止同事件后续更低优先级规则触发 */
  stopPropagation?: boolean
}

export interface RepeatStep extends BaseFlowStep {
  kind: 'repeat'
  /** 重复次数（强制限制 1~10 次，防止死循环） */
  times: number
  /** 每次循环之间的可选间隔秒数（0~60） */
  intervalSeconds?: number
  steps: FlowStep[]
}

export type FlowStep = ActionStep | ConditionStep | WaitStep | RandomStep | SetVarStep | StopStep | RepeatStep

// --- 触发器专属配置 ---

export interface TriggerConfig {
  // 弹幕关键词 / 指令
  keywords?: string[]
  keywordMatchType?: KeywordMatchType
  blockwords?: string[]
  blockwordMatchType?: KeywordMatchType

  // 礼物过滤
  filterMode?: 'blacklist' | 'whitelist' | 'value' | 'none' | 'free' | 'guard' | 'medal'
  filterGiftNames?: string[]
  minValue?: number
  maxValue?: number

  // 入场欢迎过滤（独立字段，不再复用 filterGiftNames）
  enterUserNames?: string[]
  enterMedalMinLevel?: number

  // SC 过滤
  scFilterMode?: 'none' | 'price'
  scMinPrice?: number
  scMaxPrice?: number

  // 定时触发
  useGlobalTimer?: boolean
  intervalSeconds?: number
  schedulingMode?: 'random' | 'sequential'

  // 上舰专属
  guardLevels?: GuardLevel[]
  giftCodes?: { level: number; codes: string[] }[]
  consumeGiftCode?: boolean
  giftCodeLowStockThreshold?: number
  giftCodeFallbackTemplate?: string

  // 积分兑换过滤
  pointGoodsIds?: number[]
  pointGoodsNameKeywords?: string[]
  pointIncludeFree?: boolean

  // 手动 / 快捷键 / RPC 触发
  rpcEventKey?: string
}

// --- 规则执行策略 ---

export interface RuleBatchingConfig {
  enabled: boolean
  windowMs: number // 防抖合并窗口（毫秒），如 3000ms
  maxUsers: number // 单次合并最多列出人数
  maxItems: number // 单次合并最多列出项目数
}

export interface RuleUserFilterConfig {
  enabled: boolean
  requireMedal: boolean
  minMedalLevel: number
  requireGuard: boolean
}

export interface RulePolicy {
  onlyDuringLive: boolean
  pauseInTianXuan: boolean
  priority: Priority
  stopPropagation: boolean
  cooldownMode: 'none' | 'rule' | 'user'
  cooldownSeconds: number
  preventRepeat: boolean
  batching?: RuleBatchingConfig
  userFilter?: RuleUserFilterConfig
  logicalExpression?: string
}

// --- 场景方案 ---

export interface AutoActionProfile {
  id: string
  name: string
  description?: string
}

// --- V2 自动操作规则 ---

export interface AutoActionRule {
  schemaVersion: 2
  id: string
  name: string
  description?: string
  enabled: boolean
  /** 留空或 'all' 表示全部方案下均生效；指定具体 profileId 则仅该方案激活时生效 */
  profileId?: string
  tags?: string[]
  triggerType: TriggerType
  triggerConfig: TriggerConfig
  policy: RulePolicy
  steps: FlowStep[]
}

// 向后兼容别名（供历史组件与外部引用渐进过渡）
export type AutoActionItem = AutoActionRule

// --- 执行上下文 ---

export interface ExecutionContext {
  event?: EventModel | null
  roomId?: number
  variables: Record<string, any>
  timestamp: number

  getData: <T>(key: string, defaultValue?: T) => T | undefined
  setData: <T>(key: string, value: T) => void
  containsData: (key: string) => boolean
  removeData: (key: string) => void

  getStorageData: <T>(key: string, defaultValue?: T) => Promise<T | undefined>
  setStorageData: <T>(key: string, value: T) => Promise<void>
  hasStorageData: (key: string) => Promise<boolean>
  removeStorageData: (key: string) => Promise<void>
  clearStorageData: () => Promise<void>
}

// --- 步骤执行轨迹（用于沙盒测试与运行诊断） ---

export type StepTraceStatus = 'executed' | 'preview' | 'skipped' | 'failed' | 'branch_matched' | 'stopped'

export interface StepTrace {
  stepId: string
  kind: FlowStep['kind']
  label: string
  actionType?: ActionType
  status: StepTraceStatus
  detail?: string
  /** 条件/随机步骤实际命中的分支 ID（Else 分支为 '__else__'） */
  matchedBranchId?: string
  error?: string
  durationMs?: number
  children?: StepTrace[]
}

export interface RuleExecutionResult {
  ruleId: string
  ruleName: string
  matched: boolean
  executed: boolean
  stoppedPropagation: boolean
  reason?: string
  error?: string
  /** 首个带文本输出步骤的渲染结果，方便列表/测试摘要展示 */
  renderedText?: string
  traces: StepTrace[]
}

export type SingleActionTestResult = RuleExecutionResult

// --- 运行时状态 ---

export interface BatchBufferEntry {
  timer: ReturnType<typeof setTimeout>
  firstEventAt: number
  events: EventModel[]
  extraVarsList: Array<Record<string, unknown> | undefined>
}

export interface RuntimeState {
  lastExecutionTime: Record<string, number> // 按 ruleId 记录上次触发时间
  lastUserExecutionTime: Record<string, Record<string, number>> // ruleId -> userKey -> timestamp
  scheduledTimers: Record<string, ReturnType<typeof setTimeout> | null>
  timerStartTimes: Record<string, number>
  globalTimerStartTime: number | null
  sentActionUsers: Record<string, Set<string>>
  sequentialLineIndex: Record<string, number>
  sessionHitCounts: Record<string, number> // 本次会话各规则命中次数
  batchBuffers: Record<string, BatchBufferEntry>
}

export interface AutoActionRateLimitConfig {
  enabled: boolean
  maxDanmakuPerMinute: number
}
