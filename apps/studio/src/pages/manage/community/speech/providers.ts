import { getDefaultApiClient, getDefaultApiEndpoints, getDefaultAuthSession } from '@vtsuru/api'
import EasySpeech from 'easy-speech'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'

import {
  DEFAULT_COSYVOICE_MODEL,
  DEFAULT_COSYVOICE_VOICE,
  normalizeMimoVoice,
  type MimoCustomVoiceInfo,
  type SpeechSettings,
  type VoiceOption,
} from './types'

const FETCH_PROXY_URL = 'https://fetch.vtsuru.live/'
const DASH_SCOPE_TTS_ENDPOINT =
  'https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer'
const DASH_SCOPE_CUSTOMIZATION_ENDPOINT =
  'https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization'
const MIMO_CHAT_COMPLETIONS_URL = 'https://api.xiaomimimo.com/v1/chat/completions'

function getTtsApiBase(): string {
  return `${getDefaultApiEndpoints().apiBaseUrl}tts/`
}

function getAuthToken(accountToken?: string | null): string | null {
  return accountToken || getDefaultAuthSession().token || null
}

function createAuthHeaders(accountToken?: string | null): Record<string, string> {
  const token = getAuthToken(accountToken)
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export const AZURE_LANGUAGES: ReadonlyArray<VoiceOption> = [
  { label: '中文 (普通话)', value: 'zh-CN' },
  { label: '中文 (粤语)', value: 'zh-HK' },
  { label: '中文 (台湾)', value: 'zh-TW' },
  { label: '日语', value: 'ja-JP' },
  { label: '英语 (美式)', value: 'en-US' },
  { label: '英语 (英式)', value: 'en-GB' },
]

export const OPENAI_PRESET_VOICES: ReadonlyArray<VoiceOption> = [
  { label: 'alloy', value: 'alloy' },
  { label: 'echo', value: 'echo' },
  { label: 'fable', value: 'fable' },
  { label: 'onyx', value: 'onyx' },
  { label: 'nova', value: 'nova' },
  { label: 'shimmer', value: 'shimmer' },
]

export const COSYVOICE_MODELS: ReadonlyArray<{
  label: string
  value: string
  price: string
  note: string
  customVoiceOnly: boolean
}> = [
  {
    label: 'CosyVoice3 Flash',
    value: 'cosyvoice-v3-flash',
    price: '1 元 / 1 万字符',
    note: '支持系统音色和自定义音色，适合默认读弹幕。',
    customVoiceOnly: false,
  },
  {
    label: 'CosyVoice3 Plus',
    value: 'cosyvoice-v3-plus',
    price: '2 元 / 1 万字符',
    note: '支持系统音色和自定义音色，质量更高但成本更高。',
    customVoiceOnly: false,
  },
  {
    label: 'CosyVoice3.5 Flash',
    value: 'cosyvoice-v3.5-flash',
    price: '0.8 元 / 1 万字符',
    note: '仅支持声音复刻/声音设计音色，需填写 DashScope Key 并选择自定义音色。',
    customVoiceOnly: true,
  },
  {
    label: 'CosyVoice3.5 Plus',
    value: 'cosyvoice-v3.5-plus',
    price: '1.5 元 / 1 万字符',
    note: '仅支持声音复刻/声音设计音色，需填写 DashScope Key 并选择自定义音色。',
    customVoiceOnly: true,
  },
]

export const COSYVOICE_LANGUAGE_HINTS: ReadonlyArray<VoiceOption> = [
  { label: '自动', value: '' },
  { label: '中文', value: 'zh' },
  { label: '英文', value: 'en' },
  { label: '日语', value: 'ja' },
  { label: '韩语', value: 'ko' },
  { label: '法语', value: 'fr' },
  { label: '德语', value: 'de' },
  { label: '俄语', value: 'ru' },
  { label: '葡萄牙语', value: 'pt' },
  { label: '泰语', value: 'th' },
  { label: '印尼语', value: 'id' },
  { label: '越南语', value: 'vi' },
]

export const COSYVOICE_SYSTEM_VOICES: ReadonlyArray<VoiceOption> = [
  { label: '龙安洋 - 阳光大男孩 (中/英)', value: 'longanyang', meta: { type: 'system' } },
  { label: '龙安莉 - 利落从容女 (中/英)', value: 'longanli_v3', meta: { type: 'system' } },
  { label: '龙安朗 - 清爽利落男 (中/英)', value: 'longanlang_v3', meta: { type: 'system' } },
  { label: '龙安温 - 优雅知性女 (中/英)', value: 'longanwen_v3', meta: { type: 'system' } },
  { label: '龙安昀 - 居家暖男 (中/英)', value: 'longanyun_v3', meta: { type: 'system' } },
  { label: '龙安亲 - 亲和活泼女 (中/英)', value: 'longanqin_v3', meta: { type: 'system' } },
  { label: '龙安灵 - 思维灵动女 (中/英)', value: 'longanling_v3', meta: { type: 'system' } },
  { label: '龙安智 - 睿智轻熟男 (中/英)', value: 'longanzhi_v3', meta: { type: 'system' } },
  { label: '龙安燃 - 活泼质感女 (中/英)', value: 'longanran_v3', meta: { type: 'system' } },
  { label: '龙安淼 - 甜美软妹女 (中/英)', value: 'longanmiao_v3', meta: { type: 'system' } },
]

const providerVoiceCache = new Map<string, VoiceOption[]>()
const mimoAudioBlobCache = new Map<string, { blob: Blob; mimeType: string }>()

let localSpeechInitialized = false
let currentUtterance: SpeechSynthesisUtterance | null = null
let finishCurrentUtterance: (() => void) | null = null
let localResumeTimer: number | null = null

export async function initLocalSpeech(): Promise<boolean> {
  if (localSpeechInitialized) return true
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  try {
    await EasySpeech.init({ maxTimeout: 5000, interval: 250 })
    localSpeechInitialized = true
    return true
  } catch {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }
}

function getLocalVoices(): VoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return []
  const displayNames = new Intl.DisplayNames(['zh'], { type: 'language' })
  const rawVoices =
    EasySpeech.voices().length > 0 ? EasySpeech.voices() : window.speechSynthesis.getVoices()
  return rawVoices.map((v) => {
    let langLabel = v.lang
    try {
      langLabel = displayNames.of(v.lang) ?? v.lang
    } catch {
      langLabel = v.lang
    }
    return {
      label: `[${langLabel}] ${v.name}`,
      value: v.name,
      meta: { lang: v.lang },
    }
  })
}

