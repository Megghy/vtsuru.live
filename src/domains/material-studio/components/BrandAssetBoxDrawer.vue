<script setup lang="ts">
import { Check, ImagePlus, Palette, Pencil, Trash2, Upload } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import { ASSET_CATEGORY_META, type AssetCategory, type BrandAsset } from '@/domains/material-studio/types'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { formatUserError, toast } from '@/shared/utils'

const open = defineModel<boolean>('open', { default: false })

const props = withDefaults(
  defineProps<{
    /** 可选：打开时默认定位的分类 */
    initialCategory?: AssetCategory
    /** 处于选取模式时，点击素材卡片或“选用”按钮回传素材 */
    pickerMode?: boolean
    /** 选取模式下限制可选分类 */
    pickerLabel?: string
  }>(),
  {
    initialCategory: 'portrait',
    pickerMode: false,
    pickerLabel: '选用',
  },
)

const emit = defineEmits<{
  pick: [asset: BrandAsset]
  applyPalette: [asset: BrandAsset]
}>()

const { assetsByCategory, addAssetFromFile, renameAsset, removeAsset, extractAndSavePalette } = useBrandAssetBox()

const activeCategory = ref<AssetCategory>(props.initialCategory)
const uploading = ref(false)
const isDragging = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)
const editingId = ref<string | null>(null)
const editingName = ref('')
const extractingId = ref<string | null>(null)

watch(
  () => props.initialCategory,
  (val) => {
    activeCategory.value = val
  },
)

watch(open, (val) => {
  if (val) activeCategory.value = props.initialCategory
})

const categories: AssetCategory[] = ['portrait', 'chibi', 'sticker', 'backdrop']
const currentMeta = computed(() => ASSET_CATEGORY_META[activeCategory.value])
const currentList = computed(() => assetsByCategory.value[activeCategory.value])

function openFilePicker() {
  fileInputRef.value?.click()
}

async function handleFiles(fileList: FileList | File[]) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/'))
  if (!files.length) {
    toast.warning('请选择图片文件（PNG / WebP / JPG）')
    return
  }
  uploading.value = true
  try {
    let added = 0
    let lastAsset: BrandAsset | null = null
    for (const file of files) {
      lastAsset = await addAssetFromFile(file, activeCategory.value)
      added += 1
    }
    toast.success(`已存入 ${added} 项素材到本地素材箱`)
    if (props.pickerMode && files.length === 1 && lastAsset) {
      emit('pick', lastAsset)
    }
  } catch (error) {
    toast.error(formatUserError('存入素材失败', error))
  } finally {
    uploading.value = false
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

function onInputChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) void handleFiles(input.files)
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragging.value = false
  if (e.dataTransfer?.files?.length) void handleFiles(e.dataTransfer.files)
}

function startRename(asset: BrandAsset) {
  editingId.value = asset.id
  editingName.value = asset.name
}

async function commitRename(id: string) {
  try {
    await renameAsset(id, editingName.value)
    editingId.value = null
  } catch (error) {
    toast.error(formatUserError('重命名素材失败', error))
  }
}

async function handleExtractPalette(asset: BrandAsset) {
  extractingId.value = asset.id
  try {
    const palette = await extractAndSavePalette(asset.id)
    if (palette) {
      toast.success('已更新自动色盘')
      emit('applyPalette', { ...asset, palette })
    }
  } catch (error) {
    toast.error(formatUserError('取色失败', error))
  } finally {
    extractingId.value = null
  }
}

