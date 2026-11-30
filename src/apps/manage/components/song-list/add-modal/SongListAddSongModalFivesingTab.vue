<script setup lang="ts">
import { Pause, Play } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref } from 'vue'

import type { ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import { getApiMusicSearch } from '@/api/generated/music/music'
import { addSongsToSongList } from '@/apps/manage/components/song-list/useSongListAddSongs'
import { resolvePlayableAudio } from '@/shared/music/resolvePlayableAudio'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { useMessage } from '@/shared/utils'

const props = defineProps<{
  existingSongs: ResponseSongModel[]
}>()

const emit = defineEmits<{
  (e: 'added', songs: ResponseSongModel[]): void
  (e: 'loadingChange', value: boolean): void
}>()

const message = useMessage()

const fivesingSearchInput = ref('')
const fivesingFilter = ref<'3' | '0'>('3')
const fivesingResults = ref<ResponseSongModel[]>([])
const isGettingFivesingSongPlayUrl = ref('')
const playingKey = ref<string | null>(null)
let audioEl: HTMLAudioElement | null = null

const existingFivesingKeys = computed(() => {
  const keys = new Set<string>()
  for (const s of props.existingSongs) {
    if (s.from !== SongPlatform.FiveSing) continue
    if (s.sourceId) keys.add(s.sourceId)
    else if (s.id) keys.add(String(s.id))
  }
  return keys
})

function getSongKey(song: ResponseSongModel): string {
  return song.sourceId || String(song.id)
}

function stopAudio() {
  if (audioEl) {
    audioEl.pause()
    audioEl.src = ''
    audioEl = null
  }
  playingKey.value = null
}

onBeforeUnmount(stopAudio)

async function togglePlayFivesingSong(song: ResponseSongModel) {
  const key = getSongKey(song)
  if (playingKey.value === key) {
    stopAudio()
    return
  }

  isGettingFivesingSongPlayUrl.value = key
  try {
    const resolved = await resolvePlayableAudio(
      {
        platform: SongPlatform.FiveSing,
        id: song.id,
        sourceId: song.sourceId,
        name: song.name,
        artist: song.author?.join(' / '),
        url: song.url,
      },
      { requireCors: false, allowFallback: false },
    )
    if (!resolved.url) {
      message.warning('未获取到可播放伴奏链接')
      return
    }
    stopAudio()
    audioEl = new Audio(resolved.url)
    audioEl.addEventListener('ended', () => {
      if (playingKey.value === key) playingKey.value = null
    })
    playingKey.value = key
    await audioEl.play()
  } catch (err) {
    message.error(`播放失败: ${err instanceof Error ? err.message : String(err)}`)
    stopAudio()
  } finally {
    isGettingFivesingSongPlayUrl.value = ''
  }
}

async function getFivesingSearchList() {
  if (!fivesingSearchInput.value.trim()) {
    message.error('请输入搜索关键词')
    return
  }

  stopAudio()
  emit('loadingChange', true)
  try {
    const res = await getApiMusicSearch({
      platform: SongPlatform.FiveSing,
      keyword: fivesingSearchInput.value.trim(),
      limit: 15,
      filter: Number(fivesingFilter.value),
    })
    if (res.code !== 200) {
      message.error(res.message || '5sing 搜索失败')
      return
    }
    fivesingResults.value = res.data ?? []
    if (!fivesingResults.value.length) {
      message.warning('搜索结果为空')
    }
  } catch (err) {
    message.error(`搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    emit('loadingChange', false)
  }
}

async function addFivesingSongs(song: ResponseSongModel) {
  emit('loadingChange', true)
  try {
    const data = await addSongsToSongList([song], SongPlatform.FiveSing)
    if (data.code !== 200) {
      message.error(`添加失败: ${data.message}`)
      return
    }
    message.success(`已添加《${song.name}》`)
    emit('added', data.data as unknown as ResponseSongModel[])
  } catch (err) {
    message.error('添加失败')
    console.error(err)
  } finally {
    emit('loadingChange', false)
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <Input
        v-model="fivesingSearchInput"
        placeholder="输入要搜索的伴奏或歌名"
        maxlength="40"
        class="flex-1 min-w-44"
        @keyup.enter="getFivesingSearchList"
      />
      <ToggleGroup
        v-model="fivesingFilter"
        type="single"
        size="xs"
        @update:model-value="fivesingResults.length && getFivesingSearchList()"
      >
        <ToggleGroupItem value="3">仅伴奏</ToggleGroupItem>
        <ToggleGroupItem value="0">全部</ToggleGroupItem>
      </ToggleGroup>
      <Button
        :disabled="!fivesingSearchInput.trim()"
        @click="getFivesingSearchList"
      >
        搜索
      </Button>
    </div>

    <div
      v-if="fivesingResults.length > 0"
      class="space-y-3"
    >
      <div class="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead>作者</TableHead>
              <TableHead class="w-24 text-center">试听</TableHead>
              <TableHead class="w-24 text-center">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="song in fivesingResults"
              :key="getSongKey(song)"
            >
              <TableCell class="font-medium">{{ song.name }}</TableCell>
              <TableCell>
                <div class="flex flex-wrap gap-1">
                  <Badge
                    v-for="author in song.author"
                    :key="author"
                    variant="secondary"
                    size="xs"
                  >
                    {{ author }}
                  </Badge>
                </div>
              </TableCell>
              <TableCell class="text-center">
                <Button
                  size="icon-xs"
                  :variant="playingKey === getSongKey(song) ? 'default' : 'outline'"
                  :loading="isGettingFivesingSongPlayUrl === getSongKey(song)"
                  :aria-label="playingKey === getSongKey(song) ? '停止试听' : '试听伴奏'"
                  @click="togglePlayFivesingSong(song)"
                >
                  <component
                    :is="playingKey === getSongKey(song) ? Pause : Play"
                    class="size-3.5"
                  />
                </Button>
              </TableCell>
              <TableCell class="text-center">
                <Button
                  size="xs"
                  :variant="existingFivesingKeys.has(getSongKey(song)) ? 'secondary' : 'default'"
                  :disabled="existingFivesingKeys.has(getSongKey(song))"
                  @click="addFivesingSongs(song)"
                >
                  {{ existingFivesingKeys.has(getSongKey(song)) ? '已在歌单' : '添加' }}
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  </div>
</template>
