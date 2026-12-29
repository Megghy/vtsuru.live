import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { AddBiliBlackList, PatchSetting, SaveSetting, SetFunctionEnabled, useAccount } from '@/api/account'
import type { ResponseQueueModel } from '@/api/client-types'
import type { DanmakuUserInfo, ResponseQueueStatsModel, SettingQueue } from '@/api/generated/model'
import {
  FunctionTypes,
  KeywordMatchType,
  QueueFrom,
  QueueGiftFilterType,
  QueueSortType,
  QueueStatus,
} from '@/api/generated/model'
import { getApiQueueGetActive, getApiQueueGetAll, getApiQueueStats } from '@/api/generated/queue/queue'
import { postApiQueueAddWithContent } from '@/api/queueExtras'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'
import { usePersistedStorage } from '@/shared/storage/persist'
import { GuidUtils } from '@/shared/utils'
import { formatDanmakuPrice, getGiftPaymentDisplayMeta } from '@/shared/utils/danmakuGiftDisplay'
import { normalizeTimestampMs, sortByQueueType } from '@/shared/utils/queue'
import { formatUserError } from '@/shared/utils/userError'

import { createQueueDanmaku } from './queueDanmaku'
import { createQueueOperations } from './queueOperations'
export function createDefaultQueueSetting(): SettingQueue {
  return {
    keyword: '排队',
    matchType: KeywordMatchType.Contains,
    sortType: QueueSortType.TimeFirst,
    queueMaxSize: 10,
    enableOnStreaming: false,
    allowAllDanmaku: true,
    allowFromWeb: true,
    needJianzhang: false,
    needTidu: false,
    needZongdu: false,
    fanMedalMinLevel: 0,
    sendGiftDirectJoin: true,
    sendGiftIgnoreLimit: false,
    allowGift: true,
    giftNames: [],
    minGiftPrice: 0.1,
    giftFilterType: QueueGiftFilterType.Or,
    allowIncreasePaymentBySendGift: true,
    allowIncreaseByAnyPayment: true,
    enableCooldown: false,
    cooldownSecond: 86400,
    zongduCooldownSecond: 10800,
    tiduCooldownSecond: 21600,
    jianzhangCooldownSecond: 43200,
    showRequireInfo: true,
    showPayment: true,
    showFanMadelInfo: true,
    isReverse: false,
    enablePointJoin: false,
    pointJoinCost: 0,
    pointIgnoreLimit: false,
    allowPointPriority: false,
    pointPriorityKeyword: '插队',
    pointPriorityCost: 100,
    teamSize: 1,
    leaveKeyword: '退队',
    allowSC: false,
    minSCPrice: 30,
    scIgnoreLimit: true,
    preventSameLiveRepeat: false,
    maxJoinPerLive: 0,
    autoClearOnLiveStart: false,
    hideWhenEmpty: false,
    showContent: true,
  }
}

export const STATUS_MAP = {
  [QueueStatus.Waiting]: '等待中',
  [QueueStatus.Progressing]: '处理中',
  [QueueStatus.Finish]: '已完成',
  [QueueStatus.Cancel]: '已取消',
}

export function getQueuePaymentMeta(
  item: Pick<ResponseQueueModel, 'giftPrice' | 'mysteryBoxName' | 'mysteryBoxPrice'>,
) {
  return getGiftPaymentDisplayMeta({
    giftPrice: item.giftPrice,
    mysteryBoxName: item.mysteryBoxName,
    mysteryBoxPrice: item.mysteryBoxPrice,
  })
}

function buildPaymentIncreaseMessage(
  userName: string | undefined,
  payment: Pick<ResponseQueueModel, 'giftPrice' | 'mysteryBoxName' | 'mysteryBoxPrice'>,
  totalGiftPrice: number | null | undefined,
) {
  const meta = getQueuePaymentMeta(payment)
  const total = formatDanmakuPrice(totalGiftPrice) ?? '0'
  return `${userName ?? '用户'} 通过发送礼物再次付费: ${meta.detailText ?? meta.compactText}，当前累计开出价: ￥${total}`
}

