<script setup lang="ts">
import {
  Clock,
  Crown,
  ExternalLink,
  Film,
  Folder,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Package,
  Pause,
  Pin,
  Play,
  Repeat,
  ShieldCheck,
  Sparkles,
  Tag as TagIcon,
  Wrench,
  ZoomIn,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import type { ResponsePointGoodModel } from '@/api/client-types'
import {
  GoodsPreviewKind,
  GoodsSalePhase,
  GoodsStatus,
  GoodsTypes,
  type ResponseGoodsPreviewModel,
  VirtualKeySelectionMode,
} from '@/api/generated/model'
import { IMGUR_URL } from '@/shared/config'
import { formatClockTime, usePreviewAudioHub } from '@/shared/media-preview'
import { transformImageUrl } from '@/shared/services/imageTransform'
import { Badge } from '@/shared/ui/badge'
import { Card, CardContent, CardFooter } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { ImagePreview } from '@/shared/ui/image-preview'

const props = defineProps<{
  goods: ResponsePointGoodModel | undefined
  contentStyle?: string | undefined
  size?: 'small' | 'default'
  isManage?: boolean
  categoryLabel?: string
  clickable?: boolean
}>()

const emit = defineEmits<{
  select: [goods: ResponsePointGoodModel]
}>()

function onCardBodyClick() {
  if (props.clickable && props.goods) {
    emit('select', props.goods)
  }
}

const emptyCover = transformImageUrl(`${IMGUR_URL}None.png`, 'card')
const audioHub = usePreviewAudioHub()

const coverLoaded = ref(false)
const coverImgRef = ref<HTMLImageElement | null>(null)

watch(
  () => props.goods?.cover?.path ?? emptyCover,
  () => {
    coverLoaded.value = false
  },
)

watch(coverImgRef, (img) => {
  if (img?.complete && img.naturalWidth > 0) {
    coverLoaded.value = true
  }
})

function handleCoverLoad() {
  coverLoaded.value = true
}

function handleCoverError(onError?: () => void) {
  onError?.()
  coverLoaded.value = true
}

const allPreviews = computed<ResponseGoodsPreviewModel[]>(() => {
  const g = props.goods
  if (!g) return []
  const list: ResponseGoodsPreviewModel[] = [...(g.previews ?? [])]
  for (const sub of g.subItems ?? []) {
    if (sub.previews?.length) list.push(...sub.previews)
  }
  return list
})

const firstAudioPreview = computed(
  () => allPreviews.value.find((p) => p.kind === GoodsPreviewKind.Audio && Boolean(p.file?.path)) ?? null,
)
const hasVideoPreview = computed(() =>
  allPreviews.value.some((p) => p.kind === GoodsPreviewKind.Video || p.kind === GoodsPreviewKind.Bilibili),
)
const cardAudioId = computed(() => {
  const audio = firstAudioPreview.value
  if (!props.goods || !audio?.file?.id) return ''
  return `card-preview:${props.goods.id}:${audio.file.id}`
})
const isCardAudioActive = computed(() => Boolean(cardAudioId.value) && audioHub.activeId.value === cardAudioId.value)
const isCardAudioPlaying = computed(() => isCardAudioActive.value && audioHub.isPlaying.value)
const isCardAudioLoading = computed(() => isCardAudioActive.value && audioHub.isLoading.value)
const cardAudioProgressPct = computed(() => {
  if (!isCardAudioActive.value || audioHub.duration.value <= 0) return 0
  return Math.min(100, (audioHub.currentTime.value / audioHub.duration.value) * 100)
})

function toggleCardAudio() {
  const audio = firstAudioPreview.value
  if (!audio?.file?.path || !cardAudioId.value) return
  void audioHub.toggle(cardAudioId.value, audio.file.path)
}

onBeforeUnmount(() => {
  if (cardAudioId.value && audioHub.activeId.value === cardAudioId.value) {
    audioHub.stop(cardAudioId.value)
  }
})

const hasSubItems = computed(() => (props.goods?.subItems?.length ?? 0) > 0)
const subItems = computed(() => props.goods?.subItems ?? [])
const availableSubItemCount = computed(() => subItems.value.filter((s) => s.count == null || s.count > 0).length)

const isSoldOut = computed(() => {
  if (!props.goods) return false
  if (!hasSubItems.value) return props.goods.count === 0
  return subItems.value.length > 0 && subItems.value.every((s) => s.count === 0)
})

const salePhase = computed(() => props.goods?.salePhase ?? GoodsSalePhase.Active)

const isGrantOnly = computed(() => Boolean(props.goods?.grantOnly || props.goods?.setting?.grantOnly))
const isShowGrantOnlyInShop = computed(
  () => isGrantOnly.value && Boolean(props.goods?.showGrantOnlyInShop || props.goods?.setting?.showGrantOnlyInShop),
)

const isOnDiscount = computed(() => {
  const g = props.goods
  if (!g?.isOnDiscount || isGrantOnly.value) return false
  return (g.originalPrice ?? g.price) > g.price
})

const priceMin = computed(() => {
  if (!props.goods) return 0
  if (!hasSubItems.value) return props.goods.price
  const list = subItems.value.map((s) => s.price)
  return list.length ? Math.min(...list) : props.goods.price
})

const priceMax = computed(() => {
  if (!props.goods) return 0
  if (!hasSubItems.value) return props.goods.price
  const list = subItems.value.map((s) => s.price)
  return list.length ? Math.max(...list) : props.goods.price
})

const priceRangeText = computed(() => {
  if (!props.goods) return ''
  if (!hasSubItems.value) return props.goods.price > 0 ? String(props.goods.price) : '免费'
  if (priceMin.value <= 0 && priceMax.value <= 0) return '免费'
  return priceMin.value === priceMax.value ? `${priceMin.value}` : `${priceMin.value}~${priceMax.value}`
})

const originalPriceRangeText = computed(() => {
  const g = props.goods
  if (!g) return ''
  if (!hasSubItems.value) return String(g.originalPrice ?? g.price)
  const originals = subItems.value.map((s) => s.originalPrice ?? s.price)
  if (!originals.length) return String(g.originalPrice ?? g.price)
  const min = Math.min(...originals)
  const max = Math.max(...originals)
  return min === max ? `${min}` : `${min}~${max}`
})

const discountRatioLabel = computed(() => {
  const g = props.goods
  if (!g || !isOnDiscount.value) return ''
  const orig = g.originalPrice ?? 0
  if (orig <= 0) return '特惠'
  if (g.price <= 0) return '限免'
  const fold = Number(((g.price / orig) * 10).toFixed(1))
  return fold > 0 && fold < 10 ? `${fold}折` : '特惠'
})

const typeMeta = computed(() => {
  switch (props.goods?.type) {
    case GoodsTypes.Physical:
      return { label: '实物', icon: Package }
    case GoodsTypes.Service:
      return { label: '服务', icon: Wrench }
    default:
      return { label: '虚拟', icon: Sparkles }
  }
})

const guardLevelLabel = computed(() => {
  switch (props.goods?.allowGuardLevel) {
    case 1:
      return '总督专属'
    case 2:
      return '提督专属'
    case 3:
      return '舰长专属'
    default:
      return ''
  }
})

const virtualKeyCount = computed(() => props.goods?.virtualKeys?.length ?? 0)
const isVirtualKeyPoolEnabled = computed(
  () =>
    props.goods?.type === GoodsTypes.Virtual &&
    props.goods.keySelectionMode !== undefined &&
    props.goods.keySelectionMode !== VirtualKeySelectionMode.None,
)
const isVirtualKeyLowStock = computed(
  () =>
    Boolean(props.isManage) &&
    isVirtualKeyPoolEnabled.value &&
    props.goods?.status !== GoodsStatus.Discontinued &&
    virtualKeyCount.value < 5,
)

function formatShortTime(ts?: number | null) {
  if (!ts) return ''
  try {
    const d = new Date(ts)
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const hh = String(d.getHours()).padStart(2, '0')
    const min = String(d.getMinutes()).padStart(2, '0')
    return `${mm}-${dd} ${hh}:${min}`
  } catch {
    return ''
  }
}

const scheduleBadgeText = computed(() => {
  const g = props.goods
  if (!g) return ''
  if (salePhase.value === GoodsSalePhase.NotStarted && g.saleStartTime) {
    return `${formatShortTime(g.saleStartTime)} 开售`
  }
  if (salePhase.value === GoodsSalePhase.Ended) {
    return '售卖已结束'
  }
  if (isOnDiscount.value && g.discountEndTime) {
    return `特惠至 ${formatShortTime(g.discountEndTime)}`
  }
  if (g.saleEndTime) {
    return `限售至 ${formatShortTime(g.saleEndTime)}`
  }
  return ''
})
</script>

<template>
  <Empty
    v-if="!goods"
    description="已失效"
    class="empty-state py-8"
  />
  <Card
    v-else
    class="goods-card group min-w-0 overflow-hidden bg-card/95 border-border/80 shadow-xs hover:border-primary/45 hover:shadow-md flex flex-col justify-between"
    :class="{ 'is-pinned ring-1 ring-primary/35': goods.isPinned }"
    :style="props.contentStyle"
  >
    <!-- 封面区域（干净角标，不再底部大图压黑遮罩） -->
    <div class="cover-wrapper relative w-full aspect-[16/10] overflow-hidden bg-muted/40 border-b border-border/50">
      <ImagePreview
        v-if="goods.cover?.path"
        :src="goods.cover.path"
        :file-id="goods.cover.id"
        :is-public="true"
        fallback-transform="card"
        :alt="goods.name"
        wrapper-class="block size-full"
      >
        <template #default="{ open, thumbSrc, onError }">
          <button
            type="button"
            class="relative block size-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :aria-label="`放大查看 ${goods.name}`"
            @click="open()"
          >
            <img
              ref="coverImgRef"
              :src="thumbSrc || undefined"
              :alt="goods.name"
              loading="lazy"
              referrerpolicy="no-referrer"
              class="goods-cover-img w-full h-full object-cover"
              :class="coverLoaded ? 'opacity-100 scale-100 group-hover:scale-[1.04]' : 'opacity-0 scale-[1.03]'"
              @load="handleCoverLoad"
              @error="handleCoverError(onError)"
            />
            <span
              class="pointer-events-none absolute bottom-2 right-2 size-6 rounded-full bg-black/60 text-white flex-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 transition-[opacity,transform] duration-200 shadow-xs"
            >
              <ZoomIn class="size-3.5" />
            </span>
          </button>
        </template>
      </ImagePreview>
      <img
        v-else
        ref="coverImgRef"
        :src="emptyCover"
        :alt="goods.name"
        loading="lazy"
        referrerpolicy="no-referrer"
        class="goods-cover-img w-full h-full object-cover"
        :class="coverLoaded ? 'opacity-100 scale-100 group-hover:scale-[1.04]' : 'opacity-0 scale-[1.03]'"
        @load="handleCoverLoad"
        @error="handleCoverError()"
      />

      <!-- 售罄或停售遮罩 -->
      <div
        v-if="isSoldOut"
        class="sold-out-mask pointer-events-none absolute inset-0 bg-black/55 backdrop-blur-[1px] flex-center"
      >
        <span
          class="sold-out-text text-white font-semibold text-xs px-2.5 py-1 rounded-md bg-black/75 border border-white/20"
        >
          {{ isGrantOnly ? '已发完' : '已售完' }}
        </span>
      </div>
      <div
        v-else-if="salePhase === GoodsSalePhase.Ended"
        class="pointer-events-none absolute inset-0 bg-black/45 flex-center"
      >
        <span class="text-white font-semibold text-xs px-2.5 py-1 rounded-md bg-black/75 border border-white/20">
          售卖已结束
        </span>
      </div>

      <!-- 左上角：类型 + 限时/置顶状态（按卡片圆角动态内缩，避免大圆角弧线挤压角标） -->
      <div class="pointer-events-none absolute top-[clamp(8px,calc(var(--radius)*0.42),14px)] left-[clamp(8px,calc(var(--radius)*0.42),14px)] flex items-center gap-1 flex-wrap max-w-[78%]">
        <span
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-background/85 backdrop-blur-xs text-[10px] font-medium text-foreground border border-border/60 shadow-2xs"
        >
          <component
            :is="typeMeta.icon"
            class="size-2.5 text-muted-foreground"
          />
          {{ typeMeta.label }}
        </span>

        <span
          v-if="isGrantOnly"
          class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-brand text-primary-foreground text-[10px] font-medium shadow-2xs"
        >
          仅限发放
        </span>

        <span
          v-if="isManage && isShowGrantOnlyInShop"
          class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-background/90 backdrop-blur-xs text-foreground text-[10px] font-medium border border-border/70 shadow-2xs"
        >
          公开展示
        </span>

        <span
          v-if="isOnDiscount"
          class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-600/95 text-white text-[10px] font-semibold shadow-2xs"
        >
          {{ discountRatioLabel }}
        </span>
        <span
          v-else-if="salePhase === GoodsSalePhase.NotStarted"
          class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-600/95 text-white text-[10px] font-medium shadow-2xs"
        >
          <Clock class="size-2.5" />
          即将开售
        </span>
      </div>

      <!-- 右上角：置顶与预警 -->
      <div class="pointer-events-none absolute top-[clamp(8px,calc(var(--radius)*0.42),14px)] right-[clamp(8px,calc(var(--radius)*0.42),14px)] flex items-center gap-1">
        <div
          v-if="isVirtualKeyLowStock"
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-destructive text-destructive-foreground text-[10px] font-medium shadow-2xs"
          title="启用卡密自动发放的商品剩余卡密不足 5 个"
        >
          <KeyRound class="size-2.5" />
          <span>卡密余 {{ virtualKeyCount }}</span>
        </div>
        <div
          v-if="goods.isPinned"
          class="pin-badge size-6 rounded-full bg-primary text-primary-foreground flex-center shadow-xs"
          title="置顶商品"
        >
          <Pin
            class="size-3.5 fill-current"
          />
        </div>
      </div>

      <!-- 左下角：就地音频试听按钮 / 视频试看角标 -->
      <div
        v-if="firstAudioPreview || hasVideoPreview"
        class="absolute bottom-[clamp(8px,calc(var(--radius)*0.42),14px)] left-[clamp(8px,calc(var(--radius)*0.42),14px)] flex items-center gap-1.5 z-10"
      >
        <button
          v-if="firstAudioPreview"
          type="button"
          :aria-label="isCardAudioPlaying ? `暂停试听 ${goods.name}` : `试听 ${goods.name}`"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium shadow-sm backdrop-blur-md border transition-colors cursor-pointer"
          :class="
            isCardAudioPlaying
              ? 'bg-primary text-primary-foreground border-primary/80'
              : 'bg-black/68 hover:bg-black/80 text-white border-white/20'
          "
          @click.stop="toggleCardAudio"
        >
          <Loader2
            v-if="isCardAudioLoading"
            class="size-3 animate-spin shrink-0"
          />
          <Pause
            v-else-if="isCardAudioPlaying"
            class="size-3 shrink-0"
          />
          <Play
            v-else
            class="size-3 shrink-0 fill-current"
          />
          <span>
            <template v-if="isCardAudioPlaying">
              {{ formatClockTime(audioHub.currentTime.value) }}
            </template>
            <template v-else>
              试听<template v-if="allPreviews.length > 1"> · {{ allPreviews.length }}</template>
            </template>
          </span>
        </button>

        <span
          v-else-if="hasVideoPreview"
          class="pointer-events-none inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/68 backdrop-blur-md text-white text-[10px] font-medium border border-white/20 shadow-xs"
        >
          <Film class="size-2.5" />
          <span>含试看<template v-if="allPreviews.length > 1"> · {{ allPreviews.length }}</template></span>
        </span>
      </div>

      <!-- 就地试听底部进度细条 -->
      <div
        v-if="isCardAudioActive && cardAudioProgressPct > 0"
        class="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-black/25 z-10"
      >
        <div
          class="h-full bg-primary"
          :style="{ width: `${cardAudioProgressPct}%` }"
        />
      </div>
    </div>

    <!-- 卡片主体 -->
    <CardContent
      class="card-content p-3.5 space-y-2 flex-1 min-w-0 text-xs"
      :class="{ 'cursor-pointer': props.clickable }"
      @click="onCardBodyClick"
    >
      <!-- 标题 + 库存 -->
      <div class="header-row-container flex items-start justify-between gap-2">
        <strong
          class="goods-title font-semibold text-foreground text-sm leading-snug line-clamp-1 flex-1 min-w-0"
          :title="goods.name"
        >
          {{ goods.name }}
        </strong>
        <span
          class="stock-badge text-[10px] font-mono px-1.5 py-0.5 rounded-md shrink-0 font-medium"
          :class="isSoldOut ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'"
        >
          <template v-if="isSoldOut">{{ isGrantOnly ? '已发完' : '缺货' }}</template>
          <template v-else-if="hasSubItems">
            {{ isGrantOnly ? `${subItems.length} 款` : `${availableSubItemCount} 选` }}
          </template>
          <template v-else-if="goods.count && goods.count > 0">余 {{ goods.count }}</template>
          <template v-else>无限</template>
        </span>
      </div>

      <!-- 价格区（高对比排版，支持舰长免兑/限时折扣原价对比；仅定向发放时隐藏积分价格） -->
      <div class="flex items-baseline justify-between gap-2">
        <div
          v-if="isGrantOnly"
          class="text-xs font-medium text-brand"
        >
          {{
            isManage
              ? isShowGrantOnlyInShop
                ? '仅定向发放 · 公开展示中'
                : '仅定向发放 · 不在公开商城展示'
              : '仅限定向发放 · 不可积分兑换'
          }}
        </div>
        <div
          v-else
          class="price-pill flex items-baseline gap-1.5 min-w-0"
        >
          <template v-if="goods.canFreeBuy && priceMax > 0">
            <span
              class="price-highlight text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400"
            >
              免费
            </span>
            <span class="price-original text-[11px] font-mono tabular-nums text-muted-foreground line-through">
              {{ originalPriceRangeText }} 积分
            </span>
          </template>
          <template v-else-if="isOnDiscount">
            <span class="price-current text-base font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {{ priceRangeText }}
            </span>
            <span
              v-if="priceRangeText !== '免费'"
              class="text-[11px] text-rose-600/80 dark:text-rose-400/80 font-medium"
            >
              积分
            </span>
            <span class="price-original text-[11px] font-mono tabular-nums text-muted-foreground line-through">
              {{ originalPriceRangeText }}
            </span>
          </template>
          <template v-else>
            <span class="price-current text-base font-bold font-mono tabular-nums text-primary">
              {{ priceRangeText }}
            </span>
            <span
              v-if="priceRangeText !== '免费'"
              class="text-[11px] text-muted-foreground font-medium"
            >
              积分
            </span>
          </template>
        </div>

        <span
          v-if="!isGrantOnly && scheduleBadgeText"
          class="inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0"
        >
          <Clock class="size-2.5" />
          {{ scheduleBadgeText }}
        </span>
      </div>

      <!-- 描述 -->
      <p
        class="description-text text-xs text-muted-foreground line-clamp-2 leading-relaxed m-0 min-h-[2.25rem]"
        :title="goods.description || ''"
      >
        {{ goods.description || '暂无描述' }}
      </p>

      <!-- 精简元信息徽章行（前后台共用清晰图标语法，彻底告别 2x2 灰块与 emoji） -->
      <div class="tags-row flex items-center gap-1 flex-wrap pt-0.5">
        <Badge
          v-if="categoryLabel"
          variant="secondary"
          size="xs"
          class="gap-1 bg-primary/10 text-primary border-0 max-w-full"
        >
          <Folder class="size-2.5 shrink-0" />
          <span class="truncate">{{ categoryLabel }}</span>
        </Badge>

        <Badge
          v-if="!isGrantOnly && (goods.hasGuardFreePrivilege || goods.canFreeBuy)"
          variant="secondary"
          size="xs"
          class="gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-0"
        >
          <Crown class="size-2.5" />
          {{ goods.canFreeBuy ? '舰长免费' : '舰长福利' }}
        </Badge>

        <Badge
          v-if="!isGrantOnly && guardLevelLabel"
          variant="secondary"
          size="xs"
          class="gap-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 border-0"
        >
          <ShieldCheck class="size-2.5" />
          {{ guardLevelLabel }}
        </Badge>

        <Badge
          v-if="!isGrantOnly && !goods.isAllowRebuy"
          variant="secondary"
          size="xs"
          class="gap-1 bg-muted text-muted-foreground border-0"
        >
          <Lock class="size-2.5" />
          限换1次
        </Badge>
        <Badge
          v-else-if="!isGrantOnly && isManage && goods.maxBuyCount > 1"
          variant="secondary"
          size="xs"
          class="gap-1 bg-muted text-muted-foreground border-0"
        >
          <Repeat class="size-2.5" />
          单次上限 {{ goods.maxBuyCount }}
        </Badge>

        <Badge
          v-if="isManage && isVirtualKeyPoolEnabled"
          :variant="isVirtualKeyLowStock ? 'destructive' : 'outline'"
          size="xs"
          class="gap-1 font-mono"
        >
          <KeyRound class="size-2.5" />
          密钥 {{ virtualKeyCount }}
        </Badge>

        <Badge
          v-if="isManage && goods.type === GoodsTypes.Physical && goods.collectUrl"
          variant="outline"
          size="xs"
          class="gap-1 text-muted-foreground"
        >
          <ExternalLink class="size-2.5" />
          站外收集
        </Badge>

        <Badge
          v-if="hasSubItems"
          variant="outline"
          size="xs"
          class="gap-1 text-muted-foreground"
        >
          <Layers class="size-2.5" />
          {{ subItems.length }} 款式
        </Badge>

        <Badge
          v-for="tag in goods.tags?.slice(0, isManage ? 2 : 4)"
          :key="tag"
          variant="outline"
          size="xs"
          class="gap-1 text-muted-foreground"
        >
          <TagIcon class="size-2.5" />
          {{ tag }}
        </Badge>
      </div>
    </CardContent>

    <!-- 页脚插槽 -->
    <CardFooter
      v-if="$slots.footer"
      class="px-3.5 pb-3.5 pt-0 flex-col items-stretch"
    >
      <slot name="footer" />
    </CardFooter>
  </Card>
</template>

<style scoped>
.goods-card {
  transition:
    transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 200ms ease;
}

.goods-card:hover {
  transform: translateY(-2px);
}

.goods-cover-img {
  transition:
    opacity 320ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

@media (prefers-reduced-motion: reduce) {
  .goods-card,
  .goods-cover-img {
    transition: none;
  }

  .goods-card:hover {
    transform: none;
  }
}
</style>
