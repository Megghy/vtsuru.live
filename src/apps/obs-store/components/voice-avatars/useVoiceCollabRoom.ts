import { computed, effectScope, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

import { QueryGetAPI, QueryPostAPI } from '@/api/query'
import { OBS_STORE_API_URL } from '@/shared/config/endpoints'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'
import { getUserErrorMessage } from '@/shared/utils'

import type { VoiceCollabCreateResult, VoiceCollabMemberItem, VoiceCollabRoomInfo } from './types'

const GUEST_IDENTITY_STORAGE_KEY = 'vtsuru:voice-room:guest-identity:v1'

interface GuestIdentity {
  guestId: string
  guestKey: string
  name: string
  avatarUrl: string
  accentColor: string
}

function randomToken(length: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const buf = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf)
  } else {
    for (let i = 0; i < length; i++) buf[i] = Math.floor(Math.random() * 256)
  }
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[buf[i] % alphabet.length]
  return out
}

export function loadGuestIdentity(): GuestIdentity {
  try {
    const raw = localStorage.getItem(GUEST_IDENTITY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestIdentity>
      if (parsed.guestId && parsed.guestKey) {
        return {
          guestId: parsed.guestId,
          guestKey: parsed.guestKey,
          name: parsed.name || '',
          avatarUrl: parsed.avatarUrl || '',
          accentColor: parsed.accentColor || '#38bdf8',
        }
      }
    }
  } catch {
    // ignore storage failures
  }
  const fresh: GuestIdentity = {
    guestId: `g${randomToken(12)}`,
    guestKey: randomToken(24),
    name: '',
    avatarUrl: '',
    accentColor: '#38bdf8',
  }
  saveGuestIdentity(fresh)
  return fresh
}

export function saveGuestIdentity(identity: GuestIdentity) {
  try {
    localStorage.setItem(GUEST_IDENTITY_STORAGE_KEY, JSON.stringify(identity))
  } catch {
    // ignore storage failures
  }
}

export function normalizeVoiceRoomCode(raw?: string): string {
  return (raw || '').trim().toUpperCase()
}

export function buildVoiceInviteUrl(roomCode: string, inviteToken: string): string {
  const cleanCode = normalizeVoiceRoomCode(roomCode)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/obs-store/voice-avatars/join/${encodeURIComponent(cleanCode)}#invite=${encodeURIComponent(inviteToken)}`
}

