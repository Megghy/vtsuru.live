export const OPENAI_TTS_FORMATS = ['mp3', 'opus', 'aac', 'flac', 'wav', 'pcm'] as const
export const OPENAI_TTS_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'] as const

export interface OpenAiTtsSettings {
  baseUrl: string
  apiKey: string
  model: string
  voice: string
  format: (typeof OPENAI_TTS_FORMATS)[number]
}

export const DEFAULT_OPENAI_TTS: OpenAiTtsSettings = {
  baseUrl: 'https://api.openai.com',
  apiKey: '',
  model: 'tts-1',
  voice: 'alloy',
  format: 'mp3',
}
