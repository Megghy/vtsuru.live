import { generate, parse, walk } from 'css-tree'
import type { CssNode, Selector } from 'css-tree'
import type { Ref } from 'vue'
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'

import { decodeCssEscapes, inspectCustomCss } from '../block/customHtmlRuntime'
import type { UserPagesSettings } from '../types'

function isRootSelectorNode(node: CssNode): boolean {
  if (node.type === 'TypeSelector') {
    const name = decodeCssEscapes(node.name).toLowerCase()
    return name === 'html' || name === 'body'
  }
  if (node.type === 'PseudoClassSelector') {
    return decodeCssEscapes(node.name).toLowerCase() === 'root'
  }
  return false
}

function hasEscapingRootSiblingCombinator(selector: Selector): boolean {
  const nodes = selector.children.toArray()
  for (let i = 0; i < nodes.length; i++) {
    if (!isRootSelectorNode(nodes[i])) continue
    for (let j = i + 1; j < nodes.length; j++) {
      const next = nodes[j]
      if (next.type === 'WhiteSpace') continue
      if (next.type === 'Combinator') {
        if (next.name === '+' || next.name === '~') return true
        break
      }
    }
  }
  return false
}

function hasLeadingRootNode(selector: Selector): boolean {
  for (const node of selector.children) {
    if (node.type === 'WhiteSpace') continue
    return isRootSelectorNode(node)
  }
  return false
}

function replaceLeadingRootWithScope(selector: Selector, scopeSelector: string): string {
  const nodes = selector.children.toArray()
  const firstIdx = nodes.findIndex((n) => n.type !== 'WhiteSpace')
  if (firstIdx < 0) return scopeSelector
  const rest = nodes.slice(firstIdx + 1).map((n) => generate(n)).join('')
  return `${scopeSelector}${rest}`
}

export function scopeCustomCss(css: string, scopeSelector: string): string {
  if (!css.trim() || !scopeSelector.trim()) return css
  let ast: CssNode
  try {
    ast = parse(css, { parseValue: true, parseCustomProperty: true })
  } catch {
    return ''
  }

  const keyframeRules = new Set<CssNode>()
  let rejected = false

  walk(ast, {
    enter(node) {
      if (rejected) return
      if (node.type === 'Raw') {
        rejected = true
        return
      }
      if (node.type === 'Atrule' && decodeCssEscapes(node.name).toLowerCase() === 'keyframes' && node.block) {
        walk(node.block, (inner) => {
          if (inner.type === 'Rule') keyframeRules.add(inner)
        })
      }
      if (node.type === 'Rule' && !keyframeRules.has(node)) {
        if (node.prelude.type !== 'SelectorList') {
          rejected = true
          return
        }
        node.prelude.children.forEach((selector) => {
          if (rejected) return
          if (selector.type !== 'Selector' || hasEscapingRootSiblingCombinator(selector)) {
            rejected = true
            return
          }
          const raw = generate(selector).trim()
          const scoped = hasLeadingRootNode(selector)
            ? replaceLeadingRootWithScope(selector, scopeSelector)
            : `${scopeSelector} ${raw}`
          try {
            const replacement = parse(scoped, { context: 'selector' })
            if (replacement.type !== 'Selector') {
              rejected = true
              return
            }
            let hasRaw = false
            walk(replacement, (n) => {
              if (n.type === 'Raw') hasRaw = true
            })
            if (hasRaw) {
              rejected = true
              return
            }
            selector.children = replacement.children
          } catch {
            rejected = true
          }
        })
      }
    },
  })

  return rejected ? '' : generate(ast)
}

export function usePublicUserCustomCss(
  settings: Readonly<Ref<UserPagesSettings | null>>,
  scopeSelector = '.video-collect-page',
) {
  const active = ref(true)
  const css = computed(() => {
    const value = settings.value?.customCss
    if (typeof value !== 'string' || !value.trim()) return ''
    const result = inspectCustomCss(value)
    if (result.issues.length || !result.css) return ''
    return scopeSelector ? scopeCustomCss(result.css, scopeSelector) : result.css
  })
  let element: HTMLStyleElement | null = null

  function sync(value: string) {
    element?.remove()
    element = null
    if (!value) return
    element = document.createElement('style')
    element.dataset.vtsuruUserCustomCss = 'true'
    element.textContent = value
    document.head.appendChild(element)
  }

  watch([css, active], ([value, isActive]) => sync(isActive ? value : ''), { immediate: true })
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    active.value = false
  })
  onBeforeUnmount(() => sync(''))
}
