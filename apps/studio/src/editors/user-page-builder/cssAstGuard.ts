import { CUSTOM_TSX_LIMITS } from '@vtsuru/scene-core/user-page'
import type { CssNode } from 'css-tree'

const ALLOWED_AT_RULES = new Set(['media', 'keyframes', 'container', 'supports'])

interface CssGuardIssue {
  message: string
  line: number
  column: number
}

export interface CssGuardResult {
  css: string
  issues: CssGuardIssue[]
}

function getLocation(node: CssNode): { line: number; column: number } {
  return {
    line: node.loc?.start.line ?? 1,
    column: node.loc?.start.column ?? 1,
  }
}

export async function inspectCustomCssAsync(
  rawCss: string,
  maxBytes: number = CUSTOM_TSX_LIMITS.maxCssBytes,
): Promise<CssGuardResult> {
  const trimmed = rawCss.trim()
  if (!trimmed) {
    return { css: '', issues: [] }
  }

  const byteLength = new TextEncoder().encode(rawCss).byteLength
  if (byteLength > maxBytes) {
    return {
      css: '',
      issues: [
        {
          message: `自定义样式体积超出上限（${Math.round(maxBytes / 1024)} KiB）`,
          line: 1,
          column: 1,
        },
      ],
    }
  }

  const cssTree = await import('css-tree')
  const issues: CssGuardIssue[] = []
  let ast: CssNode

  try {
    ast = cssTree.parse(rawCss, {
      positions: true,
      parseValue: true,
      parseCustomProperty: true,
    })
  } catch (error) {
    const syntax = error as { message?: string; line?: number; column?: number }
    return {
      css: '',
      issues: [
        {
          message: syntax.message ?? 'CSS 语法解析失败',
          line: syntax.line ?? 1,
          column: syntax.column ?? 1,
        },
      ],
    }
  }

  let rules = 0
  let declarations = 0

  cssTree.walk(ast, (node) => {
    if (node.type === 'Atrule') {
      const name = node.name.toLowerCase()
      if (!ALLOWED_AT_RULES.has(name)) {
        const loc = getLocation(node)
        issues.push({
          message: name === 'import' ? '安全策略禁止使用 @import' : `不允许使用 @${name} 规则`,
          ...loc,
        })
      }
    }

    if (node.type === 'Rule') {
      rules += 1
    }

    if (node.type === 'Declaration') {
      declarations += 1
      const prop = node.property.toLowerCase()
      const loc = getLocation(node)
      if (prop === 'behavior' || prop === '-moz-binding') {
        issues.push({ message: `不允许使用危险属性 ${prop}`, ...loc })
      }
      const start = node.value.loc?.start.offset ?? 0
      const end = node.value.loc?.end.offset ?? 0
      const rawValue = end > start ? rawCss.slice(start, end) : cssTree.generate(node.value)
      if (/url\s*\(/i.test(rawValue)) {
        issues.push({ message: '安全策略禁止在自定义样式中使用 url()', ...loc })
      }
      if (/expression\s*\(/i.test(rawValue)) {
        issues.push({ message: '安全策略禁止使用 expression()', ...loc })
      }
    }
  })

  if (rules > CUSTOM_TSX_LIMITS.maxCssRules) {
    issues.push({
      message: `CSS 规则数超过上限（最多 ${CUSTOM_TSX_LIMITS.maxCssRules} 条）`,
      line: 1,
      column: 1,
    })
  }

  if (declarations > CUSTOM_TSX_LIMITS.maxCssDeclarations) {
    issues.push({
      message: `CSS 声明数超过上限（最多 ${CUSTOM_TSX_LIMITS.maxCssDeclarations} 条）`,
      line: 1,
      column: 1,
    })
  }

  return {
    css: issues.length === 0 ? cssTree.generate(ast) : '',
    issues,
  }
}
