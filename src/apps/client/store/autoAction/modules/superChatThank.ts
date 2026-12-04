import type { Ref } from 'vue'

import type { EventModel } from '@/api/client-types'

import type { SendActionResult } from '../actionUtils'
import { executeActions, filterValidActions } from '../actionUtils'
import type { AutoActionItem, RuntimeState } from '../types'
import { TriggerType } from '../types'

export function matchesSuperChatTrigger(action: AutoActionItem, event: EventModel): boolean {
  if (!action.triggerConfig.scFilterMode || action.triggerConfig.scFilterMode === 'none') {
    return true
  }

  if (action.triggerConfig.scFilterMode === 'price') {
    const price = event.price || 0
    if (
      action.triggerConfig.scMinPrice !== undefined &&
      action.triggerConfig.scMinPrice !== null &&
      price < action.triggerConfig.scMinPrice
    ) {
      return false
    }
    if (
      action.triggerConfig.scMaxPrice !== undefined &&
      action.triggerConfig.scMaxPrice !== null &&
      price > action.triggerConfig.scMaxPrice
    ) {
      return false
    }
  }

  return true
}

/**
 * 醒目留言感谢模块
 * @param isLive 是否处于直播状态
 * @param roomId 房间ID
 * @param isTianXuanActive 是否处于天选时刻
 * @param sendLiveDanmaku 发送弹幕函数
 */
export function useSuperChatThank(
  isLive: Ref<boolean>,
  roomId: Ref<number | undefined>,
  isTianXuanActive: Ref<boolean>,
  sendLiveDanmaku: (roomId: number, message: string) => Promise<SendActionResult>,
) {
  /**
   * 处理醒目留言事件
   * @param event 醒目留言事件
   * @param actions 自动操作列表
   * @param runtimeState 运行时状态
   */
  function processSuperChat(event: EventModel, actions: AutoActionItem[], runtimeState: RuntimeState, isTest = false) {
    if (!roomId.value) return

    // 使用通用函数过滤有效的SC感谢操作
    const scActions = filterValidActions(actions, TriggerType.SUPER_CHAT, isLive, isTianXuanActive, { isTest })

    // 使用通用执行函数处理SC事件
    if (scActions.length > 0 && roomId.value) {
      executeActions(
        scActions,
        event,
        TriggerType.SUPER_CHAT,
        roomId.value,
        runtimeState,
        { sendLiveDanmaku },
        {
          isTest,
          customFilters: [(action) => matchesSuperChatTrigger(action, event)],
        },
      )
    }
  }

  return {
    processSuperChat,
  }
}
