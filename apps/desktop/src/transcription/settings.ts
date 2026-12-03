interface ProfileBase {
  id: string
  name: string
  language: string
  hotwords: string[]
}

export interface TencentTranscriptionProfile extends ProfileBase {
  provider: 'tencent'
  engineModelType: string
  appId: string
  secretId: string
  secretKey: string
}

export interface OpenAITranscriptionProfile extends ProfileBase {
  provider: 'openai'
  model: string
  apiKey: string
  baseUrl: string
}

export type TranscriptionProfile = TencentTranscriptionProfile | OpenAITranscriptionProfile

export interface TranscriptionSettings {
  activeProfileId: string
  profiles: TranscriptionProfile[]
  syncObsSubtitle: boolean
  obsSubtitleChannel: string
  customFfmpegPath: string
}

export function createProfile(provider: TranscriptionProfile['provider']): TranscriptionProfile {
  const base = { id: crypto.randomUUID(), hotwords: [] }
  return provider === 'tencent'
    ? {
        ...base,
        provider,
        name: '腾讯云实时转写',
        language: 'zh-CN',
        engineModelType: '16k_zh',
        appId: '',
        secretId: '',
        secretKey: '',
      }
    : {
        ...base,
        provider,
        name: 'OpenAI 实时转写',
        language: 'zh',
        model: 'gpt-live-transcribe',
        apiKey: '',
        baseUrl: 'wss://api.openai.com/v1/realtime',
      }
}

export function profileModel(profile: TranscriptionProfile): string {
  return profile.provider === 'tencent' ? profile.engineModelType : profile.model
}

export function validateProfile(profile: TranscriptionProfile): void {
  if (
    profile.provider === 'tencent' &&
    (!profile.appId || !profile.secretId || !profile.secretKey)
  ) {
    throw new Error('请填写完整的腾讯云凭据')
  }
  if (profile.provider === 'openai' && !profile.apiKey) throw new Error('请填写 OpenAI API Key')
}
