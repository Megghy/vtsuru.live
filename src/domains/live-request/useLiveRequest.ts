import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { AddBiliBlackList, useAccount } from '@/api/account'
import type { EventModel, SongRequestInfo } from '@/api/client-types'
import {
  getApiLiveRequestGetActive,
  getApiLiveRequestGetAll,
  getApiLiveRequestStats,
  postApiLiveRequestActive,
  postApiLiveRequestAdd,
  postApiLiveRequestBatchStatus,
  postApiLiveRequestCancel,
  postApiLiveRequestDeactivate,
  postApiLiveRequestDelete,
  postApiLiveRequestFinish,
  postApiLiveRequestPin,
  postApiLiveRequestReorder,
  postApiLiveRequestResetOrder,
  postApiLiveRequestSinging,
  postApiLiveRequestTryAdd,
} from '@/api/generated/live-request/live-request'
import type { ResponseLiveRequestStatsModel, ResponseSongModel } from '@/api/generated/model'
import { EventDataTypes, FunctionTypes, SongPlatform, SongRequestFrom, SongRequestStatus } from '@/api/generated/model'
import { postApiSongListAdd } from '@/api/generated/song-list/song-list'
import { postApiLiveRequestFinishAndNext, postApiLiveRequestUpdateItem } from '@/api/songRequestExtras'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'
import { notifyLiveRequestSingingChanged } from '@/domains/music/audioCoordinator'
import { usePersistedStorage } from '@/shared/storage/persist'
import { GuidUtils } from '@/shared/utils'
import { formatUserError, getUserErrorMessage } from '@/shared/utils/userError'
import { getGuardColor, getSCColor, normalizeTimestampMs, sortByQueueType } from '@/shared/utils/queue'

