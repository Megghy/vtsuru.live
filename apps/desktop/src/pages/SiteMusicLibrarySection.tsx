import { useQuery } from '@tanstack/react-query'
import { Alert, AlertDescription, Button, confirm, Empty, FormField, Input, Spin } from '@vtsuru/ui'
import { RefreshCw, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { NeteaseLibraryImportDialog } from '../components/NeteaseLibraryImportDialog'
import { SectionCard } from '../components/SectionCard'
import { useDesktopMusicLibraryMutation } from '../components/useDesktopMusicLibraryMutation'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { libraryTrack } from '../stores/musicPlayerLibrary'
import { isPlayableLibrarySong, siteMusicLibraryOptions } from '../stores/musicSiteLibrary'
import { MusicTrackRow } from './MusicPlayerSection'

const pageSize = 50

export function SiteMusicLibrarySection() {
  const mutation = useDesktopMusicLibraryMutation()
  const accountId = useDesktopAuth((state) => state.account?.id)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const library = useQuery({
    ...siteMusicLibraryOptions(accountId),
    enabled: Boolean(accountId && !demo),
  })
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const searchId = useId()
  const songs = (library.data ?? []).filter(isPlayableLibrarySong)
  const term = search.trim().normalize('NFKC').toLowerCase()
  const matching = songs.filter((song) =>
    [song.name, song.translateName, ...(song.author ?? []), ...(song.aliases ?? [])].some((field) =>
      field?.normalize('NFKC').toLowerCase().includes(term),
    ),
  )

  if (!accountId || demo) return null

  return (
    <SectionCard
      title="站内闲置曲库"
      actions={
        <div className="flex flex-wrap gap-2">
          <NeteaseLibraryImportDialog existing={library.data ?? []} />
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ action: 'sync' })}
          >
            从我的歌单同步
          </Button>
          <Button
            variant="outline"
            disabled={library.isFetching}
            onClick={() => void library.refetch()}
          >
            <RefreshCw /> 刷新曲库
          </Button>
          <Button
            variant="outline"
            disabled={mutation.isPending || !library.data?.length}
            onClick={async () => {
              if (await confirm({ title: '清空全部闲置曲库？', confirmText: '清空曲库' }))
                mutation.mutate({ action: 'clear' })
            }}
          >
            <Trash2 /> 清空曲库
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {library.isError && (
          <Alert variant="destructive">
            <AlertDescription>{library.error.message}</AlertDescription>
          </Alert>
        )}
        {library.isPending && <Spin />}
        {songs.length > 0 && (
          <FormField
            label={`站内曲库 (${songs.length})`}
            htmlFor={searchId}
          >
            <Input
              id={searchId}
              value={search}
              placeholder="搜索歌名、别名或歌手"
              onChange={(event) => {
                setSearch(event.target.value)
                setLimit(pageSize)
              }}
            />
          </FormField>
        )}
        {matching.length > 0 && (
          <ul
            className="flex max-h-72 flex-col gap-1.5 overflow-y-auto"
            aria-label="站内闲置曲库"
          >
            {matching.slice(0, limit).map((song) => (
              <MusicTrackRow
                key={song.key}
                track={libraryTrack(song)}
                action={
                  <Button
                    variant="ghost"
                    aria-label={`从曲库移除 ${song.name}`}
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({ action: 'remove', key: song.key, title: song.name })
                    }
                  >
                    <Trash2 /> 移除
                  </Button>
                }
              />
            ))}
          </ul>
        )}
        {matching.length > limit && (
          <Button
            variant="outline"
            className="self-start"
            onClick={() => setLimit(limit + pageSize)}
          >
            加载更多站内曲目
          </Button>
        )}
        {library.isSuccess && matching.length === 0 && (
          <Empty description={songs.length ? '未找到匹配的曲目' : '站内闲置曲库暂无可播放曲目'} />
        )}
      </div>
    </SectionCard>
  )
}
