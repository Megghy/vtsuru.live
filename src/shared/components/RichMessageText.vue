<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { computed } from 'vue'

import ExtractedLinksBar from '@/shared/components/ExtractedLinksBar.vue'
import { useMessageLinkActions } from '@/shared/composables/useMessageLinkActions'
import {
  type ExtractedLink,
  isPreviewableBiliLink,
  parseMessageLinks,
} from '@/shared/utils/messageLinks'

const props = withDefaults(
  defineProps<{
    text?: string | null
    /** 审核打码等场景下禁用内联与提取条交互 */
    disabled?: boolean
    /** 是否在正文下方渲染提取胶囊/视频微卡片条 */
    showLinksBar?: boolean
    /** 提取条紧凑样式（用于窄侧栏或工作台） */
    compactLinks?: boolean
    /** 透传给正文容器的额外 class（如 line-clamp-4、text-sm 等） */
    messageClass?: string
    /** 透传给正文容器的内联样式 */
    messageStyle?: Record<string, string>
  }>(),
  {
    text: '',
    disabled: false,
    showLinksBar: true,
    compactLinks: false,
    messageClass: '',
    messageStyle: undefined,
  },
)

const { openLinkInPreview, openLinkExternal, getResolvedLinkHref } = useMessageLinkActions()

const parsed = computed(() => parseMessageLinks(props.text))

function onInlineLinkClick(link: ExtractedLink) {
  if (props.disabled) return
  if (isPreviewableBiliLink(link)) {
    void openLinkInPreview(link)
  } else {
    void openLinkExternal(getResolvedLinkHref(link))
  }
}
</script>

<template>
  <div class="rich-message-text space-y-2 min-w-0">
    <div
      class="whitespace-pre-wrap break-words"
      :class="messageClass"
      :style="messageStyle"
    >
      <template v-if="disabled || parsed.links.length === 0">
        {{ text }}
      </template>
      <template v-else>
        <template
          v-for="(seg, idx) in parsed.segments"
          :key="idx"
        >
          <template v-if="seg.type === 'text'">
            {{ seg.text }}
          </template>
          <button
            v-else-if="isPreviewableBiliLink(seg.link)"
            type="button"
            class="inline items-center gap-0.5 px-1 py-0.5 rounded bg-pink-500/12 text-pink-600 dark:text-pink-400 hover:bg-pink-500/20 hover:underline underline-offset-2 border-0 font-inherit leading-none text-left break-all cursor-pointer align-baseline transition-colors"
            @click.stop="onInlineLinkClick(seg.link)"
          >
            <Play class="inline size-3 mr-0.5 -mt-0.5 fill-current" />
            <span>{{ seg.text }}</span>
          </button>
          <a
            v-else
            :href="seg.link.href"
            target="_blank"
            rel="noopener noreferrer"
            class="text-sky-600 dark:text-sky-400 underline decoration-sky-500/45 hover:decoration-sky-500 underline-offset-2 break-all transition-colors"
            @click.prevent.stop="onInlineLinkClick(seg.link)"
          >
            {{ seg.text }}
          </a>
        </template>
      </template>
    </div>

    <slot name="after-message" />

    <ExtractedLinksBar
      v-if="showLinksBar && !disabled && parsed.links.length > 0"
      :links="parsed.links"
      :compact="compactLinks"
    />
  </div>
</template>
