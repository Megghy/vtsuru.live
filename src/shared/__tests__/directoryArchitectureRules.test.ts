// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'

import { parseSync } from 'oxc-parser'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../', import.meta.url))
const legacyDirs = ['components', 'composables', 'types', 'svgs', 'store', 'apps/user-page', 'apps/assistant', 'apps/layouts']
const legacyIconScope = '@vicons'
const sourcePattern = /\.(?:[cm]?[jt]s|[jt]sx|vue|md)$/
const testPattern = /(?:^|\/)(?:__tests__|__mocks__)\/|\.(?:test|spec)\.[^/]+$/

interface ScriptBlock {
  content: string
  lang: 'ts' | 'tsx' | 'js' | 'jsx'
}

function walkSourceFiles(dir: string, relPrefix = '', out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      if (rel === 'api/generated') continue
      walkSourceFiles(`${dir}/${entry.name}`, rel, out)
    } else if (sourcePattern.test(entry.name)) {
      out.push(rel)
    }
  }
  return out
}

// Extract top-level <script> blocks without building full Vue template ASTs.
function extractVueScripts(source: string): ScriptBlock[] {
  const out: ScriptBlock[] = []
  let i = 0
  const len = source.length
  while (i < len) {
    const lt = source.indexOf('<', i)
    if (lt === -1) break
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      i = end === -1 ? len : end + 3
      continue
    }
    const m = /^<(template|script|style)\b([^>]*)>/i.exec(source.slice(lt, lt + 512))
    if (!m) {
      i = lt + 1
      continue
    }
    const tag = m[1].toLowerCase()
    const attrs = m[2]
    const bodyStart = lt + m[0].length
    if (attrs.trimEnd().endsWith('/')) {
      i = bodyStart
      continue
    }
    if (tag === 'script' || tag === 'style') {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i')
      const cm = closeRe.exec(source.slice(bodyStart))
      const bodyEnd = cm ? bodyStart + cm.index : len
      if (tag === 'script') {
        const content = source.slice(bodyStart, bodyEnd)
        if (content) {
          const rawLang = /\blang\s*=\s*["'](tsx|jsx|ts|js)["']/i.exec(attrs)?.[1]?.toLowerCase()
          const lang: ScriptBlock['lang'] =
            rawLang === 'tsx' || rawLang === 'jsx' || rawLang === 'js' ? rawLang : 'ts'
          out.push({ content, lang })
        }
      }
      i = cm ? bodyEnd + cm[0].length : len
    } else {
      let depth = 1
      let pos = bodyStart
      const tplRe = /<!--[\s\S]*?-->|<(\/?)template\b([^>]*)>/gi
      tplRe.lastIndex = pos
      let tm: RegExpExecArray | null
      while ((tm = tplRe.exec(source))) {
        if (tm[0].startsWith('<!--')) continue
        if (tm[1] === '/') {
          depth--
          if (depth === 0) {
            pos = tplRe.lastIndex
            break
          }
        } else if (!tm[2].trimEnd().endsWith('/')) {
          depth++
        }
      }
      i = depth === 0 ? pos : len
    }
  }
  return out
}

function scripts(path: string, source: string): ScriptBlock[] {
  if (path.endsWith('.vue')) return extractVueScripts(source)
  if (path.endsWith('.md')) {
    return [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((match) => ({
      content: match[1],
      lang: 'ts',
    }))
  }
  const lang: ScriptBlock['lang'] = path.endsWith('.tsx')
    ? 'tsx'
    : path.endsWith('.jsx')
      ? 'jsx'
      : 'ts'
  return [{ content: source, lang }]
}

function stringLiteralValue(node: any): string | null {
  if (!node) return null
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw
  }
  return null
}