async function handleRemove(id: string) {
  try {
    await removeAsset(id)
    toast.success('已移除本地素材')
  } catch (error) {
    toast.error(formatUserError('删除素材失败', error))
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full sm:max-w-[540px] flex flex-col p-0 gap-0">
      <SheetHeader class="p-4 pb-3 border-b border-border space-y-1">
        <div class="flex items-center justify-between gap-2 pr-6">
          <SheetTitle class="text-base">品牌素材箱</SheetTitle>
          <Badge variant="outline" size="sm">本地存储 · 零上传</Badge>
        </div>
        <SheetDescription class="text-xs">
          素材仅保存在当前浏览器 IndexedDB，所有物料模板可一键复用立绘、贴纸与自动提取色盘。
        </SheetDescription>
      </SheetHeader>

      <div class="px-4 pt-3 pb-2 border-b border-border/60 space-y-2.5">
        <Tabs v-model="activeCategory" class="w-full">
          <TabsList class="w-full grid grid-cols-4">
            <TabsTrigger
              v-for="cat in categories"
              :key="cat"
              :value="cat"
              class="gap-1 px-1.5"
            >
              <span class="truncate">{{ ASSET_CATEGORY_META[cat].label }}</span>
              <Badge
                v-if="assetsByCategory[cat].length"
                variant="secondary"
                size="xs"
                class="tabular-nums"
              >
                {{ assetsByCategory[cat].length }}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div
          class="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3 transition-colors"
          :class="isDragging ? 'border-brand bg-brand/5' : 'border-border bg-muted/20 hover:bg-muted/35'"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop="onDrop"
        >
          <div class="min-w-0 space-y-0.5">
            <div class="text-xs font-medium text-foreground">拖入或上传{{ currentMeta.label }}</div>
            <div class="text-[11px] text-muted-foreground truncate">{{ currentMeta.hint }}</div>
          </div>
          <Button
            variant="brand"
            :disabled="uploading"
            @click="openFilePicker"
          >
            <Upload class="size-3.5" />
            {{ uploading ? '处理中' : '上传素材' }}
          </Button>
          <input
            ref="fileInputRef"
            type="file"
            class="hidden"
            multiple
            :accept="currentMeta.accept"
            @change="onInputChange"
          />
        </div>
      </div>

      <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="p-4">
          <Empty
            v-if="!currentList.length"
            :title="`暂无${currentMeta.label}`"
            description="上传后自动保存在本地，可在周表、歌单、航海海报和自我介绍卡中随时套用。"
            class="py-10"
          >
            <template #icon>
              <ImagePlus class="size-5 text-muted-foreground" />
            </template>
            <Button variant="outline" @click="openFilePicker">
              <Upload class="size-3.5" />
              选择本地图片
            </Button>
          </Empty>

          <div
            v-else
            class="grid grid-cols-2 gap-3"
          >
            <div
              v-for="asset in currentList"
              :key="asset.id"
              class="rounded-lg border border-border bg-card overflow-hidden flex flex-col group transition-colors hover:border-brand/50"
            >
              <button
                type="button"
                class="relative aspect-square w-full overflow-hidden border-0 p-2 cursor-pointer checkerboard-bg"
                :aria-label="pickerMode ? `选用 ${asset.name}` : `预览 ${asset.name}`"
                @click="pickerMode ? emit('pick', asset) : undefined"
              >
                <img
                  :src="asset.dataUrl"
                  :alt="asset.name"
                  class="w-full h-full object-contain"
                />
                <span class="absolute right-1.5 bottom-1.5 rounded bg-background/85 px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums border border-border/60">
                  {{ asset.width }}×{{ asset.height }}
                </span>
              </button>

              <div class="p-2.5 space-y-2 border-t border-border/60">
                <div v-if="editingId === asset.id" class="flex items-center gap-1">
                  <Input
                    v-model="editingName"
                    class="flex-1 min-w-0"
                    placeholder="素材名称"
                    @keyup.enter="commitRename(asset.id)"
                  />
                  <Button
                    variant="outline"
                    size="icon-xs"
                    aria-label="确认重命名"
                    @click="commitRename(asset.id)"
                  >
                    <Check class="size-3.5" />
                  </Button>
                </div>
                <div v-else class="flex items-center justify-between gap-1.5">
                  <span class="text-xs font-medium text-foreground truncate">{{ asset.name }}</span>
                  <div class="flex items-center gap-0.5 shrink-0">
                    <SimpleTooltip content="重命名">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="重命名素材"
                        @click="startRename(asset)"
                      >
                        <Pencil class="size-3" />
                      </Button>
                    </SimpleTooltip>
                    <Popconfirm
                      description="删除后使用该素材的草稿将不再显示该图片。"
                      confirm-text="删除"
                      variant="destructive"
                      @confirm="handleRemove(asset.id)"
                    >
                      <template #trigger>
                        <span class="inline-flex">
                          <SimpleTooltip content="删除素材">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              class="text-muted-foreground hover:text-destructive"
                              aria-label="删除素材"
                            >
                              <Trash2 class="size-3" />
                            </Button>
                          </SimpleTooltip>
                        </span>
                      </template>
                    </Popconfirm>
                  </div>
                </div>

                <div v-if="asset.palette" class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1">
                    <span
                      v-for="(hex, idx) in asset.palette.swatches"
                      :key="`${asset.id}-${idx}`"
                      class="size-4 rounded-full border border-black/15"
                      :style="{ backgroundColor: hex }"
                    />
                  </div>
                  <SimpleTooltip content="套用此素材色盘到当前工坊">
                    <Button
                      variant="ghost"
                      size="xs"
                      @click="emit('applyPalette', asset)"
                    >
                      <Palette class="size-3" />
                      取色
                    </Button>
                  </SimpleTooltip>
                </div>

                <div class="flex items-center gap-1.5">
                  <Button
                    v-if="pickerMode"
                    variant="brand"
                    class="flex-1"
                    @click="emit('pick', asset)"
                  >
                    {{ pickerLabel }}
                  </Button>
                  <Button
                    v-else
                    variant="outline"
                    class="flex-1"
                    :disabled="extractingId === asset.id"
                    @click="handleExtractPalette(asset)"
                  >
                    <Palette class="size-3.5" />
                    {{ extractingId === asset.id ? '提取中' : asset.palette ? '重新取色' : '提取色盘' }}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScrollArea>
    </SheetContent>
  </Sheet>
</template>

<style scoped>
.checkerboard-bg {
  background-color: #f4f4f5;
  background-image:
    linear-gradient(45deg, rgba(0, 0, 0, 0.06) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.06) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.06) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.06) 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}

:global(.dark) .checkerboard-bg {
  background-color: #1f2026;
  background-image:
    linear-gradient(45deg, rgba(255, 255, 255, 0.06) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(255, 255, 255, 0.06) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.06) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.06) 75%);
}
</style>
