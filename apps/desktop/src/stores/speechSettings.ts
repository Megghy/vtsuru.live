import {
  HOSTED_SPEECH_DEFAULTS,
  isHostedSpeechProvider,
  type HostedSpeechProvider,
} from '@vtsuru/api'
import {
  DEFAULT_COSYVOICE_TTS,
  DEFAULT_MIMO_TTS,
  DEFAULT_OPENAI_TTS,
  normalizeMimoVoice,
  type CosyVoiceSettings,
  type MimoTtsSettings,
  type OpenAiTtsSettings,
} from '@vtsuru/shared'

import { desktopKvGet, readPreviousDesktopKv } from '../tauri/storage'
import { singleRule, SPEECH_EVENTS, type SpeechEvent, type SpeechPolicy } from './speechRules'

type DesktopSpeechProvider =
  | 'browser'
  | 'custom-api'
  | 'cosyvoice'
  | 'mimo'
  | 'openai'
  | HostedSpeechProvider
type HostedVoiceSettings = Record<HostedSpeechProvider, { voice: string; language: string }>

export interface SpeechSettings extends SpeechPolicy {
  enabled: boolean
  provider: DesktopSpeechProvider
  hostedVoices: HostedVoiceSettings
  cosyvoice: CosyVoiceSettings
  mimo: MimoTtsSettings
  openai: OpenAiTtsSettings
  voiceName: string
  rate: number
  pitch: number
  volume: number
  customApiUrl: string
  outputDeviceId: string
  combineGiftDelay: number
  timedBroadcast: { enabled: boolean; intervalMinutes: number; texts: string[] }
  notificationSound: { enabled: boolean; events: SpeechEvent[]; volume: number }
}

export const SPEECH_KEY = 'Setting.Speech'
export const MIN_BROADCAST_MINUTES = 1
export const MAX_BROADCAST_MINUTES = 1440
export const MAX_GIFT_COMBINE_SECONDS = 60
export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  enabled: false,
  provider: 'browser',
  hostedVoices: HOSTED_SPEECH_DEFAULTS,
  cosyvoice: DEFAULT_COSYVOICE_TTS,
  mimo: DEFAULT_MIMO_TTS,
  openai: DEFAULT_OPENAI_TTS,
  voiceName: '',
  rate: 1.05,
  pitch: 1,
  volume: 0.9,
  customApiUrl: '',
  outputDeviceId: 'default',
  combineGiftDelay: 0,
  timedBroadcast: { enabled: false, intervalMinutes: 10, texts: [] },
  notificationSound: { enabled: false, events: ['sc', 'guard'], volume: 0.5 },
  enabledEvents: {
    message: true,
    gift: true,
    joinFansClub: true,
    sc: true,
    guard: true,
    enter: false,
    follow: false,
  },
  templates: {
    message: singleRule('{name} 说 {message}'),
    gift: singleRule('感谢 {name} 赠送的 {count} 个 {gift_name}'),
    joinFansClub: singleRule('欢迎 {name} 加入粉丝团'),
    sc: singleRule('{name} 发送 {price} 元醒目留言 {message}'),
    guard: singleRule('感谢 {name} 开通 {gift}'),
    enter: singleRule('欢迎 {name} 来到直播间'),
    follow: singleRule('感谢 {name} 关注直播间'),
  },
  blacklistUsers: [],
  blacklistKeywords: [],
  textReplacements: [],
  minGiftPrice: 1,
  maxTextLength: 0,
  antiSpamInterval: 0,
  deduplicateIdentical: true,
  priorityEvents: ['sc', 'guard'],
  maxQueueSize: 50,
  queueFullStrategy: 'drop-oldest',
}