export function getQueueSourceText(data: ResponseQueueModel) {
  const meta = getQueuePaymentMeta(data)
  switch (data.from) {
    case QueueFrom.Danmaku:
      return meta.hasPaidGift || meta.hasMysteryBoxPayment ? `弹幕 | ${meta.shortText}` : '弹幕'
    case QueueFrom.Gift:
      return meta.hasPaidGift || meta.hasMysteryBoxPayment ? `礼物 | ${meta.shortText}` : '礼物'
    case QueueFrom.SC:
      return meta.hasPaidGift ? `SC | ${meta.shortText}` : 'SC'
    case QueueFrom.Web:
      return '网页排队'
    case QueueFrom.Manual:
      return '手动添加'
    default:
      return '未知'
  }
}

export const useQueue = defineStore('queue', () => {
  const accountInfo = useAccount()
  const obsNotification = useOBSNotification()

  const localQueues = usePersistedStorage('Local.Queue', [] as ResponseQueueModel[])
  const localIsReverse = usePersistedStorage('Queue.Settings.Reverse', false)
  const defaultKeyword = usePersistedStorage('Settings.Queue.DefaultKeyword', '排队')
  const defaultSettings = ref<SettingQueue>(createDefaultQueueSetting())

  const isBatchLoading = ref(false)
  const operatingIds = ref<number[]>([])
  const isLoading = computed({
    get: () => isBatchLoading.value || operatingIds.value.length > 0,
    set: (val: boolean) => {
      isBatchLoading.value = val
    },
  })

  const originQueue = ref<ResponseQueueModel[]>([])
  const newQueueName = ref('')
  const newQueueContent = ref('')
  const filterName = ref('')
  const filterNameContains = ref(true)
  const activeFilterName = ref('')
  const stats = ref<ResponseQueueStatsModel | null>(null)
  const isStatsLoading = ref(false)

  const isLoggedIn = computed(() => Boolean(accountInfo.value?.id && accountInfo.value.id > 0))
  const configCanEdit = computed(() => isLoggedIn.value)

  function isQueueOperating(id: number) {
    return operatingIds.value.includes(id)
  }

  function markOperating(id: number, active: boolean) {
    if (active) {
      if (!operatingIds.value.includes(id)) {
        operatingIds.value = [...operatingIds.value, id]
      }
    } else {
      operatingIds.value = operatingIds.value.filter((item) => item !== id)
    }
  }

  const settings = computed<SettingQueue>({
    get: () => (isLoggedIn.value ? accountInfo.value.settings.queue : defaultSettings.value),
    set: (value) => {
      if (isLoggedIn.value) {
        accountInfo.value.settings.queue = value
      } else {
        defaultSettings.value = value
      }
    },
  })

  const enabled = computed(() => accountInfo.value?.settings.enableFunctions.includes(FunctionTypes.Queue) ?? false)

  const teamSize = computed(() => {
    const raw = Number(settings.value.teamSize ?? 1)
    if (!Number.isFinite(raw)) return 1
    return Math.max(1, Math.min(20, Math.round(raw)))
  })

  const sourceList = computed(() => (isLoggedIn.value ? originQueue.value : localQueues.value))

  /** 未过滤的当前活跃队列（正在处理排最前） */
  const unfilteredQueue = computed(() => {
    const active = sourceList.value.filter((q) => (q?.status ?? QueueStatus.Cancel) < QueueStatus.Finish)
    const reverse = configCanEdit.value ? Boolean(settings.value.isReverse) : localIsReverse.value

    const sorted = sortByQueueType(active, settings.value.sortType, reverse, {
      createAt: (q) => q.createAt,
      guardLevel: (q) => q.user?.guard_level,
      price: (q) => q.giftPrice,
      fansMedalLevel: (q) => q.user?.fans_medal_level,
      fansMedalWearing: (q) => q.user?.fans_medal_wearing_status,
      priorityLevel: (q) => q.priorityLevel,
      sortOrder: (q) => q.sortOrder,
      isPinned: (q) => q.isPinned,
    })

    return sorted.toSorted((a, b) => {
      if (a.status === QueueStatus.Progressing && b.status !== QueueStatus.Progressing) return -1
      if (b.status === QueueStatus.Progressing && a.status !== QueueStatus.Progressing) return 1
      return 0
    })
  })

  const queue = computed(() => {
    const keyword = activeFilterName.value.trim().toLowerCase()
    if (!keyword) return unfilteredQueue.value
    return unfilteredQueue.value.filter(
      (q) => q?.user?.name?.toLowerCase().includes(keyword) || q?.content?.toLowerCase().includes(keyword),
    )
  })

  const progressingQueue = computed(() => unfilteredQueue.value.filter((q) => q.status === QueueStatus.Progressing))

  const waitingQueue = computed(() => unfilteredQueue.value.filter((q) => q.status === QueueStatus.Waiting))

  const hasCustomOrder = computed(() =>
    unfilteredQueue.value.some((q) => q.sortOrder !== null && q.sortOrder !== undefined),
  )

  const historySongs = computed(() => {
    return sourceList.value
      .filter((s) => s.status === QueueStatus.Finish || s.status === QueueStatus.Cancel)
      .toSorted(
        (a, b) =>
          (normalizeTimestampMs(b.finishAt) || normalizeTimestampMs(b.createAt)) -
          (normalizeTimestampMs(a.finishAt) || normalizeTimestampMs(a.createAt)),
      )
  })

  function nextLocalId() {
    return localQueues.value.length === 0 ? 1 : Math.max(...localQueues.value.map((s) => s.id)) + 1
  }

  const { checkMessage, add, onGetDanmaku, onGetGift, onGetSC } = createQueueDanmaku({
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
  })

  async function getAll(showLoading = true): Promise<{ ok: boolean; data: ResponseQueueModel[] }> {
    if (!isLoggedIn.value) return { ok: true, data: localQueues.value }
    if (showLoading) {
      isBatchLoading.value = true
    }
    try {
      const data = await getApiQueueGetAll()
      if (data.code === 200) {
        return { ok: true, data: data.data ?? [] }
      }
      window.$message.error(formatUserError('无法获取队列数据', data.message))
    } catch (err: any) {
      window.$message.error(formatUserError('获取队列数据失败', err))
    } finally {
      if (showLoading) {
        isBatchLoading.value = false
      }
    }
    return { ok: false, data: [] }
  }

  async function fetchStats() {
    if (!isLoggedIn.value) return null
    isStatsLoading.value = true
    try {
      const res = await getApiQueueStats()
      if (res.code === 200) {
        stats.value = res.data
        return res.data
      }
    } catch (err) {
      console.error('[QUEUE] 获取统计失败', err)
    } finally {
      isStatsLoading.value = false
    }
    return null
  }

  async function addManual(overrideName?: string, overrideContent?: string) {
    const targetName = (overrideName ?? newQueueName.value).trim()
    const targetContent = (overrideContent !== undefined ? overrideContent : newQueueContent.value).trim()
    if (!targetName) {
      window.$message.error('请输入用户名')
      return null
    }
    if (isLoggedIn.value) {
      try {
        const data = await postApiQueueAddWithContent({
          name: targetName,
          content: targetContent || undefined,
        })
        if (data.code === 200) {
          window.$message.success(`已手动添加用户至队列: ${data.data.user?.name}`)
          originQueue.value.unshift(data.data)
          if (!overrideName) {
            newQueueName.value = ''
            newQueueContent.value = ''
          }
          return data.data
        }
        window.$message.error(formatUserError('手动添加失败', data.message))
      } catch (err: any) {
        window.$message.error(formatUserError('手动添加失败', err))
      }
      return null
    }

    const entry = {
      status: QueueStatus.Waiting,
      from: QueueFrom.Manual,
      content: targetContent || undefined,
      user: { name: targetName } as DanmakuUserInfo,
      createAt: Date.now(),
      priorityLevel: 0,
      requestBy: '',
      isInLocal: true,
      id: nextLocalId(),
    } as ResponseQueueModel
    localQueues.value.unshift(entry)
    window.$message.success(`已手动添加用户至队列: ${targetName}`)
    if (!overrideName) {
      newQueueName.value = ''
      newQueueContent.value = ''
    }
    return entry
  }

  const {
    setTeamSize,
    nextBatch,
    finishAndNextBatch,
    replaceMember,
    updateItem,
    updateStatus,
    batchUpdateStatus,
    reorderQueue,
    moveQueue,
    pinQueue,
    resetOrder,
    deleteQueue,
    deactiveAllSongs,
  } = createQueueOperations({
    localQueues,
    isBatchLoading,
    originQueue,
    isLoggedIn,
    configCanEdit,
    markOperating,
    settings,
    teamSize,
    sourceList,
    unfilteredQueue,
    progressingQueue,
    waitingQueue,
    updateActive,
    saveSettings,
    statusLabels: STATUS_MAP,
  })

  let updateActiveTimer: ReturnType<typeof setInterval> | null = null
  let lifecycleGen = 0
  let inFlightInit: { gen: number; promise: Promise<void> } | null = null
  let isPollingActive = false

  async function updateActive() {
    if (!isLoggedIn.value || isPollingActive || isBatchLoading.value) return
    const gen = lifecycleGen
    isPollingActive = true
    let needsFullRefresh = false

    try {
      const data = await getApiQueueGetActive({ id: accountInfo.value?.id })
      if (gen !== lifecycleGen || data.code !== 200) return

      const hadExisting = originQueue.value.length > 0
      const activeList = data.data ?? []
      const activeIdSet = new Set(activeList.map((item) => item.id))
      needsFullRefresh = originQueue.value.some(
        (q) => q.status <= QueueStatus.Progressing && !operatingIds.value.includes(q.id) && !activeIdSet.has(q.id),
      )

      for (const item of activeList) {
        if (operatingIds.value.includes(item.id)) continue
        const existing = originQueue.value.find((s) => s.id === item.id)
        if (existing) {
          if (existing.status !== item.status) existing.status = item.status
          if (existing.priorityLevel !== item.priorityLevel) existing.priorityLevel = item.priorityLevel
          if (existing.pointCost !== item.pointCost) existing.pointCost = item.pointCost
          if (existing.pointRefunded !== item.pointRefunded) existing.pointRefunded = item.pointRefunded
          if (existing.sortOrder !== item.sortOrder) existing.sortOrder = item.sortOrder
          if (Boolean(existing.isPinned) !== Boolean(item.isPinned)) existing.isPinned = Boolean(item.isPinned)
          if (existing.content !== item.content) existing.content = item.content
          if (existing.startAt !== item.startAt) existing.startAt = item.startAt
          if (existing.batchNo !== item.batchNo) existing.batchNo = item.batchNo
          if (item.user?.name && existing.user && existing.user.name !== item.user.name) {
            existing.user.name = item.user.name
          }
          const paymentChanged =
            existing.giftPrice !== item.giftPrice ||
            existing.mysteryBoxName !== item.mysteryBoxName ||
            existing.mysteryBoxPrice !== item.mysteryBoxPrice
          if (paymentChanged) {
            const oldPrice = existing.giftPrice ?? 0
            const newPrice = item.giftPrice ?? 0
            if (newPrice > oldPrice) {
              window.$message.info(
                buildPaymentIncreaseMessage(
                  existing.user?.name,
                  {
                    giftPrice: newPrice - oldPrice,
                    mysteryBoxName: item.mysteryBoxName,
                    mysteryBoxPrice: item.mysteryBoxPrice,
                  },
                  newPrice,
                ),
              )
            }
            existing.giftPrice = item.giftPrice
            existing.mysteryBoxName = item.mysteryBoxName
            existing.mysteryBoxPrice = item.mysteryBoxPrice
          }
        } else {
          originQueue.value.unshift(item)
          if (hadExisting) {
            if (item.from === QueueFrom.Web) {
              window.$message.success(`[${item.user?.name}] 通过网页加入队列`)
            } else if (item.from === QueueFrom.Gift && settings.value.sendGiftDirectJoin) {
              window.$message.success(`[${item.user?.name}] 通过礼物加入队列`)
            } else if (item.from === QueueFrom.SC) {
              window.$message.success(`[${item.user?.name}] 通过 SC 加入队列`)
            }
          }
        }
      }
    } catch (err: any) {
      console.warn('[QUEUE] 更新活动队列失败:', err.message || err)
    } finally {
      isPollingActive = false
    }

    if (needsFullRefresh && gen === lifecycleGen && !isBatchLoading.value) {
      const result = await getAll(false)
      if (gen === lifecycleGen && result.ok) {
        originQueue.value = result.data
      }
    }
  }

  async function blockUser(item: ResponseQueueModel) {
    if (item.from !== QueueFrom.Danmaku && item.from !== QueueFrom.Gift) {
      window.$message.error(`[${item.user?.name}] 不是来自弹幕或礼物的用户，无法拉黑`)
      return
    }
    if (!item.user?.uid && !item.user?.oid) {
      window.$message.error(`观众「${item.user?.name || '未知'}」缺少可识别的账号信息，无法拉黑`)
      return
    }
    markOperating(item.id, true)
    try {
      const data = await AddBiliBlackList(GuidUtils.toOuid(item.user.uid, item.user.oid), item.user.name)
      if (data.code === 200) {
        window.$message.success(`[${item.user?.name}] 已添加到 B站黑名单`)
        await updateStatus(item, QueueStatus.Cancel)
      } else {
        window.$message.error(formatUserError('拉黑失败', data.message))
      }
    } catch (err: any) {
      window.$message.error(formatUserError('拉黑失败', err))
    } finally {
      markOperating(item.id, false)
    }
  }

  async function toggleFunction() {
    if (!isLoggedIn.value) return
    const isEnabling = !enabled.value

    try {
      if (isEnabling && !accountInfo.value.settings.queue.keyword) {
        const keywordOk = await PatchSetting('Queue', { keyword: defaultKeyword.value })
        if (!keywordOk) return
        settings.value.keyword = defaultKeyword.value
      }
      const ok = await SetFunctionEnabled(FunctionTypes.Queue, isEnabling)
      if (ok) {
        window.$message.success(`已${isEnabling ? '启用' : '禁用'}队列功能`)
      } else {
        window.$message.error(`队列功能${isEnabling ? '启用' : '禁用'}失败`)
      }
    } catch (err: any) {
      window.$message.error(formatUserError(`队列功能${isEnabling ? '启用' : '禁用'}失败`, err))
    }
  }

  async function saveSettings(nextSetting?: SettingQueue) {
    const prevSetting = {
      ...settings.value,
      giftNames: [...(settings.value.giftNames ?? [])],
    }
    if (nextSetting) {
      settings.value = nextSetting
    }
    if (!isLoggedIn.value) {
      window.$message.success('本地设置已更新 (未登录)')
      return true
    }
    isBatchLoading.value = true
    try {
      const success = await SaveSetting('Queue', settings.value)
      if (success) {
        window.$message.success('排队规则已保存')
        return true
      }
      settings.value = prevSetting
      window.$message.error('排队规则保存失败')
    } catch (err: any) {
      settings.value = prevSetting
      window.$message.error(formatUserError('保存设置失败', err))
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  function startUpdateTimer(gen = lifecycleGen) {
    if (gen !== lifecycleGen) return
    if (updateActiveTimer) {
      clearInterval(updateActiveTimer)
      updateActiveTimer = null
    }
    updateActiveTimer = setInterval(() => {
      void updateActive()
    }, 15000)
  }

  async function init() {
    const gen = lifecycleGen
    if (inFlightInit && inFlightInit.gen === gen) {
      return inFlightInit.promise
    }
    const run = (async () => {
      if (isLoggedIn.value) {
        const result = await getAll()
        if (gen !== lifecycleGen) return
        if (result.ok) {
          originQueue.value = result.data
        }
      }
      if (gen !== lifecycleGen) return
      startUpdateTimer(gen)
    })()
    const tracker = { gen, promise: run }
    inFlightInit = tracker
    try {
      await run
    } finally {
      if (inFlightInit === tracker) {
        inFlightInit = null
      }
    }
  }

  function dispose() {
    lifecycleGen++
    inFlightInit = null
    if (updateActiveTimer) {
      clearInterval(updateActiveTimer)
      updateActiveTimer = null
    }
  }

  return {
    isLoading,
    isBatchLoading,
    originQueue,
    localQueues,
    newQueueName,
    newQueueContent,
    filterName,
    filterNameContains,
    activeFilterName,
    localIsReverse,
    defaultKeyword,
    stats,
    isStatsLoading,
    STATUS_MAP,

    isLoggedIn,
    configCanEdit,
    enabled,
    teamSize,
    settings,
    queue,
    unfilteredQueue,
    progressingQueue,
    waitingQueue,
    hasCustomOrder,
    historySongs,
    isQueueOperating,

    init,
    dispose,
    fetchStats,
    add,
    addManual,
    setTeamSize,
    nextBatch,
    finishAndNextBatch,
    replaceMember,
    updateItem,
    updateStatus,
    batchUpdateStatus,
    reorderQueue,
    moveQueue,
    pinQueue,
    resetOrder,
    deleteQueue,
    deactiveAllSongs,
    updateActive,
    blockUser,
    checkMessage,
    toggleFunction,
    saveSettings,
    onGetDanmaku,
    onGetGift,
    onGetSC,
  }
})
