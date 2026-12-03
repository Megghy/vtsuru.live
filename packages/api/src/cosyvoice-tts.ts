import { DEFAULT_COSYVOICE_TTS, type CosyVoiceOption, type CosyVoiceSettings } from '@vtsuru/shared'

import { synthesizeTtsAudio } from './tts-audio'

const baseUrl = 'https://dashscope.aliyuncs.com/api/v1/services/audio/tts'
type Fetcher = (url: string, init: RequestInit) => Promise<Response>

function directRequest(apiKey: string, body: object, signal?: AbortSignal): RequestInit {
  return {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  }
}

export async function listCosyVoiceCustomVoices(
  apiKey: string,
  fetcher: Fetcher = fetch,
): Promise<CosyVoiceOption[]> {
  const request = directRequest(apiKey, {
    model: 'voice-enrollment',
    input: { action: 'list_voice', page_size: 100, page_index: 0 },
  })
  const response = await fetcher(`${baseUrl}/customization`, request)
  const payload = await response.json()
  if (!response.ok || payload.code) {
    throw new Error(payload.message || payload.code || `拉取自定义音色失败: ${response.status}`)
  }
  const voices = payload.output?.voice_list
  if (!Array.isArray(voices)) throw new Error('阿里云未返回音色目录')
  return voices
    .filter(
      (v: { voice_id?: string; status?: string }) =>
        typeof v?.voice_id === 'string' &&
        v.voice_id.length > 0 &&
        (!v.status || v.status === 'OK'),
    )
    .map((v: { voice_id: string; target_model?: string; status?: string }) => ({
      label: `${v.voice_id}${v.target_model ? ` (${v.target_model})` : ''}`,
      value: v.voice_id,
      meta: { type: 'custom', status: v.status, targetModel: v.target_model },
    }))
}

function readAudioChunks(stream: string): Uint8Array<ArrayBuffer>[] {
  return stream.split('\n').flatMap((line) => {
    if (!line.startsWith('data:')) return []
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') return []
    const event = JSON.parse(data)
    if (event.code) throw new Error(event.message || event.code)
    const chunk = event.output?.audio?.data
    return typeof chunk === 'string' && chunk
      ? [Uint8Array.from(atob(chunk), (value) => value.charCodeAt(0))]
      : []
  })
}

export async function synthesizeCosyVoiceTts(
  text: string,
  settings: CosyVoiceSettings,
  tuning: { rate: number; pitch: number },
  options: { accountToken?: string | null; signal?: AbortSignal; fetcher?: Fetcher } = {},
): Promise<Blob> {
  const { accountToken, signal, fetcher = fetch } = options
  signal?.throwIfAborted()
  const model = settings.model || DEFAULT_COSYVOICE_TTS.model
  const voice = settings.voice || DEFAULT_COSYVOICE_TTS.voice
  const rate = Math.min(2, Math.max(0.5, tuning.rate))
  const pitch = Math.min(2, Math.max(0.5, tuning.pitch))
  const languageHints = settings.languageHint ? [settings.languageHint] : undefined
  const apiKey = settings.apiKey.trim()
  if (!apiKey) {
    return synthesizeTtsAudio(
      { provider: 'cosyvoice', text, model, voice, rate, pitch, languageHints, streaming: true },
      accountToken,
      signal,
    )
  }
  const request = directRequest(
    apiKey,
    {
      model,
      input: {
        text,
        voice,
        format: 'mp3',
        sample_rate: 24000,
        rate,
        pitch,
        language_hints: languageHints,
      },
    },
    signal,
  )
  const response = await fetcher(`${baseUrl}/SpeechSynthesizer`, {
    ...request,
    headers: { ...request.headers, 'X-DashScope-SSE': 'enable' },
  })
  if (!response.ok) throw new Error(`CosyVoice 请求失败: ${response.status}`)
  const chunks = readAudioChunks(await response.text())
  if (!chunks.length) throw new Error('CosyVoice 响应中无音频数据')
  return new Blob(chunks, { type: 'audio/mpeg' })
}
