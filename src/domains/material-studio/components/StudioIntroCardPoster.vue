<script setup lang="ts">
import {
  Clock,
  Copy,
  Download,
  Hash,
  Heart,
  ImagePlus,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-vue-next'
import QrcodeVue from 'qrcode.vue'
import { computed, ref } from 'vue'

import { useAccount } from '@/api/account'
import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import OverlayAssetControls from '@/domains/material-studio/components/OverlayAssetControls.vue'
import StudioStagePreview from '@/domains/material-studio/components/StudioStagePreview.vue'
import ThemePaletteControls from '@/domains/material-studio/components/ThemePaletteControls.vue'
import { copyElementPngToClipboard, exportElementAsPng } from '@/domains/material-studio/exportUtils'
import { buildPatternCss, hexToRgba, resolveThemePalette } from '@/domains/material-studio/palette'
import { findThemeById, INTRO_CARD_THEMES } from '@/domains/material-studio/themes'
import type {
  AssetCategory,
  BrandAsset,
  IntroCardStudioDraft,
  IntroStickerPlacement,
  PosterAspect,
} from '@/domains/material-studio/types'
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asOneOf,
  asRecord,
  asString,
  asStringArray,
  sanitizeOverlay,
  useStudioDraft,
} from '@/domains/material-studio/useStudioDraft'
import { buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, toast } from '@/shared/utils'

const emit = defineEmits<{
  openAssetBox: [category: AssetCategory]
}>()

const DRAFT_KEY = 'intro-card-poster-v1'
const accountInfo = useAccount()
const { assets, findAsset } = useBrandAssetBox()

const stageRef = ref<InstanceType<typeof StudioStagePreview> | null>(null)
const panelTab = ref('profile')
const exporting = ref(false)
const copying = ref(false)
const isBusy = computed(() => exporting.value || copying.value)
const newPersonaTag = ref('')
const newHobby = ref('')
const newDislike = ref('')

function buildDefaultDraft(): IntroCardStudioDraft {
  const acc = accountInfo.value
  const room = acc?.biliRoomId || acc?.streamerInfo?.roomId
  return {
    aspect: '3:4',
    themeId: 'journal',
    useAssetPalette: false,
    paletteSourceAssetId: null,
    name: acc?.streamerInfo?.name || acc?.name || '主播昵称',
    englishName: 'VTUBER PROFILE',
    tagline: acc?.streamerInfo?.title || '欢迎来到我的直播间，一起度过轻松的夜晚。',
    roomId: room ? String(room) : '',
    fanGroup: '',
    debutDate: '2026.01',
    mbti: 'INFP',
    streamTime: '晚 20:00 — 23:00',
    regularContent: '歌回 / 杂谈 / 合作游戏 / 舰长点歌',
    bio: acc?.settings?.index?.notification || '喜欢唱歌与聊天，偶尔挑战高难度游戏，期待认识更多同好与新朋友。',
    publicUrl: buildUserPublicUrl(acc) || 'https://vtsuru.live',
    showQrCode: true,
    personaTags: ['治愈系', '夜猫子', '歌势'],
    hobbies: ['日音', '甜点', '手账拼贴', '猫猫'],
    dislikes: ['剧透', '无礼刷屏', '引战节奏'],
    portrait: {
      assetId: null,
      side: 'right',
      scale: 1.04,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
    },
    stickers: [],
    backdropAssetId: null,
    backdropOpacity: 0.14,
  }
}

function sanitizeSticker(raw: unknown): IntroStickerPlacement | null {
  const obj = asRecord(raw)
  if (!obj) return null
  const assetId = asString(obj.assetId, '').trim()
  if (!assetId) return null
  return {
    assetId,
    x: asFiniteNumber(obj.x, 10, 0, 95),
    y: asFiniteNumber(obj.y, 10, 0, 95),
    scale: asFiniteNumber(obj.scale, 1, 0.3, 2.5),
    rotate: asFiniteNumber(obj.rotate, 0, -180, 180),
  }
}

