<script setup lang="ts">
import { ChevronDown, ChevronRight, ListVideo, Pause, Play, Search } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref } from 'vue'

import type { BilibiliPageItem, ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import { getApiMusicBilibiliPages, getApiMusicSearch } from '@/api/generated/music/music'
import { addSongsToSongList } from '@/apps/manage/components/song-list/useSongListAddSongs'
import { resolvePlayableAudio } from '@/shared/music/resolvePlayableAudio'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { useMessage } from '@/shared/utils'

const props = defineProps<{
  existingSongs: ResponseSongModel[]
}>()

const emit = defineEmits<{
  (e: 'added', songs: ResponseSongModel[]): void
  (e: 'loadingChange', value: boolean): void
}>()

const message = useMessage()

const keywordInput = ref('')
const results = ref<ResponseSongModel[]>([])
const expandedBvid = ref<string | null>(null)
const pagesByBvid = ref<Record<string, BilibiliPageItem[]>>({})
const loadingBvid = ref<string | null>(null)
const loadingAudioKey = ref<string | null>(null)
const playingKey = ref<string | null>(null)
let audioEl: HTMLAudioElement | null = null

const existingBiliKeys = computed(() => {
  const keys = new Set<string>()
  for (const s of props.existingSongs) {
    if (s.from !== SongPlatform.Bilibili) continue
    if (s.sourceId) keys.add(s.sourceId)
    else if (s.id) keys.add(String(s.id))
  }
  return keys
})

function extractBvid(raw?: string | null): string {
  const val = String(raw || '').trim()
  if (!val) return ''
  const idx = val.indexOf('#')
  return idx >= 0 ? val.slice(0, idx) : val
}

function getSongKey(song: ResponseSongModel, page?: BilibiliPageItem): string {
  const bvid = extractBvid(song.sourceId) || String(song.id)
  if (page) return `${bvid}:${page.cid}`
  return song.sourceId || bvid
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

async function handleSearch() {
  const kw = keywordInput.value.trim()
  if (!kw) {
    message.error('请输入搜索关键词或 BV 号')
    return
  }

  stopAudio()
  expandedBvid.value = null
  emit('loadingChange', true)
  try {
    const res = await getApiMusicSearch({
      platform: SongPlatform.Bilibili,
      keyword: kw,
      limit: 12,
    })
    if (res.code !== 200) {
      message.error(res.message || 'B站搜索失败')
      return
    }
    results.value = res.data ?? []
    if (results.value.length === 0) {
      message.warning('未找到匹配的 B 站视频音频')
    }
  } catch (err) {
    message.error(`搜索失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    emit('loadingChange', false)
  }
}

async function togglePages(song: ResponseSongModel) {
  const bvid = extractBvid(song.sourceId)
  if (!bvid) return
  if (expandedBvid.value === bvid) {
    expandedBvid.value = null
    return
  }
  expandedBvid.value = bvid
  if (pagesByBvid.value[bvid]) return

  loadingBvid.value = bvid
  try {
    const res = await getApiMusicBilibiliPages({ bvid })
    if (res.code === 200 && res.data?.length) {
      pagesByBvid.value[bvid] = res.data
    } else {
      message.info('未能读取该视频的分P列表')
    }
  } catch (err) {
    message.error(`读取分P失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    loadingBvid.value = null
  }
}

async function togglePlay(song: ResponseSongModel, page?: BilibiliPageItem) {
  const key = getSongKey(song, page)
  if (playingKey.value === key) {
    stopAudio()
    return
  }

  loadingAudioKey.value = key
  try {
    const resolved = await resolvePlayableAudio(
      {
        platform: SongPlatform.Bilibili,
        id: song.id,
        sourceId: key,
        name: page ? `${song.name} - ${page.part}` : song.name,
        artist: song.author?.join(' / '),
      },
      { requireCors: false, allowFallback: false },
    )
    if (!resolved.url) {
      message.warning('未获取到可播放的 B 站音频流（桌面端可直接使用已登录 B 站凭据解析）')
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
    message.error(`试听失败: ${err instanceof Error ? err.message : String(err)}`)
    stopAudio()
  } finally {
    loadingAudioKey.value = null
  }
}

async function handleAdd(song: ResponseSongModel, page?: BilibiliPageItem) {
  const sourceId = getSongKey(song, page)
  const bvid = extractBvid(song.sourceId)
  const target: ResponseSongModel = {
    ...song,
    from: SongPlatform.Bilibili,
    sourceId,
    name: page && page.page > 1 ? `${song.name} (P${page.page} ${page.part})` : song.name,
    durationMs: page?.durationMs || song.durationMs,
    externalUrl: bvid ? `https://www.bilibili.com/video/${bvid}${page ? `?p=${page.page}` : ''}` : song.externalUrl,
  }

  emit('loadingChange', true)
  try {
    const res = await addSongsToSongList([target], SongPlatform.Bilibili)
    if (res.code !== 200) {
      message.error(`添加失败: ${res.message}`)
      return
    }
    message.success(`已添加《${target.name}》`)
    emit('added', res.data as unknown as ResponseSongModel[])
  } catch (err) {
    message.error(`添加失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    emit('loadingChange', false)
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center gap-2">
      <Input
        v-model="keywordInput"
        placeholder="输入歌名、UP主或 BV 号（支持多 P 视频选择分 P）"
        maxlength="80"
        class="flex-1"
        @keyup.enter="handleSearch"
      />
      <Button
        :disabled="!keywordInput.trim()"
        class="gap-1.5"
        @click="handleSearch"
      >
        <Search class="size-3.5" />
        搜索
      </Button>
    </div>

    <div
      v-if="results.length > 0"
      class="border rounded-lg overflow-hidden"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>视频标题</TableHead>
            <TableHead class="w-40">UP主</TableHead>
            <TableHead class="w-28 text-center">分P / 试听</TableHead>
            <TableHead class="w-24 text-center">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template
            v-for="song in results"
            :key="getSongKey(song)"
          >
            <TableRow>
              <TableCell class="font-medium">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="truncate">{{ song.name }}</span>
                  <Badge
                    v-if="extractBvid(song.sourceId)"
                    variant="outline"
                    size="xs"
                    class="shrink-0 font-mono"
                  >
                    {{ extractBvid(song.sourceId) }}
                  </Badge>
                </div>
              </TableCell>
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
                <div class="inline-flex items-center gap-1">
                  <Button
                    v-if="extractBvid(song.sourceId)"
                    size="icon-xs"
                    variant="outline"
                    :loading="loadingBvid === extractBvid(song.sourceId)"
                    aria-label="展开分P列表"
                    @click="togglePages(song)"
                  >
                    <component
                      :is="expandedBvid === extractBvid(song.sourceId) ? ChevronDown : ChevronRight"
                      class="size-3.5"
                    />
                  </Button>
                  <Button
                    size="icon-xs"
                    :variant="playingKey === getSongKey(song) ? 'default' : 'outline'"
                    :loading="loadingAudioKey === getSongKey(song)"
                    :aria-label="playingKey === getSongKey(song) ? '停止试听' : '试听音频'"
                    @click="togglePlay(song)"
                  >
                    <component
                      :is="playingKey === getSongKey(song) ? Pause : Play"
                      class="size-3.5"
                    />
                  </Button>
                </div>
              </TableCell>
              <TableCell class="text-center">
                <Button
                  size="xs"
                  :variant="existingBiliKeys.has(getSongKey(song)) ? 'secondary' : 'default'"
                  :disabled="existingBiliKeys.has(getSongKey(song))"
                  @click="handleAdd(song)"
                >
                  {{ existingBiliKeys.has(getSongKey(song)) ? '已在歌单' : '添加' }}
                </Button>
              </TableCell>
            </TableRow>

            <TableRow
              v-if="expandedBvid === extractBvid(song.sourceId) && pagesByBvid[extractBvid(song.sourceId)]?.length"
              class="bg-muted/20"
            >
              <TableCell
                colspan="4"
                class="p-2"
              >
                <div class="space-y-1 pl-4">
                  <div
                    v-for="p in pagesByBvid[extractBvid(song.sourceId)]"
                    :key="p.cid"
                    class="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-muted/40"
                  >
                    <div class="flex items-center gap-2 min-w-0">
                      <ListVideo class="size-3.5 shrink-0 text-muted-foreground" />
                      <span class="font-mono text-muted-foreground shrink-0">P{{ p.page }}</span>
                      <span class="truncate">{{ p.part }}</span>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon-xs"
                        :variant="playingKey === getSongKey(song, p) ? 'default' : 'outline'"
                        :loading="loadingAudioKey === getSongKey(song, p)"
                        aria-label="试听该分P"
                        @click="togglePlay(song, p)"
                      >
                        <component
                          :is="playingKey === getSongKey(song, p) ? Pause : Play"
                          class="size-3"
                        />
                      </Button>
                      <Button
                        size="xs"
                        :variant="existingBiliKeys.has(getSongKey(song, p)) ? 'secondary' : 'default'"
                        :disabled="existingBiliKeys.has(getSongKey(song, p))"
                        @click="handleAdd(song, p)"
                      >
                        {{ existingBiliKeys.has(getSongKey(song, p)) ? '已在歌单' : '添加此P' }}
                      </Button>
                    </div>
                  </div>
                </div>
              </TableCell>
            </TableRow>
          </template>
        </TableBody>
      </Table>
    </div>
  </div>
</template>
