<script setup lang="ts">
import { format } from 'date-fns'
// @ts-ignore
import { saveAs } from 'file-saver'
import { Download, GitMerge, MoreHorizontal, Sparkles } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getAccountPageRouteId, useAccount } from '@/api/account'
import AssistantTriggerButton from '@/apps/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/apps/assistant/events/assistantEvents'
import type { AddSongModel, ResponseSongModel } from '@/api/generated/model'
import { FunctionTypes, SongPlatform } from '@/api/generated/model'
import { getApiSongListGet } from '@/api/generated/song-list/song-list'
import { postApiSongListUpsertBatch } from '@/api/songRequestExtras'
import type { BiliCollectionVideoItem } from '@/api/bili-extra'
import BiliCollectionImportDialog from '@/apps/manage/components/BiliCollectionImportDialog.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import SongListAddSongModal from '@/apps/manage/components/song-list/SongListAddSongModal.vue'
import SongListBatchCompleteModal from '@/apps/manage/components/song-list/SongListBatchCompleteModal.vue'
import SongListDuplicateModal from '@/apps/manage/components/song-list/SongListDuplicateModal.vue'
import { addSongsToSongList } from '@/apps/manage/components/song-list/useSongListAddSongs'
import TemplateManager from '@/apps/manage/pages/settings/TemplateManager.vue'
import {
  buildSongListCsvTemplate,
  formatSongOptionsForCsv,
  parseSongListCsv,
  parsedRowsToSongsInfo,
} from '@/apps/manage/composables/songListCsv'
import SongList from '@/components/SongList.vue'
import { useFilePicker } from '@/composables/useFilePicker'
import { CURRENT_HOST } from '@/shared/config'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu'
import { Skeleton } from '@/shared/ui/skeleton'
import { objectsToCSV, useMessage } from '@/shared/utils'

const message = useMessage()
const route = useRoute()
const router = useRouter()
const accountInfo = useAccount()

const isLoading = ref(true)
const isImporting = ref(false)
const showModal = ref(false)
const showTemplateModal = ref(false)
const showBatchCompleteModal = ref(false)

watch(
  () => route.query.openTemplate,
  (val) => {
    if (val === '1') {
      showTemplateModal.value = true
      const nextQuery = { ...route.query }
      delete nextQuery.openTemplate
      void router.replace({ query: nextQuery })
    }
  },
  { immediate: true },
)
const showDuplicateModal = ref(false)
const showBiliImportModal = ref(false)
const pendingCsvSongs = ref<ResponseSongModel[] | null>(null)
const songs = ref<ResponseSongModel[]>([])
const { open: openCsvPicker } = useFilePicker({
  accept: ['.csv', 'text/csv'],
  onError: message.error,
  onSelect: ([file]) => parseAndPromptCsv(file),
})
const songListUrl = computed(() => {
  const routeId = getAccountPageRouteId(accountInfo.value)
  return routeId ? `${CURRENT_HOST}@${routeId}/song-list` : ''
})

async function getSongs() {
  isLoading.value = true
  try {
    const data = await getApiSongListGet({
      id: accountInfo.value?.id != null ? String(accountInfo.value.id) : undefined,
    })
    if (data.code === 200) songs.value = data.data
  } catch (err) {
    message.error(`获取歌曲失败: ${err}`)
  } finally {
    isLoading.value = false
  }
}

function onSongsAdded(addedSongs: ResponseSongModel[]) {
  songs.value = [...songs.value, ...addedSongs]
}

function downloadCsvBlob(csvContent: string, fileName: string) {
  const BOM = new Uint8Array([0xef, 0xbb, 0xbf])
  const utf8array = new TextEncoder().encode(csvContent)
  saveAs(new Blob([BOM, utf8array], { type: 'text/csv;charset=utf-8;' }), fileName)
}

