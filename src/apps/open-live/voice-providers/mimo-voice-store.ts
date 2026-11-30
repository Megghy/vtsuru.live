import { createStore, get, set, del } from 'idb-keyval'

const STORE = createStore('vtsuru-mimo-voices', 'audio-blobs')

export interface StoredVoiceAudio {
  blob: Blob
  mimeType: string
  name: string
}

export async function saveVoiceAudio(voiceId: number | string, audio: StoredVoiceAudio) {
  await set(String(voiceId), audio, STORE)
}

export async function getVoiceAudio(voiceId: number | string): Promise<StoredVoiceAudio | undefined> {
  return get(String(voiceId), STORE)
}

export async function deleteVoiceAudio(voiceId: number | string) {
  await del(String(voiceId), STORE)
}

export function normalizeMimoAudioMime(mimeType?: string, fileNameOrUrl?: string): 'audio/wav' | 'audio/mpeg' {
  const normalized = (mimeType ?? '').split(';')[0].trim().toLowerCase()
  if (normalized === 'audio/wav' || normalized === 'audio/x-wav' || normalized === 'audio/wave') {
    return 'audio/wav'
  }
  if (normalized === 'audio/mpeg' || normalized === 'audio/mp3') {
    return 'audio/mpeg'
  }

  const cleanPath = (fileNameOrUrl ?? '').split(/[?#]/)[0].toLowerCase()
  return cleanPath.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'
}

export async function ensureVoiceAudio(
  voiceId: number | string,
  audioUrl: string,
  name: string,
): Promise<StoredVoiceAudio> {
  const cached = await getVoiceAudio(voiceId)
  if (cached) {
    const mimeType = normalizeMimoAudioMime(cached.mimeType, audioUrl)
    if (mimeType !== cached.mimeType) {
      const updated = { ...cached, mimeType }
      await saveVoiceAudio(voiceId, updated)
      return updated
    }
    return cached
  }

  const resp = await fetch(audioUrl)
  if (!resp.ok) throw new Error(`下载音频失败: ${resp.status}`)

  const blob = await resp.blob()
  const mimeType = normalizeMimoAudioMime(blob.type, audioUrl)
  const audio: StoredVoiceAudio = { blob, mimeType, name }
  await saveVoiceAudio(voiceId, audio)
  return audio
}
