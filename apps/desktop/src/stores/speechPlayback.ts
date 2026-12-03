import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import {
  isHostedSpeechProvider,
  listCosyVoiceCustomVoices,
  synthesizeCosyVoiceTts,
  synthesizeHostedSpeech,
  synthesizeMimoTts,
  synthesizeOpenAiTts,
  type HostedSpeechAudio,
} from '@vtsuru/api'
import EasySpeech from 'easy-speech'

import { isTauriRuntime } from '../tauri/runtime'
import type { SpeechSettings } from './speechSettings'

let localVoices: Promise<Array<{ name: string; lang: string }>> | undefined

function fetchSpeech(url: string | URL, init?: RequestInit): Promise<Response> {
  return isTauriRuntime() && new URL(url).protocol === 'https:'
    ? tauriFetch(url, init)
    : fetch(url, init)
}

export function listDesktopCosyVoiceCustomVoices(key: string) {
  return listCosyVoiceCustomVoices(key, fetchSpeech)
}

export function loadLocalVoices() {
  return (localVoices ??= EasySpeech.init({ maxTimeout: 3000, interval: 150 })
    .then(() => EasySpeech.voices().map(({ name, lang }) => ({ name, lang })))
    .catch((error) => {
      localVoices = undefined
      throw error
    }))
}

function playAudio(url: string, settings: SpeechSettings, signal: AbortSignal) {
  signal.throwIfAborted()
  const audio = new Audio(url)
  audio.volume = settings.volume
  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController()
    const cleanup = () => {
      listeners.abort()
      signal.removeEventListener('abort', abort)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    const finish = () => {
      cleanup()
      resolve()
    }
    const fail = (error: unknown) => {
      if (listeners.signal.aborted) return
      cleanup()
      reject(error)
    }
    const abort = () => fail(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    audio.addEventListener('ended', finish, { once: true, signal: listeners.signal })
    audio.addEventListener('error', () => fail(new Error('语音音频加载失败')), {
      once: true,
      signal: listeners.signal,
    })
    void (async () => {
      if (settings.outputDeviceId !== 'default') {
        if (!audio.setSinkId) throw new Error('当前环境不支持指定音频输出设备')
        await audio.setSinkId(settings.outputDeviceId)
      }
      listeners.signal.throwIfAborted()
      await audio.play()
    })().catch(fail)
  })
}

async function playBlob(blob: Blob, settings: SpeechSettings, signal: AbortSignal) {
  const url = URL.createObjectURL(blob)
  try {
    await playAudio(url, settings, signal)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function playHostedOutput(
  output: HostedSpeechAudio,
  settings: SpeechSettings,
  signal: AbortSignal,
) {
  return output.kind === 'url'
    ? playAudio(output.url, settings, signal)
    : playBlob(output.blob, settings, signal)
}

export async function playSpeech(
  text: string,
  settings: SpeechSettings,
  available: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { provider, rate, pitch } = settings
  if (provider === 'custom-api') {
    const address = settings.customApiUrl.trim()
    if (!address) throw new Error('请先配置 TTS API 地址')
    return playAudio(
      address.replace(/\{\{\s*text\s*\}\}|\{text\}/g, encodeURIComponent(text)),
      settings,
      signal,
    )
  }
  if (isHostedSpeechProvider(provider)) {
    const output = await synthesizeHostedSpeech(
      { provider, text, ...settings.hostedVoices[provider], rate, pitch },
      undefined,
      signal,
    )
    return playHostedOutput(output, settings, signal)
  }
  if (provider === 'mimo') {
    const output = await synthesizeMimoTts(text, settings.mimo, { signal, fetcher: fetchSpeech })
    return playHostedOutput(output, settings, signal)
  }
  if (provider === 'cosyvoice') {
    const blob = await synthesizeCosyVoiceTts(
      text,
      settings.cosyvoice,
      { rate, pitch },
      { signal, fetcher: fetchSpeech },
    )
    return playBlob(blob, settings, signal)
  }
  if (provider === 'openai') {
    const blob = await synthesizeOpenAiTts(text, settings.openai, rate, {
      signal,
      fetcher: fetchSpeech,
    })
    return playBlob(blob, settings, signal)
  }
  if (!available) throw new Error('系统语音库不可用')
  const { voiceName, volume } = settings
  const voice = EasySpeech.voices().find(({ name }) => name === voiceName)
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      try {
        EasySpeech.cancel()
      } finally {
        reject(signal.reason)
      }
    }
    signal.addEventListener('abort', abort, { once: true })
    void EasySpeech.speak({ text, voice, rate, pitch, volume })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort))
  })
}