function sanitizeIntroCardDraft(raw: unknown, defaults: IntroCardStudioDraft): IntroCardStudioDraft {
  const obj = asRecord(raw)
  if (!obj) return defaults
  const stickers = Array.isArray(obj.stickers)
    ? obj.stickers.map(sanitizeSticker).filter((s): s is IntroStickerPlacement => s !== null).slice(0, 3)
    : defaults.stickers
  return {
    aspect: asOneOf(obj.aspect, ['16:9', '3:4', '1:1'] as const, defaults.aspect),
    themeId: asString(obj.themeId, defaults.themeId),
    useAssetPalette: asBoolean(obj.useAssetPalette, defaults.useAssetPalette),
    paletteSourceAssetId: asNullableString(obj.paletteSourceAssetId, defaults.paletteSourceAssetId),
    name: asString(obj.name, defaults.name),
    englishName: asString(obj.englishName, defaults.englishName),
    tagline: asString(obj.tagline, defaults.tagline),
    roomId: asString(obj.roomId, defaults.roomId),
    fanGroup: asString(obj.fanGroup, defaults.fanGroup),
    debutDate: asString(obj.debutDate, defaults.debutDate),
    mbti: asString(obj.mbti, defaults.mbti),
    streamTime: asString(obj.streamTime, defaults.streamTime),
    regularContent: asString(obj.regularContent, defaults.regularContent),
    bio: asString(obj.bio, defaults.bio),
    publicUrl: asString(obj.publicUrl, defaults.publicUrl),
    showQrCode: asBoolean(obj.showQrCode, defaults.showQrCode),
    personaTags: asStringArray(obj.personaTags, defaults.personaTags).slice(0, 10),
    hobbies: asStringArray(obj.hobbies, defaults.hobbies).slice(0, 10),
    dislikes: asStringArray(obj.dislikes, defaults.dislikes).slice(0, 10),
    portrait: sanitizeOverlay(obj.portrait, defaults.portrait),
    stickers,
    backdropAssetId: asNullableString(obj.backdropAssetId, defaults.backdropAssetId),
    backdropOpacity: asFiniteNumber(obj.backdropOpacity, defaults.backdropOpacity, 0, 1),
  }
}

const { draft } = useStudioDraft<IntroCardStudioDraft>({
  studioId: DRAFT_KEY,
  createDefault: buildDefaultDraft,
  sanitize: sanitizeIntroCardDraft,
})

const canvasSize = computed(() => {
  if (draft.value.aspect === '16:9') return { width: 1920, height: 1080 }
  if (draft.value.aspect === '1:1') return { width: 1080, height: 1080 }
  return { width: 1080, height: 1440 }
})

const activeTheme = computed(() => findThemeById(INTRO_CARD_THEMES, draft.value.themeId))
const paletteSourceAsset = computed<BrandAsset | undefined>(() => {
  if (draft.value.paletteSourceAssetId) return findAsset(draft.value.paletteSourceAssetId)
  return assets.value.find((a) => Boolean(a.palette))
})
const resolved = computed(() =>
  resolveThemePalette(activeTheme.value, paletteSourceAsset.value?.palette, draft.value.useAssetPalette),
)
const patternStyle = computed(() => buildPatternCss(resolved.value.pattern, resolved.value.isDark, resolved.value.border))
const portraitAsset = computed(() => findAsset(draft.value.portrait.assetId))
const backdropAsset = computed(() => findAsset(draft.value.backdropAssetId))
const stickerOptions = computed(() => assets.value.filter((a) => a.category === 'sticker' || a.category === 'chibi'))
const backdropOptions = computed(() => assets.value.filter((a) => a.category === 'backdrop' || a.category === 'portrait'))

function prefillFromAccount() {
  const acc = accountInfo.value
  if (!acc?.id) {
    toast.info('当前未登录或暂无站内账号资料')
    return
  }
  draft.value.name = acc.streamerInfo?.name || acc.name || draft.value.name
  const room = acc.biliRoomId || acc.streamerInfo?.roomId
  if (room) draft.value.roomId = String(room)
  if (acc.streamerInfo?.title) draft.value.tagline = acc.streamerInfo.title
  if (acc.settings?.index?.notification) draft.value.bio = acc.settings.index.notification
  const url = buildUserPublicUrl(acc)
  if (url) draft.value.publicUrl = url
  toast.success('已同步账号资料与公开页链接')
}

