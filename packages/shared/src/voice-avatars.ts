export interface VoiceAvatarMember {
  id: string
  name: string
  avatarUrl: string
  accentColor: string
  bindMic: boolean
}

export const DEFAULT_VOICE_AVATARS_STATE = {
  theme: 'minimal',
  fontFamily: '',
  layout: 'row',
  shape: 'circle',
  avatarSize: 78,
  gap: 20,
  hideMuted: false,
  showName: true,
  vadThreshold: 12,
  members: [
    { id: 'member-1', name: '主播', avatarUrl: '', accentColor: '#38bdf8', bindMic: true },
    { id: 'member-2', name: '嘉宾 A', avatarUrl: '', accentColor: '#f43f5e', bindMic: false },
    { id: 'member-3', name: '嘉宾 B', avatarUrl: '', accentColor: '#10b981', bindMic: false },
  ],
} satisfies { members: VoiceAvatarMember[] } & Record<string, unknown>
