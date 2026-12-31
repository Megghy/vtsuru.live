import { generate, parse, walk } from 'css-tree'
import type { CssNode, Selector } from 'css-tree'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, toValue, watch } from 'vue'

import type { CustomHtmlAsset } from '../block/customHtmlContract'
import { decodeCssEscapes, inspectCustomCss } from '../block/customHtmlRuntime'
import type { UserPagesSettings } from '../types'

const ROOT_ATTR_NAMES = new Set([
  'data-theme',
  'data-vtsuru-page',
  'data-vtsuru-slug',
  'data-vtsuru-live',
  'data-vtsuru-preview',
  'data-site-template',
  'data-shell-mode',
])

const KEYFRAME_PREFIX = 'vtsuru-u-'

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

function isRootAnchoredNode(node: CssNode): boolean {
  if (isRootSelectorNode(node)) return true
  if (node.type === 'ClassSelector') {
    return decodeCssEscapes(node.name) === 'page-root'
  }
  if (node.type === 'AttributeSelector') {
    const attrName = decodeCssEscapes(node.name.name).toLowerCase()
    if (ROOT_ATTR_NAMES.has(attrName)) return true
    if (attrName === 'data-vtsuru-part' && node.value) {
      const val =
        node.value.type === 'String'
          ? decodeCssEscapes(node.value.value)
          : node.value.type === 'Identifier'
            ? decodeCssEscapes(node.value.name)
            : ''
      return val.toLowerCase() === 'root'
    }
  }
  return false
}

function getFirstCompoundEnd(nodes: CssNode[]): number {
  let idx = 0
  while (idx < nodes.length && nodes[idx].type === 'WhiteSpace') idx += 1
  while (idx < nodes.length && nodes[idx].type !== 'WhiteSpace' && nodes[idx].type !== 'Combinator') {
    idx += 1
  }
  return idx
}

