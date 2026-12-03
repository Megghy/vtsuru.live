import { getDefaultAuthSession } from './auth'
import { ApiHttpError } from './client'
import { getDefaultApiEndpoints } from './endpoints'
import type { TtsSynthesizeRequest } from './generated/model'
import { getApiTtsVoices, getGetApiTtsAzureUrl, postApiTtsSynthesize } from './generated/tts/tts'

export const HOSTED_SPEECH_DEFAULTS = {
  azure: { voice: 'zh-CN-XiaoxiaoNeural', language: 'zh-CN' },
  'grok-tts': { voice: 'eve', language: 'zh' },
  'qwen-tts': { voice: 'longanlingxin', language: '' },
}

export type HostedSpeechProvider = keyof typeof HOSTED_SPEECH_DEFAULTS

export function isHostedSpeechProvider(provider: string): provider is HostedSpeechProvider {
  return Object.hasOwn(HOSTED_SPEECH_DEFAULTS, provider)
}

export function ttsAudioUrl(path: string, accountToken?: string | null): string {
  const url = new URL(path, getDefaultApiEndpoints().origin)
  const token = accountToken || getDefaultAuthSession().token
  if (token) url.searchParams.set('token', token)
  return url.toString()
}

function authorization(accountToken?: string | null): Record<string, string> {
  return accountToken ? { Authorization: `Bearer ${accountToken}` } : {}
}

function synthesisError(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  if ('details' in value && typeof value.details === 'string') return value.details
  if ('error' in value && typeof value.error === 'string') return value.error
  if ('message' in value && typeof value.message === 'string') return value.message
}

export async function fetchTtsVoiceCatalog(
  provider: string,
  accountToken?: string | null,
  signal?: AbortSignal,
) {
  return getApiTtsVoices({ provider }, { headers: authorization(accountToken), signal })
}

export async function synthesizeTtsAudio(
  request: TtsSynthesizeRequest,
  accountToken?: string | null,
  signal?: AbortSignal,
): Promise<Blob> {
  try {
    const audio = await postApiTtsSynthesize(request, {
      headers: authorization(accountToken),
      signal,
    })
    if (audio instanceof Blob) return audio
    throw new Error(synthesisError(audio) ?? 'TTS 服务未返回音频')
  } catch (error) {
    if (error instanceof ApiHttpError) {
      throw new Error(synthesisError(error.body) ?? error.message, { cause: error })
    }
    throw error
  }
}

export type HostedSpeechAudio = { kind: 'url'; url: string } | { kind: 'blob'; blob: Blob }

export async function synthesizeHostedSpeech(
  request: {
    provider: HostedSpeechProvider
    text: string
    voice: string
    language?: string
    rate: number
    pitch: number
  },
  accountToken?: string | null,
  signal?: AbortSignal,
): Promise<HostedSpeechAudio> {
  signal?.throwIfAborted()
  const { provider, text, rate, pitch } = request
  const defaults = HOSTED_SPEECH_DEFAULTS[provider]
  const voice = request.voice || defaults.voice
  const language = request.language || defaults.language || undefined
  if (provider === 'azure') {
    return {
      kind: 'url',
      url: ttsAudioUrl(
        getGetApiTtsAzureUrl({ text, voice, language, rate, pitch, streaming: true }),
        accountToken,
      ),
    }
  }
  const timeout = AbortSignal.timeout(65_000)
  const blob = await synthesizeTtsAudio(
    { provider, text, voice, language, rate, pitch: 1, streaming: false },
    accountToken,
    signal ? AbortSignal.any([signal, timeout]) : timeout,
  )
  return { kind: 'blob', blob }
}
