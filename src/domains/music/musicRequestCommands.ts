import type { Ref } from 'vue'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { type DanmakuUserInfo, type ResponseSongModel, SongPlatform } from '@/api/generated/model'
import {
  useOBSNotification,
  type ObsNotificationPayload,
  type ObsNotificationReasonCode,
} from '@/domains/danmaku/useOBSNotification'
import { searchMusicWithLocalFirst } from '@/domains/music/localMusicBridge'
import { GuidUtils, message } from '@/shared/utils'

import {
  findBlacklistHit,
  findSongInLibrary as matchLibrarySong,
  getDanmakuUserKey,
  getWaitingUserKey,
  isSameMusicSong,
  isSongPlayable,
  resolveSongPlaybackUrl,
} from './musicRequestHelpers'
import type { MusicHistoryEntry, MusicRequestSettings, MusicSearchPlatform, WaitMusicInfo } from './useMusicRequest'
const MUSIC_PLATFORM_TO_ENUM: Record<MusicSearchPlatform, SongPlatform> = {
  netease: SongPlatform.Netease,
  kugou: SongPlatform.Kugou,
  bilibili: SongPlatform.Bilibili,
  fivesing: SongPlatform.FiveSing,
}

export function createMusicRequestCommands({
  accountInfo,
  obsNotification,
  waitingMusics,
  cooldownMap,
  cooldownNames,
  settings,
  originMusics,
  currentOriginMusic,
  isPlayingOrderMusic,
  searchInFlightCount,
  isLoggedIn,
  canListenDanmaku,
  beforeConsumeDanmaku,
  pushHistory,
  nextMusic,
  addWaitingMusic,
}: {
  accountInfo: ReturnType<typeof useAccount>
  obsNotification: ReturnType<typeof useOBSNotification>
  waitingMusics: Ref<WaitMusicInfo[]>
  cooldownMap: Ref<Record<string, number>>
  cooldownNames: Ref<Record<string, string>>
  settings: Ref<MusicRequestSettings>
  originMusics: Ref<ResponseSongModel[]>
  currentOriginMusic: Ref<WaitMusicInfo | undefined>
  isPlayingOrderMusic: Ref<boolean>
  searchInFlightCount: Ref<number>
  isLoggedIn: Ref<boolean>
  canListenDanmaku: Ref<boolean>
  beforeConsumeDanmaku?: () => Promise<void> | void
  pushHistory: (info: WaitMusicInfo, status: MusicHistoryEntry['status']) => void
  nextMusic: () => void
  addWaitingMusic: (info: WaitMusicInfo, options?: { queueOnly?: boolean; pin?: boolean }) => void
}) {
  const inFlightUsers = new Set<string>()
  function recordCooldown(userKey: string, userName: string) {
    cooldownMap.value = { ...cooldownMap.value, [userKey]: Date.now() }
    if (userName) {
      cooldownNames.value = { ...cooldownNames.value, [userKey]: userName }
    }
  }

  function clearCooldown(userKey: string) {
    const next = { ...cooldownMap.value }
    delete next[userKey]
    cooldownMap.value = next
  }

  function clearAllCooldowns() {
    cooldownMap.value = {}
  }

  function normalizeOnlineSong(song: ResponseSongModel): ResponseSongModel {
    const cloned = { ...song }
    const resolvedUrl = resolveSongPlaybackUrl(cloned)
    if (resolvedUrl) {
      cloned.url = resolvedUrl
    }
    return cloned
  }

  async function searchOnlineCandidates(
    keyword: string,
    platform?: MusicSearchPlatform,
    limit = 8,
  ): Promise<ResponseSongModel[]> {
    const targetPlatform = platform ?? settings.value.platform ?? 'netease'
    const normalized = keyword.trim()
    if (!normalized) return []

    searchInFlightCount.value++
    try {
      const res = await searchMusicWithLocalFirst({
        platform: MUSIC_PLATFORM_TO_ENUM[targetPlatform],
        keyword: normalized,
        limit,
      })
      if (Array.isArray(res.data)) {
        return res.data.map(normalizeOnlineSong).filter((s) => isSongPlayable(s))
      }
    } catch (err) {
      console.error(`[MUSIC-REQUEST] 在线搜歌失败 (${targetPlatform})`, err)
    } finally {
      searchInFlightCount.value = Math.max(0, searchInFlightCount.value - 1)
    }
    return []
  }

  async function searchSinglePlatform(
    keyword: string,
    targetPlatform: MusicSearchPlatform,
  ): Promise<ResponseSongModel | null> {
    const list = await searchOnlineCandidates(keyword, targetPlatform, 5)
    return list[0] ?? null
  }

  async function searchOnlineSong(
    keyword: string,
    platform?: MusicSearchPlatform,
    options?: { allowFallback?: boolean },
  ): Promise<ResponseSongModel | null> {
    const primaryPlatform = platform ?? settings.value.platform ?? 'netease'
    const normalized = keyword.trim()
    if (!normalized) return null

    searchInFlightCount.value++
    try {
      const primary = await searchSinglePlatform(normalized, primaryPlatform)
      if (primary) return primary

      const shouldFallback = options?.allowFallback ?? settings.value.autoFallbackPlatform
      if (shouldFallback) {
        const order: MusicSearchPlatform[] = ['netease', 'kugou', 'bilibili', 'fivesing']
        for (const fb of order) {
          if (fb === primaryPlatform) continue
          const hit = await searchSinglePlatform(normalized, fb)
          if (hit) return hit
        }
      }
      return null
    } finally {
      searchInFlightCount.value = Math.max(0, searchInFlightCount.value - 1)
    }
  }

  function findSongInLibrary(keyword: string): ResponseSongModel | undefined {
    return matchLibrarySong(originMusics.value, keyword)
  }

  async function publishResult(
    success: boolean,
    userName: string,
    msgText: string,
    meta?: {
      reasonCode?: ObsNotificationReasonCode
      publicMessage?: string
      publicSilent?: boolean
      cooldownRemainSec?: number
      userKey?: string
      songKeyword?: string
    },
  ) {
    const extras: Record<string, string> = {
      status: success ? 'success' : 'failed',
    }
    if (meta?.reasonCode) extras.reasonCode = meta.reasonCode
    if (meta?.publicMessage) extras.publicMessage = meta.publicMessage
    if (meta?.publicSilent) extras.publicSilent = 'true'
    if (meta?.cooldownRemainSec && meta.cooldownRemainSec > 0) {
      extras.cooldownRemainSec = String(meta.cooldownRemainSec)
    }
    if (meta?.userKey) extras.userKey = meta.userKey
    if (meta?.songKeyword) extras.songKeyword = meta.songKeyword

    const payload: ObsNotificationPayload = {
      Type: success ? 'success' : 'failed',
      Title: '点歌机',
      Source: 'music-request',
      UserName: userName,
      Message: msgText,
      Timestamp: Date.now(),
      Extras: extras,
    }

    obsNotification.recordLocal?.(payload)
    if (!isLoggedIn.value) return
    try {
      await obsNotification.publish(payload)
    } catch (err) {
      console.warn('[MUSIC-REQUEST] 推送 OBS 通知失败', err)
    }
  }

  async function handleCancelCommand(danmaku: EventModel, userKey: string): Promise<boolean> {
    if (!settings.value.allowCancelCommand) return false
    const cancelPrefix = (settings.value.cancelPrefix || '取消点歌').trim()
    if (!cancelPrefix) return false
    const trimmed = danmaku.msg?.trim() ?? ''
    if (trimmed.toLowerCase() !== cancelPrefix.toLowerCase()) return false

    let targetIndex = -1
    for (let i = waitingMusics.value.length - 1; i >= 0; i--) {
      if (getWaitingUserKey(waitingMusics.value[i].from) === userKey) {
        targetIndex = i
        break
      }
    }
    if (targetIndex === -1) {
      await publishResult(false, danmaku.uname, '待播队列中没有你点的歌曲')
      return true
    }
    const [removed] = waitingMusics.value.splice(targetIndex, 1)
    pushHistory(removed, 'cancelled')
    clearCooldown(userKey)
    message.info(`[点歌机] [${danmaku.uname}] 已取消点播《${removed.music.name}》`)
    await publishResult(true, danmaku.uname, `已取消点播《${removed.music.name}》`)
    return true
  }

  async function handleSkipCommand(danmaku: EventModel, userKey: string): Promise<boolean> {
    if (!settings.value.allowSkipCommand) return false
    const skipPrefix = (settings.value.skipPrefix || '切歌').trim()
    if (!skipPrefix) return false
    const trimmed = danmaku.msg?.trim() ?? ''
    if (trimmed.toLowerCase() !== skipPrefix.toLowerCase()) return false

    if (!isPlayingOrderMusic.value || !currentOriginMusic.value) {
      return true
    }
    const isRequester = getWaitingUserKey(currentOriginMusic.value.from) === userKey
    const isOwner = Boolean(accountInfo.value?.biliId && danmaku.uid && danmaku.uid === accountInfo.value.biliId)
    const isPrivileged = isOwner || (danmaku.guard_level ?? 0) > 0
    if (!isRequester && !isPrivileged) {
      await publishResult(false, danmaku.uname, '仅点歌人本人、主播或大航海可切歌')
      return true
    }
    const skippedName = currentOriginMusic.value.music.name
    nextMusic()
    message.info(`[点歌机] [${danmaku.uname}] 触发切歌，已跳过《${skippedName}》`)
    await publishResult(true, danmaku.uname, `已切掉《${skippedName}》`)
    return true
  }

  /** 处理直播间弹幕触发的点歌/切歌/取消请求 */
  async function handleDanmaku(danmaku: EventModel) {
    if (!canListenDanmaku.value || !settings.value.enabled) return
    const trimmedMsg = danmaku.msg?.trim() ?? ''
    if (!trimmedMsg) return

    const lowerMsg = trimmedMsg.toLowerCase()
    const cancelPrefix = (settings.value.cancelPrefix || '取消点歌').trim().toLowerCase()
    const skipPrefix = (settings.value.skipPrefix || '切歌').trim().toLowerCase()
    const orderPrefix = (settings.value.orderPrefix || '点歌').trim().toLowerCase()
    const matchesAnyCommand =
      (settings.value.allowCancelCommand && Boolean(cancelPrefix) && lowerMsg === cancelPrefix) ||
      (settings.value.allowSkipCommand && Boolean(skipPrefix) && lowerMsg === skipPrefix) ||
      (Boolean(orderPrefix) && lowerMsg.startsWith(orderPrefix) && trimmedMsg.slice(orderPrefix.length).trim().length > 0)
    if (!matchesAnyCommand) return

    if (beforeConsumeDanmaku) {
      await beforeConsumeDanmaku()
      if (!canListenDanmaku.value || !settings.value.enabled) return
    }

    const userKey = getDanmakuUserKey(danmaku)

    // 先检查撤回/切歌指令
    if (await handleCancelCommand(danmaku, userKey)) return
    if (await handleSkipCommand(danmaku, userKey)) return

    const prefix = (settings.value.orderPrefix || '点歌').trim()
    if (!prefix) return
    if (!trimmedMsg.toLowerCase().startsWith(prefix.toLowerCase())) return

    const songKeyword = trimmedMsg.slice(prefix.length).trim()
    if (!songKeyword) return

    if (inFlightUsers.has(userKey)) return
    inFlightUsers.add(userKey)

    try {
      const isGuard = (danmaku.guard_level ?? 0) > 0

      // 1. 站点 B 站黑名单（仅后台记录，OBS 公屏静默）
      if (isLoggedIn.value && accountInfo.value?.biliBlackList) {
        const ouid = GuidUtils.toOuid(danmaku.uid, danmaku.open_id)
        if (ouid && accountInfo.value.biliBlackList[ouid]) {
          await publishResult(false, danmaku.uname, '处于房间黑名单，已拦截点歌', {
            reasonCode: 'blacklist',
            publicMessage: '处于房间黑名单',
            publicSilent: true,
          })
          return
        }
      }

      // 2. 粉丝牌门槛（大航海默认放行）
      if (!isGuard) {
        const minMedalLevel = settings.value.minFansMedalLevel ?? 0
        if (settings.value.requireFansMedal && !danmaku.fans_medal_wearing_status) {
          await publishResult(false, danmaku.uname, '请先佩戴本房间粉丝牌后再点歌', {
            reasonCode: 'permission',
            publicMessage: '需要佩戴粉丝牌',
          })
          return
        }
        if (minMedalLevel > 0) {
          const level = danmaku.fans_medal_wearing_status ? (danmaku.fans_medal_level ?? 0) : 0
          if (level < minMedalLevel) {
            await publishResult(false, danmaku.uname, `需要佩戴 ${minMedalLevel} 级及以上粉丝牌才能点歌`, {
              reasonCode: 'permission',
              publicMessage: `需要 ${minMedalLevel} 级粉丝牌`,
            })
            return
          }
        }
      }

      // 3. 关键词黑名单初筛
      const hitBlacklist = findBlacklistHit(settings.value.blacklist, songKeyword)
      if (hitBlacklist) {
        await publishResult(false, danmaku.uname, `歌曲「${songKeyword}」命中屏蔽词: ${hitBlacklist}`, {
          reasonCode: 'other',
          publicMessage: `歌曲「${songKeyword}」不可点播`,
          songKeyword,
        })
        return
      }

      // 4. 点歌冷却（支持大航海免冷却）
      const cdSec = settings.value.orderCooldown ?? 0
      if (cdSec > 0 && !(isGuard && settings.value.guardIgnoreCooldown)) {
        const lastAt = cooldownMap.value[userKey]
        if (lastAt) {
          const remain = Math.ceil((lastAt + cdSec * 1000 - Date.now()) / 1000)
          if (remain > 0) {
            await publishResult(false, danmaku.uname, `点歌冷却中，请等待 ${remain} 秒后再试`, {
              reasonCode: 'cooldown',
              publicMessage: `点歌冷却中 (${remain}s)`,
              cooldownRemainSec: remain,
              userKey,
            })
            return
          }
        }
      }

      // 5. 待播队列总上限
      const maxSize = settings.value.maxWaitingSize ?? 0
      if (maxSize > 0 && waitingMusics.value.length >= maxSize) {
        await publishResult(false, danmaku.uname, `当前待播队列已达上限 (${maxSize} 首)，请稍后再点`, {
          reasonCode: 'queue_full',
          publicMessage: `待播队列已满 (${maxSize}首)`,
        })
        return
      }

      // 6. 单人待播上限
      const maxPerUser = settings.value.maxSongsPerUser ?? 0
      if (maxPerUser > 0) {
        const userCount =
          waitingMusics.value.filter((w) => getWaitingUserKey(w.from) === userKey).length +
          (isPlayingOrderMusic.value && getWaitingUserKey(currentOriginMusic.value?.from) === userKey ? 1 : 0)
        if (userCount >= maxPerUser) {
          await publishResult(false, danmaku.uname, `每人最多同时排队 ${maxPerUser} 首歌曲`, {
            reasonCode: 'user_limit',
            publicMessage: `每人最多同时排队 ${maxPerUser} 首`,
          })
          return
        }
      }

      // 7. 匹配曲库或在线搜索
      const libraryMatch = findSongInLibrary(songKeyword)
      if (!libraryMatch && settings.value.onlyAllowLibrary) {
        await publishResult(false, danmaku.uname, `当前仅支持点播曲库内歌曲，未找到「${songKeyword}」`, {
          reasonCode: 'not_in_songlist',
          publicMessage: `仅限曲库内歌曲`,
          songKeyword,
        })
        return
      }
      const matched = libraryMatch ?? (await searchOnlineSong(songKeyword))
      // 异步搜歌期间宿主可能已停用、切为客户端接管或暂停接单，需二次复核
      if (!canListenDanmaku.value || !settings.value.enabled) return
      if (!matched || !isSongPlayable(matched)) {
        await publishResult(false, danmaku.uname, `未找到可播放曲目「${songKeyword}」`, {
          reasonCode: 'not_found',
          publicMessage: `未找到「${songKeyword}」`,
          songKeyword,
        })
        return
      }

      // 8. 队列防重
      if (settings.value.preventDuplicateInQueue !== false) {
        if (
          isSameMusicSong(currentOriginMusic.value?.music, matched) ||
          waitingMusics.value.some((w) => isSameMusicSong(w.music, matched))
        ) {
          await publishResult(false, danmaku.uname, `《${matched.name}》已在待播或播放中`, {
            reasonCode: 'duplicate',
            publicMessage: `《${matched.name}》已在队列中`,
          })
          return
        }
      }

      // 9. 解析后真歌名与歌手二次黑名单复核
      const resolvedHit = findBlacklistHit(
        settings.value.blacklist,
        `${matched.name} ${(matched.author ?? []).join(' ')}`,
      )
      if (resolvedHit) {
        await publishResult(false, danmaku.uname, `歌曲《${matched.name}》命中屏蔽词: ${resolvedHit}`, {
          reasonCode: 'other',
          publicMessage: `歌曲《${matched.name}》不可点播`,
          songKeyword: matched.name,
        })
        return
      }

      const fromUser: DanmakuUserInfo = {
        name: danmaku.uname,
        uid: danmaku.uid,
        oid: danmaku.open_id,
        guard_level: danmaku.guard_level,
        fans_medal_level: danmaku.fans_medal_level,
        fans_medal_name: danmaku.fans_medal_name,
        fans_medal_wearing_status: danmaku.fans_medal_wearing_status,
        face: danmaku.uface ?? '',
      }

      addWaitingMusic({ from: fromUser, music: matched }, { pin: isGuard && settings.value.guardAutoPin })
      if (!(isGuard && settings.value.guardIgnoreCooldown)) {
        recordCooldown(userKey, danmaku.uname)
      }
      await publishResult(true, danmaku.uname, `已点播《${matched.name}》`)
    } finally {
      inFlightUsers.delete(userKey)
    }
  }

  return { clearCooldown, clearAllCooldowns, searchOnlineCandidates, searchOnlineSong, handleDanmaku }
}
