<script setup lang="ts">
import {
  Anchor,
  Copy,
  Crown,
  Download,
  Gift,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import type { ResponsePointGoodModel } from '@/api/client-types'
import { GuardLevel } from '@/api/generated/model'
import { fetchGrantRules, type GrantRuleModel } from '@/api/point-grants'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import {
  optimizeLocalImageFile,
  useBrandAssetBox,
} from '@/domains/material-studio/assetBoxStore'
import OverlayAssetControls from '@/domains/material-studio/components/OverlayAssetControls.vue'
import StudioStagePreview from '@/domains/material-studio/components/StudioStagePreview.vue'
import ThemePaletteControls from '@/domains/material-studio/components/ThemePaletteControls.vue'
import {
  copyElementPngToClipboard,
  createUid,
  exportElementAsPng,
  resolveExportSafeImageUrl,
} from '@/domains/material-studio/exportUtils'
import { buildPatternCss, hexToRgba, resolveThemePalette } from '@/domains/material-studio/palette'
import { findThemeById, GUARD_PERKS_THEMES } from '@/domains/material-studio/themes'
import type {
  AssetCategory,
  BrandAsset,
  GuardPerkItem,
  GuardPerksStudioDraft,
  PerkTier,
} from '@/domains/material-studio/types'
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asOneOf,
  asRecord,
  asString,
  sanitizeOverlay,
  useStudioDraft,
} from '@/domains/material-studio/useStudioDraft'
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

const DRAFT_KEY = 'guard-perks-poster-v1'
const accountInfo = useAccount()
const biliAuth = useBiliAuth()
const { assets, findAsset } = useBrandAssetBox()

const stageRef = ref<InstanceType<typeof StudioStagePreview> | null>(null)
const panelTab = ref('style')
const syncing = ref(false)
const exporting = ref(false)
const copying = ref(false)
const isBusy = computed(() => exporting.value || copying.value)
const uploadTargetItemId = ref<string | null>(null)
const itemFileInputRef = ref<HTMLInputElement | null>(null)

const TIER_META: Record<PerkTier, { label: string; english: string; icon: any; color: string }> = {
  zongdu: { label: '总督礼遇', english: 'GOVERNOR', icon: Crown, color: '#c48324' },
  tidu: { label: '提督礼遇', english: 'ADMIRAL', icon: Shield, color: '#845ec2' },
  jianzhang: { label: '舰长礼遇', english: 'CAPTAIN', icon: Anchor, color: '#2b6cb0' },
  point: { label: '积分好礼', english: 'POINT SHOP', icon: Gift, color: '#2f855a' },
}

const SAMPLE_ITEMS: GuardPerkItem[] = [
  { id: 'p1', tier: 'zongdu', title: '定制亲签色纸 + 纪念礼盒', subtitle: '附赠专属手写回信与限定编号', priceLabel: '总督专属', badge: '月度', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p2', tier: 'zongdu', title: '一对一专属语音感谢', subtitle: '可指定主题与昵称称呼', priceLabel: '总督专属', badge: '定制', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p3', tier: 'tidu', title: '亚克力流沙立牌', subtitle: '双面覆膜 · 附底座包装', priceLabel: '提督专属', badge: '实物', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p4', tier: 'tidu', title: '专属粉丝群头衔与点歌优先', subtitle: '当月有效，支持一次插队', priceLabel: '提督专属', badge: '权益', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p5', tier: 'jianzhang', title: '舰长限定电子壁纸套组', subtitle: '电脑 + 手机双尺寸无水印', priceLabel: '舰长专属', badge: '虚拟', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p6', tier: 'jianzhang', title: '舰长徽章吧唧 / 透卡', subtitle: '当月在舰可免费申领', priceLabel: '舰长专属', badge: '实物', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p7', tier: 'point', title: '点歌免排队券', subtitle: '直播间积分直接兑换', priceLabel: '300 积分', badge: '热兑', imageUrl: null, imageFit: 'cover', fromStation: false },
  { id: 'p8', tier: 'point', title: '限定语音包合集', subtitle: '含早安 / 晚安 / 鼓励语音', priceLabel: '600 积分', badge: '虚拟', imageUrl: null, imageFit: 'cover', fromStation: false },
]

