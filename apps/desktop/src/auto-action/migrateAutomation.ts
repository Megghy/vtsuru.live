import { createDefaultAutoActionItem } from './flowMapper'
import {
  TriggerType,
  type ActionHistoryRecord,
  type AutoActionItem,
  type CheckInConfig,
} from './types'

export function createCheckInReply(id: string, name: string, template: string): AutoActionItem {
  return { ...createDefaultAutoActionItem(TriggerType.DANMAKU), id, name, template }
}

export const defaultCheckInConfig: CheckInConfig = {
  enabled: false,
  sendReply: true,
  successAction: createCheckInReply(
    'check-in-success',
    '签到成功回复',
    '@{{user.name}} 签到成功，获得 {{checkin.points}} 积分',
  ),
  cooldownAction: createCheckInReply(
    'check-in-duplicate',
    '重复签到回复',
    '{{user.name}} 你今天已经签到过啦，明天再来吧！',
  ),
  earlyBird: {
    enabled: false,
    successAction: createCheckInReply(
      'check-in-early',
      '早鸟签到回复',
      '恭喜 {{user.name}} 完成早鸟签到！获得 {{checkin.points}} 积分',
    ),
  },
}

type StoredReply = string | AutoActionItem
export interface StoredCheckInConfig {
  enabled?: boolean
  sendReply?: boolean
  successAction?: StoredReply
  cooldownAction?: StoredReply
  earlyBird?: { enabled?: boolean; successAction?: StoredReply }
}

function migrateReply(previous: StoredReply | undefined, current: AutoActionItem) {
  if (typeof previous === 'string') return { ...current, template: previous }
  return previous ?? current
}

export function migrateCheckInConfig(previous: StoredCheckInConfig | null): CheckInConfig {
  if (!previous) return defaultCheckInConfig
  return {
    enabled: previous.enabled ?? previous.sendReply ?? defaultCheckInConfig.enabled,
    sendReply: previous.sendReply ?? defaultCheckInConfig.sendReply,
    successAction: migrateReply(previous.successAction, defaultCheckInConfig.successAction),
    cooldownAction: migrateReply(previous.cooldownAction, defaultCheckInConfig.cooldownAction),
    earlyBird: {
      enabled: previous.earlyBird?.enabled ?? false,
      successAction: migrateReply(
        previous.earlyBird?.successAction,
        defaultCheckInConfig.earlyBird.successAction,
      ),
    },
  }
}

interface LegacyHistoryRecord extends Pick<
  ActionHistoryRecord,
  'id' | 'success' | 'error' | 'timestamp' | 'actionType'
> {
  actionId: string
  actionName: string
  content: string
  target?: string
}

export type StoredActionHistory = Array<LegacyHistoryRecord | ActionHistoryRecord>

export function migrateActionHistory(
  history: StoredActionHistory,
  category: ActionHistoryRecord['category'],
) {
  return history
    .map((item) => {
      if ('workflowId' in item) return item
      const { actionId, actionName, content, target, ...record } = item
      return {
        ...record,
        category,
        triggerType: TriggerType.DANMAKU,
        workflowId: actionId,
        workflowName: actionName,
        renderedContent: content,
        targetUser: target,
      }
    })
    .sort((left, right) => right.timestamp - left.timestamp)
}
