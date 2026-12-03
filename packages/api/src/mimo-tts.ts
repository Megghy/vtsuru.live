import { normalizeMimoVoice, type MimoTtsSettings, type MimoVoiceDraft } from '@vtsuru/shared'

import { unwrapOk } from './client'
import type { ResponseMimoCustomVoice } from './generated/model'
import {
  deleteApiTtsMimoVoicesCustomId,
  getApiTtsMimoVoicesCustom,
  getGetApiTtsMimoCustomUrl,
  getGetApiTtsMimoUrl,
  postApiTtsMimoPreview,
  postApiTtsMimoVoicesCustom,
  putApiTtsMimoVoicesCustomId,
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

export async function saveMimoCustomVoice(draft: MimoVoiceDraft, id?: number): Promise<void> {
  if (id === undefined) {
    unwrapOk(await postApiTtsMimoVoicesCustom(draft), '创建 MiMo 自定义音色失败')
    return
  }
  const { description, directorNote, audioFile } = draft
  unwrapOk(
    await putApiTtsMimoVoicesCustomId(id, { description, directorNote, audioFile }),
    '更新 MiMo 自定义音色失败',
  )
}

export async function removeMimoCustomVoice(id: number): Promise<void> {
  unwrapOk(await deleteApiTtsMimoVoicesCustomId(id), '删除 MiMo 自定义音色失败')
}

async function encodeAudio(blob: Blob, filename: string): Promise<string> {
  const mime = /\.mp3(?:$|[?#])/i.test(filename) ? 'audio/mpeg' : 'audio/wav'
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return `data:${mime};base64,${btoa(binary)}`
}

async function referenceAudio(
  url: string,
  fetcher: Fetcher,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetcher(url, { signal })
  if (!response.ok) throw new Error('拉取参考音频失败')
  return encodeAudio(await response.blob(), url)
}

async function customVoiceBody(
  text: string,
  voice: Pick<ResponseMimoCustomVoice, 'type' | 'description' | 'directorNote' | 'audioUrl'>,
  fetcher: Fetcher,
  signal?: AbortSignal,
  audioFile?: File,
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
  const audio = audioFile
    ? await encodeAudio(audioFile, audioFile.name)
    : voice.audioUrl && (await referenceAudio(voice.audioUrl, fetcher, signal))
  if (!audio) throw new Error('请选择参考音频')
  return {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [
      ...(voice.directorNote ? [{ role: 'user', content: voice.directorNote }] : []),
      { role: 'assistant', content: text },
    ],
    audio: { format: 'wav', voice: audio },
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

  return { kind: 'blob', blob: await requestMimoAudio(apiKey, body, fetcher, signal) }
}

export async function previewMimoCustomVoice(
  text: string,
  draft: MimoVoiceDraft,
  options: { apiKey: string; fetcher?: Fetcher; signal?: AbortSignal },
): Promise<Blob> {
  const { apiKey, fetcher = fetch, signal } = options
  if (!apiKey.trim()) {
    const { type, description, directorNote, audioFile } = draft
    const audio = await postApiTtsMimoPreview(
      { text, type, description, directorNote, audioFile },
      { signal },
    )
    if (!(audio instanceof Blob) || !audio.size) throw new Error('试听服务未返回音频')
    return audio
  }
  const body = await customVoiceBody(text, draft, fetcher, signal, draft.audioFile)
  return requestMimoAudio(apiKey.trim(), body, fetcher, signal)
}

async function requestMimoAudio(
  apiKey: string,
  body: object,
  fetcher: Fetcher,
  signal?: AbortSignal,
): Promise<Blob> {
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
  return new Blob([Uint8Array.from(atob(audioData), (c) => c.charCodeAt(0))], { type: 'audio/wav' })
}
