import { QueueStatus, SongRequestStatus } from '@vtsuru/api/generated'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { autoActionStore } from './autoActionStore'
import { createDefaultAutoActionItem } from './flowMapper'
import {
  cleanupLiveDynamic,
  publishOnLiveStart,
  readLiveDynamicSettings,
} from './liveDynamicActions'
import { createCheckInReply } from './migrateAutomation'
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
  sendDanmaku: vi.fn(),
  sendPrivateMessage: vi.fn(),
  songSnapshot: vi.fn(),
  queueSnapshot: vi.fn(),
  handlers: new Map<string, (data?: unknown) => void>(),
  auth: { isDemoMode: true, account: { id: 12, biliRoomId: 34, biliUserId: 100, name: '小满' } },
  storage: new Map<string, unknown>(),
  account: {
    id: 'main',
    name: 'B 站主播',
    face: '',
    addedAt: 0,
    isValid: true,
    mid: 100,
    cookie: 'fixture',
  },
  publish: vi.fn(),
  filter: vi.fn(),
  scene: vi.fn(),
  accessory: vi.fn(),
  postProcessing: vi.fn(),
  publishDynamic: vi.fn(),
  checkTianxuan: vi.fn(),
  pinDynamic: vi.fn(),
  deleteDynamic: vi.fn(),
}))

vi.mock('@vtsuru/api', () => ({
  unwrapOk: (response: { data: unknown }) => response.data,
  getDefaultRealtimeBus: () => ({
    publish: fixture.publish,
    subscribe(
      topic: string,
      event: string,
      handler: (data?: unknown) => void,
      _key: string,
      status?: (connected: boolean) => void,
    ) {
      const key = `${topic}/${event}`
      fixture.handlers.set(key, handler)
      status?.(true)
      return () => fixture.handlers.delete(key)
    },
  }),
}))
vi.mock('@vtsuru/api/generated/live-request', () => ({
  getApiLiveRequestGetActive: fixture.songSnapshot,
}))
vi.mock('@vtsuru/api/generated/queue', () => ({
  getApiQueueGetActiveAndSettings: fixture.queueSnapshot,
}))
vi.mock('@vtsuru/ui', () => ({ toast: { success: vi.fn() } }))
vi.mock('../api/biliLiveApi', () => ({
  publishBiliTextDynamic: fixture.publishDynamic,
  checkTianxuanStatus: fixture.checkTianxuan,
  toggleTopBiliDynamic: fixture.pinDynamic,
  deleteBiliDynamic: fixture.deleteDynamic,
}))
vi.mock('../stores/biliAccountStore', () => ({
  biliAccountStore: {
    getState: () => ({
      getMainAccount: () => fixture.account,
      sendLiveDanmaku: fixture.sendDanmaku,
      sendPrivateMessage: fixture.sendPrivateMessage,
    }),
  },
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
  desktopAuthStore: { getState: () => fixture.auth },
}))
vi.mock('../stores/infoStore', () => ({
  infoStore: {
    getState: () => ({ isLiveStreaming: true, streamingInfo: { liveStartTimeMs: 1000 } }),
  },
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
  desktopKvGet: async (key: string) => fixture.storage.get(key) ?? null,
  readPreviousDesktopKv: async (key: string) => fixture.storage.get(key),
  desktopKvSet: async (key: string, value: unknown) => fixture.storage.set(key, value),
  desktopKvRemove: async (key: string) => fixture.storage.delete(key),
}))

beforeEach(() => {
  vi.resetAllMocks()
  fixture.storage.clear()
  fixture.account.mid = 100
  fixture.auth.isDemoMode = true
  autoActionStore.setState({ workflows: [], history: { danmaku: [], privateMsg: [], command: [] } })
})

afterEach(() => {
  autoActionStore.getState().dispose()
  vi.unstubAllGlobals()
})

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

