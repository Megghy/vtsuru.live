import type { Ref } from 'vue'

import type { ResponseQueueModel } from '@/api/client-types'
import type { SettingQueue } from '@/api/generated/model'
import { QueueStatus } from '@/api/generated/model'
import {
  postApiQueueBatchStatus,
  postApiQueueDeactivate,
  postApiQueueDelete,
  postApiQueuePin,
  postApiQueueReorder,
  postApiQueueResetOrder,
  postApiQueueSetStatus,
} from '@/api/generated/queue/queue'
import {
  postApiQueueFinishAndNextBatch,
  postApiQueueNextBatch,
  postApiQueueReplaceMember,
  postApiQueueUpdateItem,
} from '@/api/queueExtras'
import { formatUserError } from '@/shared/utils/userError'
export function createQueueOperations({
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
}: {
  localQueues: Ref<ResponseQueueModel[]>
  isBatchLoading: Ref<boolean>
  originQueue: Ref<ResponseQueueModel[]>
  isLoggedIn: Ref<boolean>
  configCanEdit: Ref<boolean>
  markOperating: (id: number, active: boolean) => void
  settings: Ref<SettingQueue>
  teamSize: Ref<number>
  sourceList: Ref<ResponseQueueModel[]>
  unfilteredQueue: Ref<ResponseQueueModel[]>
  progressingQueue: Ref<ResponseQueueModel[]>
  waitingQueue: Ref<ResponseQueueModel[]>
  updateActive: () => Promise<void>
  saveSettings: (nextSetting?: SettingQueue) => Promise<boolean>
  statusLabels: Record<QueueStatus, string>
}) {
  function applyQueueStatusUpdate(item: ResponseQueueModel, status: QueueStatus, refundPoint: boolean, now: number) {
    item.status = status
    if (status === QueueStatus.Progressing && !item.startAt) {
      item.startAt = now
    }
    if (status > QueueStatus.Progressing) {
      item.finishAt = now
      item.isPinned = false
    }
    if (status === QueueStatus.Cancel && refundPoint && item.pointCost && item.pointCost > 0) {
      item.pointRefunded = true
    }
  }

  function upsertOriginItems(items: ResponseQueueModel[]) {
    for (const item of items) {
      const idx = originQueue.value.findIndex((q) => q.id === item.id)
      if (idx > -1) {
        originQueue.value.splice(idx, 1, item)
      } else {
        originQueue.value.unshift(item)
      }
    }
  }

  async function setTeamSize(size: number) {
    const clamped = Math.max(1, Math.min(20, Math.round(size)))
    const prev = settings.value.teamSize ?? 1
    if (prev === clamped) return true
    settings.value.teamSize = clamped
    if (!configCanEdit.value) {
      window.$message.success(clamped > 1 ? `已切换为每车 ${clamped} 人组队模式` : '已切换为单人排队模式')
      return true
    }
    const ok = await saveSettings()
    if (!ok) {
      settings.value.teamSize = prev
      return false
    }
    return true
  }

  async function nextBatch(count?: number) {
    const targetTeamSize = count && count > 0 ? Math.min(20, Math.round(count)) : teamSize.value
    const slotsAvailable = Math.max(0, targetTeamSize - progressingQueue.value.length)
    if (slotsAvailable <= 0) {
      window.$message.info(`当前车队已满（${progressingQueue.value.length}/${targetTeamSize}），请先完成本局或空出位置`)
      return null
    }
    if (waitingQueue.value.length === 0) {
      window.$message.info('当前等待队列为空')
      return null
    }

    if (!isLoggedIn.value) {
      const now = Date.now()
      const maxBatch = localQueues.value.reduce((max, q) => Math.max(max, q.batchNo ?? 0), 0)
      const batchNo = progressingQueue.value[0]?.batchNo ?? maxBatch + 1
      const toStart = waitingQueue.value.slice(0, slotsAvailable)
      for (const item of toStart) {
        applyQueueStatusUpdate(item, QueueStatus.Progressing, false, now)
        item.batchNo = batchNo
      }
      window.$message.success(
        targetTeamSize > 1
          ? `已安排第 ${batchNo} 车上车（${toStart.length} 人）`
          : `已开始处理「${toStart[0]?.user?.name || '观众'}」`,
      )
      return { batchNo, finishedIds: [] as number[], started: toStart }
    }

    isBatchLoading.value = true
    try {
      const res = await postApiQueueNextBatch({ count: targetTeamSize })
      if (res.code === 200 && res.data) {
        upsertOriginItems(res.data.started ?? [])
        const started = res.data.started ?? []
        if (started.length > 0) {
          window.$message.success(
            targetTeamSize > 1
              ? `已安排第 ${res.data.batchNo} 车上车（${started.length} 人）`
              : `已开始处理「${started[0]?.user?.name || '观众'}」`,
          )
        } else {
          window.$message.info('当前没有等待中的观众')
        }
        return res.data
      }
      window.$message.error(formatUserError('安排下一队失败', res.message))
    } catch {
      // 兼容旧版后端：降级到单条状态更新
      const fallbackIds = waitingQueue.value.slice(0, slotsAvailable).map((q) => q.id)
      const ok = await batchUpdateStatus(fallbackIds, QueueStatus.Progressing)
      if (ok) {
        return { batchNo: 1, finishedIds: [] as number[], started: [] as ResponseQueueModel[] }
      }
    } finally {
      isBatchLoading.value = false
    }
    return null
  }

  async function finishAndNextBatch(count?: number) {
    const targetTeamSize = count && count > 0 ? Math.min(20, Math.round(count)) : teamSize.value
    const currentProgressing = [...progressingQueue.value]
    if (currentProgressing.length === 0 && waitingQueue.value.length === 0) {
      window.$message.info('当前队列为空')
      return null
    }

    if (!isLoggedIn.value) {
      const now = Date.now()
      const finishedIds = currentProgressing.map((q) => q.id)
      for (const item of currentProgressing) {
        applyQueueStatusUpdate(item, QueueStatus.Finish, false, now)
      }
      const maxBatch = localQueues.value.reduce((max, q) => Math.max(max, q.batchNo ?? 0), 0)
      const nextBatchNo = maxBatch + 1
      const toStart = waitingQueue.value.slice(0, targetTeamSize)
      for (const item of toStart) {
        applyQueueStatusUpdate(item, QueueStatus.Progressing, false, now)
        item.batchNo = nextBatchNo
      }
      if (finishedIds.length > 0 && toStart.length > 0) {
        window.$message.success(
          targetTeamSize > 1
            ? `本局 ${finishedIds.length} 人已完成，已安排第 ${nextBatchNo} 车（${toStart.length} 人）`
            : `已完成当前观众，下一位：${toStart[0]?.user?.name || '观众'}`,
        )
      } else if (finishedIds.length > 0) {
        window.$message.success(`本局 ${finishedIds.length} 人已完成，等待队列已清空`)
      } else if (toStart.length > 0) {
        window.$message.success(`已安排第 ${nextBatchNo} 车上车（${toStart.length} 人）`)
      }
      return { batchNo: nextBatchNo, finishedIds, started: toStart }
    }

    isBatchLoading.value = true
    try {
      const res = await postApiQueueFinishAndNextBatch({ count: targetTeamSize })
      if (res.code === 200 && res.data) {
        const now = Date.now()
        const finishedSet = new Set(res.data.finishedIds ?? [])
        for (const item of originQueue.value) {
          if (finishedSet.has(item.id)) {
            applyQueueStatusUpdate(item, QueueStatus.Finish, false, now)
          }
        }
        const started = res.data.started ?? []
        upsertOriginItems(started)

        if (finishedSet.size > 0 && started.length > 0) {
          window.$message.success(
            targetTeamSize > 1
              ? `本局 ${finishedSet.size} 人已完成，已安排第 ${res.data.batchNo} 车（${started.length} 人）`
              : `已完成当前观众，下一位：${started[0]?.user?.name || '观众'}`,
          )
        } else if (finishedSet.size > 0) {
          window.$message.success(`本局 ${finishedSet.size} 人已完成，暂无下一位等待观众`)
        } else if (started.length > 0) {
          window.$message.success(
            targetTeamSize > 1
              ? `已安排第 ${res.data.batchNo} 车上车（${started.length} 人）`
              : `已开始处理「${started[0]?.user?.name || '观众'}」`,
          )
        }
        return res.data
      }
      window.$message.error(formatUserError('切下一队失败', res.message))
    } catch {
      const progressingIds = currentProgressing.map((q) => q.id)
      const nextIds = waitingQueue.value.slice(0, targetTeamSize).map((q) => q.id)
      if (progressingIds.length > 0) {
        await batchUpdateStatus(progressingIds, QueueStatus.Finish)
      }
      if (nextIds.length > 0) {
        await batchUpdateStatus(nextIds, QueueStatus.Progressing)
      }
    } finally {
      isBatchLoading.value = false
    }
    return null
  }

  async function replaceMember(
    queueData: ResponseQueueModel,
    action: 'cancel' | 'defer' = 'cancel',
    refundPoint = false,
    pullNext = true,
  ) {
    const name = queueData.user?.name || '该观众'
    if (!isLoggedIn.value) {
      const now = Date.now()
      const target = localQueues.value.find((q) => q.id === queueData.id)
      if (!target) return null
      const batchNo = target.batchNo
      if (action === 'defer') {
        target.status = QueueStatus.Waiting
        target.isPinned = false
        target.batchNo = null
        target.sortOrder = Math.min(waitingQueue.value.length, teamSize.value) + 1
      } else {
        applyQueueStatusUpdate(target, QueueStatus.Cancel, false, now)
      }

      let replacement: ResponseQueueModel | null = null
      if (pullNext) {
        const candidate = waitingQueue.value.find((q) => q.id !== target.id)
        if (candidate) {
          applyQueueStatusUpdate(candidate, QueueStatus.Progressing, false, now)
          candidate.batchNo = batchNo ?? 1
          replacement = candidate
        }
      }
      window.$message.success(
        replacement
          ? `已${action === 'defer' ? '顺延' : '取消'}「${name}」，自动补位「${replacement.user?.name}」`
          : `已${action === 'defer' ? '顺延' : '取消'}「${name}」`,
      )
      return { replacedId: queueData.id, action, replacement }
    }

    markOperating(queueData.id, true)
    try {
      const res = await postApiQueueReplaceMember({
        id: queueData.id,
        action,
        refundPoint,
        pullNext,
      })
      if (res.code === 200 && res.data) {
        const now = Date.now()
        const target = originQueue.value.find((q) => q.id === queueData.id)
        if (target) {
          if (action === 'defer') {
            target.status = QueueStatus.Waiting
            target.isPinned = false
            target.batchNo = null
          } else {
            applyQueueStatusUpdate(target, QueueStatus.Cancel, refundPoint, now)
          }
        }
        if (res.data.replacement) {
          upsertOriginItems([res.data.replacement])
        }
        void updateActive()
        window.$message.success(
          res.data.replacement
            ? `已${action === 'defer' ? '顺延' : '移除'}「${name}」，自动补位「${res.data.replacement.user?.name || '观众'}」`
            : `已${action === 'defer' ? '顺延' : '移除'}「${name}」`,
        )
        return res.data
      }
      window.$message.error(formatUserError('换人补位失败', res.message))
    } catch (err: any) {
      window.$message.error(formatUserError('换人补位失败', err))
    } finally {
      markOperating(queueData.id, false)
    }
    return null
  }

  async function updateItem(id: number, payload: { content?: string | null; userName?: string | null }) {
    if (!isLoggedIn.value) {
      const target = localQueues.value.find((q) => q.id === id)
      if (!target) return null
      target.content = payload.content?.trim() || null
      if (payload.userName?.trim() && target.user) {
        target.user.name = payload.userName.trim()
      }
      window.$message.success('已更新排队备注')
      return target
    }

    markOperating(id, true)
    try {
      const res = await postApiQueueUpdateItem({
        id,
        content: payload.content ?? null,
        userName: payload.userName ?? null,
      })
      if (res.code === 200 && res.data) {
        upsertOriginItems([res.data])
        window.$message.success('已更新排队信息')
        return res.data
      }
      window.$message.error(formatUserError('更新失败', res.message))
    } catch (err: any) {
      window.$message.error(formatUserError('更新排队信息失败', err))
    } finally {
      markOperating(id, false)
    }
    return null
  }

  async function updateStatus(queueData: ResponseQueueModel, status: QueueStatus, refundPoint = false) {
    if (!isLoggedIn.value) {
      const localItem = localQueues.value.find((q) => q.id === queueData.id)
      if (localItem) {
        applyQueueStatusUpdate(localItem, status, false, Date.now())
        window.$message.success(`已更新本地 [${queueData.user?.name}] 队列状态为: ${STATUS_MAP[status]}`)
      }
      return
    }

    markOperating(queueData.id, true)
    try {
      const data = await postApiQueueSetStatus({ id: queueData.id, status, refundPoint })
      if (data.code === 200) {
        const item = originQueue.value.find((q) => q.id === queueData.id)
        if (item) {
          applyQueueStatusUpdate(item, status, refundPoint, Date.now())
        }
        window.$message.success(
          status === QueueStatus.Cancel && refundPoint && queueData.pointCost
            ? `已取消 [${queueData.user?.name}] 排队并退回积分`
            : `已更新 [${queueData.user?.name}] 队列状态为: ${STATUS_MAP[status]}`,
        )
      } else {
        window.$message.error(formatUserError('更新队列状态失败', data.message))
      }
    } catch (err: any) {
      window.$message.error(formatUserError('更新队列状态失败', err))
    } finally {
      markOperating(queueData.id, false)
    }
  }

  async function batchUpdateStatus(ids: number[], status: QueueStatus, refundPoint = false) {
    if (ids.length === 0) return false
    if (!isLoggedIn.value) {
      const idSet = new Set(ids)
      const now = Date.now()
      for (const q of localQueues.value) {
        if (idSet.has(q.id)) {
          applyQueueStatusUpdate(q, status, false, now)
        }
      }
      window.$message.success(`已批量更新 ${ids.length} 条记录`)
      return true
    }

    isBatchLoading.value = true
    try {
      const res = await postApiQueueBatchStatus({ ids, status, refundPoint })
      if (res.code === 200) {
        const updatedSet = new Set(res.data)
        const now = Date.now()
        for (const q of originQueue.value) {
          if (updatedSet.has(q.id)) {
            applyQueueStatusUpdate(q, status, refundPoint, now)
          }
        }
        window.$message.success(`已批量更新 ${res.data.length} 条排队状态为「${STATUS_MAP[status]}」`)
        return true
      }
      window.$message.error(formatUserError('批量更新失败', res.message))
    } catch (err: any) {
      window.$message.error(formatUserError('批量更新失败', err))
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  async function reorderQueue(orderedIds: number[]) {
    if (orderedIds.length === 0) return false
    if (isLoggedIn.value && isBatchLoading.value) return false

    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]))
    const snapshots: Array<{ item: ResponseQueueModel; prevOrder: number | null | undefined }> = []
    for (const item of sourceList.value) {
      const idx = orderMap.get(item.id)
      if (idx !== undefined) {
        snapshots.push({ item, prevOrder: item.sortOrder })
        item.sortOrder = idx
      }
    }

    if (!isLoggedIn.value) return true

    isBatchLoading.value = true
    try {
      const res = await postApiQueueReorder(orderedIds)
      if (res.code !== 200) {
        for (const snapshot of snapshots) {
          snapshot.item.sortOrder = snapshot.prevOrder
        }
        window.$message.error(formatUserError('保存排序失败', res.message))
        return false
      }
      return true
    } catch (err: any) {
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      window.$message.error(formatUserError('保存排序失败', err))
      return false
    } finally {
      isBatchLoading.value = false
    }
  }

  async function reorderWaitingQueue(
    targetId: number,
    buildReordered: (waiting: ResponseQueueModel[], idx: number) => ResponseQueueModel[] | null,
  ) {
    const waiting = unfilteredQueue.value.filter((q) => q.status === QueueStatus.Waiting)
    const idx = waiting.findIndex((q) => q.id === targetId)
    if (idx === -1) return false
    const reordered = buildReordered(waiting, idx)
    if (!reordered) return false
    const progressing = unfilteredQueue.value.filter((q) => q.status === QueueStatus.Progressing)
    return reorderQueue([...reordered.map((q) => q.id), ...progressing.map((q) => q.id)])
  }

  async function moveQueue(item: ResponseQueueModel, direction: 'up' | 'down') {
    await reorderWaitingQueue(item.id, (waiting, idx) => {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= waiting.length) return null
      if (Boolean(waiting[idx].isPinned) !== Boolean(waiting[targetIdx].isPinned)) return null
      const reordered = [...waiting]
      const [moved] = reordered.splice(idx, 1)
      reordered.splice(targetIdx, 0, moved)
      return reordered
    })
  }

  async function pinQueue(item: ResponseQueueModel, pinned?: boolean) {
    const nextPinned = pinned ?? !item.isPinned
    const prevPinned = Boolean(item.isPinned)
    if (nextPinned === prevPinned) return true

    const name = item.user?.name || '该观众'
    item.isPinned = nextPinned
    if (!isLoggedIn.value) {
      window.$message.success(nextPinned ? `已将「${name}」置顶` : `已取消置顶「${name}」`)
      return true
    }

    markOperating(item.id, true)
    try {
      const res = await postApiQueuePin({ id: item.id, isPinned: nextPinned })
      if (res.code === 200) {
        item.isPinned = Boolean(res.data)
        window.$message.success(item.isPinned ? `已将「${name}」置顶` : `已取消置顶「${name}」`)
        return true
      }
      item.isPinned = prevPinned
      window.$message.error(formatUserError(`${nextPinned ? '置顶' : '取消置顶'}失败`, res.message))
    } catch (err: any) {
      item.isPinned = prevPinned
      window.$message.error(formatUserError(`${nextPinned ? '置顶' : '取消置顶'}失败`, err))
    } finally {
      markOperating(item.id, false)
    }
    return false
  }

  async function resetOrder() {
    if (isLoggedIn.value && isBatchLoading.value) return false
    const snapshots: Array<{ item: ResponseQueueModel; prevOrder: number | null | undefined }> = []
    for (const item of sourceList.value) {
      if (item.status <= QueueStatus.Progressing) {
        snapshots.push({ item, prevOrder: item.sortOrder })
        item.sortOrder = null
      }
    }
    if (!isLoggedIn.value) {
      window.$message.success('已恢复为规则排序')
      return true
    }

    isBatchLoading.value = true
    try {
      const res = await postApiQueueResetOrder()
      if (res.code === 200) {
        window.$message.success('已恢复为规则排序')
        return true
      }
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      window.$message.error(formatUserError('恢复排序失败', res.message))
    } catch (err: any) {
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      window.$message.error(formatUserError('恢复排序失败', err))
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  async function deleteQueue(values: ResponseQueueModel[]): Promise<boolean> {
    if (!values || values.length === 0) return false
    const idSet = new Set(values.map((s) => s.id))
    if (isLoggedIn.value) {
      isBatchLoading.value = true
      try {
        const data = await postApiQueueDelete(values.map((s) => s.id))
        if (data.code === 200) {
          window.$message.success(`成功删除 ${values.length} 条记录`)
          originQueue.value = originQueue.value.filter((s) => !idSet.has(s.id))
          return true
        }
        window.$message.error(formatUserError('删除失败', data.message))
      } catch (err: any) {
        window.$message.error(formatUserError('删除记录失败', err))
      } finally {
        isBatchLoading.value = false
      }
      return false
    }

    localQueues.value = localQueues.value.filter((q) => !idSet.has(q.id))
    window.$message.success(`成功删除 ${values.length} 条本地记录`)
    return true
  }

  async function deactiveAllSongs(refundPoint = false) {
    const cancelLocal = (list: ResponseQueueModel[]) => {
      const now = Date.now()
      for (const s of list) {
        if (s.status <= QueueStatus.Progressing) {
          applyQueueStatusUpdate(s, QueueStatus.Cancel, refundPoint, now)
        }
      }
    }
    if (isLoggedIn.value) {
      isBatchLoading.value = true
      try {
        const data = await postApiQueueDeactivate({ refundPoint })
        if (data.code === 200) {
          cancelLocal(originQueue.value)
          window.$message.success(refundPoint ? '已全部取消并退回已消费积分' : '已全部取消当前排队')
        } else {
          window.$message.error(formatUserError('全部取消失败', data.message))
        }
      } catch (err: any) {
        window.$message.error(formatUserError('全部取消失败', err))
      } finally {
        isBatchLoading.value = false
      }
    } else {
      cancelLocal(localQueues.value)
      window.$message.success('已全部取消本地活动队列')
    }
  }

  return {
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
  }
}
