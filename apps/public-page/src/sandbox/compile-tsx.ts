import { CUSTOM_TSX_LIMITS } from '@vtsuru/scene-core/user-page'

const ALLOWED_IMPORTS = new Set(['react', 'dayjs'])
const DYNAMIC_IMPORT_RE = /\bimport\s*\(/
const STATIC_IMPORT_SPEC_RE = /\bimport\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g
const REQUIRE_CALL_RE = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g

export interface CompileTsxResult {
  code: string
  errors: string[]
}

function validateAllowedImports(source: string): string[] {
  const errors: string[] = []
  if (DYNAMIC_IMPORT_RE.test(source)) {
    errors.push('安全策略禁止在沙箱组件中使用动态 import()')
  }

  for (const match of source.matchAll(STATIC_IMPORT_SPEC_RE)) {
    const specifier = match[1]
    if (specifier && !ALLOWED_IMPORTS.has(specifier)) {
      errors.push(`不允许导入模块 "${specifier}"，仅支持 react 与 dayjs`)
    }
  }

  for (const match of source.matchAll(REQUIRE_CALL_RE)) {
    const specifier = match[1]
    if (specifier && !ALLOWED_IMPORTS.has(specifier)) {
      errors.push(`不允许引用模块 "${specifier}"，仅支持 react 与 dayjs`)
    }
  }

  return errors
}

export async function compileSandboxTsx(source: string): Promise<CompileTsxResult> {
  const trimmed = source.trim()
  if (!trimmed) {
    return { code: '', errors: ['组件源码为空'] }
  }

  const byteLength = new TextEncoder().encode(source).byteLength
  if (byteLength > CUSTOM_TSX_LIMITS.maxTsxBytes) {
    return {
      code: '',
      errors: [`组件源码超过体积上限（${Math.round(CUSTOM_TSX_LIMITS.maxTsxBytes / 1024)} KiB）`],
    }
  }

  const importErrors = validateAllowedImports(source)
  if (importErrors.length > 0) {
    return { code: '', errors: importErrors }
  }

  const { transform } = await import('sucrase')
  try {
    const result = transform(source, {
      transforms: ['typescript', 'jsx', 'imports'],
      jsxRuntime: 'classic',
      jsxPragma: '__vtsuruReact.createElement',
      jsxFragmentPragma: '__vtsuruReact.Fragment',
      production: true,
    })

    const wrapped = [
      '(function(__vtsuruReact, __vtsuruDayjs) {',
      'const exports = {};',
      'const module = { exports };',
      'const require = (specifier) => {',
      '  if (specifier === "react") return Object.assign({ __esModule: true, default: __vtsuruReact }, __vtsuruReact);',
      '  if (specifier === "dayjs") return { __esModule: true, default: __vtsuruDayjs };',
      '  throw new Error("不允许导入模块: " + specifier);',
      '};',
      result.code,
      'const resolved = exports.default ?? module.exports;',
      'return typeof resolved === "function" ? resolved : null;',
      '})',
    ].join('\n')

    return { code: wrapped, errors: [] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'TSX 编译失败'
    return { code: '', errors: [message] }
  }
}
