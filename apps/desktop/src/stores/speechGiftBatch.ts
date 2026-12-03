import type { DanmakuEventModel } from '@vtsuru/danmaku'

export type SpeechGiftBatch = {
  event: DanmakuEventModel
  key: string
  updatedAt: number
  readyAt: number
}

export function giftBatchKey(event: DanmakuEventModel) {
  const sender = event.openId
    ? ['open', event.openId]
    : event.uid
      ? ['uid', event.uid]
      : ['name', event.uname]
  return JSON.stringify([event.roomId, sender, event.giftId, event.giftName])
}

export function describeGiftBatch(event: DanmakuEventModel) {
  return `${event.uname} · ${event.giftName ?? '礼物'} × ${event.num ?? 1}`
}

export function mergeGiftBatch(
  current: SpeechGiftBatch,
  event: DanmakuEventModel,
  now: number,
  delaySeconds: number,
): SpeechGiftBatch {
  return {
    ...current,
    event: {
      ...current.event,
      num: (current.event.num ?? 1) + (event.num ?? 1),
      price: Math.round(((current.event.price ?? 0) + (event.price ?? 0)) * 1000) / 1000,
    },
    updatedAt: now,
    readyAt: now + delaySeconds * 1000,
  }
}