it('hydrates the website snapshot without replaying old requests, then emits queue and song transitions', async () => {
  fixture.auth.isDemoMode = false
  const user = { name: '小满', uid: 1 }
  const old = { id: 1, status: SongRequestStatus.Waiting, songName: '旧歌', user }
  const next = { id: 2, status: SongRequestStatus.Waiting, songName: '新歌', user }
  fixture.songSnapshot
    .mockResolvedValueOnce({ data: [old] })
    .mockResolvedValue({ data: [old, { ...next, status: SongRequestStatus.Singing }] })
  const entries = [
    { id: 1, status: QueueStatus.Waiting, user },
    { id: 2, status: QueueStatus.Waiting, user: { name: '小鹿', uid: 2 } },
  ]
  fixture.queueSnapshot
    .mockResolvedValueOnce({ data: { queue: [entries[0]], setting: { teamSize: 2 } } })
    .mockResolvedValue({
      data: {
        queue: entries.map((item) => ({ ...item, status: QueueStatus.Progressing })),
        setting: { teamSize: 2 },
      },
    })
  await autoActionStore.getState().init()
  const templates = {
    [TriggerType.SONG_REQUEST]: '收到 {{song.name}}',
    [TriggerType.SONG_START]: '开唱 {{song.name}}',
    [TriggerType.QUEUE_JOIN]: '加入 {{user.name}}',
    [TriggerType.QUEUE_NEXT_BATCH]: '请上场 {{queue.users}}',
  } as const
  for (const [trigger, template] of Object.entries(templates)) {
    const rule = createDefaultAutoActionItem(trigger as TriggerType, ActionType.SEND_NOTIFICATION)
    rule.template = template
    await autoActionStore.getState().createFromRule(rule)
  }
  expect(fixture.notify).not.toHaveBeenCalled()
  const songChanged = fixture.handlers.get('obs:display:live-request:12/Changed')!
  const queueChanged = fixture.handlers.get('obs:display:queue:12/Changed')!
  songChanged()
  songChanged()
  queueChanged()
  queueChanged()
  await vi.waitFor(() => expect(autoActionStore.getState().history.command).toHaveLength(4))
  expect(fixture.notify.mock.calls.map(([options]) => options.body)).toEqual(
    expect.arrayContaining(['收到 新歌', '开唱 新歌', '加入 小鹿', '请上场 小满、小鹿']),
  )
})

it('filters and deduplicates point orders and uses signed-in check-in responses', async () => {
  fixture.auth.isDemoMode = false
  const state = autoActionStore.getState()
  await state.init()
  const rule = createDefaultAutoActionItem(TriggerType.POINT_REDEEM, ActionType.SEND_NOTIFICATION)
  rule.template = '{{user.name}}兑换了{{pointOrder.goodsName}}'
  rule.triggerConfig = { pointGoodsIds: [5], pointIncludeFree: false }
  await state.createFromRule(rule)
  const onOrder = fixture.handlers.get('user:events:12/PointOrderRedeemed')!
  const order = { OrderId: 1, GoodsId: 5, GoodsName: '闪亮徽章', BuyerName: '小满', Point: 15 }
  onOrder({ ...order, OrderId: 2, IsFree: true })
  onOrder({ ...order, OrderId: 3, GoodsId: 55 })
  onOrder(order)
  onOrder(order)
  expect(fixture.handlers.has('user:events:12/CheckInResult')).toBe(false)
  await state.updateCheckInConfig({
    enabled: true,
    sendReply: true,
    successAction: createCheckInReply('ok', '签到', '{{user.name}}签到，{{checkin.points}}分'),
    cooldownAction: createCheckInReply('duplicate', '重复签到', '已签到'),
    earlyBird: {
      enabled: true,
      successAction: createCheckInReply('early', '早鸟签到', '早鸟第{{checkin.todayRank}}位'),
    },
  })
  const onCheckIn = fixture.handlers.get('user:events:12/CheckInResult')!
  onCheckIn({ Status: 0, TodayRank: 3, Timestamp: 5000, Event: { UName: '小满', UId: 1 } })
  onCheckIn({ Status: 1, Timestamp: 5100, Event: { UName: '小满', UId: 1 } })
  onCheckIn({ Status: 0, Points: 5, Timestamp: 3_600_000, Event: { UName: '小满', UId: 1 } })
  await vi.waitFor(() => expect(autoActionStore.getState().history.danmaku).toHaveLength(3))
  expect(fixture.notify.mock.calls.map(([options]) => options.body)).toEqual(['小满兑换了闪亮徽章'])
  expect(fixture.sendDanmaku.mock.calls).toEqual([
    [34, '早鸟第3位'],
    [34, '已签到'],
    [34, '小满签到，5分'],
  ])
})

it('keeps an audio action running until its configured end event and preserves mute volume', async () => {
  class FakeAudio extends EventTarget {
    volume = 1
    async play() {}
  }
  const audio = new FakeAudio()
  vi.spyOn(audio, 'play')
  vi.stubGlobal(
    'Audio',
    vi.fn(function createAudio() {
      return audio
    }),
  )
  const result = run(ActionType.PLAY_AUDIO, {
    audioSource: '/alert.wav',
    audioVolume: 0,
    audioWaitForEnd: true,
  })
  await vi.waitFor(() => expect(audio.play).toHaveBeenCalledOnce())
  expect(autoActionStore.getState().history.command).toHaveLength(0)
  expect(audio.volume).toBe(0)
  audio.dispatchEvent(new Event('ended'))
  await expect(result).resolves.toMatchObject({ ok: true })
})

