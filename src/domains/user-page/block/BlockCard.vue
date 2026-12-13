<script setup lang="ts">
import type { ComputedRef, CSSProperties, InjectionKey } from 'vue'
import { computed, inject, provide } from 'vue'

import { provideThemeScope, type ThemeStyle } from '@/shared/config/theme/scope'

const UnbackgroundedBlockKey: InjectionKey<ComputedRef<boolean>> = Symbol('vtsuru-unbackgrounded-block')

const props = withDefaults(
  defineProps<{
    contentStyle?: string | CSSProperties
    headerStyle?: string | CSSProperties
    footerStyle?: string | CSSProperties
    wrapStyle?: string | CSSProperties
    framed?: boolean
    backgrounded?: boolean
    borderTitle?: string
    borderTitleAlign?: 'left' | 'center' | 'right'
  }>(),
  {
    framed: true,
    backgrounded: true,
    borderTitleAlign: 'left',
  },
)

const resolvedContentStyle = computed<string | CSSProperties>(() => {
  return props.contentStyle ?? { padding: 'var(--vtsuru-page-spacing)' }
})
const hasContentPadding = computed(() => {
  if (props.contentStyle === undefined) return true
  if (typeof props.contentStyle === 'string') {
    return !/\bpadding\s*:\s*0(?:px|rem|em|%)?\s*(?:;|$)/i.test(props.contentStyle)
  }
  const pad = props.contentStyle.padding
  return pad !== 0 && pad !== '0' && pad !== '0px'
})
const isUnframed = computed(() => props.framed === false)
const isUnbackgrounded = computed(() => props.backgrounded === false)
const parentIsUnbackgrounded = inject(
  UnbackgroundedBlockKey,
  computed(() => false),
)
provide(UnbackgroundedBlockKey, isUnbackgrounded)

// 可见卡片且内容区存在内边距时，将槽内 --radius 自动下沉为同心内层圆角，
// 避免内嵌子卡/Alert 继承外层 32px 大圆角；Portal 浮层经 cardStyle 仍保留外层 --radius。
const contentRadiusScope = computed<CSSProperties | undefined>(() => {
  if ((isUnframed.value && isUnbackgrounded.value) || !hasContentPadding.value) return undefined
  return { '--radius': 'var(--radius-inner, var(--radius-control))' } as CSSProperties
})

const cardStyle = computed<ThemeStyle>(() =>
  isUnbackgrounded.value
    ? {}
    : {
        '--foreground': 'var(--card-foreground)',
        '--muted-foreground': 'color-mix(in srgb, var(--card-foreground) 75%, transparent)',
        '--muted': 'var(--secondary)',
        ...(parentIsUnbackgrounded.value
          ? {
              '--primary': 'var(--vtsuru-card-primary)',
              '--primary-foreground': 'var(--vtsuru-card-primary-foreground)',
              '--brand': 'var(--vtsuru-card-primary)',
              '--brand-foreground': 'var(--vtsuru-card-primary-foreground)',
            }
          : {}),
      },
)

// 无底区块直接渲染在页面画布上：仅在 DOM 节点重映射画布文字/主色，不写入 provideThemeScope，
// 避免弹窗/浮层（使用 --popover 底色）继承画布文字色导致对比反转。
const unbackgroundedDomStyle = computed<ThemeStyle>(() =>
  isUnbackgrounded.value
    ? {
        '--foreground': 'var(--vtsuru-page-text)',
        '--muted-foreground': 'var(--vtsuru-page-text-muted)',
        '--primary': 'var(--vtsuru-page-primary)',
        '--primary-foreground': 'var(--vtsuru-page-primary-foreground)',
        '--brand': 'var(--vtsuru-page-primary)',
        '--brand-foreground': 'var(--vtsuru-page-primary-foreground)',
      }
    : {},
)

provideThemeScope(cardStyle)

const borderTitleText = computed(() => (typeof props.borderTitle === 'string' ? props.borderTitle.trim() : ''))
const showBorderTitle = computed(() => !isUnframed.value && borderTitleText.value.length > 0)
const borderTitleAlignClass = computed(() => {
  const v = props.borderTitleAlign
  if (v === 'center') return 'align-center'
  if (v === 'right') return 'align-right'
  return 'align-left'
})
</script>

<template>
  <div
    class="vtsuru-block-card relative flex flex-col h-full min-w-0 rounded-[var(--radius)] bg-card border shadow-[var(--ui-shadow,none)] overflow-hidden backdrop-blur-[var(--user-page-card-blur,12px)]"
    :data-site-surface="isUnframed || isUnbackgrounded ? undefined : 'card'"
    :class="{
      'text-foreground': isUnbackgrounded,
      'text-card-foreground': !isUnbackgrounded,
      'overflow-visible': showBorderTitle,
      '!border-0 !shadow-none': isUnframed,
      '!bg-transparent !shadow-none backdrop-blur-none': isUnbackgrounded,
    }"
    :style="[props.wrapStyle, cardStyle, unbackgroundedDomStyle]"
  >
    <div
      v-if="showBorderTitle"
      class="absolute top-0 left-0 right-0 z-[3] pointer-events-none flex -translate-y-1/2"
      :class="{
        'justify-start pl-[var(--vtsuru-page-spacing,14px)]': borderTitleAlignClass === 'align-left',
        'justify-center': borderTitleAlignClass === 'align-center',
        'justify-end pr-[var(--vtsuru-page-spacing,14px)]': borderTitleAlignClass === 'align-right',
      }"
    >
      <span
        class="relative inline-block text-xs leading-none text-foreground font-semibold tracking-wide opacity-90 [text-shadow:0_1px_0_rgba(0,0,0,0.12)]"
      >
        {{ borderTitleText }}
      </span>
    </div>
    <div
      v-if="$slots.header || $slots['header-extra']"
      class="flex-between p-[var(--vtsuru-page-spacing)] border-b border-border"
      :style="props.headerStyle"
    >
      <div class="flex-1 min-w-0">
        <slot name="header" />
      </div>
      <div
        v-if="$slots['header-extra']"
        class="shrink-0 ml-2"
      >
        <slot name="header-extra" />
      </div>
    </div>
    <div
      class="min-w-0 flex-1"
      :style="[resolvedContentStyle, contentRadiusScope]"
    >
      <slot />
    </div>
    <div
      v-if="$slots.footer"
      class="p-[var(--vtsuru-page-spacing)] border-t border-border"
      :style="props.footerStyle"
    >
      <slot name="footer" />
    </div>
  </div>
</template>