function exportData() {
  const source = songs.value
  if (!source.length) {
    message.warning('歌单暂无歌曲可导出')
    return
  }
  const from = (f: SongPlatform) => {
    switch (f) {
      case SongPlatform.Custom:
        return '手动添加'
      case SongPlatform.Netease:
        return '网易云'
      case SongPlatform.FiveSing:
        return '5sing'
      case SongPlatform.Kugou:
        return '酷狗'
      default:
        return '其他'
    }
  }
  const csvData = source.map((s) => ({
    id: s.id,
    名称: s.name,
    翻译名称: s.translateName ?? '',
    别名: s.aliases?.join(',') ?? '',
    作者: s.author?.join('/') ?? '未知',
    创建于: s.createTime ? format(s.createTime, 'yyyy-MM-dd HH:mm:ss') : '',
    更新于: s.updateTime ? format(s.updateTime, 'yyyy-MM-dd HH:mm:ss') : '',
    描述: s.description ?? '',
    来自: from(s.from),
    语言: s.language?.join(',') ?? '',
    标签: s.tags?.join(',') ?? '',
    熟练度: s.proficiency ?? '',
    升降调: s.keyShift ?? '',
    链接: s.url ?? '',
    外链: s.externalUrl ?? '',
    伴奏链接: s.instrumentalUrl ?? '',
    封面: s.cover ?? '',
    点歌门槛: formatSongOptionsForCsv(s.options),
    置顶: s.isPinned ? '是' : '否',
    暂不接歌: s.isDisabled ? '是' : '否',
    排序: s.sortOrder ?? '',
    累计被点: s.requestCount ?? 0,
    累计唱完: s.finishCount ?? 0,
  }))
  const text = objectsToCSV(csvData)
  const fileName = `歌单_${format(Date.now(), 'yyyy-MM-dd_HH-mm-ss')}_${accountInfo.value?.name || 'export'}.csv`
  downloadCsvBlob(text, fileName)
}

function downloadTemplate() {
  downloadCsvBlob(buildSongListCsvTemplate(), '歌单导入模板.csv')
}

function handleMoreAction(key: string) {
  switch (key) {
    case 'batch-complete':
      showBatchCompleteModal.value = true
      break
    case 'duplicates':
      showDuplicateModal.value = true
      break
    case 'template':
      showTemplateModal.value = true
      break
    case 'export':
      exportData()
      break
    case 'import':
      openCsvPicker()
      break
    case 'bili-import':
      showBiliImportModal.value = true
      break
    case 'download-template':
      downloadTemplate()
      break
    case 'live-request':
      router.push({ name: 'manage-liveRequest' })
      break
    case 'song-list':
      router.push({ name: 'user-songList', params: { id: accountInfo.value?.name } })
      break
  }
}

async function parseAndPromptCsv(file: File) {
  try {
    const text = await file.text()
    const rows = parseSongListCsv(text)
    if (!rows.length) {
      message.warning('CSV 中没有可导入的歌曲')
      return
    }
    pendingCsvSongs.value = parsedRowsToSongsInfo(rows)
  } catch (err) {
    message.error(err instanceof Error ? err.message : String(err))
  }
}

function toAddSongPayload(s: ResponseSongModel): AddSongModel {
  return {
    name: s.name,
    id: s.from === SongPlatform.Custom ? -1 : s.id,
    from: s.from,
    author: s.author ?? [],
    url: s.url ?? undefined,
    externalUrl: s.externalUrl ?? undefined,
    description: s.description ?? undefined,
    cover: s.cover ?? undefined,
    tags: s.tags ?? [],
    language: s.language ?? [],
    translateName: s.translateName ?? undefined,
    options: s.options,
    sortOrder: s.sortOrder ?? undefined,
    isPinned: s.isPinned ?? undefined,
    isDisabled: s.isDisabled ?? undefined,
    aliases: s.aliases ?? [],
    proficiency: s.proficiency ?? undefined,
    keyShift: s.keyShift ?? undefined,
    instrumentalUrl: s.instrumentalUrl ?? undefined,
  }
}