export function stopLocalSpeech(): void {
  if (localResumeTimer !== null) {
    clearWorkerInterval(localResumeTimer)
    localResumeTimer = null
  }
  const finish = finishCurrentUtterance
  finishCurrentUtterance = null
  currentUtterance = null
  finish?.()
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

async function speakWithLocal(
  text: string,
  speechInfo: SpeechSettings['speechInfo'],
): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    throw new Error('当前浏览器不支持内置语音合成')
  }
  const synth = window.speechSynthesis
  stopLocalSpeech()

  const utterance = new SpeechSynthesisUtterance(text)
  currentUtterance = utterance
  const voices = synth.getVoices()
  const matched = voices.find((v) => v.name === speechInfo.voice)
  if (matched) utterance.voice = matched
  utterance.volume = speechInfo.volume ?? 1
  utterance.rate = speechInfo.rate ?? 1
  utterance.pitch = speechInfo.pitch ?? 1

  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      if (localResumeTimer !== null) {
        clearWorkerInterval(localResumeTimer)
        localResumeTimer = null
      }
      if (currentUtterance === utterance) {
        utterance.onend = null
        utterance.onerror = null
        currentUtterance = null
        finishCurrentUtterance = null
      }
    }

    const done = (err?: Error) => {
      if (currentUtterance !== utterance) return
      cleanup()
      if (err) reject(err)
      else resolve()
    }

    finishCurrentUtterance = () => {
      cleanup()
      resolve()
    }
    utterance.onend = () => done()
    utterance.onerror = (ev) => {
      done(
        ev.error === 'interrupted' || ev.error === 'canceled'
          ? undefined
          : new Error(ev.error || '本地语音播报失败'),
      )
    }

    localResumeTimer = setWorkerInterval(() => {
      if (currentUtterance && synth.paused) synth.resume()
    }, 1000)

    globalThis.setTimeout(() => {
      if (currentUtterance !== utterance) return
      if (synth.paused) synth.resume()
      synth.speak(utterance)
    }, 0)
  })
}