function buildDefaultDraft(): GuardPerksStudioDraft {
  return {
    aspect: '16:9',
    themeId: 'voyage',
    useAssetPalette: false,
    paletteSourceAssetId: null,
    transparentBg: false,
    title: '大航海礼遇与积分好礼',
    subtitle: 'GUARD PERKS & REWARDS',
    streamerName: accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || '主播昵称',
    footerText: '感谢每一份陪伴与支持',
    noticeText: '上舰后请留意站内待领取礼遇或私信登记收件信息',
    showImages: true,
    showPointSection: true,
    overlay: {
      assetId: null,
      side: 'right',
      scale: 0.96,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
    },
    backdropAssetId: null,
    backdropOpacity: 0.14,
    items: SAMPLE_ITEMS.map((item) => ({ ...item })),
  }
}

function sanitizeGuardPerkItem(raw: unknown): GuardPerkItem | null {
  const obj = asRecord(raw)
  if (!obj) return null
  return {
    id: asString(obj.id, createUid('perk')),
    tier: asOneOf(obj.tier, ['zongdu', 'tidu', 'jianzhang', 'point'] as const, 'jianzhang'),
    title: asString(obj.title, ''),
    subtitle: asString(obj.subtitle, ''),
    priceLabel: asString(obj.priceLabel, ''),
    badge: asString(obj.badge, ''),
    imageUrl: asNullableString(obj.imageUrl, null),
    imageFit: asOneOf(obj.imageFit, ['cover', 'contain'] as const, 'cover'),
    fromStation: asBoolean(obj.fromStation, false),
  }
}

function sanitizeGuardPerksDraft(raw: unknown, defaults: GuardPerksStudioDraft): GuardPerksStudioDraft {
  const obj = asRecord(raw)
  if (!obj) return defaults
  const items = Array.isArray(obj.items)
    ? obj.items.map(sanitizeGuardPerkItem).filter((i): i is GuardPerkItem => i !== null)
    : defaults.items
  return {
    aspect: asOneOf(obj.aspect, ['16:9', '3:4'] as const, defaults.aspect),
    themeId: asString(obj.themeId, defaults.themeId),
    useAssetPalette: asBoolean(obj.useAssetPalette, defaults.useAssetPalette),
    paletteSourceAssetId: asNullableString(obj.paletteSourceAssetId, defaults.paletteSourceAssetId),
    transparentBg: asBoolean(obj.transparentBg, defaults.transparentBg),
    title: asString(obj.title, defaults.title),
    subtitle: asString(obj.subtitle, defaults.subtitle),
    streamerName: asString(obj.streamerName, defaults.streamerName),
    footerText: asString(obj.footerText, defaults.footerText),
    noticeText: asString(obj.noticeText, defaults.noticeText),
    showImages: asBoolean(obj.showImages, defaults.showImages),
    showPointSection: asBoolean(obj.showPointSection, defaults.showPointSection),
    overlay: sanitizeOverlay(obj.overlay, defaults.overlay),
    backdropAssetId: asNullableString(obj.backdropAssetId, defaults.backdropAssetId),
    backdropOpacity: asFiniteNumber(obj.backdropOpacity, defaults.backdropOpacity, 0, 1),
    items,
  }
}

let syncSeq = 0

const { draft, storageKey, getDraftSession } = useStudioDraft<GuardPerksStudioDraft>({
  studioId: DRAFT_KEY,
  createDefault: buildDefaultDraft,
  sanitize: sanitizeGuardPerksDraft,
  onLoaded: async ({ hasSavedDraft, accountId, isCurrent }) => {
    if (!isCurrent()) return
    if (accountId && !hasSavedDraft) {
      await syncFromStation(true, { key: storageKey.value, accountId, isCurrent })
    }
  },
})

watch(
  () => accountInfo.value?.id ?? null,
  () => {
    syncSeq++
    syncing.value = false
    uploadTargetItemId.value = null
  },
)

const canvasSize = computed(() =>
  draft.value.aspect === '16:9' ? { width: 1920, height: 1080 } : { width: 1440, height: 1920 },
)