async function confirmImportCsv(updateExisting: boolean) {
  const payload = pendingCsvSongs.value
  if (!payload?.length) return
  isImporting.value = true
  try {
    if (updateExisting) {
      const resp = await postApiSongListUpsertBatch(payload.map(toAddSongPayload), { updateExisting: true })
      if (resp.code !== 200) throw new Error(resp.message || '导入失败')
      const { added, updated, skipped } = resp.data
      const updatedMap = new Map(updated.map((s) => [s.key, s]))
      songs.value = [
        ...songs.value.map((s) => {
          const u = updatedMap.get(s.key)
          return u ? { ...u, requestCount: s.requestCount ?? u.requestCount, finishCount: s.finishCount ?? u.finishCount } : s
        }),
        ...added,
      ]
      message.success(`导入完成：新增 ${added.length} 首，覆盖更新 ${updated.length} 首${skipped > 0 ? `，跳过 ${skipped} 首` : ''}`)
    } else {
      const groups = new Map<SongPlatform, ResponseSongModel[]>()
      for (const song of payload) {
        const list = groups.get(song.from) ?? []
        list.push(song)
        groups.set(song.from, list)
      }
      const added: ResponseSongModel[] = []
      for (const [from, list] of groups) {
        const resp = await addSongsToSongList(list, from)
        if (resp.code !== 200) throw new Error(resp.message || '导入失败')
        if (resp.data?.length) added.push(...(resp.data as unknown as ResponseSongModel[]))
      }
      songs.value = [...songs.value, ...added]
      message.success(`已新增导入 ${added.length} 首歌曲`)
    }
    pendingCsvSongs.value = null
  } catch (err) {
    message.error(err instanceof Error ? err.message : String(err))
  } finally {
    isImporting.value = false
  }
}

function onSongsBatchCompleted(updatedList: ResponseSongModel[]) {
  const map = new Map(updatedList.map((s) => [s.key, s]))
  songs.value = songs.value.map((s) => {
    const next = map.get(s.key)
    return next
      ? {
          ...next,
          requestCount: s.requestCount ?? next.requestCount,
          finishCount: s.finishCount ?? next.finishCount,
          lastRequestedAt: s.lastRequestedAt ?? next.lastRequestedAt,
        }
      : s
  })
}

function onDuplicatesMerged(payload: { primary: ResponseSongModel; removedKeys: string[] }) {
  const removedSet = new Set(payload.removedKeys)
  songs.value = songs.value
    .filter((s) => !removedSet.has(s.key))
    .map((s) => (s.key === payload.primary.key ? payload.primary : s))
}