export async function fetchProviderVoices(
  providerId: string,
  settings: SpeechSettings,
  accountToken?: string | null,
  forceRefresh = false,
): Promise<VoiceOption[]> {
  if (providerId === 'local') {
    await initLocalSpeech()
    return getLocalVoices()
  }
  if (providerId === 'openai') {
    return [...OPENAI_PRESET_VOICES]
  }
  if (providerId === 'api') {
    return []
  }
  if (providerId === 'cosyvoice') {
    const custom = settings.providers.cosyvoice.customVoices ?? []
    return [...COSYVOICE_SYSTEM_VOICES, ...custom]
  }

  if (!forceRefresh) {
    const cached = providerVoiceCache.get(providerId)
    if (cached && cached.length > 0) return cached
  }

  const headers = createAuthHeaders(accountToken)
  if (providerId === 'azure') {
    const resp = await fetch(`${getTtsApiBase()}voices`, { headers })
    if (!resp.ok) throw new Error('获取 Azure 语音列表失败')
    const data = await resp.json()
    if (!Array.isArray(data)) throw new Error('Azure 音色响应格式异常')
    const mapped: VoiceOption[] = data
      .filter((v: Record<string, string>) => {
        const locale = v.Locale || v.locale || ''
        return locale.startsWith('zh-') || locale.startsWith('ja-') || locale.startsWith('en-')
      })
      .map((v: Record<string, string>) => {
        const shortName = v.ShortName || v.shortName || ''
        const localeName = v.LocaleName || v.localeName || ''
        const localName = v.LocalName || v.localName || v.DisplayName || v.displayName || ''
        const gender = v.Gender || v.gender || ''
        const isMulti = shortName.toLowerCase().includes('multilingual')
        return {
          label: `[${localeName}] ${localName} (${gender === 'Male' ? '男' : '女'})${isMulti ? ' [多语]' : ''}`,
          value: shortName,
          meta: { locale: v.Locale || v.locale || '' },
        }
      })
      .toSorted((a, b) => {
        const aMulti = a.value.toLowerCase().includes('multilingual')
        const bMulti = b.value.toLowerCase().includes('multilingual')
        if (aMulti && !bMulti) return -1
        if (!aMulti && bMulti) return 1
        const score = (loc: string) => (loc.startsWith('zh-') ? 0 : loc.startsWith('ja-') ? 1 : 2)
        return score(String(a.meta?.locale ?? '')) - score(String(b.meta?.locale ?? ''))
      })
    providerVoiceCache.set(providerId, mapped)
    return mapped
  }

  const resp = await fetch(`${getTtsApiBase()}voices?provider=${encodeURIComponent(providerId)}`, {
    headers,
  })
  if (!resp.ok) throw new Error(`获取 ${providerId} 音色列表失败`)
  const data = await resp.json()
  if (!Array.isArray(data)) throw new Error(`获取 ${providerId} 音色列表失败`)

  const mapped: VoiceOption[] =
    providerId === 'mimo'
      ? data.map((voice: Record<string, string>) => {
          const id = voice.id ?? voice.Id ?? ''
          const name = voice.name ?? voice.Name ?? id
          const language = voice.language ?? voice.Language
          const gender = voice.gender ?? voice.Gender
          const langText = language === 'zh' ? '中' : language === 'en' ? '英' : ''
          const genderText = gender === 'Male' ? '男' : gender === 'Female' ? '女' : ''
          const tags = [langText, genderText].filter(Boolean).join('·')
          return {
            label: tags ? `${name}  ${tags}` : name,
            value: id,
            meta: { language, gender },
          }
        })
      : data.map((voice: { id: string; name: string }) => ({
          label: voice.name,
          value: voice.id,
        }))

  providerVoiceCache.set(providerId, mapped)
  return mapped
}

export async function checkTtsHealth(): Promise<{ ok: boolean; statusText: string }> {
  try {
    await getDefaultApiClient().request<unknown>('/api/tts/health', { method: 'GET' })
    return { ok: true, statusText: '后端 TTS 服务在线' }
  } catch (err) {
    return {
      ok: false,
      statusText: err instanceof Error ? err.message : 'TTS 服务不可达',
    }
  }
}