const activeTheme = computed(() => findThemeById(GUARD_PERKS_THEMES, draft.value.themeId))
const paletteSourceAsset = computed<BrandAsset | undefined>(() => {
  if (draft.value.paletteSourceAssetId) return findAsset(draft.value.paletteSourceAssetId)
  return assets.value.find((a) => Boolean(a.palette))
})
const resolved = computed(() =>
  resolveThemePalette(activeTheme.value, paletteSourceAsset.value?.palette, draft.value.useAssetPalette),
)
const patternStyle = computed(() =>
  draft.value.transparentBg ? {} : buildPatternCss(resolved.value.pattern, resolved.value.isDark, resolved.value.border),
)
const overlayAsset = computed(() => findAsset(draft.value.overlay.assetId))
const backdropAsset = computed(() => findAsset(draft.value.backdropAssetId))
const backdropOptions = computed(() => assets.value.filter((a) => a.category === 'backdrop' || a.category === 'portrait'))

const visibleTiers = computed<PerkTier[]>(() =>
  draft.value.showPointSection ? ['zongdu', 'tidu', 'jianzhang', 'point'] : ['zongdu', 'tidu', 'jianzhang'],
)

const itemsByTier = computed<Record<PerkTier, GuardPerkItem[]>>(() => {
  const map: Record<PerkTier, GuardPerkItem[]> = {
    zongdu: [],
    tidu: [],
    jianzhang: [],
    point: [],
  }
  for (const item of draft.value.items) {
    map[item.tier]?.push(item)
  }
  return map
})

function guardLevelToTier(level: GuardLevel): PerkTier {
  if (level === GuardLevel.Zongdu) return 'zongdu'
  if (level === GuardLevel.Tidu) return 'tidu'
  if (level === GuardLevel.Jianzhang) return 'jianzhang'
  return 'point'
}

function resolveGoodTier(good: ResponsePointGoodModel, ruleMap: Map<number, GrantRuleModel[]>): PerkTier {
  const rules = ruleMap.get(good.id)
  if (rules?.length) {
    const sorted = [...rules].toSorted((a, b) => a.guardLevel - b.guardLevel)
    return guardLevelToTier(sorted[0].guardLevel)
  }
  if (good.allowGuardLevel != null && good.allowGuardLevel !== GuardLevel.None) {
    return guardLevelToTier(good.allowGuardLevel)
  }
  return 'point'
}

async function syncFromStation(
  quiet = false,
  session?: { key: string; accountId: number | null; isCurrent: () => boolean },
) {
  const activeSession = session ?? getDraftSession()
  const targetAccountId = activeSession.accountId
  if (!targetAccountId || !activeSession.isCurrent()) return
  const mySeq = ++syncSeq
  const isStillCurrent = () => mySeq === syncSeq && activeSession.isCurrent()
  syncing.value = true
  try {
    const [goodsList, rulesList] = await Promise.all([
      biliAuth.GetGoods(targetAccountId),
      fetchGrantRules().catch(() => [] as GrantRuleModel[]),
    ])
    if (!isStillCurrent()) return
    const ruleMap = new Map<number, GrantRuleModel[]>()
    for (const r of rulesList) {
      if (!r.enabled) continue
      const bucket = ruleMap.get(r.goodsId) ?? []
      bucket.push(r)
      ruleMap.set(r.goodsId, bucket)
    }

    const mapped: GuardPerkItem[] = []
    for (const g of goodsList ?? []) {
      if (!isStillCurrent()) return
      const tier = resolveGoodTier(g, ruleMap)
      const rules = ruleMap.get(g.id) ?? []
      const safeCover = g.cover?.path ? await resolveExportSafeImageUrl(g.cover.path) : null
      if (!isStillCurrent()) return
      const priceLabel =
        tier === 'point'
          ? `${g.price} 积分`
          : g.hasGuardFreePrivilege || rules.length
            ? `${TIER_META[tier].label.replace('礼遇', '')}免费`
            : `${g.price} 积分`
      mapped.push({
        id: `station-${g.id}`,
        tier,
        title: g.name,
        subtitle: (g.description || '').replace(/\s+/g, ' ').trim().slice(0, 46),
        priceLabel,
        badge: g.tags?.[0] || (rules.length ? '自动发放' : ''),
        imageUrl: safeCover,
        imageFit: 'cover',
        fromStation: true,
      })
    }

    if (!isStillCurrent()) return
    if (mapped.length) {
      draft.value.items = mapped
      draft.value.streamerName =
        draft.value.streamerName || accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || ''
      if (!quiet) toast.success(`已同步 ${mapped.length} 项站内礼物与航海规则`)
    } else if (!quiet) {
      toast.info('站内暂未配置积分礼物或航海规则，保留当前内容')
    }
  } catch (error) {
    if (!quiet && isStillCurrent()) toast.error(formatUserError('同步站内礼遇失败', error))
  } finally {
    if (mySeq === syncSeq) syncing.value = false
  }
}

