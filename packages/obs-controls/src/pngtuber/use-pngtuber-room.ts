import { getDefaultRealtimeBus } from '@vtsuru/api'
import { toast } from '@vtsuru/ui'
import { useEffect, useRef, useState } from 'react'

import { boolVal, numVal, strVal } from '../panel-utils'

type Room = { code: string; locked: boolean; hasPasscode: boolean }
interface Membership {
  topic: string
  synced: boolean
  unsubscribe?: () => void
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function usePngtuberRoom(userId: string, demo: boolean, config: Record<string, unknown>) {
  const [room, setRoom] = useState<Room>()
  const membership = useRef<Membership>(undefined)
  const latestConfig = useRef(config)
  const generation = useRef(0)
  const bus = getDefaultRealtimeBus()

  function disconnect(session: Membership, notify = true) {
    membership.current = undefined
    if (notify && session.synced) {
      void bus
        .publish(session.topic, 'leave', { userId: Number(userId) })
        .catch((error) => toast.error(`离开联动房间失败：${message(error)}`))
        .finally(() => session.unsubscribe?.())
    } else {
      session.unsubscribe?.()
    }
  }

  useEffect(
    () => () => {
      generation.current += 1
      const session = membership.current
      membership.current = undefined
      session?.unsubscribe?.()
    },
    [],
  )

  useEffect(() => {
    latestConfig.current = config
    const session = membership.current
    if (!session?.synced) return
    void bus.publish(session.topic, 'update_config', { config }).catch((error) => {
      if (membership.current === session && session.synced)
        toast.error(`同步联动立绘失败：${message(error)}`)
    })
  }, [bus, config])

  function leave() {
    const session = membership.current
    if (session) disconnect(session)
    setRoom(undefined)
  }

  async function join(next: Room, passcode: string) {
    if (demo) {
      setRoom(next)
      return
    }
    const topic = `pngtuber:room:${next.code}`
    const id = Number(userId)
    const previous = membership.current
    if (previous?.topic === topic) return
    const session: Membership = { topic, synced: false }
    const attempt = generation.current
    const initialConfig = latestConfig.current
    await bus.publish(topic, 'join', { userId: id, passcode, config: initialConfig })
    if (generation.current !== attempt) {
      await bus.publish(topic, 'leave', { userId: id })
      return
    }
    if (previous) disconnect(previous)
    membership.current = session
    session.synced = true
    setRoom(next)

    const invalidate = (reason: string) => {
      if (membership.current !== session) return
      disconnect(session, false)
      setRoom(undefined)
      toast.error(reason)
    }
    let subscribed = false
    session.unsubscribe = bus.subscribe(
      topic,
      '*',
      (value, event) => {
        const payload = value as Record<string, unknown>
        if (event === 'room_closed') invalidate(strVal(payload, 'reason', '联动房间已关闭'))
        if (
          event === 'member_left' &&
          numVal(payload, 'userId') === id &&
          boolVal(payload, 'kicked')
        ) {
          invalidate('你已被房主移出联动房间')
        }
        if (event === 'room_meta' || event === 'room_snapshot') {
          setRoom(
            (current) =>
              current && {
                ...current,
                locked: boolVal(payload, 'isLocked'),
                hasPasscode: boolVal(payload, 'hasPasscode'),
              },
          )
        }
      },
      null,
      (connected) => {
        if (membership.current !== session) return
        if (!connected) {
          if (subscribed) session.synced = false
          return
        }
        if (!subscribed) {
          subscribed = true
          return
        }
        void bus
          .publish(topic, 'join', { userId: id, passcode, config: latestConfig.current })
          .then(
            () => {
              session.synced = true
            },
            (error) => {
              invalidate(message(error))
            },
          )
      },
    )
  }

  function publish(event: 'audio' | 'control', payload: Record<string, unknown>) {
    const session = membership.current
    if (!session?.synced) return Promise.resolve()
    return bus.publish(session.topic, event, { ...payload, userId: Number(userId) })
  }

  return { room, join, leave, publish }
}
