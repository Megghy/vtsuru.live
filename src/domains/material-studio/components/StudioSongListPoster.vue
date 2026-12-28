<script setup lang="ts">
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  Music,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import type { ResponseSongModel } from '@/api/generated/model'
import { getApiSongListGet } from '@/api/generated/song-list/song-list'
import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import StudioStagePreview from '@/domains/material-studio/components/StudioStagePreview.vue'
import ThemePaletteControls from '@/domains/material-studio/components/ThemePaletteControls.vue'
import {
  copyElementPngToClipboard,
  createUid,
  exportElementAsPng,
  exportPagesAsZip,
} from '@/domains/material-studio/exportUtils'
import { buildPatternCss, hexToRgba, resolveThemePalette } from '@/domains/material-studio/palette'
import { findThemeById, SONG_LIST_THEMES } from '@/domains/material-studio/themes'
import type {
  AssetCategory,
  BrandAsset,
  SongListStudioDraft,
  StudioSongItem,
} from '@/domains/material-studio/types'
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asOneOf,
  asRecord,
  asString,
  asStringArray,
  useStudioDraft,
} from '@/domains/material-studio/useStudioDraft'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, toast } from '@/shared/utils'

const emit = defineEmits<{
  openAssetBox: [category: AssetCategory]
}>()

const DRAFT_KEY = 'song-list-poster-v1'
const accountInfo = useAccount()
const { assets, findAsset } = useBrandAssetBox()

const stageRef = ref<InstanceType<typeof StudioStagePreview> | null>(null)
const panelTab = ref('style')
const syncing = ref(false)
const exporting = ref(false)
const copying = ref(false)
const isBusy = computed(() => exporting.value || copying.value)
const zipProgress = ref('')
const keyword = ref('')
const currentPage = ref(0)
const showImportDialog = ref(false)
const importText = ref('')
const stationSongs = ref<StudioSongItem[]>([])

