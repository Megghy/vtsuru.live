import { babelParse, compileScript, compileStyle, compileTemplate, MagicString, parse, walk } from 'vue/compiler-sfc'
import { transform } from 'sucrase'

import { CUSTOM_HTML_ALLOWED_IMPORTS } from './customHtmlContract'
import type { CustomCodeIssue } from './customHtmlRuntime'

const FILENAME = 'App.vue'
const ALLOWED_IMPORT_HINT = Object.keys(CUSTOM_HTML_ALLOWED_IMPORTS)
  .map((spec) => `'${spec}'`)
  .join(' / ')

export interface CompiledCustomVue {
  js: string
  css: string
  issues: CustomCodeIssue[]
}

export function compileCustomVueSfc(source: string): CompiledCustomVue {
  const issues: CustomCodeIssue[] = []
  if (!source.trim()) return { js: '', css: '', issues }

  const { descriptor, errors } = parse(rewriteAssetAttrs(ensureScript(source)), { filename: FILENAME })
  for (const error of errors) issues.push(mapError(error))

  const langs = [descriptor.script?.lang, descriptor.scriptSetup?.lang, ...descriptor.styles.map((style) => style.lang)]
  if (langs.some((lang) => lang && !['js', 'ts', 'css'].includes(lang))) {
    issues.push(issue('仅支持 <script> js/ts 与 <style> css'))
  }
  if (descriptor.customBlocks.length) issues.push(issue('不支持自定义块'))

  const id = `data-v-${fnv1a(source)}`
  let rawScript = ''
  let script = ''
  try {
    if (descriptor.script || descriptor.scriptSetup) {
      const compiled = compileScript(descriptor, {
        id,
        isProd: true,
        inlineTemplate: true,
        genDefaultAs: '__sfc__',
        fs: { fileExists: () => false, readFile: () => undefined },
      })
      rawScript = compiled.content
      script = compiled.content
      const lang = compiled.lang || descriptor.scriptSetup?.lang || descriptor.script?.lang
      if (lang === 'ts') script = transform(script, { transforms: ['typescript'] }).code
    } else if (descriptor.template) {
      const compiled = compileTemplate({
        source: descriptor.template.content,
        filename: FILENAME,
        id,
        scoped: descriptor.styles.some((style) => style.scoped),
      })
      for (const error of compiled.errors) issues.push(mapError(error))
      rawScript = compiled.code
      script = `${compiled.code}\nconst __sfc__ = { render }`
    }
  } catch (error) {
    issues.push(mapError(error))
  }

  const preCheck = findDisallowedImportAst(rawScript, true)
  const rewritten = preCheck ? { code: script, error: preCheck } : rewriteAllowedImports(script)
  if (rewritten.error) issues.push(issue(rewritten.error))

  const cssParts: string[] = []
  for (const style of descriptor.styles) {
    const compiled = compileStyle({ source: style.content, filename: FILENAME, id, scoped: style.scoped })
    cssParts.push(compiled.code)
    for (const error of compiled.errors) issues.push(mapError(error))
  }

  return {
    js: issues.length || !rewritten.code.trim() ? '' : wrapMount(rewritten.code),
    css: cssParts.join('\n'),
    issues,
  }
}

function ensureScript(source: string) {
  return /<script\b/i.test(source) ? source : `${source}\n<script setup lang="ts">\n</script>`
}

function findRootTemplateBlock(source: string): { openEnd: number; closeStart: number } | null {
  const openMatch = /<template\b[^>]*>/i.exec(source)
  if (!openMatch) return null
  const openEnd = openMatch.index + openMatch[0].length
  const tokenRe = /<\/?template\b[^>]*>/gi
  tokenRe.lastIndex = openEnd
  let depth = 1
  let match: RegExpExecArray | null
  while ((match = tokenRe.exec(source))) {
    const tag = match[0]
    if (tag.startsWith('</')) {
      depth -= 1
      if (depth === 0) return { openEnd, closeStart: match.index }
    } else if (!tag.endsWith('/>')) {
      depth += 1
    }
  }
  return null
}

