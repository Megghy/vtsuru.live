import { useQueryClient } from '@tanstack/react-query'
import {
  SongPlatform,
  type AddSongModel,
  type ResponseSongModel,
  type ResponseSongRequestModel,
} from '@vtsuru/api/generated'
import { Button, toast } from '@vtsuru/ui'
import { Save } from 'lucide-react'
import { useRef, useState } from 'react'

import { studioPost } from '../../../../auth/account'
import type { LiveRequestItem } from '../types'
import type { Accompaniment } from './requests'

interface SaveProps {
  request: LiveRequestItem
  source: Accompaniment | null
  offset: number
  pitch: number
  lyricSource?: string | null
  userId: number
  isDemoMode: boolean
  onSaved: (song: ResponseSongModel) => void
}

function buildSongPayload(
  request: LiveRequestItem,
  existing: ResponseSongModel | undefined,
  source: Accompaniment | null,
  offset: number,
  pitch: number,
  lyricSource?: string | null,
): AddSongModel {
  const instrument = source?.platform === SongPlatform.Local && !source.sourceId ? null : source
  return {
    ...(existing ?? { name: request.songName, id: 0, from: SongPlatform.Custom, author: [] }),
    instrumentalPlatform: instrument?.platform ?? existing?.instrumentalPlatform,
    instrumentalSourceId: instrument
      ? (instrument.sourceId ?? null)
      : existing?.instrumentalSourceId,
    instrumentalUrl: instrument ? (instrument.url ?? null) : existing?.instrumentalUrl,
    lyricOffsetMs: offset,
    keyShiftSemitones: pitch,
    keyShift: pitch > 0 ? `+${pitch}` : String(pitch),
    lyricSource: lyricSource ?? existing?.lyricSource,
  }
}

export function KaraokeSongSave({
  request,
  source,
  offset,
  pitch,
  lyricSource,
  userId,
  isDemoMode,
  onSaved,
}: SaveProps) {
  const queryClient = useQueryClient()
  const created = useRef<ResponseSongModel | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [needsLink, setNeedsLink] = useState(false)

  async function save() {
    if (saving) return
    setSaving(true)
    const existing = request.song ?? created.current
    const song = buildSongPayload(request, existing, source, offset, pitch, lyricSource)
    try {
      let saved: ResponseSongModel
      if (isDemoMode) {
        saved = {
          createTime: Date.now(),
          updateTime: Date.now(),
          key: existing?.key ?? `karaoke-${request.id}`,
          ...song,
          lyricOffsetMs: offset,
          aliases: song.aliases ?? [],
          tags: song.tags ?? [],
        }
      } else if (existing) {
        saved = await studioPost<ResponseSongModel>('/api/song-list/update', {
          key: existing.key,
          song,
        })
      } else {
        const [added] = await studioPost<ResponseSongModel[]>('/api/song-list/add', [song])
        if (!added) throw new Error('歌单接口未返回新增曲目')
        saved = added
      }
      if (!isDemoMode)
        void queryClient.invalidateQueries({ queryKey: ['song-list', 'manage', userId] })
      if (!request.song && !isDemoMode) {
        created.current = saved
        setNeedsLink(true)
        const updated = await studioPost<ResponseSongRequestModel>(
          '/api/live-request/update-item',
          { id: request.id, songListKey: saved.key, clearSongListKey: false },
        )
        saved = updated.song ?? saved
      }
      setNeedsLink(false)
      onSaved(saved)
      toast.success('已保存到常驻歌单')
    } catch (error) {
      const detail = error instanceof Error ? error.message : '请稍后重试'
      const prefix =
        created.current && !request.song ? '曲目已加入歌单，绑定点播失败' : '保存到常驻歌单失败'
      toast.error(`${prefix}：${detail}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button
      variant="outline"
      disabled={saving}
      onClick={() => void save()}
    >
      <Save /> {saving ? '保存中…' : needsLink ? '重试绑定点播' : '保存到常驻歌单'}
    </Button>
  )
}
