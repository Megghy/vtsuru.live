<script setup lang="ts">
import {
  ExternalLink,
  Globe,
  Info,
  Loader2,
  Play,
  Radio,
  Sparkles,
  Timer,
  User,
} from 'lucide-vue-next'
import { computed } from 'vue'

import { useMessageLinkActions } from '@/shared/composables/useMessageLinkActions'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import {
  type ExtractedLink,
  extractMessageLinks,
  isPreviewableBiliLink,
} from '@/shared/utils/messageLinks'
import { formatVideoDuration, normalizeBiliCoverUrl } from '@/shared/utils/videoCollect'

const props = withDefaults(
  defineProps<{
    /** 可直接传入原始消息文本或已提取的链接数组 */
    text?: string | null
    links?: ExtractedLink[]
    disabled?: boolean
    compact?: boolean
  }>(),
  {
    text: undefined,
    links: undefined,
    disabled: false,
    compact: false,
  },
)

const {
  resolvingKeyMap,
  lookupResolved,
  resolveLinkVideoInfo,
  openLinkInPreview,
  openLinkExternal,
  getResolvedLinkHref,
} = useMessageLinkActions()

const resolvedLinks = computed<ExtractedLink[]>(() => {
  if (props.links) return props.links
  return extractMessageLinks(props.text)
})

function isResolving(link: ExtractedLink): boolean {
  return Boolean(resolvingKeyMap[link.key])
}

function effectivePage(link: ExtractedLink): number {
  if (!link.needsResolve) return link.page ?? 1
  const info = lookupResolved(link)
  return link.page ?? info?.page ?? 1
}

function effectiveStartTime(link: ExtractedLink): number | undefined {
  if (!link.needsResolve) return link.startTime
  const info = lookupResolved(link)
  return link.startTime ?? info?.startTime ?? undefined
}

function handlePreview(link: ExtractedLink) {
  if (props.disabled) return
  void openLinkInPreview(link)
}

function handleFetchInfo(link: ExtractedLink) {
  if (props.disabled) return
  void resolveLinkVideoInfo(link)
}

function handleOpenExternal(link: ExtractedLink) {
  if (props.disabled) return
  void openLinkExternal(getResolvedLinkHref(link))
}
</script>

