import { toRaw } from 'vue'

import { isEmptyBlock } from '@/domains/user-page/block/emptyBlock'
import type { BlockNode, BlockPageProject } from '@/domains/user-page/block/schema'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { isManagedAPIUrl } from '@/shared/config/api'
import { FILE_BASE_URL } from '@/shared/config/env'

export { isEmptyBlock }

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function deepCloneJson<T>(v: T): T {
  const raw = toRaw(v as any) as unknown
  const g = globalThis as typeof globalThis & {
    window?: unknown
    document?: unknown
    Window?: unknown
    Document?: unknown
    Node?: unknown
    Event?: unknown
  }
  const seen = new WeakSet<object>()
  const json = JSON.stringify(raw, (_key: string, value: unknown): unknown => {
    if (typeof value === 'bigint') throw new Error('不支持 BigInt：无法序列化')
    if (!value || typeof value !== 'object') return value

    if (g.window && value === g.window) return undefined
    if (g.document && value === g.document) return undefined

    const WindowCtor = g.Window
    if (typeof WindowCtor === 'function' && value instanceof WindowCtor) return undefined
    const DocumentCtor = g.Document
    if (typeof DocumentCtor === 'function' && value instanceof DocumentCtor) return undefined
    const NodeCtor = g.Node
    if (typeof NodeCtor === 'function' && value instanceof NodeCtor) return undefined
    const EventCtor = g.Event
    if (typeof EventCtor === 'function' && value instanceof EventCtor) return undefined

    if (seen.has(value)) return undefined
    seen.add(value)
    return value
  })
  return JSON.parse(json)
}

export function cloneBlockNode(block: BlockNode): BlockNode {
  const cloned: BlockNode = {
    id: createId(),
    type: block.type,
    name: block.name,
    hidden: block.hidden,
    props: block.props === undefined ? undefined : deepCloneJson(block.props),
  }
  if (cloned.type === 'layout' && cloned.props && typeof cloned.props === 'object' && !Array.isArray(cloned.props)) {
    const propsObj = cloned.props as Record<string, unknown>
    const children = propsObj.children
    if (Array.isArray(children)) {
      propsObj.children = children.map((it: unknown) => {
        if (!it || typeof it !== 'object' || Array.isArray(it)) return it
        const maybeNode = it as Record<string, unknown>
        if (typeof maybeNode.id !== 'string' || typeof maybeNode.type !== 'string') return it
        return cloneBlockNode(it as BlockNode)
      }) satisfies unknown[]
    }
  }
  return cloned
}

export interface DiffOp {
  kind: 'same' | 'add' | 'del'
  text: string
}

export function stableStringify(v: unknown, indent = 2): string {
  const seen = new WeakSet<object>()
  const normalize = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x
    if (Array.isArray(x)) return x.map(normalize)
    if (seen.has(x)) throw new Error('无法序列化循环引用对象')
    seen.add(x)
    const out: Record<string, unknown> = {}
    Object.keys(x)
      .toSorted()
      .forEach((k) => {
        out[k] = normalize((x as Record<string, unknown>)[k])
      })
    return out
  }
  return JSON.stringify(normalize(v), null, indent)
}

