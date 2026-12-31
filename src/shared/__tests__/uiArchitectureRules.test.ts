// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  NodeTypes,
  type AttributeNode,
  type DirectiveNode,
  type ElementNode,
  type RootNode,
  type TemplateChildNode,
} from '@vue/compiler-dom'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SRC_DIR = path.join(ROOT_DIR, 'src')

function walkFiles(dir: string, exts: Set<string>, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'generated' || entry.name === '__tests__') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkFiles(full, exts, out)
    } else if (exts.has(path.extname(entry.name)) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.spec.ts')) {
      out.push(full)
    }
  }
  return out
}

function toRel(filePath: string): string {
  return path.relative(SRC_DIR, filePath).replaceAll('\\', '/')
}

interface ParsedVueFile {
  rel: string
  raw: string
  templateAst: RootNode | null
  styles: string[]
}

const ALL_VUE_FILES = walkFiles(SRC_DIR, new Set(['.vue']))
const ALL_TS_FILES = walkFiles(SRC_DIR, new Set(['.ts']))

const PARSED_VUES: ParsedVueFile[] = ALL_VUE_FILES.map((filePath) => {
  const raw = fs.readFileSync(filePath, 'utf8')
  const { descriptor } = parseSfc(raw, { filename: filePath, pad: false, ignoreEmpty: true })
  return {
    rel: toRel(filePath),
    raw,
    templateAst: descriptor.template?.ast ?? null,
    styles: descriptor.styles.map((s) => s.content),
  }
})

function visitElements(
  node: RootNode | ElementNode | TemplateChildNode,
  visitor: (el: ElementNode, ancestors: ElementNode[]) => void,
  ancestors: ElementNode[] = [],
) {
  if (node.type === NodeTypes.ROOT) {
    for (const child of node.children) visitElements(child, visitor, ancestors)
    return
  }
  if (node.type === NodeTypes.ELEMENT) {
    visitor(node, ancestors)
    const nextAncestors = [...ancestors, node]
    for (const child of node.children) visitElements(child, visitor, nextAncestors)
    return
  }
  if (node.type === NodeTypes.IF) {
    for (const branch of node.branches) {
      for (const child of branch.children) visitElements(child, visitor, ancestors)
    }
    return
  }
  if (node.type === NodeTypes.FOR) {
    for (const child of node.children) visitElements(child, visitor, ancestors)
  }
}

function getStaticAttr(el: ElementNode, name: string): AttributeNode | undefined {
  return el.props.find((p): p is AttributeNode => p.type === NodeTypes.ATTRIBUTE && p.name === name)
}

function getBoundProp(el: ElementNode, name: string): DirectiveNode | undefined {
  return el.props.find(
    (p): p is DirectiveNode =>
      p.type === NodeTypes.DIRECTIVE &&
      p.name === 'bind' &&
      p.arg?.type === NodeTypes.SIMPLE_EXPRESSION &&
      p.arg.content === name,
  )
}

const NATIVE_HTML_TAGS_FOR_TITLE = new Set([
  'div',
  'span',
  'button',
  'a',
  'p',
  'img',
  'svg',
  'input',
  'label',
  'li',
  'td',
  'th',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'small',
  'code',
  // Shared UI primitives that fall through `title` as a native HTML tooltip attribute
  'Button',
  'Badge',
  'Tag',
])

const BASE_SIZE_SM_COMPONENTS = new Set(['Button', 'Input', 'SelectTrigger', 'TabsList', 'ToggleGroup', 'Switch', 'NumberField'])
const POPPER_TRIGGER_COMPONENTS = new Set(['PopoverTrigger', 'DropdownMenuTrigger', 'TooltipTrigger'])
const TOOLTIP_ANCESTOR_COMPONENTS = new Set(['SimpleTooltip', 'Tooltip', 'TooltipTrigger'])
const ALLOWED_NATIVE_INPUT_TYPES = new Set(['file', 'hidden', 'color', 'range', 'checkbox', 'radio'])

const SCROLLBAR_WHITELIST = new Set(['app/App.vue'])
const CUSTOM_RELAY_VAR_WHITELIST = new Set([
  'app/layouts/OBSLayout.vue',
  'apps/client/pages/danmaku-window/ClientDanmakuWindow.vue',
])
const LAYOUT_TRANSITION_WHITELIST = new Set(['app/layouts/UserLayout.vue'])

import nativeTitleRatchet from './nativeTitleRatchet.json'
import tooltipProviderRatchet from './tooltipProviderRatchet.json'

const NATIVE_TITLE_RATCHET: Record<string, number> = nativeTitleRatchet
const TOOLTIP_PROVIDER_RATCHET: Record<string, number> = tooltipProviderRatchet

