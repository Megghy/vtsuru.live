import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const mocks = vi.hoisted(() => ({
  getUnread: vi.fn(),
  getLatest: vi.fn(),
  markRead: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'manage-index' }),
}))

vi.mock('@/api/account', () => ({
  isLoggedIn: ref(true),
  useAccount: () => ref({ id: 1001 }),
}))

vi.mock('@/api/generated/notifaction/notifaction', () => ({
  getApiNotificationGetUnread: mocks.getUnread,
  getApiNotificationGet: mocks.getLatest,
  postApiNotificationRead: mocks.markRead,
}))

vi.mock('@/shared/realtime', () => ({
  getRealtimeBus: () => ({
    getStatus: () => ref({ connected: true }),
    getReconnectedCount: () => ref(0),
  }),
  useRealtimeTopic: () => ({
    on: vi.fn(),
  }),
}))

import { useNotificationStore } from '../useNotificationStore'

describe('useNotificationStore.markRead', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.getUnread.mockReset()
    mocks.getLatest.mockReset()
    mocks.markRead.mockReset()
  })

  it('去重并按批次提交全部未读 id，同步清理 unread 与 latest 未读态', async () => {
    mocks.markRead.mockImplementation(async (params: { id?: string[] }) => ({
      code: 200,
      message: 'ok',
      data: params.id?.length ?? 0,
    }))

    const store = useNotificationStore()
    const items = Array.from({ length: 75 }, (_, idx) => ({
      id: `notif-${idx + 1}`,
      createTime: idx + 1,
      title: `通知 ${idx + 1}`,
      message: `内容 ${idx + 1}`,
      type: 0,
      notifactionType: 0,
      extra: {},
      isReaded: false,
    }))
    store.unread = [...items]
    store.latest = items.slice(0, 20).map((item) => ({ ...item }))

    await store.markRead([...items.map((n) => n.id), 'notif-1', ''])

    expect(mocks.markRead).toHaveBeenCalledTimes(2)
    expect(mocks.markRead.mock.calls[0][0].id).toHaveLength(50)
    expect(mocks.markRead.mock.calls[1][0].id).toHaveLength(25)
    expect(store.unread).toHaveLength(0)
    expect(store.latest.every((n) => n.isReaded)).toBe(true)
  })

  it('后续批次失败时保留已成功批次状态并抛出错误', async () => {
    mocks.markRead
      .mockResolvedValueOnce({ code: 200, message: 'ok', data: 50 })
      .mockResolvedValueOnce({ code: 500, message: '服务暂不可用', data: 0 })

    const store = useNotificationStore()
    const items = Array.from({ length: 75 }, (_, idx) => ({
      id: `notif-${idx + 1}`,
      createTime: idx + 1,
      title: `通知 ${idx + 1}`,
      message: `内容 ${idx + 1}`,
      type: 0,
      notifactionType: 0,
      extra: {},
      isReaded: false,
    }))
    store.unread = [...items]
    store.latest = [items[0], items[60]].map((item) => ({ ...item }))

    await expect(store.markRead(items.map((n) => n.id))).rejects.toThrow('服务暂不可用')
    expect(store.unread).toHaveLength(25)
    expect(store.unread[0].id).toBe('notif-51')
    expect(store.latest[0].isReaded).toBe(true)
    expect(store.latest[1].isReaded).toBe(false)
  })
})
