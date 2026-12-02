export interface TypedChannelEnvelope<K extends string, P> {
  type: K
  payload: P
  sentAt: number
}

export interface TypedChannel<TMap extends Record<string, unknown>> {
  post: <K extends keyof TMap & string>(type: K, payload: TMap[K]) => void
  subscribe: <K extends keyof TMap & string>(
    type: K,
    handler: (payload: TMap[K], sentAt: number) => void,
  ) => () => void
  close: () => void
}

export function createTypedChannel<TMap extends Record<string, unknown>>(
  name: string,
): TypedChannel<TMap> {
  if (typeof BroadcastChannel === 'undefined') {
    return {
      post: () => {},
      subscribe: () => () => {},
      close: () => {},
    }
  }

  const channel = new BroadcastChannel(name)
  const listeners = new Map<string, Set<(payload: unknown, sentAt: number) => void>>()

  channel.addEventListener(
    'message',
    (event: MessageEvent<TypedChannelEnvelope<string, unknown>>) => {
      const data = event.data
      const handlers = listeners.get(data.type)
      if (!handlers) return
      for (const handler of handlers) {
        handler(data.payload, data.sentAt)
      }
    },
  )

  return {
    post(type, payload) {
      const message: TypedChannelEnvelope<typeof type, typeof payload> = {
        type,
        payload,
        sentAt: Date.now(),
      }
      channel.postMessage(message)
    },
    subscribe(type, handler) {
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      const wrapped = handler as (payload: unknown, sentAt: number) => void
      set.add(wrapped)
      return () => {
        set.delete(wrapped)
      }
    },
    close() {
      listeners.clear()
      channel.close()
    },
  }
}
