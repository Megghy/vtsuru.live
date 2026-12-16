import { computed, effectScope, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

import { QueryGetAPI, QueryPostAPI } from '@/api/query'
import { OBS_STORE_API_URL } from '@/shared/config/endpoints'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'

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
    const ackPromise = new Promise<void>((resolve) => {
      resolveAck = resolve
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
          error.value = reason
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
      if (epoch !== sessionEpoch) return false
      await Promise.race([ackPromise, new Promise<void>((resolve) => setTimeout(resolve, 1500))])
      if (epoch !== sessionEpoch) return false
      if (!joined.value) {
        joined.value = true
      }
      return true
    } catch (err) {
      if (epoch !== sessionEpoch) return false
      const msg = err instanceof Error ? err.message : String(err)
      leaveRoom(false)
      error.value = msg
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

export function useMicVad(options: {
  threshold: MaybeRefOrGetter<number>
  onFrame?: (state: { speaking: boolean; level: number; muted: boolean }) => void
}) {
  const active = ref(false)
  const muted = ref(false)
  const level = ref(0)
  const speaking = ref(false)
  const devices = ref<MediaDeviceInfo[]>([])
  const selectedDeviceId = ref('default')

  let mediaStream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let sourceNode: MediaStreamAudioSourceNode | null = null
  let analyserNode: AnalyserNode | null = null
  let rafId: number | undefined
  let timeDomainBuffer: Uint8Array<ArrayBuffer> | null = null
  let holdUntilMs = 0
  let startEpoch = 0
  let disposed = false

  async function refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      if (!disposed) {
        devices.value = list.filter((d) => d.kind === 'audioinput')
      }
    } catch {
      // ignore permission errors before getUserMedia
    }
  }

  function stop() {
    startEpoch++
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId)
      rafId = undefined
    }
    sourceNode?.disconnect()
    analyserNode?.disconnect()
    sourceNode = null
    analyserNode = null
    timeDomainBuffer = null
    if (audioContext) {
      void audioContext.close().catch(() => {})
      audioContext = null
    }
    if (mediaStream) {
      for (const track of mediaStream.getTracks()) track.stop()
      mediaStream = null
    }
    active.value = false
    level.value = 0
    speaking.value = false
    options.onFrame?.({ speaking: false, level: 0, muted: muted.value })
  }

  function loop() {
    if (disposed || !active.value || !analyserNode || !timeDomainBuffer) return
    if (muted.value) {
      level.value = 0
      speaking.value = false
      options.onFrame?.({ speaking: false, level: 0, muted: true })
      rafId = requestAnimationFrame(loop)
      return
    }

    analyserNode.getByteTimeDomainData(timeDomainBuffer)
    let sumSq = 0
    for (let i = 0; i < timeDomainBuffer.length; i++) {
      const normalized = (timeDomainBuffer[i] - 128) / 128
      sumSq += normalized * normalized
    }
    const rms = Math.sqrt(sumSq / timeDomainBuffer.length)
    const nextLevel = Math.min(100, Math.round(rms * 280))
    level.value = nextLevel

    const now = performance.now()
    const threshold = Number(toValue(options.threshold)) || 12
    if (nextLevel >= threshold) {
      holdUntilMs = now + 220
    }
    const nextSpeaking = now < holdUntilMs
    speaking.value = nextSpeaking
    options.onFrame?.({ speaking: nextSpeaking, level: nextLevel, muted: false })
    rafId = requestAnimationFrame(loop)
  }

  async function start() {
    if (active.value || disposed) return
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风权限')
    }
    const epoch = ++startEpoch
    const audioConstraint: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    }
    if (selectedDeviceId.value && selectedDeviceId.value !== 'default') {
      audioConstraint.deviceId = { exact: selectedDeviceId.value }
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false })
    if (disposed || epoch !== startEpoch) {
      for (const track of stream.getTracks()) track.stop()
      return
    }

    await refreshDevices()
    if (disposed || epoch !== startEpoch) {
      for (const track of stream.getTracks()) track.stop()
      return
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
    if (disposed || epoch !== startEpoch) {
      for (const track of stream.getTracks()) track.stop()
      void ctx.close().catch(() => {})
      return
    }

    mediaStream = stream
    audioContext = ctx
    sourceNode = ctx.createMediaStreamSource(stream)
    analyserNode = ctx.createAnalyser()
    analyserNode.fftSize = 512
    analyserNode.smoothingTimeConstant = 0.65
    sourceNode.connect(analyserNode)
    timeDomainBuffer = new Uint8Array(new ArrayBuffer(analyserNode.fftSize))
    active.value = true
    rafId = requestAnimationFrame(loop)
  }

  function setMuted(next: boolean) {
    muted.value = next
    if (next) {
      speaking.value = false
      level.value = 0
    }
    options.onFrame?.({ speaking: false, level: 0, muted: next })
  }

  onScopeDispose(() => {
    disposed = true
    stop()
  })

  return {
    active,
    muted,
    level,
    speaking,
    devices,
    selectedDeviceId,
    refreshDevices,
    start,
    stop,
    setMuted,
  }
}