function collectImports(path: string, block: ScriptBlock) {
  if (!/\b(?:import|export|require)\b/.test(block.content)) return []
  const references: { specifier: string; lazyOrType: boolean }[] = []
  const { program, errors, module } = parseSync(`${path}.${block.lang}`, block.content)
  if (errors.length > 0) {
    throw new Error(`Failed to parse ${path}: ${errors.map((e) => e.message).join('; ')}`)
  }

  function add(node: any, lazyOrType: boolean) {
    const specifier = stringLiteralValue(node)
    if (specifier !== null) references.push({ specifier, lazyOrType })
  }

  function inspectNode(node: any) {
    switch (node.type) {
      case 'ImportDeclaration': {
        const specifiers: any[] = node.specifiers ?? []
        const hasDefaultOrNs = specifiers.some(
          (s) => s.type === 'ImportDefaultSpecifier' || s.type === 'ImportNamespaceSpecifier',
        )
        const named = specifiers.filter((s) => s.type === 'ImportSpecifier')
        const typeOnly =
          node.importKind === 'type' ||
          (!hasDefaultOrNs && named.length > 0 && named.every((s) => s.importKind === 'type'))
        add(node.source, Boolean(typeOnly))
        break
      }
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration': {
        if (node.source) {
          const specifiers: any[] = node.specifiers ?? []
          const typeOnly =
            node.exportKind === 'type' ||
            (specifiers.length > 0 && specifiers.every((s) => s.exportKind === 'type'))
          add(node.source, Boolean(typeOnly))
        }
        break
      }
      case 'TSImportType':
        add(node.source, true)
        break
      case 'TSImportEqualsDeclaration':
        if (node.moduleReference?.type === 'TSExternalModuleReference') {
          add(node.moduleReference.expression, node.importKind === 'type')
        }
        break
      case 'ImportExpression':
        add(node.source, true)
        break
      case 'CallExpression':
        if (node.callee?.type === 'Identifier' && node.callee.name === 'require') {
          add(node.arguments?.[0], false)
        }
        break
    }
  }

  function visit(node: any) {
    if (!node || typeof node !== 'object') return
    inspectNode(node)
    for (const key in node) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue
      const child = node[key]
      if (Array.isArray(child)) {
        for (let idx = 0; idx < child.length; idx++) visit(child[idx])
      } else if (child && typeof child === 'object') {
        visit(child)
      }
    }
  }

  // Static import/export statements only appear at top level unless nested inside module/namespace blocks or dynamic import/require calls.
  if (
    module.dynamicImports.length > 0 ||
    /\b(?:require|namespace|module)\b/.test(block.content) ||
    /\bimport\b(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*\(/.test(block.content)
  ) {
    visit(program)
  } else {
    for (const stmt of program.body) inspectNode(stmt)
  }
  return references
}

function localPath(path: string, specifier: string) {
  if (specifier.startsWith('@/')) return specifier.slice(2)
  if (specifier.startsWith('/src/')) return specifier.slice(5)
  if (specifier.startsWith('.')) return posix.normalize(posix.join(posix.dirname(path), specifier))
  return ''
}

describe('directory architecture', () => {
  it('requires explicit imports', () => {
    expect(existsSync(root + 'auto-imports.d.ts')).toBe(false)
  })

  it('keeps legacy source directories removed', () => {
    expect(legacyDirs.filter((dir) => existsSync(root + dir))).toEqual([])
  })

  it('keeps imports within the directory boundaries', () => {
    const violations: string[] = []
    for (const path of walkSourceFiles(root.slice(0, -1))) {
      const isTest = testPattern.test(path)
      const isShared = path.startsWith('shared/')
      const isClient = path.startsWith('apps/client/')
      const isPlatform = path.startsWith('shared/platform/')
      const source = readFileSync(root + path, 'utf8')
      for (const { specifier, lazyOrType } of scripts(path, source).flatMap((script) => collectImports(path, script))) {
        const target = localPath(path, specifier)
        const report = (rule: string) => violations.push(`${path}: ${rule}: ${specifier}`)
        if (specifier.startsWith(legacyIconScope + '/')) report('legacy icon dependency')
        if (legacyDirs.some((dir) => target === dir || target.startsWith(dir + '/'))) {
          report('legacy path')
        }
        if (!isTest && isShared && /^(?:apps|domains|store)(?:\/|$)/.test(target)) report('shared dependency')
        if (specifier.startsWith('@tauri-apps/')) {
          if (!isTest && !isClient && !isPlatform) report('Tauri dependency')
          if (isPlatform && !lazyOrType) report('static Tauri dependency')
        }
      }
    }
    expect(violations).toEqual([])
  }, 15_000)
})