export async function fetchMimoCustomVoices(): Promise<MimoCustomVoiceInfo[]> {
  const resp = await getDefaultApiClient().request<{
    code?: number
    message?: string
    data?: MimoCustomVoiceInfo[]
  }>('/api/tts/mimo/voices/custom', { method: 'GET' })
  if (resp && typeof resp === 'object' && 'code' in resp && resp.code !== 200) {
    throw new Error(resp.message || '加载 MiMo 自定义音色失败')
  }
  if (resp && Array.isArray(resp.data)) return resp.data
  if (Array.isArray(resp)) return resp as MimoCustomVoiceInfo[]
  return []
}

export async function createMimoCustomVoice(payload: {
  name: string
  type: 'clone' | 'design'
  description?: string
  directorNote?: string
  audioFile?: File
}): Promise<void> {
  const formData = new FormData()
  formData.append('name', payload.name)
  formData.append('type', payload.type)
  if (payload.description !== undefined) formData.append('description', payload.description)
  if (payload.directorNote !== undefined) formData.append('directorNote', payload.directorNote)
  if (payload.audioFile !== undefined) formData.append('audioFile', payload.audioFile)
  await getDefaultApiClient().request<unknown>('/api/tts/mimo/voices/custom', {
    method: 'POST',
    body: formData,
  })
}

