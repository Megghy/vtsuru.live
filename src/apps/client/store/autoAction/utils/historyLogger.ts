import { persistedGetJson, persistedRemoveItem, persistedSetJson } from '@/shared/storage/persist'

import type { TriggerType } from '../types'
import { ActionType } from '../types'

export enum HistoryType {
  DANMAKU = 'danmaku',
  PRIVATE_MSG = 'privateMsg',
  COMMAND = 'command',
}

export interface HistoryItem {
  id: string
  actionId: string
  actionName: string
  actionType: ActionType
  triggerType?: TriggerType
  timestamp: number
  content: string
  target?: string
  success: boolean
  error?: string
}

const HISTORY_CAPACITY = 1000

const HISTORY_KEYS = {
  [HistoryType.DANMAKU]: 'autoAction_history_danmaku',
  [HistoryType.PRIVATE_MSG]: 'autoAction_history_privateMsg',
  [HistoryType.COMMAND]: 'autoAction_history_command',
}

// 按存储键串行化读写，防止并发触发丢失历史记录
const writeQueues = new Map<string, Promise<void>>()

async function addToCircularQueue(key: string, item: HistoryItem, capacity: number): Promise<void> {
  const prev = writeQueues.get(key) ?? Promise.resolve()
  const next = prev
    .catch(() => {})
    .then(async () => {
      const history = (await persistedGetJson<HistoryItem[]>(key)) ?? []
      history.push(item)
      if (history.length > capacity) {
        history.splice(0, history.length - capacity)
      }
      await persistedSetJson(key, history)
    })
  writeQueues.set(key, next)
  await next
}

export async function logDanmakuHistory(
  actionId: string,
  actionName: string,
  content: string,
  roomId: number,
  success: boolean,
  error?: string,
  triggerType?: TriggerType,
): Promise<void> {
  const historyItem: HistoryItem = {
    id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionId,
    actionName,
    actionType: ActionType.SEND_DANMAKU,
    triggerType,
    timestamp: Date.now(),
    content,
    target: roomId.toString(),
    success,
    error,
  }

  await addToCircularQueue(HISTORY_KEYS[HistoryType.DANMAKU], historyItem, HISTORY_CAPACITY)
}

export async function logPrivateMsgHistory(
  actionId: string,
  actionName: string,
  content: string,
  userId: number,
  success: boolean,
  error?: string,
  triggerType?: TriggerType,
): Promise<void> {
  const historyItem: HistoryItem = {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionId,
    actionName,
    actionType: ActionType.SEND_PRIVATE_MSG,
    triggerType,
    timestamp: Date.now(),
    content,
    target: userId.toString(),
    success,
    error,
  }

  await addToCircularQueue(HISTORY_KEYS[HistoryType.PRIVATE_MSG], historyItem, HISTORY_CAPACITY)
}

export async function logCommandHistory(
  actionId: string,
  actionName: string,
  content: string,
  success: boolean,
  error?: string,
  actionType: ActionType = ActionType.SEND_NOTIFICATION,
  triggerType?: TriggerType,
): Promise<void> {
  const historyItem: HistoryItem = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionId,
    actionName,
    actionType,
    triggerType,
    timestamp: Date.now(),
    content,
    success,
    error,
  }

  await addToCircularQueue(HISTORY_KEYS[HistoryType.COMMAND], historyItem, HISTORY_CAPACITY)
}

export async function getHistoryByType(type: HistoryType): Promise<HistoryItem[]> {
  return (await persistedGetJson<HistoryItem[]>(HISTORY_KEYS[type])) || []
}

export async function getAllHistory(): Promise<Array<HistoryItem & { historyType: HistoryType }>> {
  const [danmaku, privateMsg, command] = await Promise.all([
    getHistoryByType(HistoryType.DANMAKU),
    getHistoryByType(HistoryType.PRIVATE_MSG),
    getHistoryByType(HistoryType.COMMAND),
  ])
  return [
    ...danmaku.map((item) => ({ ...item, historyType: HistoryType.DANMAKU })),
    ...privateMsg.map((item) => ({ ...item, historyType: HistoryType.PRIVATE_MSG })),
    ...command.map((item) => ({ ...item, historyType: HistoryType.COMMAND })),
  ].toSorted((a, b) => b.timestamp - a.timestamp)
}

export async function clearHistory(type: HistoryType): Promise<void> {
  await persistedRemoveItem(HISTORY_KEYS[type])
}

export async function clearAllHistory(): Promise<void> {
  await Promise.all(Object.values(HistoryType).map(async (type) => clearHistory(type)))
}
