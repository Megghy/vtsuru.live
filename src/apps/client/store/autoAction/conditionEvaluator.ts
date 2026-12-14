// 可视化条件组与表达式求值器

import type { ConditionGroup, ConditionOperator, ConditionPredicate, ExecutionContext } from './types'
import { evaluateExpression } from './utils'

export const CONDITION_OPERATOR_OPTIONS: Array<{
  value: ConditionOperator
  label: string
  needsValue: boolean
}> = [
  { value: 'eq', label: '等于', needsValue: true },
  { value: 'neq', label: '不等于', needsValue: true },
  { value: 'gt', label: '大于', needsValue: true },
  { value: 'gte', label: '大于等于', needsValue: true },
  { value: 'lt', label: '小于', needsValue: true },
  { value: 'lte', label: '小于等于', needsValue: true },
  { value: 'contains', label: '包含', needsValue: true },
  { value: 'not_contains', label: '不包含', needsValue: true },
  { value: 'starts_with', label: '开头是', needsValue: true },
  { value: 'regex', label: '正则匹配', needsValue: true },
  { value: 'is_true', label: '为真', needsValue: false },
  { value: 'is_false', label: '为假', needsValue: false },
  { value: 'is_empty', label: '为空', needsValue: false },
  { value: 'not_empty', label: '不为空', needsValue: false },
]

/**
 * 解析条件字段值：
 * - `vars.<key>` 读取运行时数据 getData(key)
 * - `storage.<key>` 异步读取持久化数据 getStorageData(key)
 * - 其他路径按点号读取 context.variables
 */
export async function resolveConditionFieldValue(field: string, context: ExecutionContext): Promise<unknown> {
  const trimmed = field.trim()
  if (!trimmed) return undefined

  if (trimmed.startsWith('vars.')) {
    return context.getData(trimmed.slice(5))
  }
  if (trimmed.startsWith('storage.')) {
    return context.getStorageData(trimmed.slice(8))
  }

  const parts = trimmed.split('.')
  let curr: any = context.variables
  for (const part of parts) {
    if (curr === null || curr === undefined) return undefined
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') return undefined
    curr = typeof curr[part] === 'function' ? curr[part]() : curr[part]
  }
  return curr
}

function toNumeric(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val)
    if (Number.isFinite(n)) return n
  }
  return null
}

export async function evaluatePredicate(predicate: ConditionPredicate, context: ExecutionContext): Promise<boolean> {
  const actual = await resolveConditionFieldValue(predicate.field, context)
  const expected = predicate.value

  switch (predicate.operator) {
    case 'is_true':
      return Boolean(actual)
    case 'is_false':
      return !actual
    case 'is_empty':
      return actual === undefined || actual === null || String(actual).trim() === ''
    case 'not_empty':
      return actual !== undefined && actual !== null && String(actual).trim() !== ''
    case 'eq': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      if (aNum !== null && bNum !== null) return aNum === bNum
      return String(actual ?? '') === String(expected ?? '')
    }
    case 'neq': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      if (aNum !== null && bNum !== null) return aNum !== bNum
      return String(actual ?? '') !== String(expected ?? '')
    }
    case 'gt': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      return aNum !== null && bNum !== null && aNum > bNum
    }
    case 'gte': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      return aNum !== null && bNum !== null && aNum >= bNum
    }
    case 'lt': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      return aNum !== null && bNum !== null && aNum < bNum
    }
    case 'lte': {
      const aNum = toNumeric(actual)
      const bNum = toNumeric(expected)
      return aNum !== null && bNum !== null && aNum <= bNum
    }
    case 'contains':
      return String(actual ?? '').includes(String(expected ?? ''))
    case 'not_contains':
      return !String(actual ?? '').includes(String(expected ?? ''))
    case 'starts_with':
      return String(actual ?? '').startsWith(String(expected ?? ''))
    case 'regex': {
      const pattern = String(expected ?? '')
      if (!pattern) return false
      try {
        return new RegExp(pattern).test(String(actual ?? ''))
      } catch {
        return false
      }
    }
    default:
      return false
  }
}

export async function evaluateConditionGroup(group: ConditionGroup, context: ExecutionContext): Promise<boolean> {
  if (group.mode === 'expression') {
    const expr = group.expression?.trim()
    if (!expr) return true
    return evaluateExpression(expr, context)
  }

  const rules = group.rules ?? []
  if (rules.length === 0) return true

  if (group.combinator === 'or') {
    for (const pred of rules) {
      if (await evaluatePredicate(pred, context)) return true
    }
    return false
  }

  for (const pred of rules) {
    if (!(await evaluatePredicate(pred, context))) return false
  }
  return true
}

export function summarizeConditionGroup(group: ConditionGroup): string {
  if (group.mode === 'expression') {
    return group.expression?.trim() ? `JS: ${group.expression.trim()}` : '恒为真'
  }
  if (!group.rules?.length) return '无条件（恒为真）'
  const opMap = new Map(CONDITION_OPERATOR_OPTIONS.map((o) => [o.value, o]))
  const joiner = group.combinator === 'or' ? ' 或 ' : ' 且 '
  return group.rules
    .map((r) => {
      const op = opMap.get(r.operator)
      if (!op) return r.field
      return op.needsValue ? `${r.field} ${op.label} ${r.value ?? ''}` : `${r.field} ${op.label}`
    })
    .join(joiner)
}
