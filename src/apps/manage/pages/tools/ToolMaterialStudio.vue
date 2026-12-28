<script setup lang="ts">
import {
  Anchor,
  CalendarDays,
  FolderOpen,
  IdCard,
  Music,
  Palette,
  Upload,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'

import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import BrandAssetBoxDrawer from '@/domains/material-studio/components/BrandAssetBoxDrawer.vue'
import StudioGuardPerksPoster from '@/domains/material-studio/components/StudioGuardPerksPoster.vue'
import StudioIntroCardPoster from '@/domains/material-studio/components/StudioIntroCardPoster.vue'
import StudioSchedulePoster from '@/domains/material-studio/components/StudioSchedulePoster.vue'
import StudioSongListPoster from '@/domains/material-studio/components/StudioSongListPoster.vue'
import type { AssetCategory, BrandAsset, StudioTab } from '@/domains/material-studio/types'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { toast } from '@/shared/utils'

const activeTab = ref<StudioTab>('schedule')
const assetDrawerOpen = ref(false)
const assetDrawerCategory = ref<AssetCategory>('portrait')

const scheduleRef = ref<InstanceType<typeof StudioSchedulePoster> | null>(null)
const songListRef = ref<InstanceType<typeof StudioSongListPoster> | null>(null)
const guardPerksRef = ref<InstanceType<typeof StudioGuardPerksPoster> | null>(null)
const introCardRef = ref<InstanceType<typeof StudioIntroCardPoster> | null>(null)

const { assets, assetsByCategory } = useBrandAssetBox()
const palettePreviewAsset = computed(() => assets.value.find((a) => Boolean(a.palette)))

function openAssetBox(category: AssetCategory = 'portrait') {
  assetDrawerCategory.value = category
  assetDrawerOpen.value = true
}

function getActiveStudio() {
  switch (activeTab.value) {
    case 'schedule':
      return scheduleRef.value
    case 'song-list':
      return songListRef.value
    case 'guard-perks':
      return guardPerksRef.value
    case 'intro-card':
      return introCardRef.value
  }
}

function handlePickAsset(asset: BrandAsset) {
  getActiveStudio()?.applyPickedAsset(asset)
  assetDrawerOpen.value = false
  toast.success(`已选用素材「${asset.name}」`)
}

function handleApplyPalette(asset: BrandAsset) {
  if (!asset.palette) return
  getActiveStudio()?.applyAssetPalette(asset)
  toast.success(`已套用「${asset.name}」自动色盘`)
}
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      title="VUP 物料工坊"
      subtitle="直连站内日程、歌单、航海礼遇与账号资料，本地存储立绘素材并导出高清海报"
    >
      <template #action>
        <Button variant="brand" @click="openAssetBox('portrait')">
          <FolderOpen class="size-3.5" />
          品牌素材箱
          <Badge
            v-if="assets.length"
            variant="secondary"
            size="xs"
            class="tabular-nums ml-0.5"
          >
            {{ assets.length }}
          </Badge>
        </Button>
      </template>
    </ManagePageHeader>

    <!-- 品牌素材箱常驻快捷条 -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span class="text-xs font-semibold text-foreground shrink-0">品牌素材箱</span>
        <Badge variant="outline" size="sm" class="tabular-nums">立绘 {{ assetsByCategory.portrait.length }}</Badge>
        <Badge variant="outline" size="sm" class="tabular-nums">Q 版 {{ assetsByCategory.chibi.length }}</Badge>
        <Badge variant="outline" size="sm" class="tabular-nums">贴纸 {{ assetsByCategory.sticker.length }}</Badge>
        <Badge variant="outline" size="sm" class="tabular-nums">底图 {{ assetsByCategory.backdrop.length }}</Badge>

        <div
          v-if="palettePreviewAsset?.palette"
          class="hidden sm:flex items-center gap-1.5 pl-2 ml-1 border-l border-border/70"
        >
          <span class="text-[11px] text-muted-foreground">最近色盘</span>
          <span
            v-for="(hex, idx) in palettePreviewAsset.palette.swatches"
            :key="idx"
            class="size-3.5 rounded-full border border-black/15"
            :style="{ backgroundColor: hex }"
          />
          <Button
            variant="ghost"
            size="xs"
            @click="handleApplyPalette(palettePreviewAsset)"
          >
            <Palette class="size-3" />
            套用到当前
          </Button>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Button variant="outline" size="xs" @click="openAssetBox('portrait')">
          <Upload class="size-3" />
          上传立绘 / 贴纸
        </Button>
        <span class="text-[11px] text-muted-foreground hidden md:inline">仅存于本机 IndexedDB，零上传服务器</span>
      </div>
    </div>

    <!-- 四大物料出图工坊 -->
    <Tabs v-model="activeTab" class="w-full space-y-4">
      <TabsList class="w-full sm:w-auto grid grid-cols-2 sm:inline-flex">
        <TabsTrigger value="schedule" class="gap-1.5">
          <CalendarDays class="size-3.5" />
          直播周表
        </TabsTrigger>
        <TabsTrigger value="song-list" class="gap-1.5">
          <Music class="size-3.5" />
          歌单图
        </TabsTrigger>
        <TabsTrigger value="guard-perks" class="gap-1.5">
          <Anchor class="size-3.5" />
          航海礼遇
        </TabsTrigger>
        <TabsTrigger value="intro-card" class="gap-1.5">
          <IdCard class="size-3.5" />
          自我介绍卡
        </TabsTrigger>
      </TabsList>

      <TabsContent value="schedule" class="mt-0">
        <StudioSchedulePoster ref="scheduleRef" @open-asset-box="openAssetBox" />
      </TabsContent>

      <TabsContent value="song-list" class="mt-0">
        <StudioSongListPoster ref="songListRef" @open-asset-box="openAssetBox" />
      </TabsContent>

      <TabsContent value="guard-perks" class="mt-0">
        <StudioGuardPerksPoster ref="guardPerksRef" @open-asset-box="openAssetBox" />
      </TabsContent>

      <TabsContent value="intro-card" class="mt-0">
        <StudioIntroCardPoster ref="introCardRef" @open-asset-box="openAssetBox" />
      </TabsContent>
    </Tabs>

    <BrandAssetBoxDrawer
      v-model:open="assetDrawerOpen"
      :initial-category="assetDrawerCategory"
      picker-mode
      picker-label="套用到当前工坊"
      @pick="handlePickAsset"
      @apply-palette="handleApplyPalette"
    />
  </div>
</template>