function hasEscapingRootSiblingCombinator(selector: Selector): boolean {
  const nodes = selector.children.toArray()
  for (let i = 0; i < nodes.length; i++) {
    if (!isRootAnchoredNode(nodes[i])) continue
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

function scopeLeadingSelector(selector: Selector, scopeSelector: string): string {
  const nodes = selector.children.toArray()
  const firstIdx = nodes.findIndex((n) => n.type !== 'WhiteSpace')
  if (firstIdx < 0) return scopeSelector

  const first = nodes[firstIdx]
  if (isRootSelectorNode(first)) {
    const rest = nodes.slice(firstIdx + 1).map((n) => generate(n)).join('')
    return `${scopeSelector}${rest}`
  }

  const compoundEnd = getFirstCompoundEnd(nodes)
  const compound = nodes.slice(firstIdx, compoundEnd)
  const trailing = nodes.slice(compoundEnd).map((n) => generate(n)).join('')

  const pageRootIdx = compound.findIndex(
    (n) => n.type === 'ClassSelector' && decodeCssEscapes(n.name) === 'page-root',
  )
  if (pageRootIdx >= 0) {
    const replaced = compound
      .map((n, idx) => (idx === pageRootIdx ? scopeSelector : generate(n)))
      .join('')
    return `${replaced}${trailing}`
  }

  if (compound.some((n) => isRootAnchoredNode(n))) {
    if (first.type === 'TypeSelector') {
      const afterType = compound.slice(1).map((n) => generate(n)).join('')
      return `${generate(first)}${scopeSelector}${afterType}${trailing}`
    }
    const compoundCss = compound.map((n) => generate(n)).join('')
    return `${scopeSelector}${compoundCss}${trailing}`
  }

  const raw = generate(selector).trim()
  return `${scopeSelector} ${raw}`
}

function collectDeclaredKeyframes(ast: CssNode, target: Set<string>) {
  walk(ast, {
    enter(node) {
      if (node.type !== 'Atrule' || !node.prelude) return
      if (decodeCssEscapes(node.name).toLowerCase() !== 'keyframes') return
      walk(node.prelude, (inner) => {
        if (inner.type === 'Identifier') {
          const name = decodeCssEscapes(inner.name)
          if (name && !name.startsWith(KEYFRAME_PREFIX)) target.add(name)
        } else if (inner.type === 'String') {
          const name = decodeCssEscapes(inner.value)
          if (name && !name.startsWith(KEYFRAME_PREFIX)) target.add(name)
        }
      })
    },
  })
}

export function scopeCustomCss(
  css: string,
  scopeSelector: string,
  options?: { keyframeNames?: ReadonlySet<string> },
): string {
  if (!css.trim() || !scopeSelector.trim()) return css
  let ast: CssNode
  try {
    ast = parse(css, { parseValue: true, parseCustomProperty: true })
  } catch {
    return ''
  }

  const keyframeNames = new Set<string>(options?.keyframeNames ?? [])
  collectDeclaredKeyframes(ast, keyframeNames)

  const nonScopedAtruleRules = new Set<CssNode>()
  let rejected = false

  walk(ast, {
    enter(node) {
      if (rejected) return
      if (node.type === 'Raw') {
        rejected = true
        return
      }
      if (node.type === 'Atrule' && node.block) {
        const name = decodeCssEscapes(node.name).toLowerCase()
        if (name === 'keyframes' || name === 'property') {
          walk(node.block, (inner) => {
            if (inner.type === 'Rule') nonScopedAtruleRules.add(inner)
          })
          if (name === 'keyframes' && node.prelude) {
            walk(node.prelude, (inner) => {
              if (inner.type === 'Identifier') {
                const kf = decodeCssEscapes(inner.name)
                if (keyframeNames.has(kf)) inner.name = `${KEYFRAME_PREFIX}${kf}`
              } else if (inner.type === 'String') {
                const kf = decodeCssEscapes(inner.value)
                if (keyframeNames.has(kf)) inner.value = `${KEYFRAME_PREFIX}${kf}`
              }
            })
          }
        }
      }
      if (node.type === 'Declaration' && keyframeNames.size > 0) {
        const prop = decodeCssEscapes(node.property).toLowerCase()
        if (prop === 'animation' || prop === 'animation-name') {
          walk(node.value, (inner) => {
            if (inner.type === 'Identifier') {
              const kf = decodeCssEscapes(inner.name)
              if (keyframeNames.has(kf)) inner.name = `${KEYFRAME_PREFIX}${kf}`
            } else if (inner.type === 'String') {
              const kf = decodeCssEscapes(inner.value)
              if (keyframeNames.has(kf)) inner.value = `${KEYFRAME_PREFIX}${kf}`
            }
          })
        }
      }
      if (node.type === 'Rule' && !nonScopedAtruleRules.has(node)) {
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
          const scoped = scopeLeadingSelector(selector, scopeSelector)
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

export interface ScopedCustomCssPart {
  label: string
  css: string | undefined
}

export interface ScopedCustomCssResult {
  scopedCss: string
  issues: string[]
}

export function buildScopedUserCustomCssParts(
  parts: ScopedCustomCssPart[],
  scopeSelector: string,
  assets?: CustomHtmlAsset[],
): ScopedCustomCssResult {
  const validParts: Array<{ label: string; css: string }> = []
  const issues: string[] = []
  const sharedKeyframes = new Set<string>()
  for (const part of parts) {
    const raw = part.css?.trim()
    if (!raw) continue
    const result = inspectCustomCss(raw, assets, { target: 'host' })
    if (result.issues.length || !result.css) {
      issues.push(...result.issues.map((item) => `${part.label}:${item.line}:${item.column} ${item.message}`))
      continue
    }
    validParts.push({ label: part.label, css: result.css })
    try {
      collectDeclaredKeyframes(parse(result.css, { parseValue: false }), sharedKeyframes)
    } catch {
      // ignore; scopeCustomCss handles parse errors fail-closed
    }
  }
  const cssOutputs: string[] = []
  for (const part of validParts) {
    const scoped = scopeSelector ? scopeCustomCss(part.css, scopeSelector, { keyframeNames: sharedKeyframes }) : part.css
    if (scoped) {
      cssOutputs.push(scoped)
    } else {
      issues.push(`${part.label}:1:1 样式规则因作用域或选择器语法限制未能生效`)
    }
  }
  return { scopedCss: cssOutputs.join('\n'), issues }
}

export function useScopedUserCustomCss(
  scopeSelector: string,
  cssParts: MaybeRefOrGetter<ScopedCustomCssPart[] | string | undefined>,
  options?: {
    assets?: MaybeRefOrGetter<CustomHtmlAsset[] | undefined>
    datasetKey?: 'vtsuruUserCustomCss' | 'vtsuruBuilderCustomCssPreview'
  },
) {
  const active = ref(true)
  const compiled = computed(() => {
    const raw = toValue(cssParts)
    const parts: ScopedCustomCssPart[] = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? [{ label: 'customCss', css: raw }]
        : []
    return buildScopedUserCustomCssParts(parts, scopeSelector, toValue(options?.assets))
  })
  const scopedCss = computed(() => compiled.value.scopedCss)
  const issues = computed(() => compiled.value.issues)
  let element: HTMLStyleElement | null = null

  function sync(value: string) {
    element?.remove()
    element = null
    if (!value || typeof document === 'undefined') return
    element = document.createElement('style')
    const key = options?.datasetKey ?? 'vtsuruUserCustomCss'
    element.dataset[key] = scopeSelector
    element.textContent = value
    document.head.appendChild(element)
  }

  watch([scopedCss, active], ([value, isActive]) => sync(isActive ? value : ''), { immediate: true })
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    active.value = false
  })
  onBeforeUnmount(() => sync(''))

  return { scopedCss, issues }
}

const CSS_VAR_NAME_RE = /^--[a-zA-Z0-9_-]+$/

/**
 * 将模板/主题默认 CSS 变量写入 `@layer vtsuru-template`，避免内联 style 压过用户自定义 CSS 中的 `:root { --primary: ... }`。
 */
export function useLayeredThemeVars(
  scopeSelector: string,
  vars: MaybeRefOrGetter<Record<string, string | undefined>>,
  datasetKey = 'vtsuruThemeDefaults',
) {
  const active = ref(true)
  const cssText = computed(() => {
    const entries = Object.entries(toValue(vars) ?? {}).filter(
      ([k, v]) => CSS_VAR_NAME_RE.test(k) && typeof v === 'string' && v.trim().length > 0,
    )
    if (!entries.length) return ''
    const decls = entries.map(([k, v]) => `${k}:${v}`).join(';')
    return `@layer vtsuru-template{${scopeSelector}{${decls}}}`
  })
  let element: HTMLStyleElement | null = null

  function sync(value: string) {
    element?.remove()
    element = null
    if (!value || typeof document === 'undefined') return
    element = document.createElement('style')
    element.dataset[datasetKey] = scopeSelector
    element.textContent = value
    const firstUserStyle = document.head.querySelector('style[data-vtsuru-user-custom-css], style[data-vtsuru-builder-custom-css-preview]')
    if (firstUserStyle) document.head.insertBefore(element, firstUserStyle)
    else document.head.appendChild(element)
  }

  watch([cssText, active], ([value, isActive]) => sync(isActive ? value : ''), { immediate: true })
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    active.value = false
  })
  onBeforeUnmount(() => sync(''))
}

export function usePublicUserCustomCss(
  settings: Readonly<Ref<UserPagesSettings | null>>,
  scopeSelector: string,
  pageCss?: MaybeRefOrGetter<string | undefined>,
) {
  return useScopedUserCustomCss(
    scopeSelector,
    () => [
      { label: 'global', css: settings.value?.customCss },
      { label: 'page', css: toValue(pageCss) },
    ],
    {
      assets: () => settings.value?.customCssAssets,
      datasetKey: 'vtsuruUserCustomCss',
    },
  )
}
