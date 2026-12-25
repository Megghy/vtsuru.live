export type QaVoiceRole = 'question' | 'answer'

export interface QaVoicePlaybackPayload {
  questionId: number | null
  role: QaVoiceRole
  action: 'play' | 'stop'
  nonce?: number
}

export function normalizeVoiceMaxDuration(seconds?: number | null): number {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 5
    ? Math.min(120, Math.round(seconds))
    : 60
}

export function isVoiceAllowedForTag(params: {
  allowVoiceUpload: boolean
  voiceRestrictToTags: boolean
  voiceAllowedTags?: string[] | null
  selectedTag?: string | null
}): boolean {
  if (!params.allowVoiceUpload) return false
  if (!params.voiceRestrictToTags) return true
  const tag = params.selectedTag?.trim()
  if (!tag) return false
  const allowed = params.voiceAllowedTags ?? []
  return allowed.some((item) => item.trim() === tag)
}
