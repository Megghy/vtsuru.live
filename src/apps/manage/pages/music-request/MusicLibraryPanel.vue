<script setup lang="ts">
import { Check, Download, Play, Plus, RefreshCw, Search, Trash2, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type { ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import {
  postApiMusicRequestAdd,
  postApiMusicRequestClear,
  postApiMusicRequestDelete,
} from '@/api/generated/music-request/music-request'
import { getApiSongListGet } from '@/api/generated/song-list/song-list'
import { getNeteasePlaylistWithLocalFirst } from '@/domains/music/localMusicBridge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { useMessage } from '@/shared/utils'
import { useMusicRequestProvider } from '@/domains/music/useMusicRequest'

const message = useMessage()
const musicRequestStore = useMusicRequestProvider()

const originMusics = computed(() => musicRequestStore.originMusics)
const songListFilter = ref('')

const filteredOriginMusics = computed(() => {
  const kw = songListFilter.value.trim().toLowerCase()
  if (!kw) return originMusics.value
  return originMusics.value.filter(
    (m) => m.name.toLowerCase().includes(kw) || m.author?.some((a) => a.toLowerCase().includes(kw)),
  )
})

function isSongInLibrary(song: ResponseSongModel): boolean {
  return originMusics.value.some((exist) => {
    if (exist.from !== song.from) return false
    if (exist.sourceId && song.sourceId) return exist.sourceId === song.sourceId
    return exist.id === song.id && song.id > 0
  })
}

const LIBRARY_PLATFORMS: Array<{ value: 'netease' | 'kugou' | 'bilibili' | 'fivesing'; label: string }> = [
  { value: 'netease', label: '网易云' },
  { value: 'kugou', label: '酷狗' },
  { value: 'bilibili', label: 'B站' },
  { value: 'fivesing', label: '5sing' },
]

// 搜索多候选加入闲置曲库
const quickLibraryKeyword = ref('')
const librarySearchPlatform = ref<'netease' | 'kugou' | 'bilibili' | 'fivesing'>(musicRequestStore.settings.platform || 'netease')
const libraryCandidates = ref<ResponseSongModel[]>([])
const isSearchingLibrary = ref(false)
const addingSongKey = ref<string | null>(null)

async function searchForLibrary() {
  const kw = quickLibraryKeyword.value.trim()
  if (!kw) {
    message.warning('请输入要添加的歌曲关键词')
    return
  }
  isSearchingLibrary.value = true
  try {
    const list = await musicRequestStore.searchOnlineCandidates(kw, librarySearchPlatform.value, 8)
    if (list.length === 0) {
      message.warning(`未搜到可播放歌曲「${kw}」`)
      libraryCandidates.value = []
      return
    }
    libraryCandidates.value = list
  } finally {
    isSearchingLibrary.value = false
  }
}

async function addCandidateToLibrary(song: ResponseSongModel) {
  const key = `${song.from}-${song.id}-${song.name}`
  addingSongKey.value = key
  try {
    const res = await postApiMusicRequestAdd([song as any])
    if (res.code === 200) {
      message.success(`已添加《${song.name}》到闲置曲库`)
      await musicRequestStore.loadLibrary()
    } else {
      message.error(res.message || '添加失败')
    }
  } catch (err) {
    message.error(`添加失败: ${err instanceof Error ? err.message : '网络错误'}`)
  } finally {
    addingSongKey.value = null
  }
}

async function delMusic(song: ResponseSongModel) {
  try {
    const res = await postApiMusicRequestDelete([song.key])
    if (res.code === 200) {
      message.success(`已删除歌曲: ${song.name}`)
      await musicRequestStore.loadLibrary()
    } else {
      message.error(res.message || '删除失败')
    }
  } catch (err) {
    message.error(`删除失败: ${err instanceof Error ? err.message : '网络错误'}`)
  }
}

async function clearOriginMusics() {
  try {
    const res = await postApiMusicRequestClear()
    if (res.code === 200) {
      message.success('已清空闲置歌单')
      musicRequestStore.originMusics = []
    } else {
      message.error(res.message || '清空失败')
    }
  } catch (err) {
    message.error(`清空失败: ${err instanceof Error ? err.message : '网络错误'}`)
  }
}

// 从我的歌单同步
const isSyncingMySongList = ref(false)
async function syncFromMySongList() {
  isSyncingMySongList.value = true
  try {
    const res = await getApiSongListGet()
    if (res.code === 200 && res.data && res.data.length > 0) {
      const playableSongs = res.data.filter(
        (s) => !s.isDisabled && (Boolean(s.url?.trim()) || (s.from === SongPlatform.Netease && s.id > 0)),
      )
      if (playableSongs.length === 0) {
        message.warning('我的歌单中暂无可播放且未停用的曲目可同步')
        return
      }
      const skippedUnplayable = res.data.length - playableSongs.length
      const addRes = await postApiMusicRequestAdd(playableSongs as any)
      if (addRes.code === 200) {
        const addedCount = Array.isArray(addRes.data) ? addRes.data.length : playableSongs.length
        const skippedDup = Math.max(0, playableSongs.length - addedCount)
        const parts = [`新增 ${addedCount} 首`]
        if (skippedDup > 0) parts.push(`跳过已存在 ${skippedDup} 首`)
        if (skippedUnplayable > 0) parts.push(`过滤不可播/停用 ${skippedUnplayable} 首`)
        message.success(`同步完成：${parts.join('，')}`)
        await musicRequestStore.loadLibrary()
      } else {
        message.error(addRes.message || '导入失败')
      }
    } else {
      message.warning('我的歌单中暂无歌曲可同步')
    }
  } catch (err) {
    message.error(`同步失败: ${err instanceof Error ? err.message : '网络错误'}`)
  } finally {
    isSyncingMySongList.value = false
  }
}

// 网易云歌单导入弹窗
const showNeteaseModal = ref(false)
const neteaseIdInput = ref('')
const neteaseSongListId = computed(() => {
  const raw = neteaseIdInput.value.trim()
  const match = raw.match(/[?&]id=(\d+)/) || raw.match(/^(\d+)$/)
  return match ? match[1] : ''
})
const isNeteaseLoading = ref(false)
const neteaseSongs = ref<ResponseSongModel[]>([])
const selectedNeteaseKeys = ref<string[]>([])

async function loadNeteasePlaylist() {
  if (!/^\d+$/.test(neteaseSongListId.value)) {
    message.warning('请输入有效的网易云歌单链接或 ID')
    return
  }
  isNeteaseLoading.value = true
  try {
    const res = await getNeteasePlaylistWithLocalFirst(Number(neteaseSongListId.value))
    if (res.songs.length > 0) {
      neteaseSongs.value = res.songs
      selectedNeteaseKeys.value = res.songs
        .filter((s) => !originMusics.value.some((exist) => exist.from === SongPlatform.Netease && exist.id === s.id))
        .map((s) => s.key)
      message.success(
        `成功解析 ${res.songs.length} 首歌曲${res.source === 'local' ? '（通过本机网易云凭据）' : ''}`,
      )
    } else {
      message.error(res.message || '获取网易云歌单失败')
    }
  } catch (err) {
    message.error(`拉取失败: ${err instanceof Error ? err.message : '网络错误'}`)
  } finally {
    isNeteaseLoading.value = false
  }
}

function selectAllNetease() {
  selectedNeteaseKeys.value = neteaseSongs.value.map((s) => s.key)
}

function deselectAllNetease() {
  selectedNeteaseKeys.value = []
}

async function confirmImportNetease() {
  const toImport = neteaseSongs.value.filter((s) => selectedNeteaseKeys.value.includes(s.key))
  if (toImport.length === 0) {
    message.warning('请至少选择一首歌曲')
    return
  }
  isNeteaseLoading.value = true
  try {
    const res = await postApiMusicRequestAdd(toImport as any)
    if (res.code === 200) {
      message.success(`已成功导入 ${toImport.length} 首歌曲到曲库`)
      showNeteaseModal.value = false
      neteaseIdInput.value = ''
      neteaseSongs.value = []
      await musicRequestStore.loadLibrary()
    } else {
      message.error(res.message || '导入失败')
    }
  } catch (err) {
    message.error(`导入失败: ${err instanceof Error ? err.message : '网络错误'}`)
  } finally {
    isNeteaseLoading.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <Card v-reveal="'section'">
      <CardContent class="p-3.5 space-y-3">
        <div class="flex-between gap-3 flex-wrap">
          <div class="flex items-center gap-2">
            <Badge variant="brand">闲置曲库: {{ originMusics.length }} 首</Badge>
            <span class="text-xs text-muted-foreground hidden sm:inline">观众点歌优先命中此曲库，空闲时自动轮播</span>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <div class="relative w-48 max-w-full">
              <Search
                class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none"
              />
              <Input
                v-model="songListFilter"
                placeholder="筛选曲库歌名或歌手"
                class="pl-8 pr-7"
              />
              <Button
                v-if="songListFilter"
                size="none"
                variant="ghost"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 size-5 rounded-full text-muted-foreground hover:text-foreground"
                aria-label="清空筛选"
                @click="songListFilter = ''"
              >
                <X class="size-3" />
              </Button>
            </div>

            <Button
              variant="outline"
              @click="showNeteaseModal = true"
            >
              <Download class="size-3.5 mr-1" />
              网易云导入
            </Button>

            <Button
              variant="outline"
              :loading="isSyncingMySongList"
              @click="syncFromMySongList"
            >
              <RefreshCw class="size-3.5 mr-1" />
              我的歌单同步
            </Button>

            <AlertDialog>
              <AlertDialogTrigger as-child>
                <Button
                  variant="ghost"
                  class="text-destructive hover:bg-destructive/10"
                  :disabled="originMusics.length === 0"
                >
                  清空曲库
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent class="sm:max-w-md">
                <AlertDialogHeader>
                  <AlertDialogTitle>清空全部闲置曲库？</AlertDialogTitle>
                  <AlertDialogDescription>此操作将从闲置曲库中删除全部已导入歌曲。</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction
                    class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    @click="clearOriginMusics"
                  >
                    确认清空
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        <div class="space-y-2 pt-2 border-t border-border/60">
          <div class="flex items-center gap-2">
            <Select v-model="librarySearchPlatform">
              <SelectTrigger
                class="w-24 shrink-0"
                aria-label="选择搜歌平台"
              >
                <SelectValue placeholder="平台" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in LIBRARY_PLATFORMS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-model="quickLibraryKeyword"
              placeholder="输入歌名或歌手搜索候选并收录到闲置曲库..."
              class="flex-1 min-w-0"
              @keyup.enter="searchForLibrary"
            />
            <Button
              :loading="isSearchingLibrary"
              @click="searchForLibrary"
            >
              <Search class="size-3.5 mr-1" />
              搜歌选曲
            </Button>
          </div>

          <div
            v-if="libraryCandidates.length > 0"
            class="rounded-lg border border-border bg-muted/20 p-2.5 space-y-2"
          >
            <div class="flex-between text-[11px] text-muted-foreground">
              <span>搜索结果（{{ libraryCandidates.length }} 首可播，点击直接收录）</span>
              <Button
                size="none"
                variant="ghost"
                class="h-5 px-1.5 text-[11px]"
                @click="libraryCandidates = []"
              >
                收起
              </Button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto scrollbar-thin">
              <div
                v-for="(song, idx) in libraryCandidates"
                :key="song.key || `${song.from}-${song.id}-${idx}`"
                class="flex-between gap-2 px-2.5 py-1.5 rounded-md border border-border/70 bg-card text-xs"
              >
                <div class="min-w-0 flex-1">
                  <div class="font-medium text-foreground truncate">{{ song.name }}</div>
                  <div class="text-[11px] text-muted-foreground truncate">
                    {{ song.author?.join('/') || '未知歌手' }}
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="试听"
                    @click="musicRequestStore.playLibrarySong(song)"
                  >
                    <Play class="size-3.5" />
                  </Button>
                  <Button
                    v-if="isSongInLibrary(song)"
                    size="xs"
                    variant="secondary"
                    disabled
                  >
                    <Check class="size-3 mr-0.5" />
                    已有
                  </Button>
                  <Button
                    v-else
                    size="xs"
                    variant="outline"
                    :loading="addingSongKey === `${song.from}-${song.id}-${song.name}`"
                    @click="addCandidateToLibrary(song)"
                  >
                    <Plus class="size-3 mr-0.5" />
                    收录
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <Card v-reveal="'section'">
      <CardContent class="p-3">
        <!-- 骨架屏加载态 -->
        <MotionContentSwap
          :swap-key="musicRequestStore.isLoadingLibrary && originMusics.length === 0 ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="musicRequestStore.isLoadingLibrary && originMusics.length === 0"
            variant="table"
          />

          <ScrollArea
            v-else-if="filteredOriginMusics.length > 0"
            class="h-[520px] [&_[data-reka-scroll-area-viewport]>div]:!block"
          >
          <div
            class="hidden sm:grid grid-cols-[2.25rem_minmax(0,1.4fr)_minmax(0,1fr)_4.5rem] items-center gap-3 px-2.5 pb-2 text-xs text-muted-foreground border-b border-border"
          >
            <span class="text-right font-mono">#</span>
            <span>歌曲名</span>
            <span>歌手 / 作者</span>
            <span class="text-right pr-1">操作</span>
          </div>

          <div class="divide-y divide-border">
            <div
              v-for="(song, idx) in filteredOriginMusics"
              :key="song.key || song.id"
              class="flex items-center justify-between gap-2 sm:grid sm:grid-cols-[2.25rem_minmax(0,1.4fr)_minmax(0,1fr)_4.5rem] sm:gap-3 py-2 px-2.5 hover:bg-muted/40 rounded transition-colors text-xs"
            >
              <span class="hidden sm:block font-mono tabular-nums text-muted-foreground text-right">
                {{ idx + 1 }}
              </span>

              <div class="min-w-0 flex-1 sm:contents">
                <div class="font-medium text-foreground truncate min-w-0">{{ song.name }}</div>
                <div class="text-[11px] sm:text-xs text-muted-foreground truncate min-w-0">
                  {{ (song.author || []).join('/') || '-' }}
                </div>
              </div>

              <div class="flex items-center justify-end gap-1 shrink-0">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  class="text-primary hover:bg-primary/10"
                  aria-label="试听/播放"
                  @click="musicRequestStore.playLibrarySong(song)"
                >
                  <Play class="size-3.5" />
                </Button>

                <AlertDialog>
                  <AlertDialogTrigger as-child>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      class="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      aria-label="删除"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent class="sm:max-w-md">
                    <AlertDialogHeader>
                      <AlertDialogTitle>删除歌曲？</AlertDialogTitle>
                      <AlertDialogDescription>确定从曲库中删除《{{ song.name }}》吗？</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction
                        class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        @click="delMusic(song)"
                      >
                        确认删除
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </div>
        </ScrollArea>

        <Empty
          v-else
          :description="songListFilter ? '没有匹配的曲目' : '闲置曲库暂无歌曲，可先导入歌单或搜歌收录'"
          class="py-10"
        >
          <template
            v-if="!songListFilter"
            #extra
          >
            <div class="flex items-center gap-2 flex-wrap justify-center">
              <Button
                variant="outline"
                @click="showNeteaseModal = true"
              >
                <Download class="size-3.5 mr-1" />
                网易云歌单导入
              </Button>
              <Button
                variant="outline"
                :loading="isSyncingMySongList"
                @click="syncFromMySongList"
              >
                <RefreshCw class="size-3.5 mr-1" />
                从我的歌单同步
              </Button>
            </div>
          </template>
        </Empty>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 网易云歌单导入弹窗 -->
    <Dialog v-model:open="showNeteaseModal">
      <DialogContent class="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>从网易云歌单导入曲目到闲置歌单</DialogTitle>
          <DialogDescription>
            粘贴网易云音乐歌单链接（例如
            <code class="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">
              https://music.163.com/playlist?id=123456
            </code>
            ）或纯歌单 ID，点击解析后批量导入。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <div class="flex gap-2">
            <Input
              v-model="neteaseIdInput"
              placeholder="粘贴网易云歌单链接或歌单 ID"
              class="flex-1"
              @keyup.enter="loadNeteasePlaylist"
            />
            <Button
              :loading="isNeteaseLoading"
              @click="loadNeteasePlaylist"
            >
              解析歌单
            </Button>
          </div>

          <div
            v-if="neteaseSongs.length > 0"
            class="space-y-2 border border-border rounded-lg p-3 bg-muted/20"
          >
            <div class="flex-between">
              <span class="text-xs text-muted-foreground tabular-nums">
                共解析出 {{ neteaseSongs.length }} 首，已勾选 {{ selectedNeteaseKeys.length }} 首
              </span>
              <div class="flex items-center gap-2">
                <Button
                  size="xs"
                  variant="ghost"
                  @click="selectAllNetease"
                >
                  全选
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  @click="deselectAllNetease"
                >
                  取消全选
                </Button>
              </div>
            </div>

            <ScrollArea
              class="h-64 rounded border border-border p-2 bg-background [&_[data-reka-scroll-area-viewport]>div]:!block"
            >
              <div class="space-y-1">
                <label
                  v-for="song in neteaseSongs"
                  :key="song.key"
                  class="flex items-center gap-2 p-1.5 hover:bg-muted/40 rounded cursor-pointer text-xs select-none"
                >
                  <Checkbox
                    :model-value="selectedNeteaseKeys.includes(song.key)"
                    @update:model-value="
                      (val) => {
                        if (val) {
                          selectedNeteaseKeys.push(song.key)
                        } else {
                          selectedNeteaseKeys = selectedNeteaseKeys.filter((k) => k !== song.key)
                        }
                      }
                    "
                  />
                  <span class="font-medium text-foreground truncate">{{ song.name }}</span>
                  <span class="text-muted-foreground truncate">- {{ (song.author || []).join('/') }}</span>
                </label>
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showNeteaseModal = false"
          >
            取消
          </Button>
          <Button
            :loading="isNeteaseLoading"
            :disabled="selectedNeteaseKeys.length === 0"
            @click="confirmImportNetease"
          >
            确认导入 ({{ selectedNeteaseKeys.length }} 首)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
