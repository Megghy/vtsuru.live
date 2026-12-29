import type { Ref } from 'vue'

import { useAccount } from '@/api/account'
import type { EventModel, ResponseQueueModel } from '@/api/client-types'
import type { DanmakuUserInfo, SettingQueue } from '@/api/generated/model'
import { EventDataTypes, QueueFrom, QueueGiftFilterType, QueueStatus } from '@/api/generated/model'
import { postApiQueueTryAdd } from '@/api/generated/queue/queue'
import type { useOBSNotification } from '@/domains/danmaku/useOBSNotification'
import { matchKeyword } from '@/shared/utils/queue'
import { formatUserError } from '@/shared/utils/userError'
export function createQueueDanmaku({
  accountInfo,
  obsNotification,
  localQueues,
  originQueue,
  isLoggedIn,
  settings,
  enabled,
  nextLocalId,
  updateActive,
  buildPaymentIncreaseMessage,
}: {
  accountInfo: ReturnType<typeof useAccount>
  obsNotification: ReturnType<typeof useOBSNotification>
  localQueues: Ref<ResponseQueueModel[]>
  originQueue: Ref<ResponseQueueModel[]>
  isLoggedIn: Ref<boolean>
  settings: Ref<SettingQueue>
  enabled: Ref<boolean>
  nextLocalId: () => number
  updateActive: () => Promise<void>
  buildPaymentIncreaseMessage: (
    name: string | undefined,
    payment: Pick<ResponseQueueModel, 'giftPrice' | 'mysteryBoxName' | 'mysteryBoxPrice'>,
    totalGiftPrice: number | null | undefined,
  ) => string
}) {
  function checkMatch(word: string) {
    return matchKeyword(word, settings.value.keyword ?? '', settings.value.matchType)
  }

  function checkMessage(eventData: EventModel): boolean {
    if (
      !isLoggedIn.value &&
      localQueues.value.some((q) => q.user?.uid === eventData.uid && q.status < QueueStatus.Finish)
    ) {
      return false
    }

    if (eventData.type === EventDataTypes.Message) {
      const text = eventData.msg.trim()
      const leaveKeyword = settings.value.leaveKeyword?.trim()
      if (
        isLoggedIn.value &&
        leaveKeyword &&
        (text.toLowerCase() === leaveKeyword.toLowerCase() ||
          text.toLowerCase().startsWith(`${leaveKeyword.toLowerCase()} `))
      ) {
        return true
      }

      const priorityKeyword = settings.value.allowPointPriority ? settings.value.pointPriorityKeyword?.trim() : ''
      if (priorityKeyword && text.toLowerCase().startsWith(priorityKeyword.toLowerCase())) {
        return true
      }
      if (!settings.value.keyword) return false
      return checkMatch(eventData.msg)
    }

    if (eventData.type === EventDataTypes.SC) {
      if (!settings.value.allowSC) return false
      const minSC = settings.value.minSCPrice ?? 0
      return minSC <= 0 || eventData.price >= minSC
    }

    if (eventData.type === EventDataTypes.Gift) {
      if (!settings.value.allowGift && !settings.value.allowIncreasePaymentBySendGift) {
        return false
      }
      const giftNames = (settings.value.giftNames ?? []).filter((n) => n.trim().length > 0)
      const hasNames = giftNames.length > 0
      const minPrice = settings.value.minGiftPrice ?? 0
      const hasPrice = minPrice > 0
      const nameMatch = hasNames && giftNames.some((n) => eventData.msg.toLowerCase() === n.trim().toLowerCase())
      const priceMatch = hasPrice && eventData.price >= minPrice

      let giftMatched = true
      if (hasNames && hasPrice) {
        giftMatched =
          settings.value.giftFilterType === QueueGiftFilterType.Or ? nameMatch || priceMatch : nameMatch && priceMatch
      } else if (hasNames) {
        giftMatched = nameMatch
      } else if (hasPrice) {
        giftMatched = priceMatch
      }

      if (settings.value.allowGift && giftMatched) {
        return isLoggedIn.value ? true : settings.value.sendGiftDirectJoin
      }

      if (settings.value.allowIncreasePaymentBySendGift) {
        return settings.value.allowIncreaseByAnyPayment || ((hasNames || hasPrice) && giftMatched)
      }
      return false
    }

    return true
  }

  async function add(danmaku: EventModel) {
    if (!checkMessage(danmaku)) return
    if (settings.value.enableOnStreaming && accountInfo.value?.streamerInfo?.isStreaming !== true) {
      obsNotification.recordLocal({
        Type: 'failed',
        Title: '排队',
        Source: 'queue',
        UserName: danmaku.uname,
        Message: '当前未开播，已开启仅开播时允许排队',
        Extras: { reasonCode: 'offline', publicMessage: '当前未开播' },
      })
      return
    }

    if (isLoggedIn.value) {
      if (!enabled.value) return
      try {
        const data = await postApiQueueTryAdd(danmaku as any)
        if (data.code === 200) {
          if (data.message === 'EventFetcher') return
          if (!data.data) {
            if (data.message && data.message !== 'OK') {
              window.$message.info(`[${danmaku.uname}] ${data.message}`)
            }
            void updateActive()
            return
          }
          const existingIndex = originQueue.value.findIndex((q) => q.id === data.data.id)
          if (existingIndex > -1) {
            const prev = originQueue.value[existingIndex]
            const oldPrice = prev?.giftPrice ?? 0
            const newPrice = data.data?.giftPrice ?? 0
            if (newPrice > oldPrice) {
              window.$message.info(
                buildPaymentIncreaseMessage(
                  data.data.user?.name,
                  {
                    giftPrice: newPrice - oldPrice,
                    mysteryBoxName: danmaku.mystery_box_name,
                    mysteryBoxPrice: danmaku.mystery_box_price,
                  },
                  newPrice,
                ),
              )
            } else if ((data.data?.priorityLevel ?? 0) > (prev?.priorityLevel ?? 0)) {
              window.$message.success(`[${danmaku.uname}] 使用积分插队成功`)
            }
            originQueue.value.splice(existingIndex, 1, data.data)
          } else {
            originQueue.value.push(data.data)
            window.$message.success(`[${danmaku.uname}] 添加至队列`)
          }
        } else {
          obsNotification.recordLocal({
            Type: 'failed',
            Title: '排队',
            Source: 'queue',
            UserName: danmaku.uname,
            Message: data.message || '排队失败',
          })
        }
      } catch (err: any) {
        window.$message.error(formatUserError(`[${danmaku.uname}] 添加队列失败`, err))
      }
    } else {
      const entry = {
        status: QueueStatus.Waiting,
        from:
          danmaku.type === EventDataTypes.Message
            ? QueueFrom.Danmaku
            : danmaku.type === EventDataTypes.SC
              ? QueueFrom.SC
              : QueueFrom.Gift,
        giftPrice:
          danmaku.type === EventDataTypes.Gift || danmaku.type === EventDataTypes.SC ? danmaku.price : undefined,
        mysteryBoxName: danmaku.type === EventDataTypes.Gift ? danmaku.mystery_box_name : undefined,
        mysteryBoxPrice: danmaku.type === EventDataTypes.Gift ? danmaku.mystery_box_price : undefined,
        content: danmaku.msg,
        user: {
          name: danmaku.uname,
          uid: danmaku.uid,
          oid: danmaku.open_id,
          fans_medal_level: danmaku.fans_medal_level,
          fans_medal_name: danmaku.fans_medal_name,
          fans_medal_wearing_status: danmaku.fans_medal_wearing_status,
          guard_level: danmaku.guard_level,
        } as DanmakuUserInfo,
        createAt: Date.now(),
        priorityLevel: 0,
        requestBy: '',
        isInLocal: true,
        id: nextLocalId(),
      } as ResponseQueueModel
      localQueues.value.unshift(entry)
      window.$message.success(`[${danmaku.uname}] 添加至本地队列`)
    }
  }

  function onGetDanmaku(danmaku: EventModel) {
    void add(danmaku)
  }
  function onGetGift(danmaku: EventModel) {
    void add(danmaku)
  }
  function onGetSC(danmaku: EventModel) {
    void add(danmaku)
  }

  return { checkMessage, add, onGetDanmaku, onGetGift, onGetSC }
}