export const useLiveRequest = defineStore('songRequest', () => {
  const accountInfo = useAccount()
  const obsNotification = useOBSNotification()

  const localActiveSongs = usePersistedStorage('SongRequest.ActiveSongs', [] as SongRequestInfo[])
  const isReverse = usePersistedStorage('SongRequest.Settings.Reverse', false)
  const defaultPrefix = usePersistedStorage('Settings.SongRequest.DefaultPrefix', '点播')

  const isBatchLoading = ref(false)
  const operatingIds = ref<number[]>([])
  const isLoading = computed({
    get: () => isBatchLoading.value || operatingIds.value.length > 0,
    set: (val: boolean) => {
      isBatchLoading.value = val
    },
  })

  const originSongs = ref<SongRequestInfo[]>([])

  // 历史检索（独立于当前队列，避免在历史 Tab 搜索后导致当前队列静默空屏）
  const filterSongName = ref('')
  const filterSongNameContains = ref(true)
  const filterName = ref('')
  const filterNameContains = ref(true)

  // 当前队列检索
  const activeFilterKeyword = ref('')

  const newSongName = ref('')
  const selectedSong = ref<ResponseSongModel>()
  const isLrcLoading = ref('')

  const stats = ref<ResponseLiveRequestStatsModel | null>(null)
  const isStatsLoading = ref(false)

  const isLoggedIn = computed(() => {
    return accountInfo.value != null && accountInfo.value.id !== undefined && accountInfo.value.id > 0
  })

  const configCanEdit = computed(() => isLoggedIn.value)

  function isSongOperating(id: number) {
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

  const sourceList = computed(() => (isLoggedIn.value ? originSongs.value : localActiveSongs.value))

  /** 当前全部点播数据按规则排序后的全量视图（不应用历史搜索条件） */
  const songs = computed<SongRequestInfo[]>(() => {
    const settings = accountInfo.value?.settings?.songRequest
    const reverse = configCanEdit.value ? Boolean(settings?.isReverse) : isReverse.value

    return sortByQueueType(sourceList.value, settings?.sortType, reverse, {
      createAt: (q) => q.createAt,
      guardLevel: (q) => q.user?.guard_level,
      price: (q) => q.price,
      fansMedalLevel: (q) => q.user?.fans_medal_level,
      fansMedalWearing: (q) => q.user?.fans_medal_wearing_status,
      priorityLevel: (q) => q.priorityLevel,
      sortOrder: (q) => q.sortOrder,
      isPinned: (q) => q.isPinned,
    })
  })

  /** 未过滤的当前活跃队列（正在演唱排在最前） */
  const unfilteredActiveSongs = computed(() => {
    return songs.value
      .filter((song) => song.status === SongRequestStatus.Waiting || song.status === SongRequestStatus.Singing)
      .toSorted((a, b) => {
        if (a.status === SongRequestStatus.Singing && b.status !== SongRequestStatus.Singing) return -1
        if (b.status === SongRequestStatus.Singing && a.status !== SongRequestStatus.Singing) return 1
        return 0
      })
  })

  /** 经过当前队列搜索关键词过滤的活跃队列 */
  const activeSongs = computed(() => {
    const kw = activeFilterKeyword.value.trim().toLowerCase()
    if (!kw) return unfilteredActiveSongs.value
    return unfilteredActiveSongs.value.filter(
      (song) => song.songName?.toLowerCase().includes(kw) || song.user?.name?.toLowerCase().includes(kw),
    )
  })

  const hasCustomOrder = computed(() =>
    unfilteredActiveSongs.value.some((s) => s.sortOrder !== null && s.sortOrder !== undefined),
  )

  const hasSingingSong = computed(() =>
    unfilteredActiveSongs.value.some((s) => s.status === SongRequestStatus.Singing),
  )

  watch(hasSingingSong, (val) => {
    notifyLiveRequestSingingChanged(val)
  })

  const historySongs = computed(() => {
    return sourceList.value
      .filter((song) => song.status === SongRequestStatus.Finish || song.status === SongRequestStatus.Cancel)
      .toSorted(
        (a, b) =>
          (normalizeTimestampMs(b.finishAt) || normalizeTimestampMs(b.createAt)) -
          (normalizeTimestampMs(a.finishAt) || normalizeTimestampMs(a.createAt)),
      )
  })

  const STATUS_MAP = {
    [SongRequestStatus.Waiting]: '等待中',
    [SongRequestStatus.Singing]: '正在演唱',
    [SongRequestStatus.Finish]: '已完成',
    [SongRequestStatus.Cancel]: '已取消',
  }

  async function getAllSong(): Promise<{ ok: boolean; data: SongRequestInfo[] }> {
    if (!isLoggedIn.value) {
      return { ok: true, data: localActiveSongs.value }
    }
    try {
      const data = await getApiLiveRequestGetAll()
      if (data.code === 200) {
        return {
          ok: true,
          data: [...(data.data ?? [])].toSorted((a, b) => b.createAt - a.createAt),
        }
      }
      window.$message.error(formatUserError('无法获取点播数据', data.message))
    } catch (err) {
      console.error('[SONG-REQUEST] 无法获取数据', err)
      window.$message.error('无法获取点播数据')
    }
    return { ok: false, data: [] }
  }

  async function fetchStats() {
    if (!isLoggedIn.value) return null
    isStatsLoading.value = true
    try {
      const res = await getApiLiveRequestStats()
      if (res.code === 200) {
        stats.value = res.data
        return res.data
      }
    } catch (err) {
      console.error('[SONG-REQUEST] 获取统计失败', err)
    } finally {
      isStatsLoading.value = false
    }
    return null
  }

  async function initData(gen = lifecycleGen) {
    const result = await getAllSong()
    if (gen !== lifecycleGen || !result.ok) return
    originSongs.value = result.data
    notifyLiveRequestSingingChanged(hasSingingSong.value)
  }

  function nextLocalId() {
    return sourceList.value.length === 0 ? 1 : Math.max(...sourceList.value.map((s) => s.id)) + 1
  }

  async function addSong(danmaku: EventModel) {
    const settings = accountInfo.value?.settings?.songRequest

    if (settings?.enableOnStreaming && accountInfo.value?.streamerInfo?.isStreaming !== true) {
      obsNotification.recordLocal({
        Type: 'failed',
        Title: '点播',
        Source: 'live-request',
        UserName: danmaku.uname,
        Message: '当前未开播，已开启仅开播时接受点播',
        Extras: { reasonCode: 'offline', publicMessage: '当前未开播' },
      })
      return
    }

    if (isLoggedIn.value) {
      try {
        const data = await (postApiLiveRequestTryAdd(danmaku as any) as Promise<unknown> as Promise<{
          code: number
          message: string
          data: SongRequestInfo
        }>)
        if (data.code === 200) {
          if (data.message !== 'EventFetcher') {
            const idx = originSongs.value.findIndex((s) => s.id === data.data.id)
            if (idx > -1) {
              const prev = originSongs.value[idx]
              originSongs.value.splice(idx, 1, data.data)
              if ((data.data?.priorityLevel ?? 0) > (prev?.priorityLevel ?? 0)) {
                window.$message.success(`[${danmaku.uname}] 使用积分插队: ${data.data.songName}`)
              } else {
                window.$message.success(`[${danmaku.uname}] 更新点播: ${data.data.songName}`)
              }
            } else {
              originSongs.value.unshift(data.data)
              window.$message.success(`[${danmaku.uname}] 添加曲目: ${data.data.songName}`)
            }
          } else {
            window.$message.success(`[${danmaku.uname}] 添加曲目: ${data.data.songName}`)
          }
        } else {
          obsNotification.recordLocal({
            Type: 'failed',
            Title: '点播',
            Source: 'live-request',
            UserName: danmaku.uname,
            Message: data.message || '点播失败',
          })
        }
      } catch (err) {
        console.error('[SONG-REQUEST] 添加点播失败', err)
        window.$message.error(`[${danmaku.uname}] 点播请求发送失败`)
      }
    } else {
      const prefixLen = settings?.orderPrefix?.length || defaultPrefix.value.length
      const songData = {
        songName: danmaku.msg.trim().substring(prefixLen).trim() || danmaku.msg.trim(),
        song: undefined,
        status: SongRequestStatus.Waiting,
        from: danmaku.type === EventDataTypes.Message ? SongRequestFrom.Danmaku : SongRequestFrom.SC,
        price: danmaku.type === EventDataTypes.SC ? danmaku.price : 0,
        user: {
          name: danmaku.uname,
          uid: danmaku.uid,
          oid: danmaku.open_id,
          face: danmaku.uface,
          fans_medal_level: danmaku.fans_medal_level,
          fans_medal_name: danmaku.fans_medal_name,
          fans_medal_wearing_status: danmaku.fans_medal_wearing_status,
          guard_level: danmaku.guard_level,
        },
        createAt: Date.now(),
        priorityLevel: 0,
        isInLocal: true,
        id: nextLocalId(),
      } as SongRequestInfo

      localActiveSongs.value.unshift(songData)
      window.$message.success(`[${danmaku.uname}] 添加: ${songData.songName}`)
    }
  }

  async function addSongManual() {
    const trimmed = newSongName.value.trim()
    if (!trimmed) {
      window.$message.error('请输入歌曲名称')
      return
    }

    if (isLoggedIn.value) {
      try {
        const data = await (postApiLiveRequestAdd({ name: trimmed }) as Promise<unknown> as Promise<{
          code: number
          message: string
          data: SongRequestInfo
        }>)
        if (data.code === 200) {
          window.$message.success(`已手动添加: ${data.data.songName}`)
          originSongs.value.unshift(data.data)
          newSongName.value = ''
        } else {
          window.$message.error(formatUserError('手动添加失败', data.message))
        }
      } catch (err) {
        console.error('[SONG-REQUEST] 手动添加失败', err)
        window.$message.error('手动添加失败')
      }
    } else {
      const songData = {
        songName: trimmed,
        song: undefined,
        status: SongRequestStatus.Waiting,
        from: SongRequestFrom.Manual,
        price: undefined,
        user: undefined,
        createAt: Date.now(),
        priorityLevel: 0,
        isInLocal: true,
        id: nextLocalId(),
      } as SongRequestInfo

      localActiveSongs.value.unshift(songData)
      window.$message.success(`已手动添加: ${songData.songName}`)
      newSongName.value = ''
    }
  }

  function applySongStatusUpdate(song: SongRequestInfo, status: SongRequestStatus, refundPoint: boolean, now: number) {
    song.status = status
    if (status === SongRequestStatus.Singing) {
      song.startSingAt = now
    } else if (status > SongRequestStatus.Singing) {
      song.finishAt = now
      song.isPinned = false
    }
    if (status === SongRequestStatus.Cancel && refundPoint && song.pointCost && song.pointCost > 0) {
      song.pointRefunded = true
    }
  }

  async function updateSongStatus(song: SongRequestInfo, status: SongRequestStatus, refundPoint = false) {
    if (!isLoggedIn.value) {
      applySongStatusUpdate(song, status, false, Date.now())
      window.$message.success(`已更新状态为: ${STATUS_MAP[status]}`)
      return
    }

    markOperating(song.id, true)
    try {
      const res =
        status === SongRequestStatus.Waiting
          ? await postApiLiveRequestActive({ id: song.id })
          : status === SongRequestStatus.Cancel
            ? await postApiLiveRequestCancel({ id: song.id, refundPoint })
            : status === SongRequestStatus.Finish
              ? await postApiLiveRequestFinish({ id: song.id })
              : await postApiLiveRequestSinging({ id: song.id })

      if (res.code === 200) {
        applySongStatusUpdate(song, status, refundPoint, Date.now())
        window.$message.success(
          status === SongRequestStatus.Cancel && refundPoint && song.pointCost
            ? '已取消点播并退回积分'
            : `已更新状态为: ${STATUS_MAP[status]}`,
        )
      } else {
        window.$message.error(formatUserError('更新状态失败', res.message))
      }
    } catch (err) {
      console.error('[SONG-REQUEST] 更新状态失败', err)
      window.$message.error('更新状态失败')
    } finally {
      markOperating(song.id, false)
    }
  }

  /** 一键完成当前正在演唱并自动开始下一首待唱 */
  async function finishAndStartNext(): Promise<boolean> {
    const currentSinging = unfilteredActiveSongs.value.find((s) => s.status === SongRequestStatus.Singing)
    const nextWaiting = unfilteredActiveSongs.value.find((s) => s.status === SongRequestStatus.Waiting)
    if (!currentSinging && !nextWaiting) {
      window.$message.info('当前待唱队列为空')
      return false
    }

    if (!isLoggedIn.value) {
      const now = Date.now()
      if (currentSinging) applySongStatusUpdate(currentSinging, SongRequestStatus.Finish, false, now)
      if (nextWaiting) applySongStatusUpdate(nextWaiting, SongRequestStatus.Singing, false, now)
      window.$message.success(nextWaiting ? `已切歌至《${nextWaiting.songName}》` : '已完成当前曲目')
      return true
    }

    isBatchLoading.value = true
    try {
      const res = await postApiLiveRequestFinishAndNext()
      if (res.code === 200) {
        const now = Date.now()
        if (res.data?.finishedId) {
          const fin = originSongs.value.find((s) => s.id === res.data.finishedId)
          if (fin) applySongStatusUpdate(fin, SongRequestStatus.Finish, false, now)
        }
        if (res.data?.next) {
          const idx = originSongs.value.findIndex((s) => s.id === res.data.next!.id)
          if (idx > -1) {
            originSongs.value.splice(idx, 1, res.data.next)
          } else {
            originSongs.value.unshift(res.data.next)
          }
          window.$message.success(`已切至下一首：《${res.data.next.songName}》`)
        } else {
          window.$message.success('已完成当前曲目，暂无更多待唱')
        }
        return true
      }
      window.$message.error(formatUserError('切歌失败', res.message))
    } catch {
      // 兼容尚未升级的线上后端：降级为串行调用 finish + singing
      if (currentSinging) {
        await updateSongStatus(currentSinging, SongRequestStatus.Finish)
      }
      if (nextWaiting) {
        await updateSongStatus(nextWaiting, SongRequestStatus.Singing)
      }
      return true
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  /** 修改点播条目的歌名或绑定歌单曲目 */
  async function updateRequestItem(
    item: SongRequestInfo,
    payload: { songName: string; songListKey?: string | null; clearSongListKey?: boolean },
  ): Promise<boolean> {
    const trimmed = payload.songName.trim()
    if (!trimmed) {
      window.$message.warning('歌名不能为空')
      return false
    }
    if (!isLoggedIn.value) {
      item.songName = trimmed
      window.$message.success('已更新歌名')
      return true
    }
    markOperating(item.id, true)
    try {
      const res = await postApiLiveRequestUpdateItem({
        id: item.id,
        songName: trimmed,
        songListKey: payload.songListKey,
        clearSongListKey: payload.clearSongListKey,
      })
      if (res.code === 200 && res.data) {
        const idx = originSongs.value.findIndex((s) => s.id === item.id)
        if (idx > -1) {
          originSongs.value.splice(idx, 1, res.data)
        }
        window.$message.success(`已更新为《${res.data.songName}》`)
        return true
      }
      window.$message.error(formatUserError('更新失败', res.message))
    } catch (err) {
      console.error('[SONG-REQUEST] 更新条目失败', err)
      window.$message.error('更新点播记录失败')
    } finally {
      markOperating(item.id, false)
    }
    return false
  }

  /** 将歌单外点播曲目一键收入我的歌单，并自动关联 */
  async function addRequestToSongList(item: SongRequestInfo): Promise<boolean> {
    if (!isLoggedIn.value) {
      window.$message.warning('请先登录账号')
      return false
    }
    const name = item.songName?.trim()
    if (!name) return false
    markOperating(item.id, true)
    try {
      const res = await postApiSongListAdd([
        {
          name,
          id: 0,
          from: SongPlatform.Custom,
          author: [],
        },
      ])
      if (res.code === 200) {
        const created = res.data?.[0]
        if (created?.key) {
          await postApiLiveRequestUpdateItem({
            id: item.id,
            songName: created.name,
            songListKey: created.key,
          }).then((upd) => {
            if (upd.code === 200 && upd.data) {
              const idx = originSongs.value.findIndex((s) => s.id === item.id)
              if (idx > -1) originSongs.value.splice(idx, 1, upd.data)
            }
          })
          window.$message.success(`已将《${created.name}》收入歌单并关联`)
        } else {
          window.$message.info(`《${name}》已存在于你的歌单中`)
        }
        return true
      }
      window.$message.error(getUserErrorMessage(res.message, '收入歌单失败'))
    } catch (err) {
      console.error('[SONG-REQUEST] 收入歌单失败', err)
      window.$message.error('收入歌单失败')
    } finally {
      markOperating(item.id, false)
    }
    return false
  }

  async function batchUpdateStatus(ids: number[], status: SongRequestStatus, refundPoint = false) {
    if (ids.length === 0) return false
    if (!isLoggedIn.value) {
      const idSet = new Set(ids)
      const now = Date.now()
      for (const s of localActiveSongs.value) {
        if (idSet.has(s.id)) {
          applySongStatusUpdate(s, status, false, now)
        }
      }
      window.$message.success(`已批量更新 ${ids.length} 条记录`)
      return true
    }

    isBatchLoading.value = true
    try {
      const res = await postApiLiveRequestBatchStatus({ ids, status, refundPoint })
      if (res.code === 200) {
        const updatedSet = new Set(res.data)
        const now = Date.now()
        for (const s of originSongs.value) {
          if (updatedSet.has(s.id)) {
            applySongStatusUpdate(s, status, refundPoint, now)
          }
        }
        window.$message.success(`已批量更新 ${res.data.length} 条点播状态为「${STATUS_MAP[status]}」`)
        return true
      }
      window.$message.error(formatUserError('批量更新失败', res.message))
    } catch (err) {
      console.error('[SONG-REQUEST] 批量更新失败', err)
      window.$message.error('批量更新失败')
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  async function reorderSongs(orderedIds: number[]) {
    if (orderedIds.length === 0) return false
    if (isLoggedIn.value && isBatchLoading.value) return false

    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]))
    const snapshots: Array<{ item: SongRequestInfo; prevOrder: number | null | undefined }> = []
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
      const res = await postApiLiveRequestReorder(orderedIds)
      if (res.code !== 200) {
        for (const snapshot of snapshots) {
          snapshot.item.sortOrder = snapshot.prevOrder
        }
        window.$message.error(formatUserError('保存排序失败', res.message))
        return false
      }
      return true
    } catch (err) {
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      console.error('[SONG-REQUEST] 调序失败', err)
      window.$message.error('保存排序失败')
      return false
    } finally {
      isBatchLoading.value = false
    }
  }

  async function reorderWaitingSongs(
    targetId: number,
    buildReordered: (waiting: SongRequestInfo[], idx: number) => SongRequestInfo[] | null,
  ) {
    const waiting = unfilteredActiveSongs.value.filter((s) => s.status === SongRequestStatus.Waiting)
    const idx = waiting.findIndex((s) => s.id === targetId)
    if (idx === -1) return false
    const reordered = buildReordered(waiting, idx)
    if (!reordered) return false
    const singing = unfilteredActiveSongs.value.filter((s) => s.status === SongRequestStatus.Singing)
    return reorderSongs([...reordered.map((s) => s.id), ...singing.map((s) => s.id)])
  }

  async function moveSong(song: SongRequestInfo, direction: 'up' | 'down') {
    await reorderWaitingSongs(song.id, (waiting, idx) => {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= waiting.length) return null
      if (Boolean(waiting[idx].isPinned) !== Boolean(waiting[targetIdx].isPinned)) return null
      const reordered = [...waiting]
      const [moved] = reordered.splice(idx, 1)
      reordered.splice(targetIdx, 0, moved)
      return reordered
    })
  }

  async function pinSong(song: SongRequestInfo, pinned?: boolean) {
    const nextPinned = pinned ?? !song.isPinned
    const prevPinned = Boolean(song.isPinned)
    if (nextPinned === prevPinned) return true

    song.isPinned = nextPinned
    if (!isLoggedIn.value) {
      window.$message.success(nextPinned ? `已将「${song.songName}」置顶` : `已取消置顶「${song.songName}」`)
      return true
    }

    markOperating(song.id, true)
    try {
      const res = await postApiLiveRequestPin({ id: song.id, isPinned: nextPinned })
      if (res.code === 200) {
        song.isPinned = Boolean(res.data)
        window.$message.success(song.isPinned ? `已将「${song.songName}」置顶` : `已取消置顶「${song.songName}」`)
        return true
      }
      song.isPinned = prevPinned
      window.$message.error(formatUserError(`${nextPinned ? '置顶' : '取消置顶'}失败`, res.message))
    } catch (err) {
      song.isPinned = prevPinned
      console.error('[SONG-REQUEST] 切换置顶状态失败', err)
      window.$message.error(`${nextPinned ? '置顶' : '取消置顶'}失败`)
    } finally {
      markOperating(song.id, false)
    }
    return false
  }

  async function resetOrder() {
    if (isLoggedIn.value && isBatchLoading.value) return false
    const snapshots: Array<{ item: SongRequestInfo; prevOrder: number | null | undefined }> = []
    for (const item of sourceList.value) {
      if (item.status <= SongRequestStatus.Singing) {
        snapshots.push({ item, prevOrder: item.sortOrder })
        item.sortOrder = null
      }
    }
    if (!isLoggedIn.value) {
      window.$message.success('已恢复按规则排序')
      return true
    }

    isBatchLoading.value = true
    try {
      const res = await postApiLiveRequestResetOrder()
      if (res.code === 200) {
        window.$message.success('已恢复为规则排序')
        return true
      }
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      window.$message.error(formatUserError('恢复排序失败', res.message))
    } catch (err) {
      for (const snapshot of snapshots) {
        snapshot.item.sortOrder = snapshot.prevOrder
      }
      console.error('[SONG-REQUEST] 重置排序失败', err)
      window.$message.error('恢复排序失败')
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  async function deleteSongs(values: SongRequestInfo[]): Promise<boolean> {
    if (values.length === 0) return false
    const idSet = new Set(values.map((s) => s.id))
    if (!isLoggedIn.value) {
      localActiveSongs.value = localActiveSongs.value.filter((s) => !idSet.has(s.id))
      window.$message.success('删除成功')
      return true
    }

    isBatchLoading.value = true
    try {
      const data = await postApiLiveRequestDelete(values.map((s) => s.id))
      if (data.code === 200) {
        window.$message.success('删除成功')
        originSongs.value = originSongs.value.filter((s) => !idSet.has(s.id))
        return true
      }
      window.$message.error(formatUserError('删除失败', data.message))
    } catch (err) {
      console.error('[SONG-REQUEST] 删除请求失败', err)
      window.$message.error('删除失败')
    } finally {
      isBatchLoading.value = false
    }
    return false
  }

  async function deactiveAllSongs(refundPoint = false) {
    if (!isLoggedIn.value) {
      const now = Date.now()
      for (const s of localActiveSongs.value) {
        if (s.status <= SongRequestStatus.Singing) {
          applySongStatusUpdate(s, SongRequestStatus.Cancel, false, now)
        }
      }
      window.$message.success('已全部取消')
      return
    }

    isBatchLoading.value = true
    try {
      const data = await postApiLiveRequestDeactivate({ refundPoint })
      if (data.code === 200) {
        const now = Date.now()
        for (const s of originSongs.value) {
          if (s.status <= SongRequestStatus.Singing) {
            applySongStatusUpdate(s, SongRequestStatus.Cancel, refundPoint, now)
          }
        }
        window.$message.success(refundPoint ? '已全部取消并退回已消费积分' : '已全部取消')
      } else {
        window.$message.error(formatUserError('取消失败', data.message))
      }
    } catch (err) {
      console.error('[SONG-REQUEST] 取消全部失败', err)
      window.$message.error('取消失败')
    } finally {
      isBatchLoading.value = false
    }
  }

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
      const data = await getApiLiveRequestGetActive({ id: accountInfo.value?.id })
      if (gen !== lifecycleGen) return
      if (data.code === 200) {
        const activeList = data.data ?? []
        const activeIdSet = new Set(activeList.map((item) => item.id))
        const hadExistingSongs = originSongs.value.length > 0

        needsFullRefresh = originSongs.value.some(
          (song) =>
            song.status <= SongRequestStatus.Singing &&
            !operatingIds.value.includes(song.id) &&
            !activeIdSet.has(song.id),
        )

        for (const item of activeList) {
          if (operatingIds.value.includes(item.id)) continue
          const song = originSongs.value.find((s) => s.id === item.id)
          if (song) {
            if (song.status !== item.status) song.status = item.status
            if (song.priorityLevel !== item.priorityLevel) song.priorityLevel = item.priorityLevel
            if (song.pointCost !== item.pointCost) song.pointCost = item.pointCost
            if (song.pointRefunded !== item.pointRefunded) song.pointRefunded = item.pointRefunded
            if (song.sortOrder !== item.sortOrder) song.sortOrder = item.sortOrder
            if (Boolean(song.isPinned) !== Boolean(item.isPinned)) song.isPinned = Boolean(item.isPinned)
            if (item.startSingAt && !song.startSingAt) song.startSingAt = item.startSingAt
            if (item.finishAt && !song.finishAt) song.finishAt = item.finishAt
          } else {
            originSongs.value.unshift(item)
            if (hadExistingSongs && item.from === SongRequestFrom.Web) {
              window.$message.success(`[${item.user?.name}] 直接从网页歌单点播: ${item.songName}`)
            }
          }
        }
      } else {
        window.$message.error(formatUserError('无法获取点播队列', data.message))
      }
    } catch (err) {
      console.error('[SONG-REQUEST] 更新活跃歌曲失败', err)
    } finally {
      isPollingActive = false
    }

    if (needsFullRefresh && gen === lifecycleGen && !isBatchLoading.value) {
      await initData(gen)
    }
  }

  async function blockUser(item: SongRequestInfo) {
    if (!configCanEdit.value) return
    if (
      item.from !== SongRequestFrom.Danmaku &&
      item.from !== SongRequestFrom.SC &&
      item.from !== SongRequestFrom.Gift
    ) {
      window.$message.error(`[${item.user?.name || '该记录'}] 不是来自直播间观众`)
      return
    }
    if (!item.user || (!item.user.uid && !item.user.oid)) {
      window.$message.error(`观众「${item.user?.name || '该记录'}」缺少可识别的账号信息，无法拉黑`)
      return
    }

    markOperating(item.id, true)
    try {
      const data = await AddBiliBlackList(GuidUtils.toOuid(item.user.uid, item.user.oid), item.user.name)
      if (data.code === 200) {
        window.$message.success(`[${item.user.name}] 已添加到黑名单`)
        await updateSongStatus(item, SongRequestStatus.Cancel)
      } else {
        window.$message.error(getUserErrorMessage(data.message, '添加黑名单失败'))
      }
    } catch (err) {
      console.error('[SONG-REQUEST] 添加黑名单失败', err)
      window.$message.error('添加黑名单失败')
    } finally {
      markOperating(item.id, false)
    }
  }

  function checkMessage(msg: string) {
    if (
      isLoggedIn.value &&
      accountInfo.value?.settings?.enableFunctions?.includes(FunctionTypes.SongRequest) !== true
    ) {
      return false
    }
    const reqSettings = accountInfo.value?.settings?.songRequest
    const priorityKeyword = reqSettings?.allowPointPriority ? reqSettings.pointPriorityKeyword?.trim() : ''
    if (priorityKeyword && msg.trim().toLowerCase().startsWith(priorityKeyword.toLowerCase())) {
      return true
    }
    const prefix = reqSettings?.orderPrefix || defaultPrefix.value
    return msg.trim().toLowerCase().startsWith(prefix.toLowerCase())
  }

  function onGetDanmaku(danmaku: EventModel) {
    if (checkMessage(danmaku.msg)) {
      void addSong(danmaku)
    }
  }

  function onGetSC(danmaku: EventModel) {
    const settings = accountInfo.value?.settings?.songRequest
    if (settings?.allowSC && checkMessage(danmaku.msg)) {
      void addSong(danmaku)
    }
  }

  function startUpdateTimer(gen = lifecycleGen) {
    if (gen !== lifecycleGen) return
    stopUpdateTimer()
    // 主通道已由 SignalR 实时推送触发，此处仅保留 15s 低频兜底同步
    updateActiveTimer = setInterval(() => {
      void updateActive()
    }, 15000)
  }

  function stopUpdateTimer() {
    if (updateActiveTimer) {
      clearInterval(updateActiveTimer)
      updateActiveTimer = null
    }
  }

  async function init() {
    const gen = lifecycleGen
    if (inFlightInit && inFlightInit.gen === gen) {
      return inFlightInit.promise
    }
    const run = (async () => {
      await initData(gen)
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
    stopUpdateTimer()
  }

  return {
    isLoading,
    isBatchLoading,
    originSongs,
    songs,
    activeSongs,
    unfilteredActiveSongs,
    hasCustomOrder,
    historySongs,
    newSongName,
    selectedSong,
    isLrcLoading,
    activeFilterKeyword,
    filterSongName,
    filterSongNameContains,
    filterName,
    filterNameContains,
    stats,
    isStatsLoading,
    STATUS_MAP,
    isReverse,
    defaultPrefix,
    configCanEdit,
    isSongOperating,

    init,
    dispose,
    fetchStats,
    addSong,
    addSongManual,
    updateSongStatus,
    finishAndStartNext,
    updateRequestItem,
    addRequestToSongList,
    batchUpdateStatus,
    reorderSongs,
    moveSong,
    pinSong,
    resetOrder,
    deleteSongs,
    deactiveAllSongs,
    updateActive,
    blockUser,
    checkMessage,
    onGetDanmaku,
    onGetSC,
    getSCColor,
    getGuardColor,
  }
})