function addItem(tier: PerkTier = 'jianzhang') {
  draft.value.items.push({
    id: createUid('perk'),
    tier,
    title: '新礼遇项目',
    subtitle: '补充说明或领取方式',
    priceLabel: tier === 'point' ? '100 积分' : TIER_META[tier].label,
    badge: '',
    imageUrl: null,
    imageFit: 'cover',
    fromStation: false,
  })
}

function removeItem(id: string) {
  draft.value.items = draft.value.items.filter((i) => i.id !== id)
}

function triggerUploadForItem(id: string) {
  uploadTargetItemId.value = id
  itemFileInputRef.value?.click()
}

async function handleItemImageFile(file: File, targetId: string) {
  const session = getDraftSession()
  try {
    const { dataUrl } = await optimizeLocalImageFile(file, 960)
    if (!session.isCurrent()) return
    draft.value.items = draft.value.items.map((item) =>
      item.id === targetId ? { ...item, imageUrl: dataUrl } : item,
    )
    toast.success('已更新周边实拍图')
  } catch (error) {
    if (session.isCurrent()) {
      toast.error(formatUserError('读取图片失败', error))
    }
  }
}

function onItemFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file && uploadTargetItemId.value) {
    void handleItemImageFile(file, uploadTargetItemId.value)
  }
  input.value = ''
  uploadTargetItemId.value = null
}

function onItemDrop(e: DragEvent, targetId: string) {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (file?.type.startsWith('image/')) {
    void handleItemImageFile(file, targetId)
  }
}

function resetSample() {
  draft.value.items = SAMPLE_ITEMS.map((i) => ({ ...i }))
  toast.info('已恢复示例礼遇清单')
}

async function handleExport() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  exporting.value = true
  try {
    await exportElementAsPng(el, {
      fileName: `航海礼遇_${draft.value.streamerName}_${draft.value.aspect.replace(':', 'x')}${draft.value.transparentBg ? '_透明' : ''}`,
      dpr: 2,
      backgroundColor: draft.value.transparentBg ? null : resolved.value.paper,
    })
    toast.success(draft.value.transparentBg ? '已导出透明底礼遇图' : '已导出高清海报 PNG')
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
    await copyElementPngToClipboard(el, {
      dpr: 1,
      backgroundColor: draft.value.transparentBg ? null : resolved.value.paper,
    })
    toast.success(draft.value.transparentBg ? '已复制透明底预览图' : '已复制海报到剪贴板')
  } catch (error) {
    toast.error(formatUserError('复制失败', error))
  } finally {
    copying.value = false
  }
}

function applyPickedAsset(asset: BrandAsset) {
  if (asset.category === 'backdrop') draft.value.backdropAssetId = asset.id
  else draft.value.overlay = { ...draft.value.overlay, assetId: asset.id }
  if (asset.palette) draft.value.paletteSourceAssetId = asset.id
}

function applyAssetPalette(asset: BrandAsset) {
  if (!asset.palette) return
  draft.value.paletteSourceAssetId = asset.id
  draft.value.useAssetPalette = true
}

function setAspect(val: unknown) {
  if (val === '16:9' || val === '3:4') draft.value.aspect = val
}
function setItemTier(item: GuardPerkItem, val: unknown) {
  const s = String(val) as PerkTier
  if (s in TIER_META) item.tier = s
}
function setBackdrop(val: unknown) {
  const s = String(val ?? '__none__')
  draft.value.backdropAssetId = s === '__none__' ? null : s
}

