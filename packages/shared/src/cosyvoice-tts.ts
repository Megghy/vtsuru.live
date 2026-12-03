export interface CosyVoiceOption {
  label: string
  value: string
  meta?: Record<string, unknown>
}

export interface CosyVoiceSettings {
  apiKey: string
  model: string
  voice: string
  customVoices: CosyVoiceOption[]
  languageHint: string
}

export const DEFAULT_COSYVOICE_TTS: CosyVoiceSettings = {
  apiKey: '',
  model: 'cosyvoice-v3-flash',
  voice: 'longanyang',
  customVoices: [],
  languageHint: 'zh',
}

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

export const COSYVOICE_LANGUAGE_HINTS: ReadonlyArray<CosyVoiceOption> = [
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

export const COSYVOICE_SYSTEM_VOICES: ReadonlyArray<CosyVoiceOption> = [
  { label: '龙安洋 - 阳光大男孩 (中/英)', value: 'longanyang', meta: { type: 'system' } },
  { label: '龙安莉 - 利落从容女 (中/英)', value: 'longanli_v3', meta: { type: 'system' } },
  { label: '龙安朗 - 清爽利落男 (中/英)', value: 'longanlang_v3', meta: { type: 'system' } },
  { label: '龙安温 - 优雅知性女 (中/英)', value: 'longanwen_v3', meta: { type: 'system' } },
  { label: '龙安昀 - 居家暖男 (中/英)', value: 'longanyun_v3', meta: { type: 'system' } },
  { label: '龙安亲 - 亲和活泼女 (中/英)', value: 'longanqin_v3', meta: { type: 'system' } },
  { label: '龙安灵 - 思维灵动女 (中/英)', value: 'longanling_v3', meta: { type: 'system' } },
  { label: '龙安智 - 睿智轻熟男 (中/英)', value: 'longanzhi_v3', meta: { type: 'system' } },
  { label: '龙安燃 - 活泼质感女 (中/英)', value: 'longanran_v3', meta: { type: 'system' } },
  { label: '龙安宣 - 经典直播女 (中/英)', value: 'longanxuan_v3', meta: { type: 'system' } },
  { label: '龙安淼 - 甜美软妹女 (中/英)', value: 'longanmiao_v3', meta: { type: 'system' } },
]
