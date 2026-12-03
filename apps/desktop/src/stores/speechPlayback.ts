import EasySpeech from 'easy-speech'

import type { SpeechSettings } from './speechSettings'

let localVoices: Promise<Array<{ name: string; lang: string }>> | undefined

export function loadLocalVoices() {
  return (localVoices ??= EasySpeech.init({ maxTimeout: 3000, interval: 150 })
    .then(() => EasySpeech.voices().map(({ name, lang }) => ({ name, lang })))
    .catch((error) => {
      localVoices = undefined
      throw error
    }))
}

function playAudio(text: string, settings: SpeechSettings, signal: AbortSignal) {
  if (!settings.customApiUrl.trim()) throw new Error('请先配置 TTS API 地址')
  const url = settings.customApiUrl.replaceAll('{text}', encodeURIComponent(text))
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

export async function playSpeech(
  text: string,
  settings: SpeechSettings,
  available: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (settings.provider === 'custom-api') return playAudio(text, settings, signal)
  if (!available) throw new Error('系统语音库不可用')
  const { voiceName, rate, pitch, volume } = settings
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