defineExpose({ applyPickedAsset, applyAssetPalette })
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
    <input
      ref="itemFileInputRef"
      type="file"
      class="hidden"
      accept="image/png,image/webp,image/jpeg"
      @change="onItemFileChange"
    />

    <div class="rounded-xl border border-border bg-card flex flex-col overflow-hidden lg:h-[calc(100vh-248px)] lg:max-h-[860px]">
      <div class="p-3 border-b border-border/60 flex items-center justify-between gap-2">
        <Badge variant="outline" size="sm" class="tabular-nums">{{ draft.items.length }} 项礼遇</Badge>
        <div class="flex items-center gap-1.5">
          <Button variant="outline" size="xs" @click="addItem('jianzhang')">
            <Plus class="size-3" />
            新增
          </Button>
          <Button variant="outline" size="xs" :disabled="syncing" @click="syncFromStation(false)">
            <RefreshCw class="size-3" :class="syncing ? 'animate-spin' : ''" />
            同步商城
          </Button>
        </div>
      </div>

      <Tabs v-model="panelTab" class="flex-1 min-h-0 flex flex-col">
        <div class="px-3 pt-2.5">
          <TabsList class="w-full grid grid-cols-3">
            <TabsTrigger value="style">版式皮肤</TabsTrigger>
            <TabsTrigger value="items">礼遇清单</TabsTrigger>
            <TabsTrigger value="assets">立绘底图</TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <TabsContent value="style" class="p-3 space-y-4 mt-0">
            <FormField label="画幅">
              <ToggleGroup
                type="single"
                :model-value="draft.aspect"
                class="w-full grid grid-cols-2"
                @update:model-value="setAspect"
              >
                <ToggleGroupItem value="16:9">16:9 置顶/直播</ToggleGroupItem>
                <ToggleGroupItem value="3:4">3:4 动态长图</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <div class="space-y-2">
              <div class="text-xs font-semibold text-foreground">6 套主题皮肤</div>
              <ThemePaletteControls
                v-model:theme-id="draft.themeId"
                v-model:use-asset-palette="draft.useAssetPalette"
                v-model:palette-source-asset-id="draft.paletteSourceAssetId"
                :themes="GUARD_PERKS_THEMES"
                :columns="3"
                @open-assets="emit('openAssetBox', 'portrait')"
              />
            </div>

            <div class="space-y-3">
              <FormField v-model="draft.title" label="主标题" />
              <div class="grid grid-cols-2 gap-2">
                <FormField v-model="draft.subtitle" label="副题" class="min-w-0" />
                <FormField v-model="draft.streamerName" label="主播署名" class="min-w-0" />
              </div>
              <FormField v-model="draft.noticeText" label="领取提示" />
              <FormField v-model="draft.footerText" label="底部落款" />
            </div>

            <div class="space-y-2">
              <SettingRow v-model="draft.transparentBg" variant="compact" type="switch" title="透明画幅预览（直播间叠加）" />
              <SettingRow v-model="draft.showImages" variant="compact" type="switch" title="展示周边实拍图" />
              <SettingRow v-model="draft.showPointSection" variant="compact" type="switch" title="包含积分好礼区块" />
            </div>
          </TabsContent>

          <TabsContent value="items" class="p-3 space-y-3 mt-0">
            <div class="flex items-center justify-between">
              <span class="text-[11px] text-muted-foreground">可直接拖拽周边照片至对应卡片</span>
              <Button variant="ghost" size="xs" @click="resetSample">
                <RotateCcw class="size-3" />
                示例
              </Button>
            </div>

            <div
              v-for="item in draft.items"
              :key="item.id"
              class="rounded-lg border border-border/80 bg-muted/15 p-2.5 space-y-2"
              @dragover.prevent
              @drop="onItemDrop($event, item.id)"
            >
              <div class="flex items-center gap-1.5">
                <Select :model-value="item.tier" @update:model-value="(v) => setItemTier(item, v)">
                  <SelectTrigger class="w-[104px] shrink-0"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="zongdu">总督</SelectItem>
                    <SelectItem value="tidu">提督</SelectItem>
                    <SelectItem value="jianzhang">舰长</SelectItem>
                    <SelectItem value="point">积分</SelectItem>
                  </SelectContent>
                </Select>
                <Input v-model="item.title" placeholder="礼遇名称" class="flex-1 min-w-0" />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive shrink-0"
                  aria-label="删除礼遇"
                  @click="removeItem(item.id)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </div>

              <div class="grid grid-cols-2 gap-1.5">
                <Input v-model="item.priceLabel" placeholder="门槛/积分" class="min-w-0" />
                <Input v-model="item.badge" placeholder="角标(可选)" class="min-w-0" />
              </div>

              <Input v-model="item.subtitle" placeholder="简短说明" />

              <div class="flex items-center justify-between gap-2 pt-0.5">
                <div class="flex items-center gap-2 min-w-0">
                  <img
                    v-if="item.imageUrl"
                    :src="item.imageUrl"
                    alt=""
                    class="size-9 rounded border border-border object-cover shrink-0"
                  />
                  <Button variant="outline" size="xs" @click="triggerUploadForItem(item.id)">
                    <Upload class="size-3" />
                    {{ item.imageUrl ? '更换实拍' : '上传实拍' }}
                  </Button>
                  <Button v-if="item.imageUrl" variant="ghost" size="xs" @click="item.imageUrl = null">
                    移除图
                  </Button>
                </div>
                <ToggleGroup
                  v-if="item.imageUrl"
                  type="single"
                  :model-value="item.imageFit"
                  @update:model-value="(v) => (v === 'cover' || v === 'contain') && (item.imageFit = v)"
                >
                  <ToggleGroupItem value="cover">铺满</ToggleGroupItem>
                  <ToggleGroupItem value="contain">完整</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="assets" class="p-3 space-y-4 mt-0">
            <OverlayAssetControls
              v-model:overlay="draft.overlay"
              label="主视觉立绘"
              @pick-portrait="emit('openAssetBox', 'portrait')"
            />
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

      <div class="p-3 border-t border-border/60 flex items-center gap-2 bg-muted/20">
        <Button variant="outline" class="flex-1" :disabled="isBusy" @click="handleCopy">
          <Copy class="size-3.5" />
          {{ draft.transparentBg ? '复制透明' : '复制图片' }}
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
        :transparent="draft.transparentBg"
        :label="`${activeTheme.name} · ${draft.aspect}`"
      >
        <div
          class="relative w-full h-full overflow-hidden flex flex-col justify-between"
          :style="{
            background: draft.transparentBg ? 'transparent' : resolved.bgGradient || resolved.paper,
            color: resolved.ink,
            fontFamily: resolved.bodyFont,
            padding: draft.aspect === '16:9' ? '48px 56px 38px' : '64px 56px 48px',
          }"
        >
          <div v-if="!draft.transparentBg" class="absolute inset-0 pointer-events-none" :style="patternStyle" />
          <img
            v-if="!draft.transparentBg && backdropAsset"
            :src="backdropAsset.dataUrl"
            alt=""
            class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            :style="{ opacity: draft.backdropOpacity }"
          />

          <div
            v-if="overlayAsset"
            class="absolute bottom-0 pointer-events-none flex items-end justify-center"
            :style="{
              [draft.overlay.side]: '-16px',
              width: draft.aspect === '16:9' ? '520px' : '480px',
              height: draft.aspect === '16:9' ? '920px' : '740px',
              opacity: draft.overlay.opacity,
              transform: `translate(${draft.overlay.offsetX}px, ${draft.overlay.offsetY}px) scale(${draft.overlay.scale})`,
              transformOrigin: 'bottom center',
              zIndex: 1,
            }"
          >
            <img
              :src="overlayAsset.dataUrl"
              alt=""
              class="max-w-full max-h-full object-contain object-bottom drop-shadow-[0_14px_34px_rgba(0,0,0,0.18)]"
            />
          </div>

          <header class="relative z-10 flex items-end justify-between gap-6 pb-5 border-b" :style="{ borderColor: hexToRgba(resolved.border, 0.85) }">
            <div class="space-y-1.5">
              <div class="text-[18px] font-semibold tracking-[0.22em]" :style="{ color: resolved.primary }">
                {{ draft.subtitle }}
              </div>
              <h1
                class="m-0 font-bold tracking-tight leading-none"
                :style="{ fontFamily: resolved.headingFont, fontSize: draft.aspect === '16:9' ? '58px' : '64px', color: resolved.ink }"
              >
                {{ draft.title }}
              </h1>
            </div>
            <div class="text-right text-[20px] font-medium shrink-0" :style="{ color: resolved.muted }">
              {{ draft.streamerName }}
            </div>
          </header>

          <main
            class="relative z-10 flex-1 py-5"
            :style="{
              paddingRight: overlayAsset && draft.aspect === '16:9' && draft.overlay.side === 'right' ? '440px' : '0px',
              paddingLeft: overlayAsset && draft.aspect === '16:9' && draft.overlay.side === 'left' ? '440px' : '0px',
            }"
          >
            <div
              class="grid gap-4 h-full"
              :class="draft.aspect === '16:9' ? (visibleTiers.length === 4 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-3') : 'grid-cols-1'"
            >
              <section
                v-for="tier in visibleTiers"
                :key="tier"
                class="flex flex-col min-w-0 p-4 border overflow-hidden"
                :style="{
                  backgroundColor: hexToRgba(resolved.surface, draft.transparentBg ? 0.94 : resolved.isDark ? 0.86 : 0.96),
                  borderColor: hexToRgba(TIER_META[tier].color, 0.36),
                  borderRadius: `${resolved.cardRadius}px`,
                }"
              >
                <div class="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b" :style="{ borderColor: hexToRgba(resolved.border, 0.7) }">
                  <div class="flex items-center gap-2.5">
                    <span
                      class="size-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      :style="{ backgroundColor: TIER_META[tier].color }"
                    >
                      <component :is="TIER_META[tier].icon" class="size-4" />
                    </span>
                    <div>
                      <div class="text-[24px] font-bold leading-none" :style="{ fontFamily: resolved.headingFont, color: resolved.ink }">
                        {{ TIER_META[tier].label }}
                      </div>
                    </div>
                  </div>
                  <span class="text-[14px] font-semibold tracking-[0.16em]" :style="{ color: TIER_META[tier].color }">
                    {{ TIER_META[tier].english }}
                  </span>
                </div>

                <div class="flex-1 grid gap-2.5 content-start" :class="draft.aspect === '3:4' ? 'grid-cols-2' : 'grid-cols-1'">
                  <div
                    v-for="item in itemsByTier[tier].slice(0, draft.aspect === '16:9' ? 4 : 6)"
                    :key="item.id"
                    class="flex items-center gap-3 p-2.5 rounded-xl border min-w-0 overflow-hidden"
                    :style="{
                      backgroundColor: hexToRgba(TIER_META[tier].color, resolved.isDark ? 0.12 : 0.05),
                      borderColor: hexToRgba(TIER_META[tier].color, 0.18),
                    }"
                  >
                    <img
                      v-if="draft.showImages && item.imageUrl"
                      :src="item.imageUrl"
                      alt=""
                      class="size-[72px] rounded-lg shrink-0 border border-black/10"
                      :class="item.imageFit === 'contain' ? 'object-contain bg-white/60' : 'object-cover'"
                    />
                    <div
                      v-else-if="draft.showImages"
                      class="size-[56px] rounded-lg shrink-0 flex items-center justify-center"
                      :style="{ backgroundColor: hexToRgba(TIER_META[tier].color, 0.14), color: TIER_META[tier].color }"
                    >
                      <component :is="TIER_META[tier].icon" class="size-6" />
                    </div>
                    <div class="min-w-0 flex-1 space-y-0.5">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="text-[20px] font-bold truncate" :style="{ color: resolved.ink }">
                          {{ item.title }}
                        </span>
                        <span
                          v-if="item.badge"
                          class="px-2 py-0.5 rounded-full text-[12px] font-semibold text-white shrink-0"
                          :style="{ backgroundColor: TIER_META[tier].color }"
                        >
                          {{ item.badge }}
                        </span>
                      </div>
                      <div v-if="item.subtitle" class="text-[15px] truncate" :style="{ color: resolved.muted }">
                        {{ item.subtitle }}
                      </div>
                      <div class="text-[14px] font-semibold tabular-nums" :style="{ color: TIER_META[tier].color }">
                        {{ item.priceLabel }}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </main>

          <footer class="relative z-10 flex items-center justify-between pt-3 border-t" :style="{ borderColor: hexToRgba(resolved.border, 0.7), color: resolved.muted }">
            <span class="text-[18px]">{{ draft.noticeText }}</span>
            <span class="text-[16px]">{{ draft.footerText }}</span>
          </footer>
        </div>
      </StudioStagePreview>
    </div>
  </div>
</template>
