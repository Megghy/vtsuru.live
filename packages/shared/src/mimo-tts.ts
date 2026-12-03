export interface MimoTtsSettings {
  mimoVoice: string
  mimoStyleTag: string
  mimoApiKey: string
}

export const DEFAULT_MIMO_TTS: MimoTtsSettings = {
  mimoVoice: '冰糖',
  mimoStyleTag: '',
  mimoApiKey: '',
}

const obsoleteVoices = new Set([
  '',
  'undefined',
  'null',
  'mimo_default',
  'default_zh',
  'default_en',
])

export function normalizeMimoVoice(voice?: string): string {
  const trimmed = voice?.trim() ?? ''
  return obsoleteVoices.has(trimmed) ? DEFAULT_MIMO_TTS.mimoVoice : trimmed
}
