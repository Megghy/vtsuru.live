import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('../../', import.meta.url))
const legacyDirs = ['components', 'composables', 'types', 'svgs', 'store', 'apps/user-page', 'apps/assistant', 'apps/layouts']
const legacyIconScope = '@vicons'
const sourcePattern = /\.(?:[cm]?[jt]s|[jt]sx|vue|md)$/
const testPattern = /(?:^|\/)(?:__tests__|__mocks__)\/|\.(?:test|spec)\.[^/]+$/

function scripts(path: string, source: string): string[] {
  if (path.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: path })
    return [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean)
  }
  if (path.endsWith('.md')) {
    return [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1])
  }
  return [source]
}

function collectImports(path: string, source: string) {
  const references: { specifier: string; lazyOrType: boolean }[] = []
  const kind = /\.[jt]sx$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, false, kind)

  function add(specifier: ts.Node | undefined, lazyOrType: boolean) {
    if (specifier && ts.isStringLiteralLike(specifier)) references.push({ specifier: specifier.text, lazyOrType })
  }

  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node)) {
      const bindings = node.importClause?.namedBindings
      const typeOnly = node.importClause?.isTypeOnly ||
        (!node.importClause?.name && bindings && ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly))
      add(node.moduleSpecifier, Boolean(typeOnly))
    } else if (ts.isExportDeclaration(node)) {
      const bindings = node.exportClause
      const typeOnly = node.isTypeOnly ||
        (bindings && ts.isNamedExports(bindings) && bindings.elements.length > 0 &&
          bindings.elements.every((item) => item.isTypeOnly))
      add(node.moduleSpecifier, Boolean(typeOnly))
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal, true)
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, node.isTypeOnly)
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0], true)
      if (ts.isIdentifier(node.expression) && node.expression.text === 'require') add(node.arguments[0], false)
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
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
    const violations = []
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !sourcePattern.test(entry.name)) continue
      const path = (entry.parentPath.slice(root.length) + '/' + entry.name).replaceAll('\\', '/').replace(/^\//, '')
      if (path.startsWith('api/generated/')) continue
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
