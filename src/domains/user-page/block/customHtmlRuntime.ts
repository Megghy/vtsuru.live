import { generate, parse, walk } from 'css-tree'
import type { CssNode } from 'css-tree'

import { resolveFileUrl } from '@/shared/config'

import { CUSTOM_HTML_ASSET_KEY_PATTERN } from './customHtmlContract'
import type { CustomHtmlAsset } from './customHtmlContract'

const ALLOWED_AT_RULES = new Set(['container', 'keyframes', 'media', 'property', 'supports'])
const FORBIDDEN_CSS_FUNCTIONS = new Set([
  'url',
  'image-set',
  '-webkit-image-set',
  'image',
  'cross-fade',
  'src',
  'expression',
])
const FORBIDDEN_RAW_FUNCTION_RE = /(?:^|[\s,:;([+/=-])(?:url|image-set|-webkit-image-set|image|cross-fade|src|expression)\s*\(/i
const MAX_CSS_RULES = 2000
const MAX_CSS_DECLARATIONS = 8000
const STYLE_BLOCK_RE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi
const ASSET_ATTR_RE = /data-vtsuru-asset\s*=\s*["']([a-z0-9-]+)["']/gi
const ASSET_VAR_RE = /var\(\s*--vtsuru-asset-([a-z0-9-]+)/gi
const ASSET_CALL_RE = /getAssetUrl\(\s*["']([a-z0-9-]+)["']/g

export interface CustomCodeIssue {
  field: 'source' | 'css' | 'assets'
  message: string
  line: number
  column: number
}

export interface CustomHtmlTheme {
  fg: string
  fgMuted: string
  bg: string
  bgElevated: string
  card?: string
  cardForeground?: string
  secondary?: string
  secondaryForeground?: string
  muted?: string
  accent?: string
  accentForeground?: string
  border: string
  input?: string
  ring?: string
  primary: string
  primaryReadable: string
  radius: string
  borderWidth?: string
  borderStyle?: string
  shadow?: string
  fontFamily?: string
  colorScheme: string
}

export interface CompiledCustomVueOutput {
  js: string
  css: string
}

function locationOf(node: CssNode) {
  return { line: node.loc?.start.line ?? 1, column: node.loc?.start.column ?? 1 }
}

function issue(field: CustomCodeIssue['field'], message: string, line = 1, column = 1): CustomCodeIssue {
  return { field, message, line, column }
}

function isSafeAssetPath(value: string) {
  const path = value.trim()
  if (!path || path.startsWith('//')) return false
  if (path.startsWith('/')) return true
  try {
    const url = new URL(path)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
  } catch {
    return false
  }
}

export function decodeCssEscapes(value: string): string {
  return value.replace(/\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|[\r\n\f])|(.))/g, (_m, hex?: string, newline?: string, ch?: string) => {
    if (newline) return ''
    if (hex) {
      const code = Number.parseInt(hex, 16)
      if (code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff) return '\uFFFD'
      return String.fromCodePoint(code)
    }
    return ch ?? ''
  })
}

export function resolveCustomHtmlAssetMap(assets: CustomHtmlAsset[]) {
  return new Map(
    assets
      .filter((asset) => CUSTOM_HTML_ASSET_KEY_PATTERN.test(asset.key) && isSafeAssetPath(asset.file.path))
      .map((asset) => [asset.key, { ...asset.file, path: resolveFileUrl(asset.file.path) }]),
  )
}

function escapeCssUrlString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replace(/[\r\n\f]/g, '')
}

export function buildCssAssetVars(assets?: CustomHtmlAsset[]): Record<string, string> {
  if (!assets?.length) return {}
  const vars: Record<string, string> = {}
  for (const [key, file] of resolveCustomHtmlAssetMap(assets)) {
    vars[`--vtsuru-asset-${key}`] = `url("${escapeCssUrlString(file.path)}")`
  }
  return vars
}

export function extractSfcStyleBlocks(source: string) {
  return [...source.matchAll(STYLE_BLOCK_RE)].map((match) => match[1])
}

export function collectCustomHtmlAssetKeys(source: string) {
  const keys = new Set<string>()
  for (const match of source.matchAll(ASSET_ATTR_RE)) keys.add(match[1])
  for (const match of source.matchAll(ASSET_VAR_RE)) keys.add(match[1])
  for (const match of source.matchAll(ASSET_CALL_RE)) keys.add(match[1])
  return keys
}

export interface InspectCustomCssOptions {
  /** 'host'（默认）限定 @property 仅注册 --vtsuru-user-*，避免污染宿主全局变量；'sandbox' 运行在独立 iframe 文档中。 */
  target?: 'host' | 'sandbox'
}

export function inspectCustomCss(css: string, assets?: CustomHtmlAsset[], options?: InspectCustomCssOptions) {
  const issues: CustomCodeIssue[] = []
  const target = options?.target ?? 'host'
  if (!css.trim()) return { css: '', issues }
  let ast: CssNode
  try {
    ast = parse(css, { positions: true, parseValue: true, parseCustomProperty: true })
  } catch (error) {
    const syntaxError = error as { message: string; line?: number; column?: number }
    return { css: '', issues: [issue('css', syntaxError.message, syntaxError.line, syntaxError.column)] }
  }

  let rules = 0
  let declarations = 0
  walk(ast, (node) => {
    if (node.type === 'Raw') {
      const { line, column } = locationOf(node)
      issues.push(issue('css', '存在无法可靠解析的 CSS 片段', line, column))
      return
    }
    if (node.type === 'Atrule') {
      const name = decodeCssEscapes(node.name).toLowerCase()
      const { line, column } = locationOf(node)
      if (name === 'import' || !ALLOWED_AT_RULES.has(name)) {
        issues.push(issue('css', name === 'import' ? '不允许使用 @import' : `不允许使用 @${name}`, line, column))
      } else if (name === 'property' && target === 'host') {
        const prelude = node.prelude ? decodeCssEscapes(generate(node.prelude)).trim() : ''
        if (!/^--vtsuru-user-[a-z0-9-]+$/i.test(prelude)) {
          issues.push(
            issue('css', '整站 CSS 中的 @property 必须以 --vtsuru-user- 开头，避免覆盖平台全局变量', line, column),
          )
        }
      }
    }
    if (node.type === 'Rule') {
      rules += 1
      if (node.prelude.type !== 'SelectorList') {
        const { line, column } = locationOf(node)
        issues.push(issue('css', '存在无法可靠解析的选择器', line, column))
      }
    }
    if (node.type === 'Declaration') {
      declarations += 1
      const name = decodeCssEscapes(node.property).toLowerCase()
      const { line, column } = locationOf(node)
      if (name === 'behavior' || name === '-moz-binding') {
        issues.push(issue('css', `不允许使用属性 ${name}`, line, column))
      }
      if (node.value.type === 'Raw') {
        const normalizedRaw = decodeCssEscapes(node.value.value).replace(/\/\*[\s\S]*?\*\//g, '')
        if (FORBIDDEN_RAW_FUNCTION_RE.test(normalizedRaw)) {
          issues.push(issue('css', '不允许直接加载外部资源或使用危险函数', line, column))
        }
      }
    }
    if (node.type === 'Url') {
      const { line, column } = locationOf(node)
      issues.push(issue('css', '不允许直接加载 URL', line, column))
    }
    if (node.type === 'Function') {
      const name = decodeCssEscapes(node.name).toLowerCase()
      if (FORBIDDEN_CSS_FUNCTIONS.has(name)) {
        const { line, column } = locationOf(node)
        issues.push(issue('css', name === 'expression' ? '不允许使用 expression()' : `不允许使用函数 ${name}()`, line, column))
      }
    }
  })
  if (rules > MAX_CSS_RULES) issues.push(issue('css', `规则不能超过 ${MAX_CSS_RULES} 条`))
  if (declarations > MAX_CSS_DECLARATIONS) issues.push(issue('css', `声明不能超过 ${MAX_CSS_DECLARATIONS} 条`))
  if (assets) {
    for (const key of collectCustomHtmlAssetKeys(css)) {
      if (!resolveCustomHtmlAssetMap(assets).has(key)) issues.push(issue('assets', `找不到资源键：${key}`))
    }
  }
  return { css: issues.length ? '' : generate(ast), issues }
}

export function inspectCustomSource(source: string, assets: CustomHtmlAsset[]) {
  const issues: CustomCodeIssue[] = []
  const files = resolveCustomHtmlAssetMap(assets)
  for (const key of collectCustomHtmlAssetKeys(source)) {
    if (!files.has(key)) issues.push(issue('assets', `找不到资源键：${key}`))
  }
  for (const css of extractSfcStyleBlocks(source)) {
    issues.push(...inspectCustomCss(css, undefined, { target: 'sandbox' }).issues)
  }
  return issues
}
