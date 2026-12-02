import type { EventModel } from '@vtsuru/api/generated'

export interface VoiceOption {
  label: string
  value: string
  meta?: Record<string, unknown>
}

export interface MimoCustomVoiceInfo {
  id: number
  name: string
  type: 'clone' | 'design'
  description?: string
  directorNote?: string
  audioUrl?: string
  createdAt?: string
}

interface SpeechInfo {
  volume: number
  pitch: number
  rate: number
  voice: string
}

export type SpeechEventKey =
  | 'message'
  | 'gift'
  | 'joinFansClub'
  | 'sc'
  | 'guard'
  | 'enter'
  | 'follow'

export interface QueueItem {
  id: string
  updateAt: number
  combineCount?: number
  eventKey?: SpeechEventKey
  data: EventModel
}

export interface SpokenRecord {
  id: string
  text: string
  uname: string
  eventKey: SpeechEventKey | 'test' | 'broadcast'
  timestamp: number
}

export interface RejectedRecord {
  id: string
  uname: string
  reason: string
  preview: string
  timestamp: number
}

export type ConditionField =
  | 'price'
  | 'count'
  | 'guard_level'
  | 'fans_medal_level'
  | 'message_length'
  | 'message'
  | 'gift_name'

export type ConditionOp = '>=' | '<=' | '==' | 'contains' | 'regex'

export interface TemplateCondition {
  field: ConditionField
  op: ConditionOp
  value: string | number
}

export interface TemplateRule {
  template: string
  conditions: TemplateCondition[]
}

export interface EventTemplateConfig {
  rules: TemplateRule[]
}

interface AzureProviderSettings {
  azureVoice: string
  azureLanguage: string
}

interface CustomApiProviderSettings {
  voiceAPI: string
  voiceAPISchemeType: 'http' | 'https'
  useAPIDirectly: boolean
  splitText: boolean
}

interface MimoProviderSettings {
  mimoVoice: string
  mimoStyleTag: string
  mimoApiKey: string
}

interface ServerVoiceProviderSettings {
  voice: string
  language?: string
}

interface OpenAIProviderSettings {
  baseUrl: string
  apiKey: string
  model: string
  voice: string
  format: 'mp3' | 'opus' | 'aac' | 'flac' | 'wav' | 'pcm'
}

interface CosyVoiceProviderSettings {
  apiKey: string
  model: string
  voice: string
  customVoices: VoiceOption[]
  languageHint: string
}

interface SpeechProvidersMap {
  azure: AzureProviderSettings
  api: CustomApiProviderSettings
  mimo: MimoProviderSettings
  'grok-tts': ServerVoiceProviderSettings
  'qwen-tts': ServerVoiceProviderSettings
  openai: OpenAIProviderSettings
  cosyvoice: CosyVoiceProviderSettings
}

interface TextReplacementRule {
  pattern: string
  replacement: string
  isRegex: boolean
}

export interface SpeechSettings {
  provider: string
  speechInfo: SpeechInfo
  outputDeviceId: string
  combineGiftDelay: number | undefined
  templates: Record<string, EventTemplateConfig>
  providers: SpeechProvidersMap
  enabledEvents: Record<SpeechEventKey, boolean>
  timedBroadcast: {
    enabled: boolean
    intervalMinutes: number
    texts: string[]
  }
  blacklistUsers: string[]
  blacklistKeywords: string[]
  maxTextLength: number
  antiSpamInterval: number
  deduplicateIdentical: boolean
  priorityEvents: string[]
  textReplacements: TextReplacementRule[]
  notificationSound: {
    enabled: boolean
    events: string[]
    volume: number
  }
  queueFullStrategy: 'drop-oldest' | 'reject-new'
  maxQueueSize: number
}

export const DEFAULT_MIMO_VOICE = '冰糖'
export const DEFAULT_COSYVOICE_MODEL = 'cosyvoice-v3-flash'
export const DEFAULT_COSYVOICE_VOICE = 'longanyang'
const DEFAULT_GROK_VOICE = 'eve'
const DEFAULT_QWEN_VOICE = 'longanlingxin'

const INVALID_MIMO_VOICES = new Set([
  '',
  'undefined',
  'null',
  'mimo_default',
  'default_zh',
  'default_en',
])

export function normalizeMimoVoice(voice?: string): string {
  const trimmed = voice?.trim() ?? ''
  return INVALID_MIMO_VOICES.has(trimmed) ? DEFAULT_MIMO_VOICE : trimmed
}

