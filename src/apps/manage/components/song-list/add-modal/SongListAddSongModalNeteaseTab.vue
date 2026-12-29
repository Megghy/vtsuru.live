<script setup lang="ts">
import { Lock } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import type { ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import { addSongsToSongList } from '@/domains/song-list/useSongListAddSongs'
import type { NeteasePlaylistSummary } from '@/domains/music/localMusicBridge'
import { getNeteasePlaylistWithLocalFirst, getNeteaseUserPlaylistsOnDesktop } from '@/domains/music/localMusicBridge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { Tag } from '@/shared/ui/tag'
import { Transfer, type TransferOption } from '@/shared/ui/transfer'
import { formatUserError, useMessage } from '@/shared/utils'

const props = defineProps<{
  existingSongs: ResponseSongModel[]
}>()

const emit = defineEmits<{
  (e: 'added', songs: ResponseSongModel[]): void
  (e: 'loadingChange', value: boolean): void
}>()

const message = useMessage()

const neteaseIdInput = ref<string>('')
const myPlaylists = ref<NeteasePlaylistSummary[]>([])
const neteaseSongs = ref<ResponseSongModel[]>([])

onMounted(async () => {
  const list = await getNeteaseUserPlaylistsOnDesktop()
  if (list && list.length > 0) {
    myPlaylists.value = list
  }
})

function handleSelectMyPlaylist(val: unknown) {
  const id = String(val ?? '').trim()
  if (!id) return
  neteaseIdInput.value = id
  void getNeteaseSongList()
}
const neteaseSongsOptions = ref<TransferOption[]>([])
const selectedNeteaseSongs = ref<string[]>([])
/** 本会话已成功添加的网易云歌曲 Id，避免 props 未及时同步时重复提交 */
const sessionAddedIds = ref(new Set<number>())
const isAdding = ref(false)

const canAdd = computed(() => {
  if (isAdding.value || selectedNeteaseSongs.value.length === 0) return false
  return getSelectedNewSongs().length > 0
})

defineExpose({
  add: addNeteaseSongs,
  canAdd,
  label: computed(() => {
    const count = getSelectedNewSongs().length
    return `添加到歌单 | ${count} 首`
  }),
})

const neteaseSongListId = computed<number | null>(() => {
  const input = String(neteaseIdInput.value ?? '').trim()
  if (!input) return null

  try {
    const url = new URL(input)
    if (url.host === 'music.163.com') {
      const match = /id=(\d+)/.exec(input)
      if (match) return Number(match[1])
    }
  } catch {
    // ignore
  }

  const num = Number(input)
  if (Number.isFinite(num) && num > 0) return num
  return null
})

function isSongAlreadyInList(song: ResponseSongModel) {
  if (sessionAddedIds.value.has(song.id)) return true
  return props.existingSongs.some((exist) => exist.from === SongPlatform.Netease && exist.id === song.id)
}

function getSelectedNewSongs() {
  return neteaseSongs.value.filter((s) => selectedNeteaseSongs.value.includes(s.key) && !isSongAlreadyInList(s))
}

function deselectAlreadyAddedSongs() {
  selectedNeteaseSongs.value = selectedNeteaseSongs.value.filter((key) => {
    const song = neteaseSongs.value.find((s) => s.key === key)
    return !!song && !isSongAlreadyInList(song)
  })
}

function updateNeteaseSongsOptions() {
  neteaseSongsOptions.value = neteaseSongs.value.map((s) => ({
    label: `${s.name} - ${s.author.join('/')}`,
    value: s.key,
    disabled: isSongAlreadyInList(s),
  }))
  deselectAlreadyAddedSongs()
}

watch(
  () => props.existingSongs,
  () => {
    if (neteaseSongs.value.length) updateNeteaseSongsOptions()
  },
  { deep: true },
)

async function getNeteaseSongList() {
  if (!neteaseSongListId.value) {
    message.error('请输入有效的网易云歌单ID')
    return
  }

  emit('loadingChange', true)
  try {
    const result = await getNeteasePlaylistWithLocalFirst(neteaseSongListId.value)
    if (result.songs.length === 0) {
      message.error(formatUserError('获取歌单失败', result.message || '歌单为空或无访问权限'))
      return
    }

    neteaseSongs.value = result.songs
    selectedNeteaseSongs.value = []
    updateNeteaseSongsOptions()
    message.success(
      `成功获取歌曲信息，共 ${result.songs.length} 条，已存在 ${neteaseSongsOptions.value.filter((s) => s.disabled).length} 首${result.source === 'local' ? '（本机网易云凭据）' : ''}`,
    )
  } catch (err) {
    message.error(formatUserError('获取歌单失败', err))
  } finally {
    emit('loadingChange', false)
  }
}

async function addNeteaseSongs() {
  if (isAdding.value) return

  const selected = getSelectedNewSongs()
  if (selected.length === 0) {
    message.warning('所选歌曲均已在歌单中')
    updateNeteaseSongsOptions()
    return
  }

  isAdding.value = true
  emit('loadingChange', true)
  try {
    const data = await addSongsToSongList(selected, SongPlatform.Netease)
    if (data.code !== 200) {
      message.error(formatUserError('添加失败', data.message))
      return
    }

    const nextIds = new Set(sessionAddedIds.value)
    for (const s of selected) nextIds.add(s.id)
    for (const s of data.data) nextIds.add(s.id)
    sessionAddedIds.value = nextIds

    const addedKeys = new Set(selected.map((s) => s.key))
    selectedNeteaseSongs.value = selectedNeteaseSongs.value.filter((key) => !addedKeys.has(key))
    updateNeteaseSongsOptions()
    await nextTick()
    deselectAlreadyAddedSongs()

    const addedCount = data.data.length
    const skipped = selected.length - addedCount
    if (addedCount === 0) {
      message.warning('所选歌曲均已在歌单中，未添加新曲目')
    } else if (skipped > 0) {
      message.success(`已添加 ${addedCount} 首歌曲（跳过重复 ${skipped} 首）`)
    } else {
      message.success(`已添加 ${addedCount} 首歌曲`)
    }

    if (addedCount > 0) emit('added', data.data as unknown as ResponseSongModel[])
  } catch (err) {
    console.error(err)
    message.error('添加失败')
  } finally {
    isAdding.value = false
    emit('loadingChange', false)
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center gap-2">
      <div class="relative flex-1">
        <Input
          v-model="neteaseIdInput"
          placeholder="直接输入网易云歌单Id或网页链接"
          class="pr-20"
        />
        <div
          v-if="neteaseSongListId"
          class="absolute right-2 top-1.5"
        >
          <Tag
            type="success"
            size="small"
          >
            ID: {{ neteaseSongListId }}
          </Tag>
        </div>
      </div>
      <Button
        :disabled="!neteaseSongListId"
        @click="getNeteaseSongList"
      >
        获取歌单
      </Button>
    </div>

    <div
      v-if="myPlaylists.length > 0"
      class="flex items-center gap-2"
    >
      <Select @update:model-value="handleSelectMyPlaylist">
        <SelectTrigger class="w-full">
          <SelectValue placeholder="或直接选择本机已登录网易云账号的歌单（支持私密歌单）" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="pl in myPlaylists"
            :key="pl.id"
            :value="String(pl.id)"
          >
            <div class="flex items-center gap-1.5">
              <Lock
                v-if="pl.privacy > 0"
                class="size-3 text-muted-foreground"
              />
              <span>{{ pl.name }}</span>
              <span class="text-muted-foreground">({{ pl.trackCount }} 首)</span>
            </div>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <template v-if="neteaseSongsOptions.length > 0">
      <Separator />
      <Transfer
        v-model="selectedNeteaseSongs"
        :options="neteaseSongsOptions"
        source-title="网易云歌单"
        target-title="待添加歌曲"
      />
    </template>
  </div>
</template>
