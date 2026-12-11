import { invoke } from '@tauri-apps/api/core'
import { nanoid } from 'nanoid'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { isTauri } from '@/shared/config'
import {
  resolveVtsuruModelForLanguage,
  type OpenAITranscriptionProfile,
  type TencentTranscriptionProfile,
  type TranscriptionProfile,
  type TranscriptionProvider,
  type TranscriptionSettings,
  type VtsuruTranscriptionProfile,
} from '@/shared/models/transcription'

import { useTauriStore } from './useTauriStore'

const STORE_KEY = 'transcription.settings'

function createVtsuruProfile(): VtsuruTranscriptionProfile {
  return {
    id: nanoid(),
    name: '本站提供',
    provider: 'vtsuru',
    language: 'zh',
    hotwords: [],
    model: 'dual',
  }
}

function createTencentProfile(): TencentTranscriptionProfile {
  return {
    id: nanoid(),
    name: '腾讯云实时转写',
    provider: 'tencent',
    language: 'zh-CN',
    hotwords: [],
    engineModelType: '16k_zh',
    appId: '',
    secretId: '',
    secretKey: '',
  }
}

function createOpenAIProfile(): OpenAITranscriptionProfile {
  return {
    id: nanoid(),
    name: 'OpenAI 实时转写',
    provider: 'openai',
    language: 'zh',
    hotwords: [],
    model: 'gpt-live-transcribe',
    apiKey: '',
    baseUrl: 'wss://api.openai.com/v1/realtime',
  }
}

export function createTranscriptionProfile(provider: TranscriptionProvider): TranscriptionProfile {
  if (provider === 'vtsuru') return createVtsuruProfile()
  return provider === 'tencent' ? createTencentProfile() : createOpenAIProfile()
}

export function isTranscriptionProfileConfigured(profile: TranscriptionProfile | undefined): boolean {
  if (!profile) return false
  if (profile.provider === 'vtsuru') return true
  if (profile.provider === 'tencent') return Boolean(profile.appId && profile.secretId && profile.secretKey)
  return Boolean(profile.apiKey)
}

function hasAnyCustomCredential(profile: TranscriptionProfile): boolean {
  if (profile.provider === 'vtsuru') return true
  if (profile.provider === 'tencent') return Boolean(profile.appId || profile.secretId || profile.secretKey)
  return Boolean(profile.apiKey)
}

export const useTranscriptionSettings = defineStore('transcription-settings', () => {
  const target = useTauriStore().getTarget<TranscriptionSettings>(STORE_KEY)
  const firstProfile = createVtsuruProfile()
  const settings = ref<TranscriptionSettings>({
    activeProfileId: firstProfile.id,
    profiles: [firstProfile],
    inputSource: 'microphone',
    microphoneDeviceId: 'default',
    autoStartOnLive: true,
    syncObsSubtitle: false,
    obsSubtitleChannel: 'default',
  })
  const initialized = ref(false)

  const activeProfile = computed(() =>
    settings.value.profiles.find((profile) => profile.id === settings.value.activeProfileId),
  )

  function ensureProviderProfile(provider: TranscriptionProvider): TranscriptionProfile {
    const existing = settings.value.profiles.find((profile) => profile.provider === provider)
    if (existing) return existing
    const created = createTranscriptionProfile(provider)
    if (provider === 'vtsuru') {
      settings.value.profiles.unshift(created)
    } else {
      settings.value.profiles.push(created)
    }
    return created
  }

  function selectProvider(provider: TranscriptionProvider) {
    const profile = ensureProviderProfile(provider)
    settings.value.activeProfileId = profile.id
    return profile
  }

  function normalizeSettings(raw: TranscriptionSettings): TranscriptionSettings {
    const profiles = Array.isArray(raw.profiles) ? [...raw.profiles] : []
    let vtsuruProfile = profiles.find((p): p is VtsuruTranscriptionProfile => p.provider === 'vtsuru')
    if (!vtsuruProfile) {
      vtsuruProfile = createVtsuruProfile()
      profiles.unshift(vtsuruProfile)
    }
    vtsuruProfile.model = resolveVtsuruModelForLanguage(vtsuruProfile.language)

    let active = profiles.find((p) => p.id === raw.activeProfileId)
    // 未填写自定义服务凭据的旧配置自动切回默认的本站转写服务
    if (!active || (active.provider !== 'vtsuru' && !hasAnyCustomCredential(active))) {
      active = vtsuruProfile
    }

    return {
      ...raw,
      profiles,
      activeProfileId: active.id,
      inputSource: raw.inputSource === 'stream' ? 'stream' : 'microphone',
      microphoneDeviceId: raw.microphoneDeviceId || 'default',
      autoStartOnLive: raw.autoStartOnLive ?? true,
      syncObsSubtitle: raw.syncObsSubtitle ?? false,
      obsSubtitleChannel: raw.obsSubtitleChannel || 'default',
    }
  }

  async function init() {
    if (initialized.value) return
    const saved = await target.get()
    if (saved) {
      settings.value = normalizeSettings(saved)
    }
    if (isTauri() && settings.value.customFfmpegPath) {
      await invoke('set_custom_ffmpeg_path', { path: settings.value.customFfmpegPath }).catch((err) => {
        console.warn('[Transcription] 恢复自定义 FFmpeg 路径失败:', err)
      })
    }
    initialized.value = true
  }

  async function save() {
    const current = activeProfile.value
    if (current?.provider === 'vtsuru') {
      current.model = resolveVtsuruModelForLanguage(current.language)
    }
    await target.set(settings.value)
  }

  return {
    settings,
    initialized,
    activeProfile,
    init,
    save,
    selectProvider,
  }
})

if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useTranscriptionSettings, import.meta.hot))
