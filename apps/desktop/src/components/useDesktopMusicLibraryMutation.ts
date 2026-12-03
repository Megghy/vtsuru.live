import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { AddSongModel } from '@vtsuru/api/generated'
import {
  postApiMusicRequestAdd,
  postApiMusicRequestClear,
  postApiMusicRequestDelete,
} from '@vtsuru/api/generated/music-request'
import { getApiSongListGet } from '@vtsuru/api/generated/song-list'
import { toast } from '@vtsuru/ui'

import { desktopAuthStore, useDesktopAuth } from '../stores/desktopAuthStore'
import { reportMusicError } from '../stores/musicPlayerStore'
import { isPlayableLibrarySong, siteMusicLibraryOptions } from '../stores/musicSiteLibrary'

type LibraryChange =
  | { action: 'add'; songs: AddSongModel[] }
  | { action: 'remove'; key: string; title: string }
  | { action: 'clear' }
  | { action: 'sync' }

export function useDesktopMusicLibraryMutation() {
  const accountId = useDesktopAuth((state) => state.account?.id)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const client = useQueryClient()
  const enabled = Boolean(accountId && !demo)
  const mutation = useMutation({
    scope: { id: `desktop-music-library:${accountId}` },
    mutationFn: async (change: LibraryChange) => {
      function requireAccount() {
        const { account, isDemoMode } = desktopAuthStore.getState()
        if (!account || account.id !== accountId || isDemoMode) throw new Error('曲库账号已切换')
      }
      requireAccount()
      if (change.action === 'clear') {
        unwrapOk(await postApiMusicRequestClear())
        return '已清空闲置曲库'
      }
      if (change.action === 'remove') {
        unwrapOk(await postApiMusicRequestDelete([change.key]))
        return `已从闲置曲库移除《${change.title}》`
      }
      const songs =
        change.action === 'sync'
          ? (unwrapOk(await getApiSongListGet()) ?? []).filter(isPlayableLibrarySong)
          : change.songs
      if (songs.length === 0) return '歌单中暂无可同步曲目'
      requireAccount()
      const added = unwrapOk(await postApiMusicRequestAdd(songs)) ?? []
      return added.length ? `已收录 ${added.length} 首曲目` : '所选曲目已在闲置曲库中'
    },
    onSuccess: async (message) => {
      await client.invalidateQueries({ queryKey: siteMusicLibraryOptions(accountId).queryKey })
      toast.success(message)
    },
    onError: reportMusicError,
  })
  return { enabled, ...mutation }
}
