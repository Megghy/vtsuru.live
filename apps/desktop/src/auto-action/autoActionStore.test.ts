import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { autoActionStore } from './autoActionStore'
import { createDefaultAutoActionItem } from './flowMapper'
import { ActionType, TriggerType, type ActionConfig } from './types'

interface PhaseSnapshot {
  phase: string
  error?: string
  roomId?: number
}

const fixture = vi.hoisted(() => ({
  listeners: {
    event: undefined as ((event: DanmakuEventModel) => void) | undefined,
    phase: undefined as ((current: PhaseSnapshot, previous: PhaseSnapshot) => void) | undefined,
  },
  notify: vi.fn(),
  storage: new Map<string, unknown>(),
  account: { isValid: true, mid: 100, cookie: 'fixture' },
  publish: vi.fn(),
  filter: vi.fn(),
  scene: vi.fn(),
  accessory: vi.fn(),
  postProcessing: vi.fn(),
  publishDynamic: vi.fn(),
  pinDynamic: vi.fn(),
  deleteDynamic: vi.fn(),
}))

vi.mock('@vtsuru/api', () => ({ getDefaultRealtimeBus: () => ({ publish: fixture.publish }) }))
vi.mock('@vtsuru/ui', () => ({ toast: { success: vi.fn() } }))
vi.mock('../api/biliLiveApi', () => ({
  publishBiliTextDynamic: fixture.publishDynamic,
  toggleTopBiliDynamic: fixture.pinDynamic,
  deleteBiliDynamic: fixture.deleteDynamic,
}))
vi.mock('../stores/biliAccountStore', () => ({
  biliAccountStore: { getState: () => ({ getMainAccount: () => fixture.account }) },
  subscribeCookieInvalid: () => () => {},
}))
vi.mock('../stores/danmakuClientStore', () => ({
  danmakuClientStore: {
    getState: () => ({
      onEvent: (callback: typeof fixture.listeners.event) => {
        fixture.listeners.event = callback
        return () => {
          fixture.listeners.event = undefined
        }
      },
    }),
    subscribe: (callback: typeof fixture.listeners.phase) => {
      fixture.listeners.phase = callback
      return () => {
        fixture.listeners.phase = undefined
      }
    },
  },
}))
vi.mock('../stores/desktopAuthStore', () => ({
  desktopAuthStore: { getState: () => ({ account: { id: 12, biliRoomId: 34 } }) },
}))
vi.mock('../stores/infoStore', () => ({
  infoStore: { getState: () => ({ isLiveStreaming: true }) },
  subscribeLiveEdgeChange: () => () => {},
}))
vi.mock('../stores/obsStore', () => ({
  obsStore: {
    getState: () => ({ setSourceFilterEnabled: fixture.filter, switchScene: fixture.scene }),
  },
}))
vi.mock('../stores/pngtuberStore', () => ({}))
vi.mock('../stores/speechStore', () => ({}))
vi.mock('../stores/streamClipStore', () => ({}))
vi.mock('../stores/vtsStore', () => ({
  vtsStore: {
    getState: () => ({
      setAccessoryVisible: fixture.accessory,
      setPostProcessing: fixture.postProcessing,
    }),
  },
}))
vi.mock('../tauri/notifications', () => ({ dispatchDesktopNotification: fixture.notify }))
vi.mock('../tauri/storage', () => ({
  desktopKvGet: async (key: string) => fixture.storage.get(key),
  desktopKvSet: async (key: string, value: unknown) => fixture.storage.set(key, value),
  desktopKvRemove: async (key: string) => fixture.storage.delete(key),
}))

beforeEach(() => {
  vi.resetAllMocks()
  fixture.storage.clear()
  fixture.account.mid = 100
  autoActionStore.setState({ workflows: [], history: { danmaku: [], privateMsg: [], command: [] } })
})

afterEach(() => autoActionStore.getState().dispose())

async function run(type: ActionType, config: ActionConfig, template = '') {
  const rule = createDefaultAutoActionItem(TriggerType.DANMAKU, type)
  rule.actionConfig = config
  rule.template = template
  const { id } = await autoActionStore.getState().createFromRule(rule)
  const [result] = await autoActionStore
    .getState()
    .runTrigger(TriggerType.DANMAKU, { uid: 1, uname: '小满' }, { workflowId: id })
  return result
}

it('publishes an OBS notification to the signed-in owner and renders title and body', async () => {
  const result = await run(
    ActionType.OBS_NOTIFY,
    {
      obsNotifyTitle: '欢迎 {{user.name}}',
      obsNotifyType: 'failed',
      obsNotifySource: 'automation',
    },
    '你好，{{user.name}}',
  )
  expect(result).toMatchObject({ ok: true, rendered: '你好，小满' })
  expect(fixture.publish).toHaveBeenCalledWith('obs:notify:12', 'PublishObsNotification', {
    Type: 'failed',
    Title: '欢迎 小满',
    Message: '你好，小满',
    Source: 'automation',
    UserName: '小满',
    Timestamp: expect.any(Number),
  })
})