it('loads Vue workspaces and preserves their check-in actions, schedule, and existing history', async () => {
  fixture.auth.isDemoMode = false
  const follow = createDefaultAutoActionItem(TriggerType.FOLLOW, ActionType.SEND_NOTIFICATION)
  follow.name = '旧关注规则'
  fixture.storage.set('autoAction.items', [follow])
  fixture.storage.set('autoAction.globalInterval', 75)
  fixture.storage.set('autoAction.globalMode', 'sequential')
  fixture.storage.set('autoAction.enabledTriggers', { follow: false })
  const reply = createDefaultAutoActionItem(TriggerType.DANMAKU, ActionType.SEND_NOTIFICATION)
  reply.name = '旧签到通知'
  reply.template = '收到{{user.name}}的签到'
  reply.actionConfig = { notificationTitle: '直播助手', notificationShowDesktop: false }
  fixture.storage.set('autoAction.checkin.config', {
    sendReply: true,
    successAction: reply,
    cooldownAction: '重复签到',
  })
  fixture.storage.set('autoAction_history_danmaku', [
    {
      id: 'old-1',
      actionId: follow.id,
      actionName: follow.name,
      actionType: ActionType.SEND_DANMAKU,
      content: '旧历史',
      target: '小满',
      timestamp: 1000,
      success: true,
    },
  ])
  await autoActionStore.getState().init()
  expect(autoActionStore.getState()).toMatchObject({
    workflows: [{ id: follow.id, name: '旧关注规则' }],
    globalInterval: 75,
    globalMode: 'sequential',
    enabledTriggerTypes: { follow: false, danmaku: true },
    history: {
      danmaku: [{ workflowId: follow.id, renderedContent: '旧历史', targetUser: '小满' }],
    },
    checkInConfig: {
      enabled: true,
      successAction: reply,
      cooldownAction: { template: '重复签到' },
    },
  })
  fixture.handlers.get('user:events:12/CheckInResult')?.({
    Success: true,
    Event: { UId: 1, UName: '小满' },
  })
  await vi.waitFor(() => expect(fixture.notify).toHaveBeenCalledOnce())
  expect(fixture.notify).toHaveBeenCalledWith(
    expect.objectContaining({ title: '直播助手', body: '收到小满的签到', showDesktop: false }),
  )
  expect(fixture.sendDanmaku).not.toHaveBeenCalled()
})

it('assigns guard codes by level, waits for delivery, and does not consume a failed send', async () => {
  fixture.auth.isDemoMode = false
  const state = autoActionStore.getState()
  const rule = createDefaultAutoActionItem(TriggerType.GUARD, ActionType.SEND_PRIVATE_MSG)
  rule.ignoreCooldown = true
  rule.template = '兑换码 {{guard.giftCode}} / {{gift.code}}'
  rule.triggerConfig.consumeGiftCode = true
  rule.triggerConfig.giftCodes = [
    { level: 3, codes: ['CAPTAIN'] },
    { level: 0, codes: ['COMMON'] },
  ]
  const workflow = await state.createFromRule(rule)
  const runGuard = (uid: number, dryRun = false) =>
    state.runTrigger(TriggerType.GUARD, { uid, guardLevel: 3 }, { workflowId: workflow.id, dryRun })
  const [preview] = await runGuard(1, true)
  expect(preview).toMatchObject({ rendered: '兑换码 GUARD-DEMO / GUARD-DEMO' })
  expect(fixture.sendPrivateMessage).not.toHaveBeenCalled()

  const fail = Promise.withResolvers<void>()
  fixture.sendPrivateMessage.mockReturnValueOnce(fail.promise).mockResolvedValue(undefined)
  const first = runGuard(1)
  const second = runGuard(2)
  await vi.waitFor(() => expect(fixture.sendPrivateMessage).toHaveBeenCalledTimes(1))
  fail.reject(new Error('私信失败'))
  expect(await first).toEqual([expect.objectContaining({ ok: false, error: '私信失败' })])
  expect(await second).toEqual([expect.objectContaining({ ok: true })])
  expect(fixture.sendPrivateMessage.mock.calls).toEqual([
    [1, '兑换码 CAPTAIN / CAPTAIN'],
    [2, '兑换码 CAPTAIN / CAPTAIN'],
  ])
  expect(await runGuard(3)).toEqual([
    expect.objectContaining({ rendered: '兑换码 COMMON / COMMON', ok: true }),
  ])
  expect(await runGuard(4)).toEqual([
    expect.objectContaining({ ok: false, error: '当前大航海等级无可用礼品码' }),
  ])
  expect(fixture.sendPrivateMessage).toHaveBeenCalledTimes(3)
  expect(fixture.storage.get('autoAction.workflows.v2')).toEqual([
    expect.objectContaining({
      legacyRule: expect.objectContaining({
        triggerConfig: expect.objectContaining({
          giftCodes: [
            { level: 3, codes: [] },
            { level: 0, codes: [] },
          ],
        }),
      }),
    }),
  ])
})

