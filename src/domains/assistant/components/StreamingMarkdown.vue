<script setup lang="ts">
import * as smd from 'streaming-markdown'
import { onBeforeUnmount, ref, watch } from 'vue'

import { copyToClipboard } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    content: string
    streaming?: boolean
  }>(),
  {
    streaming: false,
  },
)

const root = ref<HTMLElement | null>(null)
const hrefProtocols = ['http:', 'https:', 'mailto:'] as const
const srcProtocols = ['http:', 'https:'] as const

let parser: smd.Parser | null = null
let rendered = ''
let ended = false
const copyTimers = new Set<number>()

function resolveUrl(value: string, protocols: readonly string[]) {
  try {
    const url = new URL(value, window.location.href)
    return protocols.includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

function normalizeLanguage(value: string) {
  const lang = value.trim().replace(/^language-/i, '')
  return /^[\w#+.-]{1,40}$/.test(lang) ? `language-${lang}` : null
}

function applyAttribute(data: smd.Default_Renderer_Data, type: smd.Attr, value: string) {
  const node = data.nodes[data.index]

  if (type === smd.Attr.Href && node instanceof HTMLAnchorElement) {
    const href = resolveUrl(value, hrefProtocols)
    if (!href) return
    node.href = href
    node.target = '_blank'
    node.rel = 'noopener noreferrer nofollow'
    return
  }

  if (type === smd.Attr.Src && node instanceof HTMLImageElement) {
    const src = resolveUrl(value, srcProtocols)
    if (!src) return
    node.src = src
    node.loading = 'lazy'
    node.decoding = 'async'
    node.referrerPolicy = 'no-referrer'
    return
  }

  if (type === smd.Attr.Lang) {
    const lang = normalizeLanguage(value)
    if (lang) node.className = lang
    return
  }

  if (type === smd.Attr.Checked && node instanceof HTMLInputElement) {
    node.checked = true
    node.setAttribute('checked', '')
    return
  }

  if (type === smd.Attr.Start && node instanceof HTMLOListElement) {
    const start = Number.parseInt(value, 10)
    if (Number.isFinite(start) && start > 0) node.start = start
  }
}

/** 流式结束后给代码块补齐语言标签与一键复制按钮 */
function enhanceCodeBlocks() {
  const el = root.value
  if (!el) return
  const pres = el.querySelectorAll('pre')
  for (const pre of pres) {
    if (pre.parentElement?.classList.contains('smd-code-wrap')) continue

    const code = pre.querySelector('code')
    const langMatch = code?.className.match(/language-([\w#+.-]+)/)
    const lang = langMatch?.[1] ?? 'code'

    const wrap = document.createElement('div')
    wrap.className = 'smd-code-wrap'

    const bar = document.createElement('div')
    bar.className = 'smd-code-bar'

    const langSpan = document.createElement('span')
    langSpan.className = 'smd-code-lang'
    langSpan.textContent = lang

    const copyBtn = document.createElement('button')
    copyBtn.type = 'button'
    copyBtn.className = 'smd-code-copy'
    copyBtn.textContent = '复制'
    copyBtn.addEventListener('click', () => {
      const text = code?.textContent ?? pre.textContent ?? ''
      if (!text) return
      copyToClipboard(text)
      copyBtn.textContent = '已复制'
      copyBtn.dataset.copied = 'true'
      const timer = window.setTimeout(() => {
        copyTimers.delete(timer)
        copyBtn.textContent = '复制'
        delete copyBtn.dataset.copied
      }, 1500)
      copyTimers.add(timer)
    })

    bar.append(langSpan, copyBtn)
    pre.parentNode?.insertBefore(wrap, pre)
    wrap.append(bar, pre)
  }
}

function createParser() {
  const el = root.value
  if (!el) return

  el.replaceChildren()
  const renderer = smd.default_renderer(el)
  renderer.set_attr = applyAttribute
  parser = smd.parser(renderer)
  rendered = ''
  ended = false
}

function endParser() {
  if (!parser || ended) return
  smd.parser_end(parser)
  ended = true
  enhanceCodeBlocks()
}

function syncMarkdown() {
  if (!root.value) return
  if (!parser || ended || !props.content.startsWith(rendered)) createParser()
  if (!parser) return

  const delta = props.content.slice(rendered.length)
  if (delta) {
    smd.parser_write(parser, delta)
    rendered = props.content
  }

  if (!props.streaming) endParser()
}

watch(() => [props.content, props.streaming, root.value] as const, syncMarkdown, { immediate: true, flush: 'post' })

onBeforeUnmount(() => {
  for (const timer of copyTimers) window.clearTimeout(timer)
  copyTimers.clear()
  endParser()
})
</script>

<template>
  <div
    ref="root"
    class="streaming-markdown"
    :class="{ 'is-streaming': streaming }"
  />
</template>

<style scoped>
.streaming-markdown {
  display: block;
  color: inherit;
  font-size: 13.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.streaming-markdown :deep(*) {
  box-sizing: border-box;
}

.streaming-markdown :deep(p) {
  margin: 0 0 0.65em;
}

.streaming-markdown :deep(:last-child) {
  margin-bottom: 0;
}

.streaming-markdown :deep(h1),
.streaming-markdown :deep(h2),
.streaming-markdown :deep(h3),
.streaming-markdown :deep(h4),
.streaming-markdown :deep(h5),
.streaming-markdown :deep(h6) {
  margin: 0.9em 0 0.4em;
  color: inherit;
  font-weight: 650;
  line-height: 1.35;
}

.streaming-markdown :deep(h1) {
  font-size: 17px;
}
.streaming-markdown :deep(h2) {
  font-size: 15.5px;
}
.streaming-markdown :deep(h3) {
  font-size: 14.5px;
}
.streaming-markdown :deep(h4),
.streaming-markdown :deep(h5),
.streaming-markdown :deep(h6) {
  font-size: 13.5px;
}

.streaming-markdown :deep(ul),
.streaming-markdown :deep(ol) {
  margin: 0.3em 0 0.7em;
  padding-left: 1.4em;
}

.streaming-markdown :deep(li) {
  margin: 0.16em 0;
  padding-left: 0.1em;
}

.streaming-markdown :deep(li > input[type='checkbox']) {
  width: 14px;
  height: 14px;
  margin: 0 0.45em 0 -1.35em;
  vertical-align: -2px;
  accent-color: var(--brand, #23ade5);
}

.streaming-markdown :deep(blockquote) {
  margin: 0.6em 0;
  padding: 6px 12px;
  border-left: 3px solid var(--brand-tint, rgba(35, 173, 229, 0.3));
  border-radius: 0 8px 8px 0;
  background: var(--muted, rgba(128, 128, 128, 0.08));
  color: var(--muted-foreground, inherit);
}

.streaming-markdown :deep(a) {
  color: var(--brand, #23ade5);
  text-decoration: none;
}

.streaming-markdown :deep(a:hover) {
  text-decoration: underline;
}

.streaming-markdown :deep(code) {
  border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
  border-radius: 4px;
  background: var(--inset, var(--muted, rgba(128, 128, 128, 0.08)));
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-size: 0.9em;
}

.streaming-markdown :deep(:not(pre) > code) {
  padding: 0.1em 0.35em;
}

.streaming-markdown :deep(.smd-code-wrap) {
  margin: 0.7em 0;
  border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
  border-radius: 10px;
  overflow: hidden;
  background: var(--inset, var(--muted, rgba(128, 128, 128, 0.08)));
}

.streaming-markdown :deep(.smd-code-bar) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.14));
  background: var(--muted, rgba(128, 128, 128, 0.06));
  font-size: 11px;
  color: var(--muted-foreground);
}

.streaming-markdown :deep(.smd-code-lang) {
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  text-transform: lowercase;
}

.streaming-markdown :deep(.smd-code-copy) {
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

.streaming-markdown :deep(.smd-code-copy:hover) {
  color: var(--foreground);
  background: var(--accent, rgba(128, 128, 128, 0.12));
}

.streaming-markdown :deep(.smd-code-copy[data-copied='true']) {
  color: var(--brand, #23ade5);
}

.streaming-markdown :deep(.smd-code-wrap > pre) {
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.streaming-markdown :deep(pre) {
  max-width: 100%;
  margin: 0.7em 0;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
  border-radius: 10px;
  background: var(--inset, var(--muted, rgba(128, 128, 128, 0.08)));
  color: inherit;
  font-size: 12.5px;
  line-height: 1.6;
}

.streaming-markdown :deep(pre code) {
  display: block;
  min-width: max-content;
  padding: 0;
  border: 0;
  background: transparent;
}

.streaming-markdown :deep(table) {
  display: block;
  max-width: 100%;
  margin: 0.7em 0;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 12.5px;
}

.streaming-markdown :deep(th),
.streaming-markdown :deep(td) {
  padding: 6px 10px;
  border: 1px solid var(--border, rgba(128, 128, 128, 0.2));
  text-align: left;
}

.streaming-markdown :deep(th) {
  background: var(--muted, rgba(128, 128, 128, 0.08));
  font-weight: 600;
}

.streaming-markdown :deep(img) {
  display: block;
  max-width: 100%;
  max-height: 280px;
  margin: 0.55em 0;
  border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
  border-radius: 8px;
  object-fit: contain;
}

.streaming-markdown :deep(hr) {
  width: 100%;
  margin: 0.9em 0;
  border: 0;
  border-top: 1px solid var(--border, rgba(128, 128, 128, 0.2));
}

.streaming-markdown :deep(strong) {
  font-weight: 650;
}

.streaming-markdown :deep(equation-block) {
  display: block;
  margin: 0.55em 0;
}

.streaming-markdown.is-streaming :deep(> :last-child)::after {
  content: '';
  display: inline-block;
  width: 0.45em;
  height: 1em;
  margin-left: 2px;
  border-radius: 1px;
  background: var(--brand, #23ade5);
  vertical-align: -0.16em;
  animation: smd-caret 1.05s steps(1) infinite;
}

@keyframes smd-caret {
  0%,
  45% {
    opacity: 1;
  }
  50%,
  95% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}
</style>