const KNOWN_GATEWAY_HOSTS = new Set(['files.vtsuru.suki.club', 'imgur.vtsuru.suki.club'])
const GATEWAY_FILE_OBJECT_PATH = /^\/file-object\/(\d+)$/
const CLOUD_PRESIGN_DETECTOR_KEYS = new Set(['x-amz-signature', 'x-amz-algorithm', 'ossaccesskeyid', 'awsaccesskeyid'])
const CLOUD_PRESIGN_QUERY_KEYS = new Set([
  'x-amz-algorithm',
  'x-amz-credential',
  'x-amz-date',
  'x-amz-expires',
  'x-amz-security-token',
  'x-amz-signature',
  'x-amz-signedheaders',
  'signature',
  'expires',
  'ossaccesskeyid',
  'awsaccesskeyid',
  'security-token',
])
const EMBEDDED_URL_REGEX = /https?:\/\/[^\s"'<>\\]+/gi
const FILE_BASE_ORIGIN = (() => {
  try {
    return new URL(FILE_BASE_URL).origin
  } catch {
    return ''
  }
})()

function isGatewayFileUri(parsed: URL): boolean {
  if (FILE_BASE_ORIGIN && parsed.origin === FILE_BASE_ORIGIN) return true
  if (KNOWN_GATEWAY_HOSTS.has(parsed.hostname.toLowerCase())) return true
  return isManagedAPIUrl(parsed.href)
}

function extractGatewayFileId(parsed: URL): number | null {
  if (!isGatewayFileUri(parsed)) return null
  const fid = parsed.searchParams.get('fid')
  if (fid && /^\d+$/.test(fid)) {
    const id = Number(fid)
    return Number.isSafeInteger(id) && id > 0 ? id : null
  }
  const match = GATEWAY_FILE_OBJECT_PATH.exec(parsed.pathname)
  if (match) {
    const id = Number(match[1])
    return Number.isSafeInteger(id) && id > 0 ? id : null
  }
  return null
}

function formatSortedQuery(entries: Array<[string, string]>): string {
  if (!entries.length) return ''
  const sorted = entries.toSorted(([ka, va], [kb, vb]) => ka.localeCompare(kb) || va.localeCompare(vb))
  const params = new URLSearchParams()
  sorted.forEach(([k, v]) => params.append(k, v))
  return params.toString()
}

function splitUnbalancedTrailingParens(rawUrl: string): [string, string] {
  let end = rawUrl.length
  while (end > 0 && rawUrl[end - 1] === ')') {
    let balance = 0
    for (let i = 0; i < end; i++) {
      if (rawUrl[i] === '(') balance++
      else if (rawUrl[i] === ')') balance--
    }
    if (balance >= 0) break
    end--
  }
  return [rawUrl.slice(0, end), rawUrl.slice(end)]
}

function normalizeDynamicFileUrl(rawUrl: string): string {
  const [candidate, trailing] = splitUnbalancedTrailingParens(rawUrl)
  const decoded = /&amp;/i.test(candidate) ? candidate.replace(/&amp;/gi, '&') : candidate
  let parsed: URL
  try {
    parsed = new URL(decoded)
  } catch {
    return rawUrl
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return rawUrl

  const gatewayFileId = extractGatewayFileId(parsed)
  if (gatewayFileId !== null) {
    const stableEntries: Array<[string, string]> = []
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase()
      if (lower === 'fid' || lower === 'sig') return
      stableEntries.push([key, value])
    })
    const rest = formatSortedQuery(stableEntries)
    return `vtsuru-file://${gatewayFileId}${rest ? `?${rest}` : ''}${parsed.hash}${trailing}`
  }

  let hasPresign = false
  parsed.searchParams.forEach((_value, key) => {
    if (CLOUD_PRESIGN_DETECTOR_KEYS.has(key.toLowerCase())) hasPresign = true
  })
  if (!hasPresign) return rawUrl

  const stableEntries: Array<[string, string]> = []
  parsed.searchParams.forEach((value, key) => {
    if (CLOUD_PRESIGN_QUERY_KEYS.has(key.toLowerCase())) return
    stableEntries.push([key, value])
  })
  const rest = formatSortedQuery(stableEntries)
  return `${parsed.origin}${parsed.pathname}${rest ? `?${rest}` : ''}${parsed.hash}${trailing}`
}

function normalizeDynamicUrlsInString(text: string): string {
  if (!/https?:\/\//i.test(text)) return text
  return text.replace(EMBEDDED_URL_REGEX, normalizeDynamicFileUrl)
}

function isManagedFileRef(value: Record<string, unknown>): boolean {
  const id = value.id
  return typeof id === 'number' && Number.isInteger(id) && id > 0
}

/**
 * 生成用于等价性比对的规范化配置快照，剥离后端每次请求重签的动态文件地址，
 * 避免仅因签名 URL 轮换触发本地草稿冲突或误判存在未发布修改。
 */
export function stableComparableSettings(value: unknown): string {
  const visiting = new WeakSet<object>()
  const normalize = (node: unknown, isFileProp: boolean): unknown => {
    if (typeof node === 'string') return normalizeDynamicUrlsInString(node)
    if (!node || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map((item) => normalize(item, isFileProp))
    if (visiting.has(node)) throw new Error('无法序列化循环引用对象')
    visiting.add(node)
    try {
      const record = node as Record<string, unknown>
      const stripDynamicFileFields = isFileProp && isManagedFileRef(record)
      const out: Record<string, unknown> = {}
      Object.keys(record)
        .toSorted()
        .forEach((key) => {
          if (stripDynamicFileFields && (key === 'path' || key === 'hash')) return
          out[key] = normalize(record[key], !stripDynamicFileFields && key.toLowerCase().endsWith('file'))
        })
      return out
    } finally {
      visiting.delete(node)
    }
  }
  return JSON.stringify(normalize(value, false))
}

export function areSettingsEquivalent(first: unknown, second: unknown): boolean {
  if (!first || !second) return false
  try {
    return stableComparableSettings(first) === stableComparableSettings(second)
  } catch {
    return false
  }
}

export function diffByLines(aText: string, bText: string): DiffOp[] {
  const a = aText.split('\n')
  const b = bText.split('\n')
  const n = a.length
  const m = b.length
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const ops: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'same', text: a[i] })
      i++
      j++
      continue
    }
    if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', text: a[i] })
      i++
    } else {
      ops.push({ kind: 'add', text: b[j] })
      j++
    }
  }
  while (i < n) ops.push({ kind: 'del', text: a[i++] })
  while (j < m) ops.push({ kind: 'add', text: b[j++] })
  return ops
}

export function estimateUtf8Bytes(text: string) {
  try {
    return new TextEncoder().encode(text).length
  } catch {
    return text.length
  }
}

export function pruneHiddenEmptyBlocks(settingsToPrune: UserPagesSettings): number {
  let removed = 0
  const pruneProject = (p: BlockPageProject | undefined) => {
    if (!p) return
    const before = p.blocks.length
    p.blocks = p.blocks.filter((b) => !(b.hidden && isEmptyBlock(b)))
    removed += before - p.blocks.length
  }

  if (settingsToPrune.home?.mode === 'block') pruneProject(settingsToPrune.home.block)
  Object.values(settingsToPrune.pages ?? {}).forEach((cfg) => {
    if (cfg.mode === 'block') pruneProject(cfg.block)
  })
  return removed
}