async function handleBiliCollectionImport(items: BiliCollectionVideoItem[]) {
  if (!items.length) return
  isImporting.value = true
  try {
    const existingNames = new Set(songs.value.map((s) => s.name.trim().toLowerCase()))
    const toAdd: ResponseSongModel[] = []
    for (const item of items) {
      const title = item.title.trim()
      if (!title || existingNames.has(title.toLowerCase())) continue
      existingNames.add(title.toLowerCase())
      toAdd.push({
        id: -1,
        key: '',
        name: title,
        author: item.ownerName ? [item.ownerName] : [],
        from: SongPlatform.Custom,
        url: `https://www.bilibili.com/video/${item.bvid}`,
        cover: item.cover,
        tags: item.tags.slice(0, 5),
        language: [],
        createTime: Date.now(),
        updateTime: Date.now(),
      } as ResponseSongModel)
    }
    if (toAdd.length === 0) {
      message.info('所选视频标题均已在歌单中')
      return
    }
    const resp = await addSongsToSongList(toAdd, SongPlatform.Custom)
    if (resp.code !== 200) throw new Error(resp.message || '导入失败')
    if (resp.data?.length) {
      songs.value = [...songs.value, ...(resp.data as unknown as ResponseSongModel[])]
    }
    message.success(`已从 B 站合集/收藏夹导入 ${resp.data?.length ?? toAdd.length} 首曲目`)
  } catch (err) {
    message.error(err instanceof Error ? err.message : String(err))
  } finally {
    isImporting.value = false
  }
}

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  void getSongs()
  offAssistantProposal = onAssistantProposalExecuted('song', () => {
    void getSongs()
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
})
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      title="歌单管理"
      subtitle="管理你的演唱/翻唱曲目库，支持置顶、暂不接歌、批量编辑、CSV/文本导入及网易云同步"
      :function-type="FunctionTypes.SongList"
      :links="[{ label: '展示页链接', value: songListUrl }]"
    >
      <template #action>
        <div class="flex items-center gap-2">
          <AssistantTriggerButton
            label="AI 整理/补全"
            tooltip="让 AI 识别歌单截图、上传 CSV 批量加歌，或联网补全缺失的原唱/语种/标签"
            prompt="帮我检查歌单里缺少原唱、语种或标签的歌曲并批量补全，也可以由我上传歌单文件或截图添加新歌"
            display-mode="dock"
          />

          <Button
            variant="default"
            @click="showModal = true"
          >
            添加歌曲
          </Button>

          <Button
            variant="outline"
            @click="showTemplateModal = true"
          >
            展示模板
          </Button>

          <Button
            variant="outline"
            :loading="isLoading || isImporting"
            @click="getSongs"
          >
            刷新
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                variant="outline"
                :loading="isImporting"
              >
                <MoreHorizontal class="size-3.5 mr-1" />
                更多
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem @click="handleMoreAction('batch-complete')">
                <Sparkles class="size-3.5 mr-1.5" />
                批量补全曲目信息
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('duplicates')">
                <GitMerge class="size-3.5 mr-1.5" />
                曲库查重与合并
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @click="handleMoreAction('template')"> 修改展示模板 </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('export')"> 导出为 CSV </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('import')"> 从 CSV 导入 / 回导更新 </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('bili-import')">
                <Download class="size-3.5 mr-1.5" />
                从 B 站收藏夹 / 合集导入
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('download-template')"> 下载 CSV 导入模板 </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @click="handleMoreAction('live-request')"> 前往点播管理页 </DropdownMenuItem>
              <DropdownMenuItem @click="handleMoreAction('song-list')"> 前往歌单展示页 </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </template>
    </ManagePageHeader>

    <SongListAddSongModal
      v-model:show="showModal"
      :songs="songs"
      @added="onSongsAdded"
    />

    <SongListBatchCompleteModal
      v-model:open="showBatchCompleteModal"
      :songs="songs"
      @updated="onSongsBatchCompleted"
    />

    <SongListDuplicateModal
      v-model:open="showDuplicateModal"
      :songs="songs"
      @merged="onDuplicatesMerged"
    />

    <BiliCollectionImportDialog
      v-model:open="showBiliImportModal"
      title="从 B 站收藏夹 / 合集导入歌单"
      description="解析公开收藏夹或合集中的翻唱/伴奏视频，将视频标题与链接批量导入为歌单曲目（自动跳过同名曲目）"
      @confirm="handleBiliCollectionImport"
    />

    <Dialog v-model:open="showTemplateModal">
      <DialogContent class="w-[calc(100%-2rem)] max-w-6xl h-[86dvh] flex flex-col p-4">
        <DialogHeader class="shrink-0">
          <DialogTitle class="text-base">歌单展示模板</DialogTitle>
          <DialogDescription class="text-xs">
            选择公开歌单页的展示模板并调整外观参数，实时预览当前曲库渲染效果。
          </DialogDescription>
        </DialogHeader>
        <div class="flex-1 min-h-0 overflow-hidden pt-1">
          <TemplateManager
            v-if="showTemplateModal"
            fixed-page="songlist"
            fill-height
          />
        </div>
      </DialogContent>
    </Dialog>

    <!-- CSV 导入模式选择弹窗 -->
    <Dialog
      :open="Boolean(pendingCsvSongs)"
      @update:open="(val) => { if (!val) pendingCsvSongs = null }"
    >
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>选择 CSV 导入方式</DialogTitle>
          <DialogDescription>
            已解析 {{ pendingCsvSongs?.length ?? 0 }} 首曲目，请选择遇到歌单中已有同名/同 ID 曲目时的处理方式。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            :disabled="isImporting"
            @click="confirmImportCsv(false)"
          >
            仅新增（跳过已有）
          </Button>
          <Button
            variant="default"
            :loading="isImporting"
            @click="confirmImportCsv(true)"
          >
            覆盖更新已有曲目并新增
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <div
      v-if="isLoading"
      class="space-y-2.5"
    >
      <div class="flex gap-2">
        <Skeleton class="h-7 w-20" />
        <Skeleton class="h-7 w-20" />
        <Skeleton class="h-7 w-20" />
      </div>
      <Skeleton class="h-14 w-full rounded-lg" />
      <div class="border border-border/80 rounded-lg p-3 space-y-2.5 bg-card">
        <Skeleton
          v-for="i in 6"
          :key="i"
          class="h-10 w-full"
        />
      </div>
    </div>
    <SongList
      v-else
      v-model:songs="songs"
      is-self
    />
  </div>
</template>