describe('UI architecture & style invariants', () => {
  it('actually traverses Vue template ASTs across the repository', () => {
    let totalElements = 0
    for (const file of PARSED_VUES) {
      if (!file.templateAst) continue
      visitElements(file.templateAst, () => {
        totalElements++
      })
    }
    expect(PARSED_VUES.length).toBeGreaterThan(500)
    expect(totalElements).toBeGreaterThan(5000)
  })

  it('forbids new native HTML title / :title attributes (ratchet baseline for legacy files)', () => {
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (file.rel.startsWith('shared/ui/') || !file.templateAst) continue
      const hits: string[] = []
      visitElements(file.templateAst, (el) => {
        if (!NATIVE_HTML_TAGS_FOR_TITLE.has(el.tag)) return
        if (getStaticAttr(el, 'title') || getBoundProp(el, 'title')) {
          hits.push(`${file.rel}:${el.loc.start.line} <${el.tag} title=...>`)
        }
      })
      const allowed = NATIVE_TITLE_RATCHET[file.rel] ?? 0
      if (hits.length > allowed) {
        violations.push(`${file.rel}: found ${hits.length} native title attrs (allowed ${allowed}): ${hits.join(', ')}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('forbids nesting PopoverTrigger / DropdownMenuTrigger inside SimpleTooltip / Tooltip / TooltipTrigger', () => {
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (file.rel.startsWith('shared/ui/') || !file.templateAst) continue
      visitElements(file.templateAst, (el, ancestors) => {
        if (!POPPER_TRIGGER_COMPONENTS.has(el.tag)) return
        if (el.tag === 'TooltipTrigger') {
          if (ancestors.some((a) => a.tag === 'SimpleTooltip')) {
            violations.push(`${file.rel}:${el.loc.start.line} <${el.tag}> inside <SimpleTooltip>`)
          }
          return
        }
        const insideTooltip = ancestors.some((a) => TOOLTIP_ANCESTOR_COMPONENTS.has(a.tag))
        if (insideTooltip) {
          violations.push(`${file.rel}:${el.loc.start.line} <${el.tag}> inside Tooltip ancestor`)
        }
      })
    }
    expect(violations).toEqual([])
  })

  it('forbids new redundant <TooltipProvider> wrappers outside App.vue (ratchet baseline)', () => {
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (file.rel === 'app/App.vue' || file.rel.startsWith('shared/ui/') || !file.templateAst) continue
      const hits: string[] = []
      visitElements(file.templateAst, (el) => {
        if (el.tag === 'TooltipProvider') {
          hits.push(`${file.rel}:${el.loc.start.line}`)
        }
      })
      const allowed = TOOLTIP_PROVIDER_RATCHET[file.rel] ?? 0
      if (hits.length > allowed) {
        violations.push(`${file.rel}: found ${hits.length} <TooltipProvider> (allowed ${allowed})`)
      }
    }
    expect(violations).toEqual([])
  })

  it('forbids h-7 / h-8 / text-xs size patches and redundant size="sm" on default-sm base controls', () => {
    const violations: string[] = []
    const heightPatchRe = /(?:^|\s)(?:h-7|h-8)(?:\s|$)/
    const textXsPatchRe = /(?:^|\s)text-xs(?:\s|$)/
    for (const file of PARSED_VUES) {
      if (file.rel.startsWith('shared/ui/') || !file.templateAst) continue
      visitElements(file.templateAst, (el) => {
        if (!BASE_SIZE_SM_COMPONENTS.has(el.tag)) return
        const classContent = getStaticAttr(el, 'class')?.value?.content ?? ''
        const sizeVal = getStaticAttr(el, 'size')?.value?.content
        const variantVal = getStaticAttr(el, 'variant')?.value?.content
        if (heightPatchRe.test(classContent)) {
          violations.push(`${file.rel}:${el.loc.start.line} <${el.tag} class="${classContent}">`)
        }
        const isUnstyledInlineButton =
          el.tag === 'Button' && (sizeVal === 'none' || variantVal === 'link' || /\bh-auto\b/.test(classContent))
        if (!isUnstyledInlineButton && textXsPatchRe.test(classContent)) {
          violations.push(`${file.rel}:${el.loc.start.line} <${el.tag} class="${classContent}">`)
        }
        if (sizeVal === 'sm') {
          violations.push(`${file.rel}:${el.loc.start.line} <${el.tag} size="sm"> (sm is already the default)`)
        }
      })
    }
    expect(violations).toEqual([])
  })

  it('forbids raw native <select> and text/number <input> in manage & client apps', () => {
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (!file.rel.startsWith('apps/manage/') && !file.rel.startsWith('apps/client/')) continue
      if (!file.templateAst) continue
      visitElements(file.templateAst, (el) => {
        if (el.tag === 'select') {
          violations.push(`${file.rel}:${el.loc.start.line} raw <select>`)
        } else if (el.tag === 'input') {
          const typeAttr = getStaticAttr(el, 'type')?.value?.content?.toLowerCase()
          if (!typeAttr || !ALLOWED_NATIVE_INPUT_TYPES.has(typeAttr)) {
            violations.push(`${file.rel}:${el.loc.start.line} raw <input type="${typeAttr ?? 'text'}">`)
          }
        }
      })
    }
    expect(violations).toEqual([])
  })

  it('forbids manual ::-webkit-scrollbar rules outside App.vue (use scrollbar-thin / no-scrollbar)', () => {
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (SCROLLBAR_WHITELIST.has(file.rel)) continue
      if (file.styles.some((css) => css.includes('::-webkit-scrollbar'))) {
        violations.push(file.rel)
      }
    }
    expect(violations).toEqual([])
  })

  it('forbids legacy naive-ui / @nuxt/ui imports and removed CSS theme variables', () => {
    const legacyImportRe = /\bfrom\s+['"](?:naive-ui|@nuxt\/ui)(?:\/|['"])/
    const removedVarRe = /--(?:vtsuru-block-|vtsuru-surface-|vtsuru-fg\b|vtsuru-bg-muted\b|text-color-2\b|n-[a-z])/
    const violations: string[] = []

    for (const file of PARSED_VUES) {
      if (legacyImportRe.test(file.raw)) violations.push(`${file.rel}: legacy UI import`)
      if (removedVarRe.test(file.raw)) violations.push(`${file.rel}: removed legacy CSS variable`)
    }
    for (const filePath of ALL_TS_FILES) {
      const rel = toRel(filePath)
      const raw = fs.readFileSync(filePath, 'utf8')
      if (legacyImportRe.test(raw)) violations.push(`${rel}: legacy UI import`)
      if (removedVarRe.test(raw)) violations.push(`${rel}: removed legacy CSS variable`)
    }
    expect(violations).toEqual([])
  })

  it('forbids custom --*-fg / --*-bg / --*-border relay CSS variable declarations in general views', () => {
    const relayVarRe = /^\s*--[a-z0-9-]+-(?:fg|bg|border)\s*:/m
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (CUSTOM_RELAY_VAR_WHITELIST.has(file.rel)) continue
      if (file.styles.some((css) => relayVarRe.test(css))) {
        violations.push(file.rel)
      }
    }
    expect(violations).toEqual([])
  })

  it('forbids layout-thrashing width/height/margin CSS transitions', () => {
    const layoutTransitionClassRe = /\btransition-(?:width|height|margin)\b/
    const layoutTransitionCssRe = /\btransition(?:-property)?\s*:[^;]*(?<![a-z-])(?:width|height|margin(?:-(?:top|right|bottom|left))?)(?![a-z-])/
    const violations: string[] = []
    for (const file of PARSED_VUES) {
      if (LAYOUT_TRANSITION_WHITELIST.has(file.rel)) continue
      if (file.templateAst) {
        visitElements(file.templateAst, (el) => {
          const classAttr = getStaticAttr(el, 'class')?.value?.content
          if (classAttr && layoutTransitionClassRe.test(classAttr)) {
            violations.push(`${file.rel}:${el.loc.start.line} ${classAttr}`)
          }
        })
      }
      if (file.styles.some((css) => layoutTransitionCssRe.test(css))) {
        violations.push(`${file.rel}: <style> layout-property transition`)
      }
    }
    expect(violations).toEqual([])
  })

  it('keeps components.json and UnoCSS theme config consistent with actual files', () => {
    const componentsJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'components.json'), 'utf8')) as {
      tailwind?: { css?: string }
    }
    if (componentsJson.tailwind?.css) {
      expect(fs.existsSync(path.join(ROOT_DIR, componentsJson.tailwind.css))).toBe(true)
    }
    const unoConfig = fs.readFileSync(path.join(ROOT_DIR, 'uno.config.ts'), 'utf8')
    for (const token of ['flex-center', 'flex-between', 'scrollbar-thin', 'h-control-xs', 'h-control-sm', 'h-control-default', 'h-control-lg']) {
      expect(unoConfig).toContain(token)
    }
  })

  it('compiles arbitrary container-query variants in proper cascade order and maps rounded-inner', async () => {
    const { createGenerator } = await import('unocss')
    const { default: unoConfig } = await import('../../../uno.config')
    const generator = await createGenerator(unoConfig)
    const { css } = await generator.generate(
      'rounded-inner grid grid-cols-3 @max-[380px]:grid-cols-1 @max-[640px]:grid-cols-2 @[max-width:480px]:p-3 @min-[720px]:order-1 @max-[50%]:grid-cols-1',
      { preflights: false },
    )
    expect(css).toContain('var(--radius-inner')
    expect(css).toContain('@container (max-width: 640px)')
    expect(css).toContain('@container (max-width: 380px)')
    expect(css).toContain('@container (max-width: 480px)')
    expect(css).toContain('@container (min-width: 720px)')
    expect(css).not.toContain('max-width: 50%')
    expect(css.indexOf('@container (max-width: 640px)')).toBeLessThan(css.indexOf('@container (max-width: 380px)'))
  })
})