type LegacyFlatSettings = {
  readDanmaku?: boolean
  readGift?: boolean
  readSc?: boolean
  readGuard?: boolean
  readEnter?: boolean
  readFollow?: boolean
  danmakuTemplate?: string
  giftTemplate?: string
  scTemplate?: string
  guardTemplate?: string
  enterTemplate?: string
  followTemplate?: string
  blockWords?: string[]
  voiceType?: string
  azureVoice?: string
  azureLanguage?: string
  providers?: {
    azure?: { azureVoice?: string; azureLanguage?: string }
    'grok-tts'?: Partial<HostedVoiceSettings['grok-tts']>
    'qwen-tts'?: Partial<HostedVoiceSettings['qwen-tts']>
    cosyvoice?: Partial<CosyVoiceSettings>
    mimo?: Partial<MimoTtsSettings>
    openai?: Partial<OpenAiTtsSettings>
    api?: { voiceAPI?: string; voiceAPISchemeType?: 'http' | 'https'; useAPIDirectly?: boolean }
  }
  voiceAPI?: string
  voiceAPISchemeType?: 'http' | 'https'
  useAPIDirectly?: boolean
}
type StoredSpeechSettings = Partial<
  Omit<
    SpeechSettings,
    | 'provider'
    | 'hostedVoices'
    | 'cosyvoice'
    | 'mimo'
    | 'openai'
    | 'templates'
    | 'enabledEvents'
    | 'timedBroadcast'
    | 'notificationSound'
  >
> &
  LegacyFlatSettings & {
    provider?: string
    hostedVoices?: Partial<HostedVoiceSettings>
    cosyvoice?: Partial<CosyVoiceSettings>
    mimo?: Partial<MimoTtsSettings>
    openai?: Partial<OpenAiTtsSettings>
    templates?: Partial<SpeechSettings['templates']>
    enabledEvents?: Partial<SpeechSettings['enabledEvents']>
    timedBroadcast?: Partial<SpeechSettings['timedBroadcast']>
    notificationSound?: Partial<Omit<SpeechSettings['notificationSound'], 'events'>> & {
      events?: string[]
    }
    speechInfo?: { voice?: string; rate?: number; pitch?: number; volume?: number }
  }

const legacyFields = [
  ['message', 'readDanmaku', 'danmakuTemplate'],
  ['gift', 'readGift', 'giftTemplate'],
  ['sc', 'readSc', 'scTemplate'],
  ['guard', 'readGuard', 'guardTemplate'],
  ['enter', 'readEnter', 'enterTemplate'],
  ['follow', 'readFollow', 'followTemplate'],
] as const satisfies ReadonlyArray<
  readonly [SpeechEvent, keyof LegacyFlatSettings, keyof LegacyFlatSettings]
>

function migrateProvider(saved: StoredSpeechSettings, fromVue: boolean): DesktopSpeechProvider {
  const provider = (fromVue ? (saved.voiceType ?? saved.provider) : saved.provider) ?? ''
  if (provider === 'api' || provider === 'custom-api') return 'custom-api'
  if (provider === 'cosyvoice' || provider === 'mimo' || provider === 'openai') return provider
  return isHostedSpeechProvider(provider) ? provider : 'browser'
}

function migrateHostedVoices(saved: StoredSpeechSettings): HostedVoiceSettings {
  const defaults = HOSTED_SPEECH_DEFAULTS
  return {
    azure: saved.hostedVoices?.azure ?? {
      voice: saved.providers?.azure?.azureVoice ?? saved.azureVoice ?? defaults.azure.voice,
      language:
        saved.providers?.azure?.azureLanguage ?? saved.azureLanguage ?? defaults.azure.language,
    },
    'grok-tts': saved.hostedVoices?.['grok-tts'] ?? {
      ...defaults['grok-tts'],
      ...saved.providers?.['grok-tts'],
    },
    'qwen-tts': saved.hostedVoices?.['qwen-tts'] ?? {
      ...defaults['qwen-tts'],
      ...saved.providers?.['qwen-tts'],
    },
  }
}

function migrateCustomUrl(saved: StoredSpeechSettings): string {
  if (saved.customApiUrl !== undefined) return saved.customApiUrl
  const api = saved.providers?.api
  const address = (api?.voiceAPI ?? saved.voiceAPI)?.trim()
  if (!address) return ''
  const scheme = api?.voiceAPISchemeType ?? saved.voiceAPISchemeType
  const direct = api?.useAPIDirectly ?? saved.useAPIDirectly
  if (scheme === 'https') return `https://${address.replace(/^https?:\/\//, '')}`
  const http = `http://${address.replace(/^https?:\/\//, '')}`
  return direct ? http : `https://fetch.vtsuru.live/${http}`
}

