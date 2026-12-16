import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGetState, mockUpdateState, mockPublish, mockAccount } = vi.hoisted(() => ({
  mockGetState: vi.fn(),
  mockUpdateState: vi.fn(),
  mockPublish: vi.fn(),
  mockAccount: { value: { id: 42 } },
}))

vi.mock('@/api/account', () => ({
  useAccount: () => mockAccount,
}))

vi.mock('@/api/obs-store', () => ({
  getObsSyncState: mockGetState,
  updateObsSyncState: mockUpdateState,
  ObsSyncConflict: class ObsSyncConflict extends Error {},
}))

vi.mock('@/shared/realtime', () => ({
  getRealtimeBus: () => ({ publish: mockPublish }),
}))

import {
  decodeObsWidgetTarget,
  encodeObsWidgetTarget,
  executeObsWidgetAction,
} from '../actions/obsWidgetActions'

describe('obsWidgetActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAccount.value = { id: 42 }
    mockPublish.mockResolvedValue(undefined)
    mockUpdateState.mockResolvedValue({ hash: 'h2', changed: false })
  })

  it('encodes and decodes shortcut target strings cleanly', () => {
    const encoded = encodeObsWidgetTarget('counter:increment', 'boss-death', 2)
    expect(encoded).toBe('counter:increment@boss-death#2')
    expect(decodeObsWidgetTarget(encoded)).toEqual({
      componentId: 'counter',
      actionId: 'counter:increment',
      channelId: 'boss-death',
      amount: 2,
    })
  })

  it('increments counter state and publishes INCREMENT action', async () => {
    mockGetState.mockResolvedValueOnce({
      hash: 'h1',
      changed: true,
      data: JSON.stringify({ count: 5 }),
    })

    const res = await executeObsWidgetAction({
      componentId: 'counter',
      channelId: 'boss',
      actionId: 'counter:increment',
      amount: 3,
    })

    expect(res.summary).toContain('8')
    expect(mockUpdateState).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(mockUpdateState.mock.calls[0][2])
    expect(saved.count).toBe(8)
    expect(mockPublish).toHaveBeenCalledWith(
      'obs-store:state:42:counter:boss',
      'Action',
      { type: 'INCREMENT', amount: 3 },
    )
  })

  it('spins wheel using configured segments and persists lastSpin', async () => {
    mockGetState.mockResolvedValueOnce({
      hash: 'w1',
      changed: true,
      data: JSON.stringify({
        segments: [{ id: 's1', label: '唱一首歌', color: '#f43f5e', weight: 10 }],
        proportionalAngles: true,
        lastSpin: null,
      }),
    })

    const res = await executeObsWidgetAction({
      componentId: 'wheel',
      actionId: 'wheel:spin',
    })

    expect(res.summary).toContain('唱一首歌')
    const saved = JSON.parse(mockUpdateState.mock.calls[0][2])
    expect(saved.lastSpin?.winnerLabel).toBe('唱一首歌')
    expect(mockPublish).toHaveBeenCalledWith(
      'obs-store:state:42:wheel:default',
      'Action',
      expect.objectContaining({ type: 'SPIN' }),
    )
  })

  it('publishes pure action widgets without writing state', async () => {
    const res = await executeObsWidgetAction({
      componentId: 'typing-cat',
      actionId: 'typing-cat:pet',
    })

    expect(res.summary).toContain('摸头')
    expect(mockUpdateState).not.toHaveBeenCalled()
    expect(mockPublish).toHaveBeenCalledWith(
      'obs-store:state:42:typing-cat:default',
      'Action',
      { type: 'PET' },
    )
  })

  it('aborts state mutation when existing snapshot JSON is corrupted', async () => {
    mockGetState.mockResolvedValueOnce({
      hash: 'corrupt-h1',
      changed: true,
      data: '{invalid-json',
    })

    await expect(
      executeObsWidgetAction({
        componentId: 'counter',
        actionId: 'counter:increment',
        amount: 1,
      }),
    ).rejects.toThrow('已中止写入')
    expect(mockUpdateState).not.toHaveBeenCalled()
  })
})