function makeDefaultTemplate(template: string): EventTemplateConfig {
  return { rules: [{ template, conditions: [] }] }
}

export const DEFAULT_TEMPLATES: Record<SpeechEventKey, EventTemplateConfig> = {
  message: makeDefaultTemplate('{name} 说: {message}'),
  gift: makeDefaultTemplate('感谢 {name} 赠送的 {count} 个 {gift_name}'),
  joinFansClub: makeDefaultTemplate('欢迎 {name} 加入粉丝团'),
  sc: makeDefaultTemplate('{name} 发送了醒目留言: {message}'),
  guard: makeDefaultTemplate('感谢 {name} 的 {count} 个月 {guard_level}'),
  enter: makeDefaultTemplate('欢迎 {name} 进入直播间'),
  follow: makeDefaultTemplate('感谢 {name} 关注直播间'),
}

export function createDefaultSpeechSettings(): SpeechSettings {
  return {
    provider: 'local',
    speechInfo: { volume: 1, pitch: 1, rate: 1, voice: '' },
    outputDeviceId: 'default',
    combineGiftDelay: 2,
    templates: structuredClone(DEFAULT_TEMPLATES),
    enabledEvents: {
      message: true,
      gift: true,
      joinFansClub: true,
      sc: true,
      guard: true,
      enter: true,
      follow: true,
    },
    timedBroadcast: { enabled: false, intervalMinutes: 10, texts: [] },
    blacklistUsers: [],
    blacklistKeywords: [],
    maxTextLength: 0,
    antiSpamInterval: 0,
    deduplicateIdentical: true,
    priorityEvents: ['sc', 'guard'],
    textReplacements: [],
    notificationSound: { enabled: false, events: ['sc', 'guard'], volume: 0.5 },
    queueFullStrategy: 'drop-oldest',
    maxQueueSize: 50,
    providers: {
      azure: { azureVoice: 'zh-CN-XiaoxiaoNeural', azureLanguage: 'zh-CN' },
      api: {
        voiceAPI: 'voice.vtsuru.live/voice/bert-vits2?text={{text}}&id=1&format=mp3&streaming=true',
        voiceAPISchemeType: 'https',
        useAPIDirectly: false,
        splitText: false,
      },
      mimo: { mimoVoice: DEFAULT_MIMO_VOICE, mimoStyleTag: '', mimoApiKey: '' },
      'grok-tts': { voice: DEFAULT_GROK_VOICE, language: 'zh' },
      'qwen-tts': { voice: DEFAULT_QWEN_VOICE },
      openai: {
        baseUrl: 'https://api.openai.com',
        apiKey: '',
        model: 'tts-1',
        voice: 'alloy',
        format: 'mp3',
      },
      cosyvoice: {
        apiKey: '',
        model: DEFAULT_COSYVOICE_MODEL,
        voice: DEFAULT_COSYVOICE_VOICE,
        customVoices: [],
        languageHint: 'zh',
      },
    },
  }
}

export const templateConstants = {
  name: { name: '用户名', words: '{name}', regex: /\{\s*name\s*\}/gi },
  message: { name: '弹幕内容', words: '{message}', regex: /\{\s*message\s*\}/gi },
  guard_level: { name: '舰长等级', words: '{guard_level}', regex: /\{\s*guard_level\s*\}/gi },
  guard_num: { name: '上舰数量', words: '{guard_num}', regex: /\{\s*guard_num\s*\}/gi },
  fans_medal_level: {
    name: '粉丝勋章等级',
    words: '{fans_medal_level}',
    regex: /\{\s*fans_medal_level\s*\}/gi,
  },
  price: { name: '价格', words: '{price}', regex: /\{\s*price\s*\}/gi },
  count: { name: '数量', words: '{count}', regex: /\{\s*count\s*\}/gi },
  gift_name: { name: '礼物名称', words: '{gift_name}', regex: /\{\s*gift_name\s*\}/gi },
} as const

export const EVENT_ITEMS: ReadonlyArray<{ key: SpeechEventKey; label: string }> = [
  { key: 'message', label: '弹幕' },
  { key: 'gift', label: '礼物' },
  { key: 'joinFansClub', label: '加入粉丝团' },
  { key: 'sc', label: '醒目留言 (SC)' },
  { key: 'guard', label: '大航海 (上舰)' },
  { key: 'enter', label: '进入直播间' },
  { key: 'follow', label: '关注' },
]

