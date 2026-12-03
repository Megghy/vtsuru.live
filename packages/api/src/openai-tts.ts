import { DEFAULT_OPENAI_TTS, type OpenAiTtsSettings } from '@vtsuru/shared'

function speechEndpoint(address: string): URL {
  const url = new URL(address.trim() || DEFAULT_OPENAI_TTS.baseUrl)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('请填写有效的 HTTP 或 HTTPS 服务地址')
  }
  const path = url.pathname.replace(/\/+$/, '')
  url.pathname = `${path.endsWith('/v1') ? path : `${path}/v1`}/audio/speech`
  return url
}

function pcmToWave(pcm: ArrayBuffer): Blob {
  if (!pcm.byteLength || pcm.byteLength % 2) throw new Error('PCM 音频数据不完整')
  const header = new ArrayBuffer(44)
  const view = new DataView(header)
  view.setUint32(0, 0x52494646)
  view.setUint32(4, 36 + pcm.byteLength, true)
  view.setUint32(8, 0x57415645)
  view.setUint32(12, 0x666d7420)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 24_000, true)
  view.setUint32(28, 48_000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  view.setUint32(36, 0x64617461)
  view.setUint32(40, pcm.byteLength, true)
  return new Blob([header, pcm], { type: 'audio/wav' })
}

export async function synthesizeOpenAiTts(
  text: string,
  settings: OpenAiTtsSettings,
  rate: number,
  options: {
    signal?: AbortSignal
    fetcher?: (url: URL, request: RequestInit) => Promise<Response>
  } = {},
): Promise<Blob> {
  const key = settings.apiKey.trim()
  if (!key) throw new Error('请填写 OpenAI API Key')
  const { signal, fetcher = fetch } = options
  const response = await fetcher(speechEndpoint(settings.baseUrl), {
    method: 'POST',
    signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.model.trim() || DEFAULT_OPENAI_TTS.model,
      input: text,
      voice: settings.voice.trim() || DEFAULT_OPENAI_TTS.voice,
      response_format: settings.format,
      speed: Math.min(4, Math.max(0.25, rate)),
    }),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const message = body?.error?.message
    throw new Error(
      typeof message === 'string' ? message : `OpenAI TTS 请求失败（HTTP ${response.status}）`,
    )
  }
  if (settings.format === 'pcm') return pcmToWave(await response.arrayBuffer())
  const audio = await response.blob()
  if (!audio.size) throw new Error('OpenAI TTS 未返回音频')
  return audio
}