function rewriteAssetAttrs(source: string) {
  const range = findRootTemplateBlock(source)
  if (!range) return source
  const inner = source.slice(range.openEnd, range.closeStart)
  const next = inner.replace(/<(img|source|video|audio|image)\b([^>]*?)(\s*\/?)>/gi, (tag, name, rest, close) => {
    if (!/\bdata-vtsuru-asset\s*=/.test(rest) || /\s(?::src|v-bind:src)\b/.test(rest)) return tag
    const key = rest.match(/data-vtsuru-asset\s*=\s*(["'])(.*?)\1/)?.[2]
    if (!key) return tag
    return `<${name}${rest} :src="vtsuru.getAssetUrl('${key}')"${close}>`
  })
  return `${source.slice(0, range.openEnd)}${next}${source.slice(range.closeStart)}`
}

function parseScriptAst(code: string, isTs: boolean) {
  return babelParse(code, {
    sourceType: 'module',
    plugins: isTs ? ['typescript'] : [],
  })
}

function isDynamicImportNode(node: { type?: string; callee?: { type?: string } }) {
  return node.type === 'ImportExpression' || (node.type === 'CallExpression' && node.callee?.type === 'Import')
}

function findDisallowedImportAst(code: string, isTs: boolean): string | undefined {
  if (!code.trim()) return undefined
  let ast: ReturnType<typeof parseScriptAst>
  try {
    ast = parseScriptAst(code, isTs)
  } catch {
    return undefined
  }
  let error: string | undefined
  for (const stmt of ast.program.body) {
    if (stmt.type === 'ImportDeclaration') {
      if (stmt.importKind === 'type') continue
      const spec = stmt.source.value
      if (!Object.hasOwn(CUSTOM_HTML_ALLOWED_IMPORTS, spec)) {
        return `不支持导入 '${spec}'，仅允许 from ${ALLOWED_IMPORT_HINT}`
      }
    }
  }
  walk(ast.program, {
    enter(node: { type?: string; callee?: { type?: string } }) {
      if (error) return
      if (isDynamicImportNode(node)) {
        error = `不支持动态 import()，仅允许静态导入 ${ALLOWED_IMPORT_HINT}`
      }
    },
  })
  return error
}

function rewriteAllowedImports(code: string): { code: string; error?: string } {
  if (!code.trim()) return { code: '' }
  let ast: ReturnType<typeof parseScriptAst>
  try {
    ast = parseScriptAst(code, false)
  } catch (error) {
    return { code, error: error instanceof Error ? error.message : String(error) }
  }

  let dynamicError: string | undefined
  walk(ast.program, {
    enter(node: { type?: string; callee?: { type?: string } }) {
      if (dynamicError) return
      if (isDynamicImportNode(node)) {
        dynamicError = `不支持动态 import()，仅允许静态导入 ${ALLOWED_IMPORT_HINT}`
      }
    },
  })
  if (dynamicError) return { code, error: dynamicError }

  const ms = new MagicString(code)
  const prelude: string[] = []

  for (const stmt of ast.program.body) {
    if (stmt.type === 'ImportDeclaration') {
      if (stmt.start == null || stmt.end == null) continue
      if (stmt.importKind === 'type') {
        ms.remove(stmt.start, stmt.end)
        continue
      }
      const spec = stmt.source.value
      if (!Object.hasOwn(CUSTOM_HTML_ALLOWED_IMPORTS, spec)) {
        return { code, error: `不支持导入 '${spec}'，仅允许 from ${ALLOWED_IMPORT_HINT}` }
      }
      const globalName = CUSTOM_HTML_ALLOWED_IMPORTS[spec as keyof typeof CUSTOM_HTML_ALLOWED_IMPORTS]
      const globalExpr = `globalThis.${globalName}`
      const named: string[] = []
      for (const specifier of stmt.specifiers) {
        if (specifier.type === 'ImportNamespaceSpecifier') {
          prelude.push(`const ${specifier.local.name} = ${globalExpr};`)
        } else if (specifier.type === 'ImportDefaultSpecifier') {
          prelude.push(`const ${specifier.local.name} = ${globalExpr}.default ?? ${globalExpr};`)
        } else if (specifier.type === 'ImportSpecifier') {
          if (specifier.importKind === 'type') continue
          const imported =
            specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value
          const local = specifier.local.name
          named.push(local !== imported ? `${imported}: ${local}` : imported)
        }
      }
      if (named.length) prelude.push(`const { ${named.join(', ')} } = ${globalExpr};`)
      ms.remove(stmt.start, stmt.end)
    } else if (stmt.type === 'ExportDefaultDeclaration') {
      if (stmt.start == null || stmt.end == null) continue
      if (stmt.declaration.type === 'Identifier' && stmt.declaration.name === '__sfc__') {
        ms.remove(stmt.start, stmt.end)
      } else if (stmt.declaration.start != null) {
        ms.overwrite(stmt.start, stmt.declaration.start, 'const __sfc__ = ')
      }
    } else if (stmt.type === 'ExportNamedDeclaration') {
      if (stmt.start == null || stmt.end == null) continue
      if (stmt.declaration && stmt.declaration.start != null) {
        ms.remove(stmt.start, stmt.declaration.start)
      } else {
        ms.remove(stmt.start, stmt.end)
      }
    }
  }

  const body = ms.toString()
  return { code: `${prelude.join('\n')}${prelude.length ? '\n' : ''}${body}` }
}

function wrapMount(code: string) {
  return `(function(){${code}\nif(typeof __sfc__==='undefined')throw new Error('Vue 组件编译失败');\nconst app=Vue.createApp(__sfc__);\napp.config.globalProperties.vtsuru=window.vtsuru;\napp.mount('#app');\n})()`
}

function fnv1a(input: string) {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

function mapError(error: unknown): CustomCodeIssue {
  if (error && typeof error === 'object' && 'message' in error) {
    const loc = (error as { loc?: { start: { line: number; column: number } }; message: string }).loc?.start
    return issue(String((error as { message: string }).message), loc?.line ?? 1, (loc?.column ?? 0) + 1)
  }
  return issue(String(error))
}

function issue(message: string, line = 1, column = 1): CustomCodeIssue {
  return { field: 'source', message, line, column }
}