export function migrateSpeechSettings(
  saved: StoredSpeechSettings,
  fromVue = false,
): SpeechSettings {
  const defaults = DEFAULT_SPEECH_SETTINGS
  const mimo = { ...DEFAULT_MIMO_TTS, ...saved.providers?.mimo, ...saved.mimo }
  const templates = { ...defaults.templates, ...saved.templates }
  const enabledEvents = { ...defaults.enabledEvents, ...saved.enabledEvents }
  for (const [event, enabledKey, templateKey] of legacyFields) {
    if (saved[enabledKey] !== undefined) enabledEvents[event] = saved[enabledKey]
    if (saved[templateKey] !== undefined) templates[event] = singleRule(saved[templateKey])
  }
  return {
    enabled: saved.enabled ?? defaults.enabled,
    provider: migrateProvider(saved, fromVue),
    hostedVoices: migrateHostedVoices(saved),
    cosyvoice: { ...DEFAULT_COSYVOICE_TTS, ...saved.providers?.cosyvoice, ...saved.cosyvoice },
    mimo: { ...mimo, mimoVoice: normalizeMimoVoice(mimo.mimoVoice) },
    openai: { ...DEFAULT_OPENAI_TTS, ...saved.providers?.openai, ...saved.openai },
    customApiUrl: migrateCustomUrl(saved),
    outputDeviceId: saved.outputDeviceId || defaults.outputDeviceId,
    combineGiftDelay: Math.min(
      MAX_GIFT_COMBINE_SECONDS,
      Math.max(0, saved.combineGiftDelay ?? (fromVue ? 2 : defaults.combineGiftDelay)),
    ),
    timedBroadcast: {
      ...defaults.timedBroadcast,
      ...saved.timedBroadcast,
      intervalMinutes: Math.max(
        MIN_BROADCAST_MINUTES,
        Math.min(
          MAX_BROADCAST_MINUTES,
          Math.round(
            saved.timedBroadcast?.intervalMinutes ?? defaults.timedBroadcast.intervalMinutes,
          ),
        ),
      ),
    },
    notificationSound: {
      enabled: saved.notificationSound?.enabled ?? defaults.notificationSound.enabled,
      events: (saved.notificationSound?.events ?? defaults.notificationSound.events).filter(
        (event): event is SpeechEvent => Object.hasOwn(SPEECH_EVENTS, event),
      ),
      volume: Math.min(
        1,
        Math.max(0, saved.notificationSound?.volume ?? defaults.notificationSound.volume),
      ),
    },
    voiceName: saved.voiceName ?? saved.speechInfo?.voice ?? defaults.voiceName,
    rate: saved.rate ?? saved.speechInfo?.rate ?? defaults.rate,
    pitch: saved.pitch ?? saved.speechInfo?.pitch ?? defaults.pitch,
    volume: saved.volume ?? saved.speechInfo?.volume ?? defaults.volume,
    templates,
    enabledEvents,
    blacklistUsers: saved.blacklistUsers ?? defaults.blacklistUsers,
    blacklistKeywords: saved.blacklistKeywords ?? saved.blockWords ?? defaults.blacklistKeywords,
    textReplacements: saved.textReplacements ?? defaults.textReplacements,
    minGiftPrice: saved.minGiftPrice ?? (fromVue ? 0 : defaults.minGiftPrice),
    maxTextLength: saved.maxTextLength ?? defaults.maxTextLength,
    antiSpamInterval: saved.antiSpamInterval ?? defaults.antiSpamInterval,
    deduplicateIdentical: saved.deduplicateIdentical ?? defaults.deduplicateIdentical,
    priorityEvents: saved.priorityEvents ?? defaults.priorityEvents,
    maxQueueSize: Math.max(
      1,
      Math.min(200, Math.round(saved.maxQueueSize || defaults.maxQueueSize)),
    ),
    queueFullStrategy: saved.queueFullStrategy ?? defaults.queueFullStrategy,
  }
}

export async function readSpeechSettings() {
  const saved = await desktopKvGet<StoredSpeechSettings>(SPEECH_KEY)
  if (saved) return migrateSpeechSettings(saved)
  const previous = await readPreviousDesktopKv<StoredSpeechSettings>('vtsuru:setting:speech')
  return previous ? migrateSpeechSettings(previous, true) : DEFAULT_SPEECH_SETTINGS
}
