import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SongPlatform } from '@vtsuru/api/generated'
import { getSharedLocalFetcherConnection } from '@vtsuru/platform/rpc'
import {
  Button,
  confirm,
  Empty,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Spin,
  toast,
} from '@vtsuru/ui'
import { FolderOpen, HardDrive, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { scanLocalSongPaths } from '../../song-list/localSongImport'
import type { Accompaniment } from './requests'

const scope = 'music'
const desktopLibraryKey = ['karaoke', 'desktop-accompaniment-library'] as const

async function desktopRpc() {
  const connection = await getSharedLocalFetcherConnection()
  if (!connection) throw new Error('请先启动 VTsuru 桌面客户端')
  return connection.rpc
}

export function useDesktopAccompaniments() {
  const [enabled, setEnabled] = useState(false)
  const queryClient = useQueryClient()
  const library = useQuery({
    queryKey: desktopLibraryKey,
    enabled,
    retry: false,
    staleTime: 120_000,
    queryFn: async () => {
      const rpc = await desktopRpc()
      const [dirs, files] = await Promise.all([
        rpc.fsGetAuthorizedDirs(scope),
        rpc.fsScanAuthorizedDirs(scope),
      ])
      const sources = scanLocalSongPaths(
        files.map(({ relativePath }) => relativePath),
        true,
      ).map(({ path, song }): Accompaniment => ({
        key: `desktop:${path}`,
        name: song.name,
        artist: song.author.join(' / '),
        platform: SongPlatform.Local,
        sourceId: song.sourceId ?? path,
      }))
      return { dirs, sources }
    },
  })
  const changeDirectory = useMutation({
    mutationFn: async (remove: string | null) => {
      const rpc = await desktopRpc()
      if (remove) await rpc.fsRemoveAuthorizedDir(remove, scope)
      else await rpc.fsPickAndAuthorizeDir(scope)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: desktopLibraryKey }),
    onError: (error) => toast.error(error.message),
  })
  const match = (keyword: string) => {
    const query = keyword.trim().toLowerCase()
    return (
      library.data?.sources
        .filter((item) =>
          `${item.name} ${item.artist ?? ''} ${item.sourceId ?? ''}`.toLowerCase().includes(query),
        )
        .slice(0, 24) ?? []
    )
  }
  return { library, changeDirectory, enable: () => setEnabled(true), match }
}

export function DesktopAccompanimentDirectories({
  desktop,
}: {
  desktop: ReturnType<typeof useDesktopAccompaniments>
}) {
  const { library, changeDirectory, enable } = desktop
  const busy = library.isFetching || changeDirectory.isPending
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) enable()
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label="桌面伴奏目录"
          />
        }
      >
        <HardDrive /> 桌面目录
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3">
        {library.isError && <Empty title={library.error.message} />}
        {library.isFetching && <Spin />}
        {library.data && (
          <>
            <div className="font-medium">已索引 {library.data.sources.length} 首伴奏</div>
            <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-36">
              {library.data.dirs.map((dir) => (
                <div
                  key={dir}
                  className="flex items-center gap-1"
                >
                  <span className="min-w-0 flex-1 truncate text-xs">{dir}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={busy}
                    aria-label={`移除目录 ${dir}`}
                    onClick={async () => {
                      if (
                        await confirm({ title: '移除此目录的伴奏访问权限？', confirmText: '移除' })
                      )
                        changeDirectory.mutate(dir)
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </ScrollArea>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => changeDirectory.mutate(null)}
          >
            <FolderOpen /> 授权目录
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void library.refetch()}
          >
            <RefreshCw /> 重新扫描
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
