export type TranscriptionProvider = 'vtsuru' | 'tencent' | 'openai'

export type TranscriptionInputSource = 'microphone' | 'stream'

export type VtsuruTranscriptionModel = 'dual' | 'sensevoice'

const SENSEVOICE_ONLY_LANGUAGES = new Set(['ja', 'jp', 'yue', 'zh-hk', 'ko'])

export function resolveVtsuruModelForLanguage(language?: string): VtsuruTranscriptionModel {
  const normalized = language?.trim().toLowerCase()
  if (normalized && SENSEVOICE_ONLY_LANGUAGES.has(normalized)) {
    return 'sensevoice'
  }
  return 'dual'
}

export interface TranscriptionProfileBase {
  id: string
  name: string
  provider: TranscriptionProvider
  language: string
  hotwords: string[]
}

export interface VtsuruTranscriptionProfile extends TranscriptionProfileBase {
  provider: 'vtsuru'
  model: VtsuruTranscriptionModel
}

export interface TencentTranscriptionProfile extends TranscriptionProfileBase {
  provider: 'tencent'
  engineModelType: string
  appId: string
  secretId: string
  secretKey: string
}

export interface OpenAITranscriptionProfile extends TranscriptionProfileBase {
  provider: 'openai'
  model: string
  apiKey: string
  baseUrl: string
}

export type TranscriptionProfile =
  | VtsuruTranscriptionProfile
  | TencentTranscriptionProfile
  | OpenAITranscriptionProfile

export interface TranscriptionSettings {
  activeProfileId: string
  profiles: TranscriptionProfile[]
  inputSource?: TranscriptionInputSource
  microphoneDeviceId?: string
  autoStartOnLive?: boolean
  syncObsSubtitle?: boolean
  obsSubtitleChannel?: string
  customFfmpegPath?: string
}

export type TranscriptionPhase =
  | 'idle'
  | 'resolving_stream'
  | 'connecting_provider'
  | 'starting_microphone'
  | 'starting_ffmpeg'
  | 'running'
  | 'reconnecting'
  | 'stopping'
  | 'error'

export interface TranscriptionStatus {
  running: boolean
  phase: TranscriptionPhase
  provider?: string
  inputSource?: TranscriptionInputSource
  microphoneLabel?: string
  roomId?: number
  canonicalRoomId?: number
  sourceProtocol?: string
  sourceFormat?: string
  message?: string
}

export interface TranscriptSegment {
  sequence: number
  startMs: number
  endMs: number
  text: string
  speaker?: string
}

export interface TranscriptSession {
  id: string
  liveId: string
  provider: TranscriptionProvider
  model: string
  language: string
  startedAt: number
  endedAt?: number
}

export interface TranscriptSegmentPage {
  segments: (TranscriptSegment & { sessionId: string })[]
  page: number
  pageSize: number
  total: number
  more: boolean
}