it('uses false and zero settings and records device errors in workflow history', async () => {
  expect(
    await run(ActionType.VTS_ACCESSORY, { vtsAccessoryId: 'hat', vtsAccessoryVisible: false }),
  ).toMatchObject({ ok: true })
  expect(
    await run(ActionType.VTS_POST_PROCESSING, {
      vtsPostProcessingEnabled: false,
      vtsPostProcessingFadeTime: 0,
    }),
  ).toMatchObject({ ok: true, rendered: '关闭滤镜' })
  fixture.scene.mockResolvedValueOnce({ ok: false, message: '场景不存在' })
  expect(await run(ActionType.OBS_SWITCH_SCENE, { obsSceneName: '主场景' })).toMatchObject({
    ok: false,
    error: '场景不存在',
  })
  expect(fixture.accessory).toHaveBeenCalledWith('hat', false)
  expect(fixture.postProcessing).toHaveBeenCalledWith(false, undefined, 0)
  fixture.filter.mockRejectedValueOnce(new Error('OBS 未连接'))
  const result = await run(ActionType.OBS_FILTER_ENABLED, {
    obsSourceName: 'camera',
    obsFilterName: 'chroma',
    obsFilterEnabled: false,
  })
  expect(fixture.filter).toHaveBeenCalledWith('camera', 'chroma', false)
  expect(result).toMatchObject({ ok: false, error: 'OBS 未连接' })
  expect(autoActionStore.getState().history.command[0]).toMatchObject({
    success: false,
    error: 'OBS 未连接',
  })
})

it('cleans up only the recorded live post for the current Bilibili account and supports retrying', async () => {
  fixture.publishDynamic.mockResolvedValueOnce('live-1').mockResolvedValueOnce('other-1')
  expect(
    await run(ActionType.PUBLISH_DYNAMIC, { dynamicPinOnPublish: true }, '已开播'),
  ).toMatchObject({ ok: true })
  expect(fixture.pinDynamic).toHaveBeenCalledWith('fixture', 'live-1', true)
  expect(
    await run(ActionType.PUBLISH_DYNAMIC, { dynamicRecordAsLivePost: false }, '公告'),
  ).toMatchObject({ ok: true })
  fixture.account.mid = 200
  expect(await run(ActionType.DELETE_LIVE_DYNAMIC, {})).toMatchObject({ ok: false })
  expect(fixture.deleteDynamic).not.toHaveBeenCalled()
  fixture.account.mid = 100
  fixture.deleteDynamic.mockRejectedValueOnce(new Error('删除失败'))
  expect(await run(ActionType.DELETE_LIVE_DYNAMIC, {})).toMatchObject({ ok: false })
  expect(await run(ActionType.DELETE_LIVE_DYNAMIC, {})).toMatchObject({ ok: true })
  expect(fixture.deleteDynamic.mock.calls).toEqual([
    ['fixture', 'live-1'],
    ['fixture', 'live-1'],
  ])
  expect(await run(ActionType.DELETE_LIVE_DYNAMIC, {})).toMatchObject({ ok: false })
})

it('subscribes to follow and unexpected disconnect events for the desktop session', async () => {
  await autoActionStore.getState().init()
  expect(autoActionStore.getState().workflows.every(({ enabled }) => !enabled)).toBe(true)
  for (const trigger of [TriggerType.FOLLOW, TriggerType.DANMAKU_DISCONNECTED]) {
    const rule = createDefaultAutoActionItem(trigger, ActionType.SEND_NOTIFICATION)
    rule.template = trigger === TriggerType.FOLLOW ? '欢迎 {{user.name}}' : '弹幕断开'
    await autoActionStore.getState().createFromRule(rule)
  }
  fixture.listeners.event?.({
    id: 'follow-1',
    kind: 'follow',
    roomId: 34,
    timestamp: 1,
    uid: 1,
    uname: '小满',
    guardLevel: 0,
  })
  fixture.listeners.phase?.({ phase: 'stopped' }, { phase: 'connected' })
  fixture.listeners.phase?.({ phase: 'connecting' }, { phase: 'stopped' })
  fixture.listeners.phase?.(
    { phase: 'connecting', error: '正在重连', roomId: 34 },
    { phase: 'connected' },
  )
  fixture.listeners.phase?.(
    { phase: 'connecting', error: '正在重连', roomId: 34 },
    { phase: 'connected' },
  )
  await vi.waitFor(() => expect(autoActionStore.getState().history.command).toHaveLength(2))
  expect(fixture.notify.mock.calls.map(([options]) => options.body)).toEqual([
    '欢迎 小满',
    '弹幕断开',
  ])
  autoActionStore.getState().dispose()
  expect(fixture.listeners.event).toBeUndefined()
  expect(fixture.listeners.phase).toBeUndefined()
})