it('ignores only the active Tianxuan keyword and shares status checks across workflows', async () => {
  fixture.auth.isDemoMode = false
  fixture.checkTianxuan.mockResolvedValueOnce({ status: 1, danmu: '我要参加' })
  const state = autoActionStore.getState()
  const ignored = createDefaultAutoActionItem(TriggerType.DANMAKU, ActionType.SEND_NOTIFICATION)
  ignored.ignoreCooldown = true
  ignored.template = '过滤规则 {{danmaku.msg}}'
  const enabled = createDefaultAutoActionItem(TriggerType.DANMAKU, ActionType.SEND_NOTIFICATION)
  enabled.ignoreCooldown = true
  enabled.triggerConfig.ignoreTianXuan = false
  enabled.template = '普通规则 {{danmaku.msg}}'
  await state.createFromRule(ignored)
  await state.createFromRule(enabled)
  const event = (msg: string) => ({ msg, roomId: 72 })
  const optIn = await state.runTrigger(TriggerType.DANMAKU, event('我要参加'))
  expect(optIn.map(({ rendered }) => rendered)).toEqual(['普通规则 我要参加'])
  const normal = await state.runTrigger(TriggerType.DANMAKU, event('我想参加'))
  expect(normal.map(({ rendered }) => rendered)).toEqual(['过滤规则 我想参加', '普通规则 我想参加'])
  expect(fixture.checkTianxuan.mock.calls).toEqual([['fixture', 72]])

  fixture.checkTianxuan.mockResolvedValueOnce({ status: 2, danmu: '我要参加' })
  const after = await state.runTrigger(TriggerType.DANMAKU, { ...event('我要参加'), roomId: 73 })
  expect(after.map(({ rendered }) => rendered)).toEqual(['过滤规则 我要参加', '普通规则 我要参加'])
})

it('migrates the linked account’s live dynamic settings and retries pinning independently after deletion', async () => {
  fixture.storage.set('Client.BiliDynamicAutomation', {
    autoPublishOnLiveStart: true,
    liveStartTemplate: '{uname} 在 {roomId} 开播：{title}',
    pinLiveStartDynamic: true,
    autoDeleteOnLiveEnd: true,
    restoreTopDynamicId: '778899',
    lastLiveDynamicId: '5500',
  })
  const another = { ...fixture.account, mid: 999 }
  expect(await readLiveDynamicSettings(another)).toMatchObject({
    autoPublishOnLiveStart: false,
    lastLiveDynamicId: '',
  })
  expect(await readLiveDynamicSettings(fixture.account)).toMatchObject({
    lastLiveDynamicId: '5500',
  })

  fixture.publishDynamic.mockResolvedValueOnce('9900')
  await expect(publishOnLiveStart(fixture.account, '声音包含 $& 与 {uname}', 34)).resolves.toBe(
    '9900',
  )
  expect(fixture.publishDynamic).toHaveBeenCalledWith(
    'fixture',
    '小满 在 34 开播：声音包含 $& 与 {uname}',
  )
  expect(fixture.pinDynamic).toHaveBeenCalledWith('fixture', '9900', true)

  fixture.pinDynamic.mockRejectedValueOnce(new Error('稍后再试'))
  await expect(cleanupLiveDynamic(fixture.account, true)).rejects.toThrow('恢复置顶失败')
  expect(await readLiveDynamicSettings(fixture.account)).toMatchObject({
    lastLiveDynamicId: '',
    pendingTopDynamicId: '778899',
  })
  await expect(cleanupLiveDynamic(fixture.account)).resolves.toEqual({
    deletedId: '',
    restoredId: '778899',
  })
  expect(fixture.deleteDynamic.mock.calls).toEqual([['fixture', '9900']])
  expect(fixture.pinDynamic.mock.calls.slice(-2)).toEqual([
    ['fixture', '778899', true],
    ['fixture', '778899', true],
  ])
  await expect(cleanupLiveDynamic(fixture.account)).resolves.toBeNull()
})
