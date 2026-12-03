import { normalizeMimoVoice, type MimoTtsSettings } from '@vtsuru/shared'

import { unwrapOk } from './client'
import type { ResponseMimoCustomVoice } from './generated/model'
import {
  getApiTtsMimoVoicesCustom,
  getGetApiTtsMimoCustomUrl,
  getGetApiTtsMimoUrl,
} from './generated/tts/tts'
import { ttsAudioUrl, type HostedSpeechAudio } from './tts-audio'

const endpoint = 'https://api.xiaomimimo.com/v1/chat/completions'
const customPrefix = 'custom:'

export async function fetchMimoCustomVoices(
  signal?: AbortSignal,
): Promise<ResponseMimoCustomVoice[]> {
  return unwrapOk(await getApiTtsMimoVoicesCustom({ signal }), '加载 MiMo 自定义音色失败') ?? []
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

async function referenceAudio(
  url: string,
  fetcher: Fetcher,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetcher(url, { signal })
  if (!response.ok) throw new Error('拉取参考音频失败')
  const blob = await response.blob()
  const mime = blob.type || (new URL(url).pathname.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return `data:${mime};base64,${btoa(binary)}`
}

async function customVoiceBody(
  text: string,
  voice: ResponseMimoCustomVoice,
  fetcher: Fetcher,
  signal?: AbortSignal,
) {
  if (voice.type === 'design') {
    if (!voice.description) throw new Error('自定义音色描述为空')
    return {
      model: 'mimo-v2.5-tts-voicedesign',
      messages: [
        {
          role: 'user',
          content: [voice.description, voice.directorNote].filter(Boolean).join('\n'),
        },
        { role: 'assistant', content: text },
      ],
      audio: { format: 'wav' },
    }
  }
  if (!voice.audioUrl) throw new Error('自定义复刻音色缺少音频 URL')
  return {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [
      ...(voice.directorNote ? [{ role: 'user', content: voice.directorNote }] : []),
      { role: 'assistant', content: text },
    ],
    audio: { format: 'wav', voice: await referenceAudio(voice.audioUrl, fetcher, signal) },
  }
}

export async function synthesizeMimoTts(
  text: string,
  settings: MimoTtsSettings,
  options: {
    accountToken?: string | null
    customVoices?: ResponseMimoCustomVoice[]
    fetcher?: Fetcher
    signal?: AbortSignal
  } = {},
): Promise<HostedSpeechAudio> {
  const { accountToken, customVoices, fetcher = fetch, signal } = options
  signal?.throwIfAborted()
  const voice = normalizeMimoVoice(settings.mimoVoice)
  const voiceId = voice.startsWith(customPrefix) ? Number(voice.slice(customPrefix.length)) : null
  const apiKey = settings.mimoApiKey.trim()
  if (!apiKey) {
    const path =
      voiceId === null
        ? getGetApiTtsMimoUrl({ text, voice, styleTag: settings.mimoStyleTag || undefined })
        : getGetApiTtsMimoCustomUrl({ text, voiceId })
    return { kind: 'url', url: ttsAudioUrl(path, accountToken) }
  }

  let body
  if (voiceId === null) {
    body = {
      model: 'mimo-v2.5-tts',
      messages: [{ role: 'assistant', content: `${settings.mimoStyleTag}${text}` }],
      audio: { format: 'wav', voice },
    }
  } else {
    const match = (customVoices ?? (await fetchMimoCustomVoices(signal))).find(
      ({ id }) => id === voiceId,
    )
    if (!match) throw new Error(`未找到 MiMo 自定义音色 (id=${voiceId})`)
    body = await customVoiceBody(text, match, fetcher, signal)
  }

  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      result?.error?.message || result?.message || `MiMo 请求失败: ${response.status}`,
    )
  }
  const audioData = result?.choices?.[0]?.message?.audio?.data
  if (typeof audioData !== 'string' || !audioData) throw new Error('MiMo 响应中无音频数据')
  return {
    kind: 'blob',
    blob: new Blob([Uint8Array.from(atob(audioData), (c) => c.charCodeAt(0))], {
      type: 'audio/wav',
    }),
  }
}