<template>
  <div
    v-if="resolvedLinks.length > 0 && !disabled"
    class="extracted-links-bar flex flex-wrap items-center gap-1.5"
    @click.stop
  >
    <template
      v-for="link in resolvedLinks"
      :key="link.key"
    >
      <!-- B 站视频 / 短链：已解析出元信息后展示精致微卡片 -->
      <div
        v-if="isPreviewableBiliLink(link) && lookupResolved(link)"
        class="group inline-flex items-center gap-2 rounded-md border border-border/80 bg-muted/35 hover:border-primary/40 hover:bg-muted/60 transition-colors max-w-full overflow-hidden"
        :class="compact ? 'p-1 pr-1.5 sm:max-w-[280px]' : 'p-1.5 pr-2 sm:max-w-[360px]'"
      >
        <button
          type="button"
          class="flex items-center gap-2 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm"
          @click="handlePreview(link)"
        >
          <div
            class="relative shrink-0 rounded overflow-hidden bg-muted flex-center"
            :class="compact ? 'w-14 aspect-video' : 'w-20 aspect-video'"
          >
            <img
              v-if="lookupResolved(link)?.cover"
              :src="normalizeBiliCoverUrl(lookupResolved(link)?.cover)"
              :alt="lookupResolved(link)?.title || link.label"
              referrerpolicy="no-referrer"
              loading="lazy"
              class="size-full object-cover"
            />
            <Play
              v-else
              class="size-4 text-muted-foreground"
            />
            <span
              class="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex-center"
            >
              <Play class="size-4 text-white fill-white" />
            </span>
            <span
              v-if="(lookupResolved(link)?.duration ?? 0) > 0"
              class="absolute right-0.5 bottom-0.5 px-1 rounded bg-black/70 text-[10px] leading-tight text-white font-mono tabular-nums"
            >
              {{ formatVideoDuration(lookupResolved(link)!.duration) }}
            </span>
          </div>

          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="text-xs font-medium text-foreground truncate leading-snug">
              {{ lookupResolved(link)?.title || link.label }}
            </div>
            <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground leading-tight">
              <span
                v-if="lookupResolved(link)?.ownerName"
                class="truncate max-w-[110px]"
              >
                {{ lookupResolved(link)?.ownerName }}
              </span>
              <span class="font-mono text-[10px] opacity-80">
                {{ lookupResolved(link)?.bvid || link.label }}
              </span>
              <Badge
                v-if="effectivePage(link) > 1"
                variant="secondary"
                size="xs"
                class="tabular-nums"
              >
                P{{ effectivePage(link) }}
              </Badge>
              <Badge
                v-if="effectiveStartTime(link)"
                variant="secondary"
                size="xs"
                class="gap-0.5 font-mono tabular-nums"
              >
                <Timer class="size-2.5" />
                {{ formatVideoDuration(effectiveStartTime(link)!) }}
              </Badge>
            </div>
          </div>
        </button>

        <SimpleTooltip content="在哔哩哔哩打开">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="在哔哩哔哩打开"
            @click="handleOpenExternal(link)"
          >
            <ExternalLink class="size-3.5" />
          </Button>
        </SimpleTooltip>
      </div>

      <!-- B 站视频 / 短链：默认紧凑胶囊，零初始网络请求 -->
      <div
        v-else-if="isPreviewableBiliLink(link)"
        class="inline-flex items-center rounded-md border border-pink-500/25 bg-pink-500/8 hover:border-pink-500/45 transition-colors max-w-full"
      >
        <SimpleTooltip :content="link.needsResolve ? `解析并预览 ${link.label}` : `站内播放 ${link.label}`">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-pink-600 dark:text-pink-400 bg-transparent border-0 cursor-pointer min-w-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-l-md"
            :disabled="isResolving(link)"
            @click="handlePreview(link)"
          >
            <Loader2
              v-if="isResolving(link)"
              class="size-3 shrink-0 animate-spin"
            />
            <Play
              v-else
              class="size-3 shrink-0 fill-current"
            />
            <span class="font-mono truncate max-w-[150px]">{{ link.label }}</span>
            <span
              v-if="effectivePage(link) > 1"
              class="px-1 rounded bg-pink-500/15 text-[10px] font-mono tabular-nums shrink-0"
            >
              P{{ effectivePage(link) }}
            </span>
            <span
              v-if="effectiveStartTime(link)"
              class="inline-flex items-center gap-0.5 px-1 rounded bg-pink-500/15 text-[10px] font-mono tabular-nums shrink-0"
            >
              <Timer class="size-2.5" />
              {{ formatVideoDuration(effectiveStartTime(link)!) }}
            </span>
          </button>
        </SimpleTooltip>

        <span class="w-px h-3.5 bg-pink-500/20 shrink-0" />

        <SimpleTooltip content="加载视频标题与封面">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="text-pink-600/80 dark:text-pink-400/80 hover:text-pink-600 dark:hover:text-pink-300 shrink-0"
            :disabled="isResolving(link)"
            aria-label="加载视频标题与封面"
            @click="handleFetchInfo(link)"
          >
            <Info class="size-3" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="在哔哩哔哩打开">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="text-pink-600/80 dark:text-pink-400/80 hover:text-pink-600 dark:hover:text-pink-300 shrink-0"
            aria-label="在哔哩哔哩打开"
            @click="handleOpenExternal(link)"
          >
            <ExternalLink class="size-3" />
          </Button>
        </SimpleTooltip>
      </div>

      <!-- B 站空间 / 直播间 / 动态 -->
      <SimpleTooltip
        v-else-if="link.kind === 'bili-space' || link.kind === 'bili-live' || link.kind === 'bili-dynamic'"
        :content="link.href"
      >
        <a
          :href="link.href"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-sky-500/25 bg-sky-500/8 hover:border-sky-500/45 text-[11px] font-medium text-sky-600 dark:text-sky-400 no-underline transition-colors max-w-full"
          @click.prevent="handleOpenExternal(link)"
        >
          <User
            v-if="link.kind === 'bili-space'"
            class="size-3 shrink-0"
          />
          <Radio
            v-else-if="link.kind === 'bili-live'"
            class="size-3 shrink-0"
          />
          <Sparkles
            v-else
            class="size-3 shrink-0"
          />
          <span class="truncate max-w-[200px]">{{ link.label }}</span>
          <ExternalLink class="size-3 shrink-0 opacity-75" />
        </a>
      </SimpleTooltip>

      <!-- 普通外链：完整展示域名防伪装，悬浮查看完整 URL -->
      <SimpleTooltip
        v-else
        :content="`打开外部链接：${link.href}`"
      >
        <a
          :href="link.href"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/80 bg-muted/40 hover:border-primary/40 hover:bg-muted/70 text-[11px] text-foreground/90 no-underline transition-colors max-w-full"
          @click.prevent="handleOpenExternal(link)"
        >
          <Globe class="size-3 shrink-0 text-muted-foreground" />
          <span class="truncate max-w-[220px]">{{ link.label }}</span>
          <ExternalLink class="size-3 shrink-0 text-muted-foreground" />
        </a>
      </SimpleTooltip>
    </template>
  </div>
</template>