export const CONDITION_FIELDS: ReadonlyArray<{ label: string; value: ConditionField }> = [
  { label: '金额 / 价格', value: 'price' },
  { label: '数量', value: 'count' },
  { label: '舰长等级 (1总督 2提督 3舰长)', value: 'guard_level' },
  { label: '粉丝勋章等级', value: 'fans_medal_level' },
  { label: '消息长度', value: 'message_length' },
  { label: '消息内容', value: 'message' },
  { label: '礼物名称', value: 'gift_name' },
]

export const CONDITION_OPS: ReadonlyArray<{ label: string; value: ConditionOp }> = [
  { label: '>= (大于等于)', value: '>=' },
  { label: '<= (小于等于)', value: '<=' },
  { label: '== (等于)', value: '==' },
  { label: '包含文本', value: 'contains' },
  { label: '正则匹配', value: 'regex' },
]

export const PROVIDER_CARDS: ReadonlyArray<{
  id: string
  name: string
  description: string
  badge?: string
}> = [
  {
    id: 'local',
    name: '本地语音',
    description: '浏览器内置 SpeechSynthesis，零延迟免费',
    badge: '免费',
  },
  {
    id: 'azure',
    name: 'Azure TTS',
    description: '微软神经语音合成，中英日混读自然',
    badge: '推荐',
  },
  {
    id: 'cosyvoice',
    name: 'CosyVoice',
    description: '阿里通义语音，支持系统音色与 DashScope 复刻',
  },
  { id: 'mimo', name: 'MiMo TTS', description: '小米语音合成，支持风格标签与音色克隆/设计' },
  { id: 'grok-tts', name: 'Grok TTS', description: '第三方 Grok 语音渠道' },
  { id: 'qwen-tts', name: '千问 TTS', description: '第三方通义千问语音渠道' },
  { id: 'openai', name: 'OpenAI 兼容', description: '直连兼容 OpenAI /v1/audio/speech 服务' },
  { id: 'api', name: '自定义 API', description: '自定义 HTTP/HTTPS 语音模板接口' },
]

interface LegacyRawSettings {
  templates?: Record<string, EventTemplateConfig>
  danmakuTemplate?: string
  giftTemplate?: string
  scTemplate?: string
  guardTemplate?: string
  enterTemplate?: string
  followTemplate?: string
  enterFilter?: { mode?: string; medalLevel?: number }
  voiceType?: string
  provider?: string
  speechInfo?: Partial<SpeechInfo>
  outputDeviceId?: string
  combineGiftDelay?: number
  providers?: Partial<SpeechProvidersMap>
  azureVoice?: string
  azureLanguage?: string
  voiceAPI?: string
  voiceAPISchemeType?: 'http' | 'https'
  useAPIDirectly?: boolean
  splitText?: boolean
  enabledEvents?: Partial<Record<SpeechEventKey, boolean>>
  timedBroadcast?: Partial<SpeechSettings['timedBroadcast']>
  blacklistUsers?: string[]
  blacklistKeywords?: string[]
  maxTextLength?: number
  antiSpamInterval?: number
  deduplicateIdentical?: boolean
  priorityEvents?: string[]
  textReplacements?: TextReplacementRule[]
  notificationSound?: Partial<SpeechSettings['notificationSound']>
  queueFullStrategy?: 'drop-oldest' | 'reject-new'
  maxQueueSize?: number
}