const SAMPLE_SONGS: StudioSongItem[] = [
  { key: 's1', name: 'Lemon', author: '米津玄師', language: '日语', tags: ['流行'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: true, isDisabled: false, requestCount: 42 },
  { key: 's2', name: '晴天', author: '周杰伦', language: '国语', tags: ['经典'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: true, isDisabled: false, requestCount: 38 },
  { key: 's3', name: '群青', author: 'YOASOBI', language: '日语', tags: ['燃曲'], isGuardOnly: true, isPaid: false, paidLabel: '舰长', isPinned: false, isDisabled: false, requestCount: 29 },
  { key: 's4', name: '起风了', author: '买辣椒也用券', language: '国语', tags: ['治愈'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 51 },
  { key: 's5', name: 'First Love', author: '宇多田ヒカル', language: '日语', tags: ['抒情'], isGuardOnly: false, isPaid: true, paidLabel: 'SC30', isPinned: false, isDisabled: false, requestCount: 19 },
  { key: 's6', name: 'Fly Me to the Moon', author: 'Bart Howard', language: '英语', tags: ['爵士'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 16 },
  { key: 's7', name: '红豆', author: '王菲', language: '国语', tags: ['经典'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 25 },
  { key: 's8', name: '打上花火', author: 'DAOKO × 米津玄師', language: '日语', tags: ['动漫'], isGuardOnly: true, isPaid: false, paidLabel: '舰长', isPinned: false, isDisabled: false, requestCount: 33 },
  { key: 's9', name: '小美满', author: '周深', language: '国语', tags: ['治愈'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 22 },
  { key: 's10', name: '夜に駆ける', author: 'YOASOBI', language: '日语', tags: ['燃曲'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 27 },
  { key: 's11', name: '好きだから。', author: '『ユイカ』', language: '日语', tags: ['甜歌'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 18 },
  { key: 's12', name: 'City of Stars', author: 'La La Land', language: '英语', tags: ['电影'], isGuardOnly: false, isPaid: false, paidLabel: '', isPinned: false, isDisabled: false, requestCount: 14 },
]

function buildDefaultDraft(): SongListStudioDraft {
  return {
    themeId: 'paper',
    useAssetPalette: false,
    paletteSourceAssetId: null,
    title: '点歌本 / 歌单',
    subtitle: 'REPERTOIRE',
    streamerName: accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || '主播昵称',
    footerText: '弹幕输入 点歌 + 歌名 即可点播',
    noticeText: '欢迎点歌，部分曲目需舰长或 SC 解锁',
    columns: '2',
    exportMode: 'paged',
    itemsPerPage: 24,
    showAuthor: true,
    showLanguage: true,
    showBadges: true,
    showIndex: true,
    excludeDisabled: true,
    filterLanguage: '__all__',
    filterTag: '__all__',
    sortBy: 'default',
    headerPortraitAssetId: null,
    headerPortraitScale: 1,
    headerPortraitOffsetY: 0,
    backdropAssetId: null,
    backdropOpacity: 0.12,
    customSongs: null,
  }
}

function sanitizeSongItem(raw: unknown): StudioSongItem | null {
  const obj = asRecord(raw)
  if (!obj) return null
  const name = asString(obj.name, '').trim()
  if (!name) return null
  return {
    key: asString(obj.key, createUid('song')),
    name,
    author: asString(obj.author, '未知'),
    language: asString(obj.language, ''),
    tags: asStringArray(obj.tags, []),
    isGuardOnly: asBoolean(obj.isGuardOnly, false),
    isPaid: asBoolean(obj.isPaid, false),
    paidLabel: asString(obj.paidLabel, ''),
    isPinned: asBoolean(obj.isPinned, false),
    isDisabled: asBoolean(obj.isDisabled, false),
    requestCount: asFiniteNumber(obj.requestCount, 0, 0),
  }
}

function sanitizeSongListDraft(raw: unknown, defaults: SongListStudioDraft): SongListStudioDraft {
  const obj = asRecord(raw)
  if (!obj) return defaults
  const rawCustom = obj.customSongs
  const customSongs = Array.isArray(rawCustom)
    ? rawCustom.map(sanitizeSongItem).filter((s): s is StudioSongItem => s !== null)
    : null
  return {
    themeId: asString(obj.themeId, defaults.themeId),
    useAssetPalette: asBoolean(obj.useAssetPalette, defaults.useAssetPalette),
    paletteSourceAssetId: asNullableString(obj.paletteSourceAssetId, defaults.paletteSourceAssetId),
    title: asString(obj.title, defaults.title),
    subtitle: asString(obj.subtitle, defaults.subtitle),
    streamerName: asString(obj.streamerName, defaults.streamerName),
    footerText: asString(obj.footerText, defaults.footerText),
    noticeText: asString(obj.noticeText, defaults.noticeText),
    columns: asOneOf(obj.columns, ['1', '2', '3'] as const, defaults.columns),
    exportMode: asOneOf(obj.exportMode, ['paged', 'long'] as const, defaults.exportMode),
    itemsPerPage: Math.round(asFiniteNumber(obj.itemsPerPage, defaults.itemsPerPage, 1, 90)),
    showAuthor: asBoolean(obj.showAuthor, defaults.showAuthor),
    showLanguage: asBoolean(obj.showLanguage, defaults.showLanguage),
    showBadges: asBoolean(obj.showBadges, defaults.showBadges),
    showIndex: asBoolean(obj.showIndex, defaults.showIndex),
    excludeDisabled: asBoolean(obj.excludeDisabled, defaults.excludeDisabled),
    filterLanguage: asString(obj.filterLanguage, defaults.filterLanguage),
    filterTag: asString(obj.filterTag, defaults.filterTag),
    sortBy: asOneOf(obj.sortBy, ['default', 'name', 'author', 'hot'] as const, defaults.sortBy),
    headerPortraitAssetId: asNullableString(obj.headerPortraitAssetId, defaults.headerPortraitAssetId),
    headerPortraitScale: asFiniteNumber(obj.headerPortraitScale, defaults.headerPortraitScale, 0.4, 2.5),
    headerPortraitOffsetY: asFiniteNumber(obj.headerPortraitOffsetY, defaults.headerPortraitOffsetY, -200, 200),
    backdropAssetId: asNullableString(obj.backdropAssetId, defaults.backdropAssetId),
    backdropOpacity: asFiniteNumber(obj.backdropOpacity, defaults.backdropOpacity, 0, 1),
    customSongs: customSongs && customSongs.length > 0 ? customSongs : null,
  }
}

let syncSeq = 0

const { draft, storageKey, getDraftSession } = useStudioDraft<SongListStudioDraft>({
  studioId: DRAFT_KEY,
  createDefault: buildDefaultDraft,
  sanitize: sanitizeSongListDraft,
  onLoaded: async ({ draft: loaded, accountId, isCurrent }) => {
    if (!isCurrent()) return
    stationSongs.value = []
    if (accountId && !loaded.customSongs?.length) {
      await syncFromStation(true, { key: storageKey.value, accountId, isCurrent })
    }
  },
})

watch(
  () => accountInfo.value?.id ?? null,
  () => {
    syncSeq++
    stationSongs.value = []
    syncing.value = false
    currentPage.value = 0
  },
)

function mapApiSong(s: ResponseSongModel): StudioSongItem {
  const opt = s.options
  const isGuardOnly = Boolean(opt?.needJianzhang || opt?.needTidu || opt?.needZongdu)
  const scMin = opt?.scMinPrice ?? 0
  const isPaid = scMin > 0
  const guardLabel = opt?.needZongdu ? '总督' : opt?.needTidu ? '提督' : opt?.needJianzhang ? '舰长' : ''
  const paidLabel = isPaid ? `SC${scMin}` : guardLabel
  return {
    key: s.key || createUid('song'),
    name: s.name,
    author: (s.author ?? []).join(' / ') || '未知',
    language: (s.language ?? []).find(Boolean) || '',
    tags: s.tags ?? [],
    isGuardOnly,
    isPaid,
    paidLabel,
    isPinned: Boolean(s.isPinned),
    isDisabled: Boolean(s.isDisabled),
    requestCount: s.requestCount ?? 0,
  }
}

const sourceSongs = computed<StudioSongItem[]>(() => {
  if (draft.value.customSongs?.length) return draft.value.customSongs
  if (stationSongs.value.length) return stationSongs.value
  return SAMPLE_SONGS
})

const dataSourceLabel = computed(() => {
  if (draft.value.customSongs?.length) return `手动导入 ${draft.value.customSongs.length} 首`
  if (stationSongs.value.length) return `站内歌单 ${stationSongs.value.length} 首`
  return `示例歌单 ${SAMPLE_SONGS.length} 首`
})

const allLanguages = computed(() =>
  [...new Set(sourceSongs.value.map((s) => s.language).filter(Boolean))].toSorted(),
)
const allTags = computed(() =>
  [...new Set(sourceSongs.value.flatMap((s) => s.tags).filter(Boolean))].toSorted(),
)

const filteredSongs = computed<StudioSongItem[]>(() => {
  const kw = keyword.value.trim().toLowerCase()
  const list = sourceSongs.value.filter((s) => {
    if (draft.value.excludeDisabled && s.isDisabled) return false
    if (draft.value.filterLanguage !== '__all__' && s.language !== draft.value.filterLanguage) return false
    if (draft.value.filterTag !== '__all__' && !s.tags.includes(draft.value.filterTag)) return false
    if (kw && !`${s.name} ${s.author} ${s.language} ${s.tags.join(' ')}`.toLowerCase().includes(kw)) return false
    return true
  })

  if (draft.value.sortBy === 'name') return list.toSorted((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  if (draft.value.sortBy === 'author') return list.toSorted((a, b) => a.author.localeCompare(b.author, 'zh-CN'))
  if (draft.value.sortBy === 'hot') return list.toSorted((a, b) => b.requestCount - a.requestCount)
  return list
})

const colCount = computed(() => Number(draft.value.columns) || 2)
const canvasWidth = 1080
const headerPortrait = computed(() => findAsset(draft.value.headerPortraitAssetId))

// 根据固定 1440px 分页画幅、头图、列数与行高动态计算单页最大容量，防止导图裁切丢歌
const maxPerPage = computed(() => {
  const headerReserve = headerPortrait.value ? 228 : 178
  const outerPad = 98 // padding top 54 + bottom 44
  const mainPad = 48 // py-6
  const footerReserve = 52
  const rowGap = 10 // gap-y-2.5
  const availHeight = 1440 - outerPad - headerReserve - mainPad - footerReserve
  const titleLine = colCount.value === 1 ? 34 : colCount.value === 2 ? 31 : 28
  const authorLine = draft.value.showAuthor ? 22 : 0
  const rowHeight = Math.max(56, titleLine + authorLine + 24) + rowGap // 含卡片 padding/border 与行距
  const maxRows = Math.max(1, Math.floor((availHeight + rowGap) / rowHeight))
  return Math.max(1, maxRows * colCount.value)
})

const perPage = computed(() => Math.max(1, Math.min(maxPerPage.value, Math.round(Number(draft.value.itemsPerPage) || 24))))
const totalPages = computed(() => Math.max(1, Math.ceil(filteredSongs.value.length / perPage.value)))

watch(totalPages, (max) => {
  if (currentPage.value >= max) currentPage.value = max - 1
})

const displayedSongs = computed(() => {
  if (draft.value.exportMode === 'long') return filteredSongs.value
  const start = currentPage.value * perPage.value
  return filteredSongs.value.slice(start, start + perPage.value)
})

const canvasHeight = computed(() => {
  if (draft.value.exportMode === 'paged') return 1440
  const rows = Math.max(1, Math.ceil(displayedSongs.value.length / colCount.value))
  const rowHeight = colCount.value === 1 ? 66 : colCount.value === 2 ? 78 : 88
  return Math.max(960, 380 + rows * rowHeight + 100)
})

const activeTheme = computed(() => findThemeById(SONG_LIST_THEMES, draft.value.themeId))
const paletteSourceAsset = computed<BrandAsset | undefined>(() => {
  if (draft.value.paletteSourceAssetId) return findAsset(draft.value.paletteSourceAssetId)
  return assets.value.find((a) => Boolean(a.palette))
})
const resolved = computed(() =>
  resolveThemePalette(activeTheme.value, paletteSourceAsset.value?.palette, draft.value.useAssetPalette),
)
const patternStyle = computed(() => buildPatternCss(resolved.value.pattern, resolved.value.isDark, resolved.value.border))
const backdropAsset = computed(() => findAsset(draft.value.backdropAssetId))
const portraitOptions = computed(() => assets.value.filter((a) => a.category === 'portrait' || a.category === 'chibi'))
const backdropOptions = computed(() => assets.value.filter((a) => a.category === 'backdrop' || a.category === 'portrait'))

async function syncFromStation(
  quiet = false,
  session?: { key: string; accountId: number | null; isCurrent: () => boolean },
): Promise<boolean> {
  const activeSession = session ?? getDraftSession()
  const targetAccountId = activeSession.accountId
  if (!targetAccountId || !activeSession.isCurrent()) return false
  const mySeq = ++syncSeq
  const isStillCurrent = () => mySeq === syncSeq && activeSession.isCurrent()
  syncing.value = true
  try {
    const resp = await getApiSongListGet({ id: String(targetAccountId) })
    if (!isStillCurrent()) return false
    if (resp.code !== 200) throw new Error(resp.message || '获取歌单失败')
    stationSongs.value = (resp.data ?? []).map(mapApiSong)
    draft.value.customSongs = null
    draft.value.streamerName =
      draft.value.streamerName || accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || ''
    if (!quiet) toast.success(`已同步 ${stationSongs.value.length} 首站内歌曲`)
    return true
  } catch (error) {
    if (!quiet && isStillCurrent()) toast.error(formatUserError('同步站内歌单失败', error))
    return false
  } finally {
    if (mySeq === syncSeq) syncing.value = false
  }
}

async function restoreStationSongs() {
  if (!accountInfo.value?.id) {
    toast.warning('当前未登录，无法拉取站内歌单')
    return
  }
  const ok = await syncFromStation(false)
  if (ok) {
    draft.value.customSongs = null
    currentPage.value = 0
    showImportDialog.value = false
  }
}

/**
 * 标准 RFC-4180 分隔文本解析器，支持双引号字段内分隔符/换行与 "" 转义，并保留空列位置。
 */
function parseDelimitedRecords(input: string, delimiter: '\t' | ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field)
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row)
  }
  return rows
}

function detectDelimitedRows(input: string, delimiter: '\t' | ','): string[][] | null {
  let hasUnquoted = false
  let inQuotes = false
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') i += 1
        else inQuotes = false
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      hasUnquoted = true
      break
    }
  }
  if (!hasUnquoted) return null
  const rows = parseDelimitedRecords(input, delimiter).filter((r) => r.some((c) => c.trim().length > 0))
  if (!rows.length) return null
  const multiColCount = rows.filter((r) => r.length >= 2).length
  if (multiColCount * 2 > rows.length) {
    return rows
  }
  return null
}

function parseBatchImport() {
  const raw = importText.value
  if (!raw.trim()) {
    toast.warning('请先粘贴歌曲清单')
    return
  }

  const rows =
    detectDelimitedRows(raw, '\t') ??
    detectDelimitedRows(raw, ',') ??
    raw
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => l.trim().split(/\s+-\s+|\s+\/\s+/))

  const parsed: StudioSongItem[] = []
  for (const cols of rows) {
    const name = (cols[0] ?? '').trim()
    if (!name) continue
    const author = (cols[1] ?? '').trim() || '未知'
    const language = (cols[2] ?? '').trim()
    const noteCols = cols.slice(3).map((c) => c.trim()).filter(Boolean)
    const noteText = noteCols.join(' ')
    const tagRaw = noteCols[0] ?? ''
    const isGuardOnly = /舰长|提督|总督/.test(noteText)
    const scMatch = noteText.match(/SC\s*(\d+)/i)
    parsed.push({
      key: createUid('imp'),
      name,
      author,
      language,
      tags: tagRaw ? tagRaw.split(/[、,，\s]+/).filter(Boolean) : [],
      isGuardOnly,
      isPaid: Boolean(scMatch),
      paidLabel: scMatch ? `SC${scMatch[1]}` : isGuardOnly ? '舰长' : '',
      isPinned: false,
      isDisabled: false,
      requestCount: 0,
    })
  }
  if (!parsed.length) {
    toast.warning('未解析出有效歌曲行')
    return
  }
  draft.value.customSongs = parsed
  currentPage.value = 0
  showImportDialog.value = false
  importText.value = ''
  toast.success(`已导入 ${parsed.length} 首歌曲（支持自动分页）`)
}

async function handleExportSingle() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  exporting.value = true
  try {
    const suffix = draft.value.exportMode === 'paged' ? `P${currentPage.value + 1}` : '长图'
    const effectiveHeight = Math.max(canvasHeight.value, el.scrollHeight || 0)
    const dpr = draft.value.exportMode === 'long' && effectiveHeight > 5000 ? 1 : 2
    await exportElementAsPng(el, {
      fileName: `歌单_${draft.value.streamerName}_${suffix}`,
      dpr,
      backgroundColor: resolved.value.paper,
    })
    toast.success('已导出高清歌单 PNG')
  } catch (error) {
    toast.error(formatUserError('导出失败', error))
  } finally {
    exporting.value = false
  }
}

async function handleExportZip() {
  if (totalPages.value <= 1) {
    await handleExportSingle()
    return
  }
  exporting.value = true
  const originalPage = currentPage.value
  try {
    await exportPagesAsZip(
      totalPages.value,
      async (pageIdx) => {
        currentPage.value = pageIdx
        await nextTick()
        return stageRef.value?.getCaptureElement() ?? null
      },
      `歌单_${draft.value.streamerName}_${filteredSongs.value.length}首`,
      {
        dpr: 2,
        backgroundColor: resolved.value.paper,
        onProgress: (cur, total) => {
          zipProgress.value = `${cur}/${total}`
        },
      },
    )
    toast.success(`已打包导出 ${totalPages.value} 张分页图 ZIP`)
  } catch (error) {
    toast.error(formatUserError('打包导出失败', error))
  } finally {
    currentPage.value = originalPage
    zipProgress.value = ''
    exporting.value = false
  }
}

async function handleCopy() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  copying.value = true
  try {
    await copyElementPngToClipboard(el, { dpr: 1, backgroundColor: resolved.value.paper })
    toast.success('已复制当前歌单图到剪贴板')
  } catch (error) {
    toast.error(formatUserError('复制失败', error))
  } finally {
    copying.value = false
  }
}

function applyPickedAsset(asset: BrandAsset) {
  if (asset.category === 'backdrop') {
    draft.value.backdropAssetId = asset.id
  } else {
    draft.value.headerPortraitAssetId = asset.id
  }
  if (asset.palette) draft.value.paletteSourceAssetId = asset.id
}

function applyAssetPalette(asset: BrandAsset) {
  if (!asset.palette) return
  draft.value.paletteSourceAssetId = asset.id
  draft.value.useAssetPalette = true
}

function setExportMode(val: unknown) {
  if (val === 'paged' || val === 'long') draft.value.exportMode = val
}
function setColumns(val: unknown) {
  if (val === '1' || val === '2' || val === '3') draft.value.columns = val
}
function setFilterLang(val: unknown) {
  draft.value.filterLanguage = String(val ?? '__all__')
  currentPage.value = 0
}
function setFilterTag(val: unknown) {
  draft.value.filterTag = String(val ?? '__all__')
  currentPage.value = 0
}
function setSort(val: unknown) {
  const s = String(val ?? 'default')
  if (s === 'default' || s === 'name' || s === 'author' || s === 'hot') draft.value.sortBy = s
}
function setHeaderPortrait(val: unknown) {
  const s = String(val ?? '__none__')
  draft.value.headerPortraitAssetId = s === '__none__' ? null : s
}
function setBackdrop(val: unknown) {
  const s = String(val ?? '__none__')
  draft.value.backdropAssetId = s === '__none__' ? null : s
}

defineExpose({ applyPickedAsset, applyAssetPalette })
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
    <div class="rounded-xl border border-border bg-card flex flex-col overflow-hidden lg:h-[calc(100vh-248px)] lg:max-h-[860px]">
      <div class="p-3 border-b border-border/60 flex items-center justify-between gap-2">
        <Badge variant="outline" size="sm" class="tabular-nums">{{ dataSourceLabel }}</Badge>
        <div class="flex items-center gap-1.5">
          <Button variant="outline" size="xs" @click="showImportDialog = true">
            <Upload class="size-3" />
            批量导入
          </Button>
          <Button variant="outline" size="xs" :disabled="syncing" @click="syncFromStation(false)">
            <RefreshCw class="size-3" :class="syncing ? 'animate-spin' : ''" />
            同步
          </Button>
        </div>
      </div>

      <Tabs v-model="panelTab" class="flex-1 min-h-0 flex flex-col">
        <div class="px-3 pt-2.5">
          <TabsList class="w-full grid grid-cols-3">
            <TabsTrigger value="style">版式皮肤</TabsTrigger>
            <TabsTrigger value="filter">筛选排序</TabsTrigger>
            <TabsTrigger value="assets">头图底图</TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <TabsContent value="style" class="p-3 space-y-4 mt-0">
            <FormField label="导出模式">
              <ToggleGroup
                type="single"
                :model-value="draft.exportMode"
                class="w-full grid grid-cols-2"
                @update:model-value="setExportMode"
              >
                <ToggleGroupItem value="paged">3:4 分页图</ToggleGroupItem>
                <ToggleGroupItem value="long">一图流长图</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <div class="grid grid-cols-2 gap-2">
              <FormField label="分栏列数" class="min-w-0">
                <ToggleGroup
                  type="single"
                  :model-value="draft.columns"
                  class="w-full grid grid-cols-3"
                  @update:model-value="setColumns"
                >
                  <ToggleGroupItem value="1">1</ToggleGroupItem>
                  <ToggleGroupItem value="2">2</ToggleGroupItem>
                  <ToggleGroupItem value="3">3</ToggleGroupItem>
                </ToggleGroup>
              </FormField>
              <FormField
                v-if="draft.exportMode === 'paged'"
                label="每页曲数"
                :extra="draft.itemsPerPage > maxPerPage ? `已限制 ${maxPerPage}` : `上限 ${maxPerPage}`"
                class="min-w-0"
              >
                <NumberField
                  :model-value="perPage"
                  :min="1"
                  :max="maxPerPage"
                  :step="1"
                  @update:model-value="(v) => (draft.itemsPerPage = Math.max(1, Math.min(maxPerPage, Math.round(Number(v) || 1))))"
                />
              </FormField>
            </div>

            <div class="space-y-2">
              <div class="text-xs font-semibold text-foreground">视觉皮肤</div>
              <ThemePaletteControls
                v-model:theme-id="draft.themeId"
                v-model:use-asset-palette="draft.useAssetPalette"
                v-model:palette-source-asset-id="draft.paletteSourceAssetId"
                :themes="SONG_LIST_THEMES"
                @open-assets="emit('openAssetBox', 'portrait')"
              />
            </div>

            <div class="space-y-3">
              <div class="grid grid-cols-2 gap-2">
                <FormField v-model="draft.title" label="标题" class="min-w-0" />
                <FormField v-model="draft.subtitle" label="副题" class="min-w-0" />
              </div>
              <FormField v-model="draft.streamerName" label="主播署名" />
              <FormField v-model="draft.noticeText" label="点歌说明" />
              <FormField v-model="draft.footerText" label="底部引导" />
            </div>

            <div class="space-y-2">
              <SettingRow v-model="draft.showAuthor" variant="compact" type="switch" title="显示原唱 / 歌手" />
              <SettingRow v-model="draft.showLanguage" variant="compact" type="switch" title="显示语种标签" />
              <SettingRow v-model="draft.showBadges" variant="compact" type="switch" title="显示舰长 / 付费角标" />
              <SettingRow v-model="draft.showIndex" variant="compact" type="switch" title="显示曲目序号" />
            </div>
          </TabsContent>

          <TabsContent value="filter" class="p-3 space-y-3 mt-0">
            <FormField label="关键词检索">
              <div class="relative">
                <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input v-model="keyword" placeholder="搜索歌名、歌手或标签" class="pl-8" />
              </div>
            </FormField>

            <div class="grid grid-cols-2 gap-2">
              <FormField label="语种" class="min-w-0">
                <Select :model-value="draft.filterLanguage" @update:model-value="setFilterLang">
                  <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部语种</SelectItem>
                    <SelectItem v-for="lang in allLanguages" :key="lang" :value="lang">{{ lang }}</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="标签" class="min-w-0">
                <Select :model-value="draft.filterTag" @update:model-value="setFilterTag">
                  <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部标签</SelectItem>
                    <SelectItem v-for="tag in allTags" :key="tag" :value="tag">{{ tag }}</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <FormField label="排序方式">
              <Select :model-value="draft.sortBy" @update:model-value="setSort">
                <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">保持原序</SelectItem>
                  <SelectItem value="name">按歌名排序</SelectItem>
                  <SelectItem value="author">按歌手排序</SelectItem>
                  <SelectItem value="hot">按点播热度</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <SettingRow v-model="draft.excludeDisabled" variant="compact" type="switch" title="排除暂不接歌曲目" />

            <div class="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-[11px] text-muted-foreground tabular-nums flex items-center justify-between">
              <span>当前筛选共 {{ filteredSongs.length }} 首</span>
              <span v-if="draft.exportMode === 'paged'">自动分为 {{ totalPages }} 页</span>
            </div>
          </TabsContent>

          <TabsContent value="assets" class="p-3 space-y-4 mt-0">
            <FormField label="页眉立绘 / Q 版">
              <div class="flex items-center gap-1.5">
                <Select :model-value="draft.headerPortraitAssetId ?? '__none__'" @update:model-value="setHeaderPortrait">
                  <SelectTrigger class="flex-1 min-w-0"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">不显示头图</SelectItem>
                    <SelectItem v-for="asset in portraitOptions" :key="asset.id" :value="asset.id">
                      {{ asset.name }}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" @click="emit('openAssetBox', 'portrait')">素材箱</Button>
              </div>
            </FormField>

            <template v-if="draft.headerPortraitAssetId">
              <FormField label="头图缩放" :extra="`${Math.round(draft.headerPortraitScale * 100)}%`">
                <Slider :model-value="[draft.headerPortraitScale]" :min="0.6" :max="1.6" :step="0.02" @update:model-value="(v) => v?.length && (draft.headerPortraitScale = v[0])" />
              </FormField>
              <FormField label="垂直微调" :extra="`${draft.headerPortraitOffsetY}px`">
                <Slider :model-value="[draft.headerPortraitOffsetY]" :min="-80" :max="80" :step="2" @update:model-value="(v) => v?.length && (draft.headerPortraitOffsetY = v[0])" />
              </FormField>
            </template>

            <div class="border-t border-border/60 pt-3 space-y-3">
              <FormField label="背景底图">
                <Select :model-value="draft.backdropAssetId ?? '__none__'" @update:model-value="setBackdrop">
                  <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">不使用底图</SelectItem>
                    <SelectItem v-for="asset in backdropOptions" :key="asset.id" :value="asset.id">
                      {{ asset.name }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField v-if="draft.backdropAssetId" label="底图透明度" :extra="`${Math.round(draft.backdropOpacity * 100)}%`">
                <Slider :model-value="[draft.backdropOpacity]" :min="0.04" :max="0.5" :step="0.02" @update:model-value="(v) => v?.length && (draft.backdropOpacity = v[0])" />
              </FormField>
            </div>
          </TabsContent>
        </ScrollArea>
      </Tabs>

      <div class="p-3 border-t border-border/60 space-y-2 bg-muted/20">
        <div v-if="draft.exportMode === 'paged' && totalPages > 1" class="flex items-center justify-between gap-2">
          <Button variant="outline" size="icon-xs" aria-label="上一页" :disabled="currentPage <= 0" @click="currentPage -= 1">
            <ChevronLeft class="size-3.5" />
          </Button>
          <span class="text-xs text-muted-foreground tabular-nums">第 {{ currentPage + 1 }} / {{ totalPages }} 页</span>
          <Button variant="outline" size="icon-xs" aria-label="下一页" :disabled="currentPage >= totalPages - 1" @click="currentPage += 1">
            <ChevronRight class="size-3.5" />
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <Button variant="outline" class="flex-1" :disabled="isBusy" @click="handleCopy">
            <Copy class="size-3.5" />
            复制
          </Button>
          <Button
            v-if="draft.exportMode === 'paged' && totalPages > 1"
            variant="brand"
            class="flex-1"
            :disabled="isBusy"
            @click="handleExportZip"
          >
            <FileArchive class="size-3.5" />
            {{ zipProgress ? `打包 ${zipProgress}` : `导出 ${totalPages}P ZIP` }}
          </Button>
          <Button v-else variant="brand" class="flex-1" :disabled="isBusy" @click="handleExportSingle">
            <Download class="size-3.5" />
            {{ exporting ? '导出中' : '导出 PNG' }}
          </Button>
        </div>
      </div>
    </div>

    <!-- 右侧画幅预览 -->
    <div class="min-w-0">
      <StudioStagePreview
        ref="stageRef"
        :width="canvasWidth"
        :height="canvasHeight"
        :scrollable="draft.exportMode === 'long'"
        :label="draft.exportMode === 'paged' ? `第 ${currentPage + 1}/${totalPages} 页 · ${filteredSongs.length} 首` : `长图模式 · ${filteredSongs.length} 首`"
      >
        <div
          class="relative w-full flex flex-col justify-between"
          :class="draft.exportMode === 'paged' ? 'h-full overflow-hidden' : 'min-h-full'"
          :style="{
            background: resolved.bgGradient || resolved.paper,
            color: resolved.ink,
            fontFamily: resolved.bodyFont,
            padding: '54px 52px 44px',
            ...(draft.exportMode === 'long' ? { minHeight: `${canvasHeight}px` } : {}),
          }"
        >
          <div class="absolute inset-0 pointer-events-none" :style="patternStyle" />
          <img
            v-if="backdropAsset"
            :src="backdropAsset.dataUrl"
            alt=""
            class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            :style="{ opacity: draft.backdropOpacity }"
          />

          <!-- 页眉 -->
          <header class="relative z-10 flex items-center justify-between gap-6 pb-6 border-b" :style="{ borderColor: hexToRgba(resolved.border, 0.9) }">
            <div class="space-y-2.5 min-w-0 flex-1">
              <div class="flex items-center gap-3">
                <span
                  class="inline-flex items-center gap-1.5 px-3.5 py-1 text-[16px] font-semibold tracking-[0.16em]"
                  :style="{
                    backgroundColor: resolved.primary,
                    color: resolved.isDark ? '#11121a' : '#ffffff',
                    borderRadius: '999px',
                  }"
                >
                  <Music class="size-3.5" />
                  {{ draft.subtitle }}
                </span>
                <span class="text-[18px] tabular-nums" :style="{ color: resolved.muted }">
                  共 {{ filteredSongs.length }} 首
                </span>
              </div>
              <h1
                class="m-0 text-[58px] font-bold tracking-tight leading-none"
                :style="{ fontFamily: resolved.headingFont, color: resolved.ink }"
              >
                {{ draft.title }}
              </h1>
              <div class="text-[20px]" :style="{ color: resolved.muted }">
                {{ draft.streamerName }} · {{ draft.noticeText }}
              </div>
            </div>

            <div
              v-if="headerPortrait"
              class="w-[240px] h-[200px] shrink-0 overflow-hidden rounded-2xl border flex items-end justify-center"
              :style="{
                backgroundColor: resolved.accentBg,
                borderColor: hexToRgba(resolved.primary, 0.28),
              }"
            >
              <img
                :src="headerPortrait.dataUrl"
                alt=""
                class="max-w-full max-h-full object-contain object-bottom"
                :style="{
                  transform: `translateY(${draft.headerPortraitOffsetY}px) scale(${draft.headerPortraitScale})`,
                  transformOrigin: 'bottom center',
                }"
              />
            </div>
          </header>

          <!-- 曲目网格 -->
          <main class="relative z-10 flex-1 py-6">
            <div
              class="grid gap-x-5 gap-y-2.5 content-start"
              :style="{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }"
            >
              <div
                v-for="(song, idx) in displayedSongs"
                :key="`${song.key}-${idx}`"
                class="flex items-center justify-between gap-3 px-3.5 py-2.5 border"
                :style="{
                  backgroundColor: resolved.surface,
                  borderColor: hexToRgba(resolved.border, 0.8),
                  borderRadius: `${Math.min(12, resolved.cardRadius)}px`,
                }"
              >
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    v-if="draft.showIndex"
                    class="text-[15px] font-semibold tabular-nums w-8 shrink-0"
                    :style="{ color: resolved.muted }"
                  >
                    {{ String((draft.exportMode === 'paged' ? currentPage * perPage : 0) + idx + 1).padStart(2, '0') }}
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 min-w-0">
                      <span
                        class="font-semibold truncate"
                        :style="{
                          fontSize: colCount === 3 ? '18px' : colCount === 2 ? '20px' : '22px',
                          color: resolved.ink,
                        }"
                      >
                        {{ song.name }}
                      </span>
                    </div>
                    <div v-if="draft.showAuthor" class="text-[14px] truncate" :style="{ color: resolved.muted }">
                      {{ song.author }}
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <span
                    v-if="draft.showLanguage && song.language"
                    class="px-2 py-0.5 text-[13px] rounded-md font-medium"
                    :style="{
                      backgroundColor: resolved.accentBg,
                      color: resolved.primary,
                    }"
                  >
                    {{ song.language }}
                  </span>
                  <span
                    v-if="draft.showBadges && song.paidLabel"
                    class="px-2 py-0.5 text-[13px] rounded-md font-semibold text-white"
                    :style="{ backgroundColor: song.isPaid ? resolved.secondary : resolved.primary }"
                  >
                    {{ song.paidLabel }}
                  </span>
                </div>
              </div>
            </div>
          </main>

          <!-- 页脚 -->
          <footer class="relative z-10 flex items-center justify-between pt-4 border-t" :style="{ borderColor: hexToRgba(resolved.border, 0.8), color: resolved.muted }">
            <span class="text-[18px]">{{ draft.footerText }}</span>
            <span class="text-[18px] font-semibold tabular-nums" :style="{ color: resolved.primary }">
              <template v-if="draft.exportMode === 'paged'">PAGE {{ currentPage + 1 }} / {{ totalPages }}</template>
              <template v-else>{{ filteredSongs.length }} SONGS</template>
            </span>
          </footer>
        </div>
      </StudioStagePreview>
    </div>

    <!-- 批量导入弹窗 -->
    <Dialog v-model:open="showImportDialog">
      <DialogContent class="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle>批量导入歌单文本 / 表格</DialogTitle>
          <DialogDescription>
            每行一首，支持「歌名 - 歌手 - 语种 - 标签」或直接从 Excel / CSV 复制粘贴（Tab 或逗号分隔），支持上千首曲目自动分页。
          </DialogDescription>
        </DialogHeader>
        <Textarea
          v-model="importText"
          :rows="10"
          placeholder="示例：&#10;晴天 - 周杰伦 - 国语 - 经典&#10;群青 - YOASOBI - 日语 - 舰长&#10;First Love	宇多田ヒカル	日语	SC30"
        />
        <DialogFooter class="gap-2">
          <Button v-if="draft.customSongs?.length" variant="outline" :disabled="syncing" @click="restoreStationSongs">
            恢复站内歌单
          </Button>
          <Button variant="outline" @click="showImportDialog = false">取消</Button>
          <Button variant="brand" @click="parseBatchImport">解析并导入</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
