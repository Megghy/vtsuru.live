import { unwrapOk } from '@vtsuru/api'
import {
  SongPlatform,
  type ResponseSongModel,
  type SettingMusicRequest,
} from '@vtsuru/api/generated'
import { getApiMusicSearch } from '@vtsuru/api/generated/music'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { toast } from '@vtsuru/ui'

import { desktopQueryClient } from '../api/queryClient'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore, type DesktopAccount } from './desktopAuthStore'
import type { QueueEntry } from './musicPlayerLibrary'
import { desktopMusicPlayer } from './musicPlayerStore'
import { isPlayableLibrarySong, siteMusicLibraryOptions } from './musicSiteLibrary'

const platforms = {
  netease: SongPlatform.Netease,
  kugou: SongPlatform.Kugou,
  bilibili: SongPlatform.Bilibili,
  fivesing: SongPlatform.FiveSing,
}

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().trim()
}

function matchKey(text: string): string {
  return normalize(text).replace(/[\s\p{P}\p{S}]+/gu, '')
}

function deniedByKeyword(settings: SettingMusicRequest, text: string): boolean {
  return (settings.blacklist ?? []).some((word) => {
    const term = normalize(word)
    return Boolean(term && normalize(text).includes(term))
  })
}

function blockedUser(account: DesktopAccount, event: DanmakuEventModel): boolean {
  if (event.openId && account.biliBlackList?.[event.openId]) return true
  if (!Number.isSafeInteger(event.uid) || event.uid <= 0) return false
  const uidBytes = new Uint8Array(8)
  new DataView(uidBytes.buffer).setBigUint64(0, BigInt(event.uid), true)
  const hex = Array.from(uidBytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return Boolean(account.biliBlackList?.[`00000000-0000-0000-${hex.slice(0, 4)}-${hex.slice(4)}`])
}

function validateViewer(
  account: DesktopAccount,
  settings: SettingMusicRequest,
  event: DanmakuEventModel,
) {
  if (blockedUser(account, event)) throw new Error('该观众在房间黑名单中')
  if (event.guardLevel > 0) return
  const medal = event.fansMedalWearing ? (event.fansMedalLevel ?? 0) : 0
  if (
    (settings.requireFansMedal && !event.fansMedalWearing) ||
    medal < settings.minFansMedalLevel
  ) {
    throw new Error('未达到粉丝牌要求')
  }
}

function names(song: ResponseSongModel): string[] {
  return [song.name, song.translateName ?? '', ...(song.aliases ?? [])]
}

function findLibrarySong(
  songs: ResponseSongModel[],
  keyword: string,
): ResponseSongModel | undefined {
  const playable = songs.filter(isPlayableLibrarySong)
  const term = normalize(keyword)
  const key = matchKey(keyword)
  return (
    playable.find((song) => names(song).some((name) => normalize(name) === term)) ??
    playable.find((song) => key && names(song).some((name) => matchKey(name) === key)) ??
    playable.find((song) =>
      [...names(song), `${song.name} ${(song.author ?? []).join(' ')}`].some((name) =>
        normalize(name).includes(term),
      ),
    )
  )
}

async function findSong(accountId: number, settings: SettingMusicRequest, keyword: string) {
  const library = await desktopQueryClient.fetchQuery(siteMusicLibraryOptions(accountId))
  const match = findLibrarySong(library ?? [], keyword)
  if (match || settings.onlyAllowLibrary) return match
  const primary = platforms[settings.platform as keyof typeof platforms] ?? SongPlatform.Netease
  const candidates = settings.autoFallbackPlatform
    ? [primary, ...Object.values(platforms).filter((platform) => platform !== primary)]
    : [primary]
  for (const platform of candidates) {
    // Search the fallback platforms in the configured preference order.
    const songs = unwrapOk(await getApiMusicSearch({ keyword, platform, limit: 12 }))
    const song = findLibrarySong(songs ?? [], keyword)
    if (song) return song
  }
  return undefined
}

function idsMatch(a: ResponseSongModel, b: ResponseSongModel): boolean {
  const sourceA = a.sourceId || (a.id > 0 ? String(a.id) : '')
  const sourceB = b.sourceId || (b.id > 0 ? String(b.id) : '')
  return a.from === b.from && Boolean(sourceA && sourceA === sourceB)
}

function validateQueue(
  queue: QueueEntry[],
  settings: SettingMusicRequest,
  userKey: string,
  song?: ResponseSongModel,
) {
  if (settings.maxWaitingSize > 0 && queue.length >= settings.maxWaitingSize)
    throw new Error('待播队列已满')
  const state = desktopMusicPlayer.getState()
  if (settings.maxSongsPerUser > 0) {
    const waiting = queue.filter((entry) => entry.requesterKey === userKey)
    const current = state.currentRequest
    const playingRequest =
      current?.requesterKey === userKey && !waiting.some((entry) => entry.id === current.id)
    if (waiting.length + Number(playingRequest) >= settings.maxSongsPerUser) {
      throw new Error('已达到单人点播上限')
    }
  }
  if (!song || settings.preventDuplicateInQueue === false) return
  const tracks = queue.map((entry) => entry.track)
  if (state.current && (state.playing || state.loading || state.currentRequest))
    tracks.push(state.current)
  if (
    tracks.some((track) => {
      if (track.source === 'library')
        return (song.key && song.key === track.song.key) || idsMatch(song, track.song)
      return (
        track.source === 'netease' &&
        song.from === SongPlatform.Netease &&
        Number(song.sourceId || song.id) === track.songId
      )
    })
  )
    throw new Error('曲目已在待播或播放中')
}

type RequestCommand = { kind: 'cancel' } | { kind: 'skip' } | { kind: 'order'; songName: string }

function parseCommand(text: string, settings: SettingMusicRequest): RequestCommand | undefined {
  const message = text.normalize('NFKC').trim()
  const command = normalize(message)
  if (!command) return
  if (settings.allowCancelCommand && command === normalize(settings.cancelPrefix || '取消点歌'))
    return { kind: 'cancel' }
  if (settings.allowSkipCommand && command === normalize(settings.skipPrefix || '切歌'))
    return { kind: 'skip' }
  const prefix = normalize(settings.orderPrefix || '点歌')
  if (!prefix || !command.startsWith(prefix)) return
  const songName = message.slice(prefix.length).trim()
  if (songName) return { kind: 'order', songName }
}

export function startDesktopMusicRequests() {
  let active = true
  let pending = Promise.resolve()
  const cooldowns = new Map<string, number>()
  let scope: number | undefined

  async function receive(
    account: DesktopAccount,
    settings: SettingMusicRequest,
    event: DanmakuEventModel,
    action: RequestCommand,
  ) {
    const isCurrentAccount = () => active && desktopAuthStore.getState().account?.id === account.id
    if (!isCurrentAccount()) return
    if (scope !== account.id) {
      cooldowns.clear()
      scope = account.id
    }
    const player = desktopMusicPlayer.getState()
    await player.init()
    const userKey = String(event.uid || event.openId || event.uname)
    if (action.kind === 'cancel') {
      const entry = desktopMusicPlayer
        .getState()
        .queue.findLast((item) => item.requesterKey === userKey)
      if (entry) {
        await player.remove(entry.id)
        cooldowns.delete(userKey)
      }
      return
    }
    if (action.kind === 'skip') {
      const current = desktopMusicPlayer.getState().currentRequest
      if (!current) return
      const isOwner = account.biliUserId > 0 && event.uid === account.biliUserId
      if (current.requesterKey !== userKey && !isOwner && event.guardLevel === 0) {
        throw new Error('仅点歌人本人、主播或大航海可切歌')
      }
      await player.skipRequest(current)
      return
    }
    const { songName } = action
    validateViewer(account, settings, event)
    const bypass = event.guardLevel > 0 && settings.guardIgnoreCooldown
    if (!bypass && (cooldowns.get(userKey) ?? 0) > Date.now()) throw new Error('点歌仍在冷却中')
    if (deniedByKeyword(settings, songName)) throw new Error('歌名命中点歌黑名单')
    validateQueue(desktopMusicPlayer.getState().queue, settings, userKey)
    const song = await findSong(account.id, settings, songName)
    if (!isCurrentAccount()) return
    if (!song) throw new Error(`未找到可播放曲目《${songName}》`)
    const artist = song.author?.join(' / ')
    if (deniedByKeyword(settings, `${song.name} ${artist ?? ''}`))
      throw new Error('曲目信息命中点歌黑名单')
    const meta = {
      requester: event.uname,
      requesterKey: userKey,
      pinned: event.guardLevel > 0 && settings.guardAutoPin,
    }
    await player.append({ source: 'library', song, title: song.name, artist }, meta, (queue) => {
      if (!isCurrentAccount()) throw new Error('点歌账号已切换')
      validateQueue(queue, settings, userKey, song)
    })
    if (!bypass && settings.orderCooldown > 0) {
      const now = Date.now()
      for (const [key, expiresAt] of cooldowns) if (expiresAt <= now) cooldowns.delete(key)
      cooldowns.set(userKey, now + settings.orderCooldown * 1000)
    }
    await player.startWaitingRequest(settings.orderMusicFirst, isCurrentAccount)
  }

  const unsubscribe = danmakuClientStore.getState().onEvent((event) => {
    const { account } = desktopAuthStore.getState()
    const settings = account?.musicRequest
    if (
      !account ||
      !settings?.enabled ||
      account.biliRoomId !== event.roomId ||
      event.kind !== 'danmaku'
    )
      return
    const action = parseCommand(event.msg ?? '', settings)
    if (!action) return
    pending = pending
      .then(() => receive(account, settings, event, action))
      .catch((error: unknown) => {
        if (active && desktopAuthStore.getState().account?.id === account.id) {
          toast.warning(
            `${event.uname} · ${error instanceof Error ? error.message : String(error)}`,
          )
        }
      })
  })
  return () => {
    active = false
    unsubscribe()
  }
}
