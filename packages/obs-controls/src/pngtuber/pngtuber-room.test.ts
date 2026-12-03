import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createPngtuberMembership, parsePngtuberRoom } from './pngtuber-room'

const bus = vi.hoisted(() => ({ publish: vi.fn(), subscribe: vi.fn() }))
vi.mock('@vtsuru/api', () => ({ getDefaultRealtimeBus: () => bus }))

const userId = 562
const topic = 'pngtuber:room:DECK01'
const room = parsePngtuberRoom('deck01', 'secret')

describe('PNGtuber room membership', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    bus.publish.mockResolvedValue(undefined)
  })

  it('suppresses audio while disconnected and reannounces with the latest model', async () => {
    const onRejoin = vi.fn().mockResolvedValue(undefined)
    const onError = vi.fn()
    const membership = createPngtuberMembership({
      userId,
      demo: false,
      onRoom: vi.fn(),
      onError,
      onRejoin,
    })
    await membership.updateConfig({ defaultExpressionId: 'first' })
    await membership.join(room, 'secret')
    const connected = bus.subscribe.mock.calls[0]![4] as (value: boolean) => void
    connected(true)
    connected(false)
    await membership.updateConfig({ defaultExpressionId: 'latest' })
    await membership.publish('audio', { volume: 50, isSpeaking: true })
    expect(bus.publish.mock.calls).toEqual([
      [topic, 'join', { userId, passcode: 'secret', config: { defaultExpressionId: 'first' } }],
    ])
    connected(true)
    await vi.waitFor(() => expect(onRejoin).toHaveBeenCalledOnce())
    expect(bus.publish).toHaveBeenLastCalledWith(topic, 'join', {
      userId,
      passcode: 'secret',
      config: { defaultExpressionId: 'latest' },
    })
    await membership.publish('audio', { volume: 50, isSpeaking: true })
    expect(bus.publish).toHaveBeenLastCalledWith(topic, 'audio', {
      userId,
      volume: 50,
      isSpeaking: true,
    })
    expect(onError).not.toHaveBeenCalled()
  })

  it('leaves an acknowledged join canceled before the response', async () => {
    const response = Promise.withResolvers<void>()
    bus.publish.mockReturnValueOnce(response.promise)
    const onRoom = vi.fn()
    const membership = createPngtuberMembership({ userId, demo: false, onRoom, onError: vi.fn() })
    const join = membership.join(room, 'secret')
    await vi.waitFor(() => expect(bus.publish).toHaveBeenCalledOnce())
    const leave = membership.leave()
    response.resolve()
    await Promise.all([join, leave])
    expect(bus.publish).toHaveBeenLastCalledWith(topic, 'leave', { userId })
    expect(bus.subscribe).not.toHaveBeenCalled()
    expect(onRoom.mock.calls).toEqual([[undefined]])
  })
})
