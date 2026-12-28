const FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@]/

/**
 * 转义单个 CSV 单元格并防御电子表格公式注入（以 =/+/-/@ 开头的外部文本加前导单引号）
 */
export function escapeCsvCell(value: unknown, options?: { allowFormula?: boolean }): string {
  const isNumeric = typeof value === 'number' && Number.isFinite(value)
  let text = value === null || value === undefined ? '' : String(value)
  if (!isNumeric && !options?.allowFormula && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`
  }
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * 生成带 UTF-8 BOM 的标准 CSV 文本
 */
export function buildCsvContent(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ]
  return `\uFEFF${lines.join('\r\n')}`
}