function addTag(listKey: 'personaTags' | 'hobbies' | 'dislikes') {
  const inputRef = listKey === 'personaTags' ? newPersonaTag : listKey === 'hobbies' ? newHobby : newDislike
  const val = inputRef.value.trim()
  if (!val) return
  if (draft.value[listKey].length >= 10) {
    toast.warning('每组最多保留 10 个标签')
    return
  }
  if (!draft.value[listKey].includes(val)) {
    draft.value[listKey].push(val)
  }
  inputRef.value = ''
}

function removeTag(listKey: 'personaTags' | 'hobbies' | 'dislikes', idx: number) {
  draft.value[listKey].splice(idx, 1)
}

function addSticker(assetId: string) {
  if (draft.value.stickers.length >= 3) {
    toast.warning('最多同时放置 3 枚贴纸 / Q 版小人')
    return
  }
  const presets: Array<Omit<IntroStickerPlacement, 'assetId'>> = [
    { x: 6, y: 12, scale: 1, rotate: -8 },
    { x: 76, y: 74, scale: 0.95, rotate: 7 },
    { x: 78, y: 10, scale: 0.85, rotate: 10 },
  ]
  const p = presets[draft.value.stickers.length] ?? { x: 10, y: 70, scale: 0.9, rotate: 0 }
  draft.value.stickers.push({ assetId, ...p })
}

function removeSticker(idx: number) {
  draft.value.stickers.splice(idx, 1)
}

async function handleExport() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  exporting.value = true
  try {
    await exportElementAsPng(el, {
      fileName: `自我介绍卡_${draft.value.name}_${draft.value.aspect.replace(':', 'x')}`,
      dpr: 2,
      backgroundColor: resolved.value.paper,
    })
    toast.success('已导出高清自我介绍卡 PNG')
  } catch (error) {
    toast.error(formatUserError('导出失败', error))
  } finally {
    exporting.value = false
  }
}

async function handleCopy() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  copying.value = true
  try {
    await copyElementPngToClipboard(el, { dpr: 1, backgroundColor: resolved.value.paper })
    toast.success('已复制介绍卡到剪贴板')
  } catch (error) {
    toast.error(formatUserError('复制失败', error))
  } finally {
    copying.value = false
  }
}

function applyPickedAsset(asset: BrandAsset) {
  if (asset.category === 'backdrop') {
    draft.value.backdropAssetId = asset.id
  } else if (asset.category === 'sticker' || asset.category === 'chibi') {
    if (draft.value.stickers.length < 3) addSticker(asset.id)
    else draft.value.portrait = { ...draft.value.portrait, assetId: asset.id }
  } else {
    draft.value.portrait = { ...draft.value.portrait, assetId: asset.id }
  }
  if (asset.palette) draft.value.paletteSourceAssetId = asset.id
}

function applyAssetPalette(asset: BrandAsset) {
  if (!asset.palette) return
  draft.value.paletteSourceAssetId = asset.id
  draft.value.useAssetPalette = true
}