export function normalizeSpeechSettings(rawInput: unknown): SpeechSettings {
  const defaults = createDefaultSpeechSettings()
  if (!rawInput || typeof rawInput !== 'object') return defaults
  const raw = rawInput as LegacyRawSettings

  let templates = structuredClone(defaults.templates)
  if (raw.templates && typeof raw.templates === 'object') {
    for (const [k, v] of Object.entries(raw.templates)) {
      if (v && Array.isArray(v.rules)) {
        templates[k] = {
          rules: v.rules.map((r) => ({
            template: r.template ?? '',
            conditions: r.conditions ?? [],
          })),
        }
      }
    }
  } else {
    const legacyMap: Record<SpeechEventKey, string | undefined> = {
      message: raw.danmakuTemplate,
      gift: raw.giftTemplate,
      joinFansClub: undefined,
      sc: raw.scTemplate,
      guard: raw.guardTemplate,
      enter: raw.enterTemplate,
      follow: raw.followTemplate,
    }
    for (const [key, tpl] of Object.entries(legacyMap)) {
      if (tpl !== undefined) {
        templates[key] = tpl ? { rules: [{ template: tpl, conditions: [] }] } : { rules: [] }
      }
    }
    const enterRules = templates.enter?.rules
    if (raw.enterFilter && raw.enterFilter.mode !== 'all' && enterRules && enterRules.length > 0) {
      const rule = enterRules[0]
      if (rule) {
        if (raw.enterFilter.mode === 'medal') {
          rule.conditions.push({
            field: 'fans_medal_level',
            op: '>=',
            value: raw.enterFilter.medalLevel || 1,
          })
        } else if (raw.enterFilter.mode === 'guard-3') {
          rule.conditions.push({ field: 'guard_level', op: '>=', value: 3 })
        } else if (raw.enterFilter.mode === 'guard-2') {
          rule.conditions.push({ field: 'guard_level', op: '>=', value: 2 })
        } else if (raw.enterFilter.mode === 'guard-1') {
          rule.conditions.push({ field: 'guard_level', op: '==', value: 1 })
        }
      }
    }
  }

  return {
    provider: raw.provider ?? raw.voiceType ?? defaults.provider,
    speechInfo: {
      ...defaults.speechInfo,
      ...raw.speechInfo,
    },
    outputDeviceId: raw.outputDeviceId ?? defaults.outputDeviceId,
    combineGiftDelay: raw.combineGiftDelay ?? defaults.combineGiftDelay,
    templates,
    enabledEvents: {
      ...defaults.enabledEvents,
      ...raw.enabledEvents,
    },
    timedBroadcast: {
      ...defaults.timedBroadcast,
      ...raw.timedBroadcast,
      texts: Array.isArray(raw.timedBroadcast?.texts) ? raw.timedBroadcast.texts : [],
    },
    blacklistUsers: Array.isArray(raw.blacklistUsers) ? raw.blacklistUsers : [],
    blacklistKeywords: Array.isArray(raw.blacklistKeywords) ? raw.blacklistKeywords : [],
    maxTextLength: raw.maxTextLength ?? defaults.maxTextLength,
    antiSpamInterval: raw.antiSpamInterval ?? defaults.antiSpamInterval,
    deduplicateIdentical: raw.deduplicateIdentical ?? defaults.deduplicateIdentical,
    priorityEvents: Array.isArray(raw.priorityEvents)
      ? raw.priorityEvents
      : defaults.priorityEvents,
    textReplacements: Array.isArray(raw.textReplacements) ? raw.textReplacements : [],
    notificationSound: {
      ...defaults.notificationSound,
      ...raw.notificationSound,
      events: Array.isArray(raw.notificationSound?.events)
        ? raw.notificationSound.events
        : defaults.notificationSound.events,
    },
    queueFullStrategy: raw.queueFullStrategy ?? defaults.queueFullStrategy,
    maxQueueSize: raw.maxQueueSize ?? defaults.maxQueueSize,
    providers: {
      azure: {
        azureVoice:
          raw.providers?.azure?.azureVoice ?? raw.azureVoice ?? defaults.providers.azure.azureVoice,
        azureLanguage:
          raw.providers?.azure?.azureLanguage ??
          raw.azureLanguage ??
          defaults.providers.azure.azureLanguage,
      },
      api: {
        voiceAPI: raw.providers?.api?.voiceAPI ?? raw.voiceAPI ?? defaults.providers.api.voiceAPI,
        voiceAPISchemeType:
          raw.providers?.api?.voiceAPISchemeType ??
          raw.voiceAPISchemeType ??
          defaults.providers.api.voiceAPISchemeType,
        useAPIDirectly:
          raw.providers?.api?.useAPIDirectly ??
          raw.useAPIDirectly ??
          defaults.providers.api.useAPIDirectly,
        splitText:
          raw.providers?.api?.splitText ?? raw.splitText ?? defaults.providers.api.splitText,
      },
      mimo: {
        ...defaults.providers.mimo,
        ...raw.providers?.mimo,
        mimoVoice: normalizeMimoVoice(raw.providers?.mimo?.mimoVoice),
      },
      'grok-tts': {
        ...defaults.providers['grok-tts'],
        ...raw.providers?.['grok-tts'],
      },
      'qwen-tts': {
        ...defaults.providers['qwen-tts'],
        ...raw.providers?.['qwen-tts'],
      },
      openai: {
        ...defaults.providers.openai,
        ...raw.providers?.openai,
      },
      cosyvoice: {
        ...defaults.providers.cosyvoice,
        ...raw.providers?.cosyvoice,
        customVoices: Array.isArray(raw.providers?.cosyvoice?.customVoices)
          ? raw.providers.cosyvoice.customVoices
          : [],
      },
    },
  }
}