export async function updateMimoCustomVoice(
  id: number,
  payload: {
    name?: string
    description?: string
    directorNote?: string
  },
): Promise<void> {
  await getDefaultApiClient().request<unknown>(`/api/tts/mimo/voices/custom/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export async function removeMimoCustomVoice(id: number): Promise<void> {
  await getDefaultApiClient().request<unknown>(`/api/tts/mimo/voices/custom/${id}`, {
    method: 'DELETE',
  })
  mimoAudioBlobCache.delete(String(id))
}

export async function listCosyVoiceCustomVoices(apiKey: string): Promise<VoiceOption[]> {
  const response = await fetch(DASH_SCOPE_CUSTOMIZATION_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'voice-enrollment',
      input: {
        action: 'list_voice',
        page_size: 100,
        page_index: 0,
      },
    }),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.message || payload?.code || `拉取自定义音色失败: ${response.status}`)
  }
  const voices = payload?.output?.voice_list
  if (!Array.isArray(voices)) return []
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

export type SynthesisOutput =
  | { kind: 'local' }
  | { kind: 'url'; url: string }
  | { kind: 'blob'; blob: Blob }

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

async function synthesizeCosyVoiceDirect(
  text: string,
  settings: SpeechSettings,
  apiKey: string,
): Promise<Blob> {
  const cfg = settings.providers.cosyvoice
  const response = await fetch(DASH_SCOPE_TTS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-DashScope-SSE': 'enable',
    },
    body: JSON.stringify({
      model: cfg.model || DEFAULT_COSYVOICE_MODEL,
      input: {
        text,
        voice: cfg.voice || DEFAULT_COSYVOICE_VOICE,
        format: 'mp3',
        sample_rate: 24000,
        rate: Math.min(2, Math.max(0.5, settings.speechInfo.rate ?? 1)),
        pitch: Math.min(2, Math.max(0.5, settings.speechInfo.pitch ?? 1)),
        language_hints: cfg.languageHint ? [cfg.languageHint] : undefined,
      },
    }),
  })
  const streamText = await response.text()
  if (!response.ok) {
    throw new Error(`CosyVoice 请求失败: ${response.status}`)
  }
  const chunks = streamText
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean)
    .flatMap((json) => {
      try {
        const data = JSON.parse(json)?.output?.audio?.data
        return data ? [base64ToArrayBuffer(data)] : []
      } catch {
        return []
      }
    })
  if (chunks.length === 0) throw new Error('CosyVoice 响应中无音频数据')
  return new Blob(chunks, { type: 'audio/mpeg' })
}

async function synthesizeMimoDirect(
  text: string,
  settings: SpeechSettings,
  customVoicesMap: Map<string, MimoCustomVoiceInfo>,
): Promise<Blob> {
  const cfg = settings.providers.mimo
  const voice = normalizeMimoVoice(cfg.mimoVoice)
  let body: Record<string, unknown>

  if (voice.startsWith('custom:')) {
    const voiceId = voice.replace('custom:', '')
    const info = customVoicesMap.get(voiceId)
    if (!info) throw new Error(`未找到 MiMo 自定义音色 (id=${voiceId})`)

    if (info.type === 'design') {
      if (!info.description) throw new Error('自定义音色描述为空')
      const userContent = info.directorNote
        ? `${info.description}\n${info.directorNote}`
        : info.description
      body = {
        model: 'mimo-v2.5-tts-voicedesign',
        messages: [
          { role: 'user', content: userContent },
          { role: 'assistant', content: text },
        ],
        audio: { format: 'wav' },
      }
    } else {
      if (!info.audioUrl) throw new Error('自定义复刻音色缺少音频 URL')
      let cached = mimoAudioBlobCache.get(voiceId)
      if (!cached) {
        const audioResp = await fetch(info.audioUrl)
        if (!audioResp.ok) throw new Error('拉取参考音频失败')
        const blob = await audioResp.blob()
        const mimeType = blob.type || (info.audioUrl.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav')
        cached = { blob, mimeType }
        mimoAudioBlobCache.set(voiceId, cached)
      }
      const buf = await cached.blob.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      }
      const dataUrl = `data:${cached.mimeType};base64,${btoa(binary)}`
      const messages: Array<{ role: string; content: string }> = []
      if (info.directorNote) messages.push({ role: 'user', content: info.directorNote })
      messages.push({ role: 'assistant', content: text })
      body = {
        model: 'mimo-v2.5-tts-voiceclone',
        messages,
        audio: { format: 'wav', voice: dataUrl },
      }
    }
  } else {
    body = {
      model: 'mimo-v2.5-tts',
      messages: [{ role: 'assistant', content: `${cfg.mimoStyleTag ?? ''}${text}` }],
      audio: { format: 'wav', voice },
    }
  }

  const resp = await fetch(MIMO_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.mimoApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const json = await resp.json().catch(() => null)
  if (!resp.ok) {
    throw new Error(json?.error?.message || json?.message || `MiMo 请求失败: ${resp.status}`)
  }
  const audioData = json?.choices?.[0]?.message?.audio?.data
  if (!audioData) throw new Error('MiMo 响应中无音频数据')
  return new Blob([base64ToArrayBuffer(audioData)], { type: 'audio/wav' })
}

export async function synthesizeSpeechByProvider(params: {
  text: string
  settings: SpeechSettings
  accountToken?: string | null
  mimoCustomVoices?: MimoCustomVoiceInfo[]
}): Promise<SynthesisOutput> {
  const { text, settings, accountToken, mimoCustomVoices = [] } = params
  const token = getAuthToken(accountToken)
  const provider = settings.provider

  if (provider === 'local') {
    await initLocalSpeech()
    await speakWithLocal(text, settings.speechInfo)
    return { kind: 'local' }
  }

  if (provider === 'azure') {
    const url = new URL(`${getTtsApiBase()}azure`)
    url.searchParams.set('text', text)
    url.searchParams.set('voice', settings.providers.azure.azureVoice || 'zh-CN-XiaoxiaoNeural')
    url.searchParams.set('language', settings.providers.azure.azureLanguage || 'zh-CN')
    url.searchParams.set('rate', String(settings.speechInfo.rate ?? 1))
    url.searchParams.set('pitch', String(settings.speechInfo.pitch ?? 1))
    url.searchParams.set('streaming', 'true')
    if (token) url.searchParams.set('token', token)
    return { kind: 'url', url: url.toString() }
  }

  if (provider === 'api') {
    const apiCfg = settings.providers.api
    const rawUrl = apiCfg.voiceAPI?.trim()
    if (!rawUrl) throw new Error('尚未填写自定义语音 API 地址')
    const scheme =
      apiCfg.voiceAPISchemeType === 'https'
        ? 'https://'
        : apiCfg.useAPIDirectly
          ? 'http://'
          : `${FETCH_PROXY_URL}http://`
    const finalUrl = `${scheme}${rawUrl.replace(/^https?:\/\//, '')}`.replace(
      /\{\{\s*text\s*\}\}/,
      encodeURIComponent(text),
    )
    return { kind: 'url', url: finalUrl }
  }

  if (provider === 'mimo') {
    const cfg = settings.providers.mimo
    if (cfg.mimoApiKey) {
      const customMap = new Map(mimoCustomVoices.map((v) => [String(v.id), v]))
      const blob = await synthesizeMimoDirect(text, settings, customMap)
      return { kind: 'blob', blob }
    }
    const voice = normalizeMimoVoice(cfg.mimoVoice)
    if (voice.startsWith('custom:')) {
      const url = new URL(`${getTtsApiBase()}mimo/custom`)
      url.searchParams.set('text', text)
      url.searchParams.set('voiceId', voice.replace('custom:', ''))
      if (token) url.searchParams.set('token', token)
      return { kind: 'url', url: url.toString() }
    }
    const url = new URL(`${getTtsApiBase()}mimo`)
    url.searchParams.set('text', text)
    url.searchParams.set('voice', voice)
    if (cfg.mimoStyleTag) url.searchParams.set('styleTag', cfg.mimoStyleTag)
    if (token) url.searchParams.set('token', token)
    return { kind: 'url', url: url.toString() }
  }

  if (provider === 'cosyvoice') {
    const cfg = settings.providers.cosyvoice
    if (cfg.apiKey) {
      const blob = await synthesizeCosyVoiceDirect(text, settings, cfg.apiKey)
      return { kind: 'blob', blob }
    }
    const resp = await fetch(`${getTtsApiBase()}synthesize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...createAuthHeaders(accountToken),
      },
      body: JSON.stringify({
        provider: 'cosyvoice',
        text,
        voice: cfg.voice || DEFAULT_COSYVOICE_VOICE,
        model: cfg.model || DEFAULT_COSYVOICE_MODEL,
        rate: Math.min(2, Math.max(0.5, settings.speechInfo.rate ?? 1)),
        pitch: Math.min(2, Math.max(0.5, settings.speechInfo.pitch ?? 1)),
        languageHints: cfg.languageHint ? [cfg.languageHint] : undefined,
        streaming: true,
      }),
    })
    if (!resp.ok || resp.headers.get('content-type')?.includes('application/json')) {
      const err = await resp.json().catch(() => null)
      throw new Error(
        err?.details || err?.error || err?.message || `CosyVoice 请求失败: ${resp.status}`,
      )
    }
    return { kind: 'blob', blob: await resp.blob() }
  }

  if (provider === 'openai') {
    const cfg = settings.providers.openai
    if (!cfg.apiKey) throw new Error('请填写 OpenAI API Key')
    const baseUrl = (cfg.baseUrl || 'https://api.openai.com').replace(/\/+$/, '')
    const speed = Math.min(4, Math.max(0.25, settings.speechInfo.rate ?? 1))
    const resp = await fetch(`${baseUrl}/v1/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: cfg.model || 'tts-1',
        input: text,
        voice: cfg.voice || 'alloy',
        response_format: cfg.format || 'mp3',
        speed,
      }),
    })
    if (!resp.ok) {
      const err = await resp.json().catch(() => null)
      throw new Error(err?.error?.message || `OpenAI TTS 请求失败: ${resp.status}`)
    }
    return { kind: 'blob', blob: await resp.blob() }
  }

  // grok-tts / qwen-tts
  const serverCfg =
    provider === 'grok-tts' ? settings.providers['grok-tts'] : settings.providers['qwen-tts']
  const resp = await fetch(`${getTtsApiBase()}synthesize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...createAuthHeaders(accountToken),
    },
    body: JSON.stringify({
      provider,
      text,
      voice: serverCfg.voice,
      language: serverCfg.language,
      rate: settings.speechInfo.rate,
    }),
    signal: AbortSignal.timeout(65_000),
  })
  if (!resp.ok || resp.headers.get('content-type')?.includes('application/json')) {
    const err = await resp.json().catch(() => null)
    throw new Error(
      err?.details || err?.error || err?.message || `${provider} 请求失败: ${resp.status}`,
    )
  }
  return { kind: 'blob', blob: await resp.blob() }
}