export function extractVoiceInviteTokenFromLocation(): string {
  if (typeof window === 'undefined') return ''
  const hash = window.location.hash.replace(/^#/, '')
  if (hash) {
    const hashParams = new URLSearchParams(hash)
    const fromHash = hashParams.get('invite')?.trim()
    if (fromHash) return fromHash
  }
  const searchParams = new URLSearchParams(window.location.search)
  return searchParams.get('invite')?.trim() || ''
}

export function scrubVoiceInviteFromAddressBar() {
  if (typeof window === 'undefined') return
  const hasHashInvite = window.location.hash.includes('invite=')
  const searchParams = new URLSearchParams(window.location.search)
  const hasQueryInvite = searchParams.has('invite')
  if (!hasHashInvite && !hasQueryInvite) return
  if (hasQueryInvite) searchParams.delete('invite')
  const nextSearch = searchParams.toString()
  const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
  window.history.replaceState(null, '', cleanUrl)
}

export async function createVoiceCollabRoom(code?: string): Promise<VoiceCollabCreateResult> {
  const res = await QueryPostAPI<VoiceCollabCreateResult>(`${OBS_STORE_API_URL}voice-room/create`, {
    code: code?.trim() || undefined,
  })
  if (res.code !== 200 || !res.data?.roomCode) {
    throw new Error(res.message || '创建连麦房间失败')
  }
  return res.data
}

export async function getVoiceCollabRoomInfo(code: string): Promise<VoiceCollabRoomInfo | null> {
  const cleanCode = normalizeVoiceRoomCode(code)
  if (!cleanCode) return null
  const res = await QueryGetAPI<VoiceCollabRoomInfo>(`${OBS_STORE_API_URL}voice-room/info`, { code: cleanCode })
  if (res.code !== 200 || !res.data) return null
  return res.data
}

export async function rotateVoiceCollabInvite(code: string): Promise<{ roomCode: string; inviteToken: string }> {
  const cleanCode = normalizeVoiceRoomCode(code)
  const res = await QueryPostAPI<{ roomCode: string; inviteToken: string }>(
    `${OBS_STORE_API_URL}voice-room/rotate-invite`,
    { code: cleanCode },
  )
  if (res.code !== 200 || !res.data?.inviteToken) {
    throw new Error(res.message || '重置邀请链接失败')
  }
  return res.data
}

function mapMember(raw: Record<string, any>): VoiceCollabMemberItem {
  return {
    memberId: String(raw.memberId ?? ''),
    userId: Number(raw.userId) || 0,
    isGuest: Boolean(raw.isGuest),
    isHost: Boolean(raw.isHost),
    name: String(raw.name || '连麦成员'),
    avatarUrl: String(raw.avatarUrl || ''),
    accentColor: String(raw.accentColor || '#38bdf8'),
    isSpeaking: Boolean(raw.isSpeaking),
    level: Number(raw.level) || 0,
    muted: Boolean(raw.muted),
  }
}

export function watchVoiceCollabRoom(
  codeRef: MaybeRefOrGetter<string>,
  members: Ref<VoiceCollabMemberItem[]>,
  options?: {
    immediate?: boolean
    onMeta?: (meta: { hostUserId: number; isLocked: boolean }) => void
    onClosed?: (reason: string) => void
    onKicked?: (memberId: string) => void
    onJoinedAck?: (ack: { roomCode: string; memberId: string; isHost: boolean }) => void
  },
) {
  const topicName = computed(() => {
    const clean = normalizeVoiceRoomCode(toValue(codeRef))
    return clean ? `voice-room:${clean}` : ''
  })

  const topic = useRealtimeTopic(topicName, { immediate: options?.immediate ?? true })

  watch(topicName, () => {
    members.value = []
  })

  topic.on<{
    roomCode?: string
    hostUserId?: number
    isLocked?: boolean
    members?: Array<Record<string, any>>
  }>('room_snapshot', (payload) => {
    if (!payload) return
    options?.onMeta?.({
      hostUserId: Number(payload.hostUserId) || 0,
      isLocked: Boolean(payload.isLocked),
    })
    members.value = Array.isArray(payload.members) ? payload.members.map(mapMember) : []
  })

  topic.on<{ hostUserId?: number; isLocked?: boolean }>('room_meta', (payload) => {
    if (!payload) return
    options?.onMeta?.({
      hostUserId: Number(payload.hostUserId) || 0,
      isLocked: Boolean(payload.isLocked),
    })
  })

  topic.on<{ reason?: string }>('room_closed', (payload) => {
    members.value = []
    options?.onClosed?.(payload?.reason || '连麦房间已关闭')
  })

  topic.on<{ roomCode?: string; memberId?: string; isHost?: boolean }>('joined_ack', (payload) => {
    if (!payload?.memberId) return
    options?.onJoinedAck?.({
      roomCode: String(payload.roomCode || ''),
      memberId: String(payload.memberId),
      isHost: Boolean(payload.isHost),
    })
  })

  topic.on<Record<string, any>>('member_joined', (payload) => {
    if (!payload?.memberId) return
    const item = mapMember(payload)
    const idx = members.value.findIndex((m) => m.memberId === item.memberId)
    if (idx >= 0) {
      members.value[idx] = item
    } else {
      members.value = [...members.value, item]
    }
  })

  topic.on<Record<string, any>>('member_updated', (payload) => {
    if (!payload?.memberId) return
    const item = mapMember(payload)
    const idx = members.value.findIndex((m) => m.memberId === item.memberId)
    if (idx >= 0) {
      members.value[idx] = item
    }
  })

  topic.on<{ memberId?: string; isSpeaking?: boolean; level?: number; muted?: boolean }>('member_audio', (payload) => {
    if (!payload?.memberId) return
    const target = members.value.find((m) => m.memberId === payload.memberId)
    if (!target) return
    target.isSpeaking = Boolean(payload.isSpeaking)
    target.level = Number(payload.level) || 0
    if (payload.muted !== undefined) target.muted = Boolean(payload.muted)
  })

  topic.on<{ memberId?: string; kicked?: boolean }>('member_left', (payload) => {
    if (!payload?.memberId) return
    members.value = members.value.filter((m) => m.memberId !== payload.memberId)
    if (payload.kicked) {
      options?.onKicked?.(payload.memberId)
    }
  })

  return topic
}

export interface JoinVoiceRoomParams {
  roomCode: string
  inviteToken?: string
  name: string
  avatarUrl?: string
  accentColor?: string
  muted?: boolean
  guestId?: string
  guestKey?: string
}

export function useVoiceCollabSession() {
  const roomCode = ref('')
  const hostUserId = ref(0)
  const isLocked = ref(false)
  const joined = ref(false)
  const myMemberId = ref('')
  const isHost = ref(false)
  const members = ref<VoiceCollabMemberItem[]>([])
  const error = ref('')

  let scope: ReturnType<typeof effectScope> | null = null
  let topicPublish: ((eventName: string, payload?: unknown) => Promise<void>) | null = null
  let lastJoinParams: JoinVoiceRoomParams | null = null
  let sessionEpoch = 0
  let lastAudioSentAt = 0
  let lastSentSpeaking = false
  let lastSentMuted = false

  async function joinRoom(params: JoinVoiceRoomParams): Promise<boolean> {
    const cleanCode = normalizeVoiceRoomCode(params.roomCode)
    if (!cleanCode) throw new Error('请输入有效的房间码')

    leaveRoom(false)
    const epoch = ++sessionEpoch
    error.value = ''
    roomCode.value = cleanCode
    const joinSnapshot: JoinVoiceRoomParams = { ...params, roomCode: cleanCode }
    lastJoinParams = joinSnapshot

    scope = effectScope()
    let localPublish: ((eventName: string, payload?: unknown) => Promise<void>) | null = null
    let syncPromise: Promise<void> | undefined
    let resolveAck: (() => void) | null = null
    let ackTimer: ReturnType<typeof setTimeout> | undefined
    const ackPromise = new Promise<'ack' | 'timeout'>((resolve) => {
      resolveAck = () => {
        if (ackTimer !== undefined) {
          clearTimeout(ackTimer)
          ackTimer = undefined
        }
        resolve('ack')
      }
      ackTimer = setTimeout(() => {
        ackTimer = undefined
        resolve('timeout')
      }, 1500)
    })

    scope.run(() => {
      const bus = getRealtimeBus()
      const topic = watchVoiceCollabRoom(roomCode, members, {
        immediate: false,
        onMeta(meta) {
          if (epoch !== sessionEpoch) return
          hostUserId.value = meta.hostUserId
          isLocked.value = meta.isLocked
        },
        onJoinedAck(ack) {
          if (epoch !== sessionEpoch) return
          myMemberId.value = ack.memberId
          isHost.value = ack.isHost
          joined.value = true
          resolveAck?.()
        },
        onClosed(reason) {
          if (epoch !== sessionEpoch) return
          error.value = getUserErrorMessage(reason, '连麦房间已关闭')
          leaveRoom(false)
        },
        onKicked(kickedMemberId) {
          if (epoch !== sessionEpoch) return
          if (myMemberId.value && kickedMemberId === myMemberId.value) {
            error.value = '你已被房主移出连麦房间'
            leaveRoom(false)
          }
        },
      })
      localPublish = topic.publish
      topicPublish = topic.publish
      syncPromise = topic.syncSubscription()

      // 断线自动重连后自动重新入房
      watch(bus.getReconnectedCount(), () => {
        if (epoch !== sessionEpoch || !joined.value || !lastJoinParams || !localPublish) return
        void localPublish('join', {
          inviteToken: lastJoinParams.inviteToken || '',
          name: lastJoinParams.name,
          avatarUrl: lastJoinParams.avatarUrl || '',
          accentColor: lastJoinParams.accentColor || '#38bdf8',
          muted: Boolean(lastJoinParams.muted),
          guestId: lastJoinParams.guestId || '',
          guestKey: lastJoinParams.guestKey || '',
        }).catch(() => {})
      })
    })

    try {
      await syncPromise
      if (epoch !== sessionEpoch || !localPublish) return false
      const publish = localPublish as (eventName: string, payload?: unknown) => Promise<void>
      await publish('join', {
        inviteToken: joinSnapshot.inviteToken || '',
        name: joinSnapshot.name,
        avatarUrl: joinSnapshot.avatarUrl || '',
        accentColor: joinSnapshot.accentColor || '#38bdf8',
        muted: Boolean(joinSnapshot.muted),
        guestId: joinSnapshot.guestId || '',
        guestKey: joinSnapshot.guestKey || '',
      })
      if (epoch !== sessionEpoch) {
        if (ackTimer !== undefined) clearTimeout(ackTimer)
        return false
      }
      const outcome = await ackPromise
      if (epoch !== sessionEpoch) return false
      if (outcome === 'timeout' && !joined.value) {
        leaveRoom(false)
        error.value = '等待房间响应超时，请稍后重试'
        throw new Error(error.value)
      }
      return joined.value
    } catch (err) {
      if (ackTimer !== undefined) {
        clearTimeout(ackTimer)
        ackTimer = undefined
      }
      if (epoch !== sessionEpoch) return false
      leaveRoom(false)
      error.value = getUserErrorMessage(err, '加入连麦房间失败，请稍后重试')
      throw err
    }
  }

  function leaveRoom(notifyServer = true) {
    sessionEpoch++
    const pub = topicPublish
    const wasJoined = joined.value
    topicPublish = null
    if (notifyServer && wasJoined && pub) {
      void pub('leave', {}).catch(() => {})
    }
    if (scope) {
      scope.stop()
      scope = null
    }
    joined.value = false
    myMemberId.value = ''
    isHost.value = false
    roomCode.value = ''
    hostUserId.value = 0
    isLocked.value = false
    members.value = []
    lastJoinParams = null
  }

  function sendAudio(isSpeaking: boolean, level: number, muted = false) {
    if (!joined.value || !topicPublish) return
    const now = performance.now()
    const stateChanged = isSpeaking !== lastSentSpeaking || muted !== lastSentMuted
    if (!stateChanged && now - lastAudioSentAt < 60) return
    lastAudioSentAt = now
    lastSentSpeaking = isSpeaking
    lastSentMuted = muted
    void topicPublish('audio', {
      isSpeaking: muted ? false : isSpeaking,
      level: muted ? 0 : Math.round(Math.max(0, Math.min(100, level))),
      muted,
    }).catch(() => {})
  }

  async function updateProfile(patch: { name?: string; avatarUrl?: string; accentColor?: string; muted?: boolean }) {
    if (!joined.value || !topicPublish) return
    if (lastJoinParams) {
      if (patch.name !== undefined) lastJoinParams.name = patch.name
      if (patch.avatarUrl !== undefined) lastJoinParams.avatarUrl = patch.avatarUrl
      if (patch.accentColor !== undefined) lastJoinParams.accentColor = patch.accentColor
      if (patch.muted !== undefined) lastJoinParams.muted = patch.muted
    }
    await topicPublish('update_profile', patch)
  }

  async function kickMember(memberId: string) {
    if (!topicPublish) return
    await topicPublish('kick', { memberId })
  }

  async function setLocked(locked: boolean) {
    if (!topicPublish) return
    await topicPublish('lock', { locked })
  }

  async function closeRoom() {
    if (!topicPublish) return
    await topicPublish('close', {})
    leaveRoom(false)
  }

  onScopeDispose(() => {
    leaveRoom(true)
  })

  return {
    roomCode,
    hostUserId,
    isLocked,
    joined,
    myMemberId,
    isHost,
    members,
    error,
    joinRoom,
    leaveRoom,
    sendAudio,
    updateProfile,
    kickMember,
    setLocked,
    closeRoom,
  }
}