function setAspect(val: unknown) {
  if (val === '3:4' || val === '1:1' || val === '16:9') draft.value.aspect = val as PosterAspect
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
        <span class="text-xs font-semibold text-foreground">资料预填</span>
        <Button variant="outline" size="xs" @click="prefillFromAccount">
          <RefreshCw class="size-3" />
          同步账号资料
        </Button>
      </div>

      <Tabs v-model="panelTab" class="flex-1 min-h-0 flex flex-col">
        <div class="px-3 pt-2.5">
          <TabsList class="w-full grid grid-cols-3">
            <TabsTrigger value="profile">基础资料</TabsTrigger>
            <TabsTrigger value="tags">人设标签</TabsTrigger>
            <TabsTrigger value="style">主题贴纸</TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <TabsContent value="profile" class="p-3 space-y-3 mt-0">
            <FormField label="画幅比例">
              <ToggleGroup
                type="single"
                :model-value="draft.aspect"
                class="w-full grid grid-cols-3"
                @update:model-value="setAspect"
              >
                <ToggleGroupItem value="3:4">3:4</ToggleGroupItem>
                <ToggleGroupItem value="1:1">1:1</ToggleGroupItem>
                <ToggleGroupItem value="16:9">16:9</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <div class="grid grid-cols-2 gap-2">
              <FormField v-model="draft.name" label="主播昵称" class="min-w-0" />
              <FormField v-model="draft.englishName" label="英文副题" class="min-w-0" />
            </div>
            <FormField v-model="draft.tagline" label="一句话介绍" />
            <div class="grid grid-cols-2 gap-2">
              <FormField v-model="draft.roomId" label="直播间号" class="min-w-0" />
              <FormField v-model="draft.fanGroup" label="粉丝群号" class="min-w-0" placeholder="可选" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <FormField v-model="draft.debutDate" label="出道/纪念" class="min-w-0" />
              <FormField v-model="draft.mbti" label="MBTI" class="min-w-0" />
            </div>
            <FormField v-model="draft.streamTime" label="常播时间段" />
            <FormField v-model="draft.regularContent" label="常播内容" />
            <FormField v-model="draft.bio" label="个人简介" type="textarea" :rows="3" />
            <FormField v-model="draft.publicUrl" label="公开页二维码链接" />
            <SettingRow v-model="draft.showQrCode" variant="compact" type="switch" title="展示公开页二维码" />
          </TabsContent>

          <TabsContent value="tags" class="p-3 space-y-4 mt-0">
            <div class="space-y-2">
              <FormField label="人设关键词">
                <div class="flex items-center gap-1.5">
                  <Input v-model="newPersonaTag" placeholder="输入后回车添加" class="flex-1 min-w-0" @keyup.enter="addTag('personaTags')" />
                  <Button variant="outline" size="icon-sm" aria-label="添加人设标签" @click="addTag('personaTags')">
                    <Plus class="size-3.5" />
                  </Button>
                </div>
              </FormField>
              <div class="flex flex-wrap gap-1.5">
                <Badge v-for="(tag, idx) in draft.personaTags" :key="`p-${tag}`" variant="secondary" class="gap-1">
                  {{ tag }}
                  <button type="button" class="bg-transparent border-0 p-0 cursor-pointer text-muted-foreground hover:text-foreground" aria-label="移除标签" @click="removeTag('personaTags', idx)">
                    <X class="size-3" />
                  </button>
                </Badge>
              </div>
            </div>

            <div class="space-y-2">
              <FormField label="喜欢 / 爱好">
                <div class="flex items-center gap-1.5">
                  <Input v-model="newHobby" placeholder="如：音乐、猫、手账" class="flex-1 min-w-0" @keyup.enter="addTag('hobbies')" />
                  <Button variant="outline" size="icon-sm" aria-label="添加爱好标签" @click="addTag('hobbies')">
                    <Plus class="size-3.5" />
                  </Button>
                </div>
              </FormField>
              <div class="flex flex-wrap gap-1.5">
                <Badge v-for="(tag, idx) in draft.hobbies" :key="`h-${tag}`" variant="outline" class="gap-1">
                  {{ tag }}
                  <button type="button" class="bg-transparent border-0 p-0 cursor-pointer text-muted-foreground hover:text-foreground" aria-label="移除爱好" @click="removeTag('hobbies', idx)">
                    <X class="size-3" />
                  </button>
                </Badge>
              </div>
            </div>

            <div class="space-y-2">
              <FormField label="雷区 / 请避免">
                <div class="flex items-center gap-1.5">
                  <Input v-model="newDislike" placeholder="如：剧透、引战" class="flex-1 min-w-0" @keyup.enter="addTag('dislikes')" />
                  <Button variant="outline" size="icon-sm" aria-label="添加雷区标签" @click="addTag('dislikes')">
                    <Plus class="size-3.5" />
                  </Button>
                </div>
              </FormField>
              <div class="flex flex-wrap gap-1.5">
                <Badge v-for="(tag, idx) in draft.dislikes" :key="`d-${tag}`" variant="destructive" class="gap-1">
                  {{ tag }}
                  <button type="button" class="bg-transparent border-0 p-0 cursor-pointer text-destructive-foreground/80 hover:text-destructive-foreground" aria-label="移除雷区" @click="removeTag('dislikes', idx)">
                    <X class="size-3" />
                  </button>
                </Badge>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="style" class="p-3 space-y-4 mt-0">
            <div class="space-y-2">
              <div class="text-xs font-semibold text-foreground">主题皮肤</div>
              <ThemePaletteControls
                v-model:theme-id="draft.themeId"
                v-model:use-asset-palette="draft.useAssetPalette"
                v-model:palette-source-asset-id="draft.paletteSourceAssetId"
                :themes="INTRO_CARD_THEMES"
                @open-assets="emit('openAssetBox', 'portrait')"
              />
            </div>

            <div class="border-t border-border/60 pt-3">
              <OverlayAssetControls
                v-model:overlay="draft.portrait"
                label="主视觉无框立绘"
                @pick-portrait="emit('openAssetBox', 'portrait')"
              />
            </div>

            <div class="border-t border-border/60 pt-3 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-foreground">Q 版 / 贴纸 ({{ draft.stickers.length }}/3)</span>
                <Button variant="outline" size="xs" @click="emit('openAssetBox', 'sticker')">
                  <ImagePlus class="size-3" />
                  管理贴纸
                </Button>
              </div>

              <div v-if="stickerOptions.length && draft.stickers.length < 3" class="flex flex-wrap gap-1.5">
                <button
                  v-for="asset in stickerOptions"
                  :key="asset.id"
                  type="button"
                  class="size-12 rounded-lg border border-border bg-muted/30 p-1 cursor-pointer hover:border-brand transition-colors"
                  @click="addSticker(asset.id)"
                >
                  <img :src="asset.dataUrl" :alt="asset.name" class="w-full h-full object-contain" />
                </button>
              </div>

              <div v-for="(st, idx) in draft.stickers" :key="`${st.assetId}-${idx}`" class="rounded-lg border border-border/70 bg-muted/15 p-2 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-medium text-foreground truncate">{{ findAsset(st.assetId)?.name || '贴纸' }}</span>
                  <Button variant="ghost" size="icon-xs" aria-label="移除贴纸" @click="removeSticker(idx)">
                    <Trash2 class="size-3" />
                  </Button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <FormField label="横向%" :extra="`${st.x}%`" class="min-w-0">
                    <Slider :model-value="[st.x]" :min="0" :max="90" :step="1" @update:model-value="(v) => v?.length && (st.x = v[0])" />
                  </FormField>
                  <FormField label="纵向%" :extra="`${st.y}%`" class="min-w-0">
                    <Slider :model-value="[st.y]" :min="0" :max="88" :step="1" @update:model-value="(v) => v?.length && (st.y = v[0])" />
                  </FormField>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <FormField label="缩放" :extra="`${Math.round(st.scale * 100)}%`" class="min-w-0">
                    <Slider :model-value="[st.scale]" :min="0.5" :max="1.6" :step="0.05" @update:model-value="(v) => v?.length && (st.scale = v[0])" />
                  </FormField>
                  <FormField label="旋转" :extra="`${st.rotate}°`" class="min-w-0">
                    <Slider :model-value="[st.rotate]" :min="-35" :max="35" :step="1" @update:model-value="(v) => v?.length && (st.rotate = v[0])" />
                  </FormField>
                </div>
              </div>
            </div>

            <div class="border-t border-border/60 pt-3 space-y-2.5">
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

      <div class="p-3 border-t border-border/60 flex items-center gap-2 bg-muted/20">
        <Button variant="outline" class="flex-1" :disabled="isBusy" @click="handleCopy">
          <Copy class="size-3.5" />
          复制图片
        </Button>
        <Button variant="brand" class="flex-1" :disabled="isBusy" @click="handleExport">
          <Download class="size-3.5" />
          {{ exporting ? '导出中' : '导出 PNG' }}
        </Button>
      </div>
    </div>

    <div class="min-w-0">
      <StudioStagePreview
        ref="stageRef"
        :width="canvasSize.width"
        :height="canvasSize.height"
        :label="`${activeTheme.name} · ${draft.aspect}`"
      >
        <div
          class="relative w-full h-full overflow-hidden flex flex-col justify-between"
          :style="{
            background: resolved.bgGradient || resolved.paper,
            color: resolved.ink,
            fontFamily: resolved.bodyFont,
            padding: draft.aspect === '16:9' ? '56px 72px' : '56px 52px',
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

          <!-- 大幅无框立绘 -->
          <div
            v-if="portraitAsset"
            class="absolute bottom-0 pointer-events-none flex items-end justify-center"
            :style="{
              [draft.portrait.side]: draft.aspect === '16:9' ? '20px' : '-30px',
              width: draft.aspect === '16:9' ? '760px' : draft.aspect === '1:1' ? '540px' : '640px',
              height: draft.aspect === '16:9' ? '1040px' : draft.aspect === '1:1' ? '960px' : '1160px',
              opacity: draft.portrait.opacity,
              transform: `translate(${draft.portrait.offsetX}px, ${draft.portrait.offsetY}px) scale(${draft.portrait.scale})`,
              transformOrigin: 'bottom center',
              zIndex: 1,
            }"
          >
            <img
              :src="portraitAsset.dataUrl"
              alt=""
              class="max-w-full max-h-full object-contain object-bottom drop-shadow-[0_22px_48px_rgba(0,0,0,0.2)]"
            />
          </div>

          <!-- 贴纸 / Q 版小人 -->
          <div
            v-for="(st, idx) in draft.stickers"
            :key="`${st.assetId}-render-${idx}`"
            class="absolute pointer-events-none z-20"
            :style="{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: '150px',
              height: '150px',
              transform: `rotate(${st.rotate}deg) scale(${st.scale})`,
            }"
          >
            <img
              v-if="findAsset(st.assetId)"
              :src="findAsset(st.assetId)!.dataUrl"
              alt=""
              class="w-full h-full object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.16)]"
            />
          </div>

          <!-- 主内容区 -->
          <div
            class="relative z-10 flex-1 flex flex-col justify-between gap-6"
            :style="{
              maxWidth: portraitAsset && draft.aspect === '16:9' ? '1040px' : portraitAsset ? '620px' : '100%',
              marginLeft: portraitAsset && draft.portrait.side === 'left' ? 'auto' : '0px',
            }"
          >
            <!-- 标题与签名 -->
            <div class="space-y-4">
              <div class="flex items-center gap-3">
                <span
                  class="inline-flex items-center gap-1.5 px-3.5 py-1 text-[16px] font-semibold tracking-[0.2em]"
                  :style="{
                    backgroundColor: resolved.primary,
                    color: resolved.isDark ? '#11121a' : '#ffffff',
                    borderRadius: '999px',
                  }"
                >
                  <Sparkles class="size-3.5" />
                  {{ draft.englishName }}
                </span>
                <span v-if="draft.mbti" class="px-3 py-1 rounded-full text-[15px] font-semibold border" :style="{ borderColor: resolved.border, color: resolved.primary, backgroundColor: resolved.surface }">
                  {{ draft.mbti }}
                </span>
                <span v-if="draft.debutDate" class="text-[16px] tabular-nums" :style="{ color: resolved.muted }">
                  SINCE {{ draft.debutDate }}
                </span>
              </div>

              <h1
                class="m-0 font-bold tracking-tight leading-none"
                :style="{
                  fontFamily: resolved.headingFont,
                  fontSize: draft.aspect === '16:9' ? '88px' : draft.aspect === '1:1' ? '68px' : '78px',
                  color: resolved.ink,
                }"
              >
                {{ draft.name }}
              </h1>

              <p class="m-0 text-[24px] leading-relaxed font-medium" :style="{ color: resolved.primary }">
                {{ draft.tagline }}
              </p>

              <div class="flex flex-wrap gap-2">
                <span
                  v-for="tag in draft.personaTags"
                  :key="tag"
                  class="px-4 py-1.5 rounded-full text-[18px] font-semibold border"
                  :style="{
                    backgroundColor: resolved.accentBg,
                    borderColor: hexToRgba(resolved.primary, 0.28),
                    color: resolved.primary,
                  }"
                >
                  # {{ tag }}
                </span>
              </div>
            </div>

            <!-- 信息卡片区 -->
            <div class="space-y-4">
              <div
                class="p-5 border space-y-3"
                :style="{
                  backgroundColor: hexToRgba(resolved.surface, resolved.isDark ? 0.88 : 0.94),
                  borderColor: resolved.border,
                  borderRadius: `${resolved.cardRadius}px`,
                }"
              >
                <div class="text-[21px] leading-relaxed" :style="{ color: resolved.ink }">
                  {{ draft.bio }}
                </div>
                <div class="grid gap-2.5 pt-2 border-t" :class="draft.aspect === '16:9' ? 'grid-cols-2' : 'grid-cols-1'" :style="{ borderColor: hexToRgba(resolved.border, 0.7) }">
                  <div class="flex items-center gap-2.5 text-[18px]">
                    <Clock class="size-4 shrink-0" :style="{ color: resolved.primary }" />
                    <span :style="{ color: resolved.muted }">时间</span>
                    <span class="font-medium">{{ draft.streamTime }}</span>
                  </div>
                  <div class="flex items-center gap-2.5 text-[18px]">
                    <Hash class="size-4 shrink-0" :style="{ color: resolved.primary }" />
                    <span :style="{ color: resolved.muted }">常播</span>
                    <span class="font-medium truncate">{{ draft.regularContent }}</span>
                  </div>
                </div>
              </div>

              <div class="grid gap-3" :class="draft.aspect === '1:1' ? 'grid-cols-1' : 'grid-cols-2'">
                <div
                  class="p-4 border space-y-2.5"
                  :style="{
                    backgroundColor: hexToRgba(resolved.surface, resolved.isDark ? 0.82 : 0.92),
                    borderColor: resolved.border,
                    borderRadius: `${resolved.cardRadius}px`,
                  }"
                >
                  <div class="flex items-center gap-2 text-[17px] font-bold" :style="{ color: resolved.primary }">
                    <Heart class="size-4" />
                    喜欢 / 爱好
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <span
                      v-for="item in draft.hobbies"
                      :key="item"
                      class="px-3 py-1 rounded-lg text-[16px] font-medium"
                      :style="{ backgroundColor: resolved.accentBg, color: resolved.ink }"
                    >
                      {{ item }}
                    </span>
                  </div>
                </div>

                <div
                  class="p-4 border space-y-2.5"
                  :style="{
                    backgroundColor: hexToRgba(resolved.surface, resolved.isDark ? 0.82 : 0.92),
                    borderColor: resolved.border,
                    borderRadius: `${resolved.cardRadius}px`,
                  }"
                >
                  <div class="flex items-center gap-2 text-[17px] font-bold" :style="{ color: resolved.secondary }">
                    <ShieldAlert class="size-4" />
                    雷区 / 请避免
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <span
                      v-for="item in draft.dislikes"
                      :key="item"
                      class="px-3 py-1 rounded-lg text-[16px] font-medium border"
                      :style="{ borderColor: hexToRgba(resolved.secondary, 0.35), color: resolved.muted }"
                    >
                      {{ item }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 底部名片与二维码 -->
            <div
              class="flex items-center justify-between gap-4 p-4 border"
              :style="{
                backgroundColor: hexToRgba(resolved.surface, resolved.isDark ? 0.9 : 0.96),
                borderColor: resolved.border,
                borderRadius: `${resolved.cardRadius}px`,
              }"
            >
              <div class="space-y-1.5 min-w-0">
                <div v-if="draft.roomId" class="text-[22px] font-bold tabular-nums" :style="{ color: resolved.ink }">
                  B 站直播间 · {{ draft.roomId }}
                </div>
                <div v-if="draft.fanGroup" class="flex items-center gap-2 text-[18px] tabular-nums" :style="{ color: resolved.muted }">
                  <Users class="size-4" />
                  粉丝群 · {{ draft.fanGroup }}
                </div>
                <div class="text-[16px] truncate" :style="{ color: resolved.primary }">
                  {{ draft.publicUrl }}
                </div>
              </div>

              <div
                v-if="draft.showQrCode && draft.publicUrl"
                class="p-2 rounded-xl bg-white border border-black/10 shrink-0"
              >
                <QrcodeVue
                  :value="draft.publicUrl"
                  :size="draft.aspect === '1:1' ? 88 : 108"
                  level="M"
                  render-as="canvas"
                />
              </div>
            </div>
          </div>
        </div>
      </StudioStagePreview>
    </div>
  </div>
</template>
