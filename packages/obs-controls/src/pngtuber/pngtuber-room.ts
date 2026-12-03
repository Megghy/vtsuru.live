import { getDefaultApiClient, getDefaultRealtimeBus, unwrapOk } from '@vtsuru/api'
import type { ResponseResultOfResponsePngtuberCollabCreateRoom } from '@vtsuru/api/generated'

import { boolVal, numVal, strVal } from '../panel-utils'

export type PngtuberRoom = { code: string; locked: boolean; hasPasscode: boolean }
type Payload = Record<string, unknown>

export async function createPngtuberRoom(passcode: string, demo: boolean): Promise<PngtuberRoom> {
  if (demo)
    return {
      code: `DEMO${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      locked: false,
      hasPasscode: Boolean(passcode),
    }
  const result = unwrapOk(
    await getDefaultApiClient().request<ResponseResultOfResponsePngtuberCollabCreateRoom>(
      '/api/obs-store/pngtuber/collab/create-room',
      { method: 'POST', params: { passcode: passcode || undefined } },
    ),
  )
  if (!result?.roomCode) throw new Error('服务端未返回联动房间码')
  return { code: result.roomCode, locked: result.isLocked, hasPasscode: result.hasPasscode }
}

export function parsePngtuberRoom(code: string, passcode: string): PngtuberRoom {
  const normalized = code.trim().toUpperCase()
  if (!/^[A-Z0-9_-]{4,16}$/.test(normalized)) throw new Error('请输入有效的房间码')
  return { code: normalized, locked: false, hasPasscode: Boolean(passcode) }
}

export function createPngtuberMembership(options: {
  userId: number
  demo: boolean
  onRoom: (room: PngtuberRoom | undefined) => void
  onError: (error: unknown) => void
  onRejoin?: () => Promise<void>
}) {
  type Session = { room: PngtuberRoom; topic: string; ready: boolean; unsubscribe?: () => void }
  let active: Session | undefined
  let config: Payload = {}
  let revision = 0
  let queue = Promise.resolve()
  const bus = getDefaultRealtimeBus()

  function enqueue(action: () => Promise<void>) {
    const task = queue.then(action)
    queue = task.catch(() => {})
    return task
  }

  async function leaveSession(session: Session) {
    try {
      if (!options.demo && session.ready)
        await bus.publish(session.topic, 'leave', { userId: options.userId })
    } finally {
      session.unsubscribe?.()
    }
  }

  function detach() {
    const session = active
    active = undefined
    options.onRoom(undefined)
    return session
  }

  function watch(session: Session, announce: () => Promise<void>) {
    function invalidate(error: unknown) {
      if (active !== session) return
      detach()
      session.unsubscribe?.()
      options.onError(error)
    }
    let subscribed = false
    session.unsubscribe = bus.subscribe(
      session.topic,
      '*',
      (raw, event) => {
        if (active !== session) return
        const payload = raw as Payload
        if (event === 'room_closed')
          invalidate(new Error(strVal(payload, 'reason', '联动房间已关闭')))
        if (
          event === 'member_left' &&
          numVal(payload, 'userId') === options.userId &&
          boolVal(payload, 'kicked')
        )
          invalidate(new Error('你已被房主移出联动房间'))
        if (event === 'room_meta' || event === 'room_snapshot') {
          session.room = {
            ...session.room,
            locked: boolVal(payload, 'isLocked'),
            hasPasscode: boolVal(payload, 'hasPasscode'),
          }
          options.onRoom(session.room)
        }
      },
      null,
      (connected) => {
        if (active !== session) return
        if (!connected) {
          if (subscribed) session.ready = false
          return
        }
        if (!subscribed) {
          subscribed = true
          return
        }
        void enqueue(async () => {
          if (active !== session) return
          await announce()
          session.ready = true
          if (active === session) await options.onRejoin?.()
        }).catch(invalidate)
      },
    )
  }

  function join(room: PngtuberRoom, passcode: string) {
    const request = ++revision
    return enqueue(async () => {
      if (request !== revision || active?.room.code === room.code) return
      const session = { room, topic: `pngtuber:room:${room.code}`, ready: false }
      const announce = () =>
        bus.publish(session.topic, 'join', {
          userId: options.userId,
          passcode,
          config,
        })
      if (!options.demo) await announce()
      const previous = active
      session.ready = true
      if (request !== revision) return leaveSession(session)
      active = session
      options.onRoom(room)
      if (!options.demo) watch(session, announce)
      if (previous) await leaveSession(previous).catch(options.onError)
    })
  }

  function leave() {
    ++revision
    const session = detach()
    return enqueue(async () => {
      if (session) await leaveSession(session)
    })
  }

  function publish(event: 'audio' | 'control' | 'update_config', payload: Payload) {
    const session = active
    if (!session?.ready || options.demo) return Promise.resolve()
    return bus.publish(session.topic, event, { ...payload, userId: options.userId })
  }

  async function updateConfig(value: Payload) {
    config = value
    await publish('update_config', { config })
  }

  return { join, leave, publish, updateConfig }
}
