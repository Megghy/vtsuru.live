import {
  fetchTtsVoiceCatalog,
  isHostedSpeechProvider,
  synthesizeCosyVoiceTts,
  synthesizeHostedSpeech,
  synthesizeMimoTts,
  synthesizeOpenAiTts,
  unwrapOk,
} from '@vtsuru/api'
import type {
  PostApiTtsMimoVoicesCustomBody,
  PutApiTtsMimoVoicesCustomIdBody,
  ResponseMimoCustomVoice,
} from '@vtsuru/api/generated'
import {
  deleteApiTtsMimoVoicesCustomId,
  getApiTtsHealth,
  postApiTtsMimoVoicesCustom,
  putApiTtsMimoVoicesCustomId,
} from '@vtsuru/api/generated/tts'
import { COSYVOICE_SYSTEM_VOICES, OPENAI_TTS_VOICES } from '@vtsuru/shared'
import EasySpeech from 'easy-speech'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'

import type { SpeechSettings, VoiceOption } from './types'

const FETCH_PROXY_URL = 'https://fetch.vtsuru.live/'

export const AZURE_LANGUAGES: ReadonlyArray<VoiceOption> = [
  { label: '中文 (普通话)', value: 'zh-CN' },
  { label: '中文 (粤语)', value: 'zh-HK' },
  { label: '中文 (台湾)', value: 'zh-TW' },
  { label: '日语', value: 'ja-JP' },
  { label: '英语 (美式)', value: 'en-US' },
  { label: '英语 (英式)', value: 'en-GB' },
]

const providerVoiceCache = new Map<string, VoiceOption[]>()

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
    return OPENAI_TTS_VOICES.map((voice) => ({ label: voice, value: voice }))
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

  const voices = await fetchTtsVoiceCatalog(providerId, accountToken)
  let mapped: VoiceOption[]
  if (providerId === 'azure') {
    const localeNames = new Intl.DisplayNames(['zh-CN'], { type: 'language' })
    const languageOrder = (locale: string) => {
      if (locale.startsWith('zh-')) return 0
      if (locale.startsWith('ja-')) return 1
      return 2
    }
    const isMultilingual = (id: string) => id.toLowerCase().includes('multilingual')
    mapped = voices
      .flatMap(({ id, name, language, gender }) => {
        if (!language || !/^(zh|ja|en)-/.test(language)) return []
        const locale = localeNames.of(language) ?? language
        const genderLabel = gender === 'Male' ? '男' : gender === 'Female' ? '女' : ''
        const tags = [genderLabel, isMultilingual(id) ? '多语' : ''].filter(Boolean)
        return [
          {
            label: [`[${locale}] ${name}`, ...tags].join(' · '),
            value: id,
            meta: { locale: language },
          },
        ]
      })
      .toSorted(
        (a, b) =>
          Number(isMultilingual(b.value)) - Number(isMultilingual(a.value)) ||
          languageOrder(a.meta.locale) - languageOrder(b.meta.locale),
      )
  } else {
    mapped = voices.map(({ id, name, language, gender }) => {
      if (providerId !== 'mimo') return { label: name, value: id }
      const langText = language === 'zh' ? '中' : language === 'en' ? '英' : ''
      const genderText = gender === 'Male' ? '男' : gender === 'Female' ? '女' : ''
      const tags = [langText, genderText].filter(Boolean).join('·')
      return { label: tags ? `${name}  ${tags}` : name, value: id, meta: { language, gender } }
    })
  }

  providerVoiceCache.set(providerId, mapped)
  return mapped
}

export async function checkTtsHealth(): Promise<{ ok: boolean; statusText: string }> {
  try {
    const { status } = await getApiTtsHealth()
    if (status !== 'healthy') return { ok: false, statusText: status }
    return { ok: true, statusText: '后端 TTS 服务在线' }
  } catch (err) {
    return {
      ok: false,
      statusText: err instanceof Error ? err.message : 'TTS 服务不可达',
    }
  }
}

export async function createMimoCustomVoice(
  payload: PostApiTtsMimoVoicesCustomBody,
): Promise<void> {
  unwrapOk(await postApiTtsMimoVoicesCustom(payload), '创建 MiMo 自定义音色失败')
}

export async function updateMimoCustomVoice(
  id: number,
  payload: PutApiTtsMimoVoicesCustomIdBody,
): Promise<void> {
  unwrapOk(await putApiTtsMimoVoicesCustomId(id, payload), '更新 MiMo 自定义音色失败')
}

export async function removeMimoCustomVoice(id: number): Promise<void> {
  unwrapOk(await deleteApiTtsMimoVoicesCustomId(id), '删除 MiMo 自定义音色失败')
}

export type SynthesisOutput =
  | { kind: 'local' }
  | { kind: 'url'; url: string }
  | { kind: 'blob'; blob: Blob }

export async function synthesizeSpeechByProvider(params: {
  text: string
  settings: SpeechSettings
  accountToken?: string | null
  mimoCustomVoices?: ResponseMimoCustomVoice[]
}): Promise<SynthesisOutput> {
  const { text, settings, accountToken, mimoCustomVoices = [] } = params
  const provider = settings.provider

  if (provider === 'local') {
    await initLocalSpeech()
    await speakWithLocal(text, settings.speechInfo)
    return { kind: 'local' }
  }

  if (isHostedSpeechProvider(provider)) {
    const cfg =
      provider === 'azure'
        ? {
            voice: settings.providers.azure.azureVoice,
            language: settings.providers.azure.azureLanguage,
          }
        : settings.providers[provider]
    return synthesizeHostedSpeech(
      { provider, text, ...cfg, rate: settings.speechInfo.rate, pitch: settings.speechInfo.pitch },
      accountToken,
    )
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
    return synthesizeMimoTts(text, settings.providers.mimo, {
      accountToken,
      customVoices: mimoCustomVoices,
    })
  }

  if (provider === 'cosyvoice') {
    return {
      kind: 'blob',
      blob: await synthesizeCosyVoiceTts(text, settings.providers.cosyvoice, settings.speechInfo, {
        accountToken,
      }),
    }
  }

  if (provider === 'openai') {
    return {
      kind: 'blob',
      blob: await synthesizeOpenAiTts(text, settings.providers.openai, settings.speechInfo.rate),
    }
  }

  throw new Error('不支持的语音引擎')
}
