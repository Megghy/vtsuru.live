import {
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@vtsuru/ui'
import { Music, Shuffle } from 'lucide-react'
import { useState } from 'react'

import { resolveFileUrl } from '../../api/public-queries'
import type { PublicSongItem } from '../../api/types'
import { canRequestSongFromWeb } from './SongListCard'

interface SongRandomDrawProps {
  songs: PublicSongItem[]
  orderPrefix: string
  allowWebRequest: boolean
  onRequest: (song: PublicSongItem) => void
}

export function SongRandomDraw({
  songs,
  orderPrefix,
  allowWebRequest,
  onRequest,
}: SongRandomDrawProps) {
  const [song, setSong] = useState<PublicSongItem | null>(null)
  const pool = songs.filter((candidate) => !candidate.isDisabled)

  function draw(exclude?: string): void {
    const available = exclude ? pool.filter((candidate) => candidate.key !== exclude) : pool
    setSong(available[Math.floor(Math.random() * available.length)] ?? null)
  }

  return (
    <>
      <Button
        variant="outline"
        disabled={!pool.length}
        onClick={() => draw()}
      >
        <Shuffle />
        随机抽歌
      </Button>
      <Dialog
        open={song !== null}
        onOpenChange={(open) => !open && setSong(null)}
      >
        {song && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>随机抽选结果</DialogTitle>
              <DialogDescription className="sr-only">从当前筛选结果中抽取的曲目</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
              {song.cover ? (
                <img
                  src={resolveFileUrl(song.cover)}
                  alt=""
                  className="size-12 rounded-md object-cover"
                />
              ) : (
                <div className="flex-center size-12 shrink-0 rounded-md bg-background text-muted-foreground">
                  <Music className="size-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="break-words font-semibold">{song.name}</p>
                {song.translateName && (
                  <p className="text-sm text-muted-foreground">{song.translateName}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {song.author.join(' / ') || '未知原唱'}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pool.length < 2}
                onClick={() => draw(song.key)}
              >
                <Shuffle />
                重新抽选
              </Button>
              <CopyButton
                text={`${orderPrefix} ${song.name}`}
                label="复制点歌指令"
              />
              {canRequestSongFromWeb(song, allowWebRequest) && (
                <Button
                  onClick={() => {
                    setSong(null)
                    onRequest(song)
                  }}
                >
                  在线点歌
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
