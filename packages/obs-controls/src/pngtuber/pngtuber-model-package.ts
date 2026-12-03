import { normalizePngtuberSpeakingAnimation } from '@vtsuru/shared'
import JSZip from 'jszip'

import { DEFAULT_WIDGET_STATES } from '../defaults'
import { inflateBounded, inspectPackageZip, PACKAGE_LIMITS } from './pngtuber-package-zip'

const format = 'vtsuru-pngtuber'
const manifestName = 'manifest.json'
const reactConfigName = 'avatar-config.json'

function imageType(bytes: Uint8Array): { mime: string; extension: string } {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))
  if (
    bytes.length >= 33 &&
    bytes[0] === 137 &&
    ascii(1, 4) === 'PNG' &&
    bytes[4] === 13 &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10 &&
    ascii(12, 16) === 'IHDR'
  )
    return { mime: 'image/png', extension: 'png' }
  if (bytes.length >= 14 && ['GIF87a', 'GIF89a'].includes(ascii(0, 6)) && bytes.at(-1) === 0x3b)
    return { mime: 'image/gif', extension: 'gif' }
  if (
    bytes.length >= 20 &&
    ascii(0, 4) === 'RIFF' &&
    ascii(8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(ascii(12, 16)) &&
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) + 8 === bytes.length
  )
    return { mime: 'image/webp', extension: 'webp' }
  throw new Error('素材必须是有效的 PNG、APNG、GIF 或 WebP 图片')
}

async function validateImage(bytes: Uint8Array) {
  const type = imageType(bytes)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: type.mime }))
      bitmap.close()
    } catch {
      throw new Error('素材图片无法解码或已损坏')
    }
  }
  return type
}

async function download(src: string) {
  let response: Response
  try {
    response = await fetch(src)
  } catch {
    throw new Error(`素材下载失败，请检查地址和跨域权限：${src}`)
  }
  if (!response.ok) throw new Error(`素材下载失败（HTTP ${response.status}）：${src}`)
  if (Number(response.headers.get('content-length')) > PACKAGE_LIMITS.file)
    throw new Error(`单文件不能超过 16MB：${src}`)
  if (!response.body) throw new Error(`素材响应为空：${src}`)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > PACKAGE_LIMITS.file) {
        await reader.cancel()
        throw new Error(`单文件不能超过 16MB：${src}`)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

const imageSlots = [
  'idleImage',
  'speakingImage',
  'idleBlinkImage',
  'speakingBlinkImage',
  'shoutImage',
]
const accessoryDefaults = {
  id: '',
  name: '',
  image: '',
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  visible: 'always',
  front: true,
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('模型包配置必须是对象')
  }
  return value as Record<string, unknown>
}

function selectFields(value: unknown, defaults: Record<string, unknown>) {
  const data = record(value)
  const selected = { ...defaults }
  for (const [key, fallback] of Object.entries(defaults)) {
    if (!Object.hasOwn(data, key)) continue
    const entry = data[key]
    if (Array.isArray(fallback) ? !Array.isArray(entry) : typeof entry !== typeof fallback) {
      throw new Error(`模型包字段类型错误：${key}`)
    }
    selected[key] = entry
  }
  return selected
}

function normalizePackageState(value: unknown, importing = false) {
  const defaults = DEFAULT_WIDGET_STATES.pngtuber!
  const raw = record(value)
  if (!Array.isArray(raw.expressions)) throw new Error('模型包缺少表情列表')
  const state = selectFields(raw, defaults)
  state.speakingAnimation = normalizePngtuberSpeakingAnimation(state.speakingAnimation as string)
  state.collab = selectFields(state.collab, record(defaults.collab))
  const expressionDefaults = (defaults.expressions as Record<string, unknown>[])[0]!
  const ids = new Set<string>()
  state.expressions = raw.expressions.map((item) => {
    const expression = selectFields(item, expressionDefaults)
    expression.speakingAnimation = normalizePngtuberSpeakingAnimation(
      expression.speakingAnimation as string,
    )
    const id = record(item).id
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('表情 ID 为空或重复')
    ids.add(id)
    const accessoryIds = new Set<unknown>()
    const accessories = (expression.accessories as unknown[]).filter(
      (item) => importing || record(item).enabled !== false,
    )
    expression.accessories = accessories.map((rawAccessory) => {
      const template = importing
        ? { ...accessoryDefaults, enabled: true, zIndex: 1 }
        : accessoryDefaults
      const accessory = selectFields(rawAccessory, template)
      if (!accessory.id || accessoryIds.has(accessory.id)) throw new Error('配件 ID 为空或重复')
      accessoryIds.add(accessory.id)
      return accessory
    })
    return expression
  })
  return state
}

function imageReferences(state: Record<string, unknown>) {
  const refs: { owner: Record<string, unknown>; key: string; src: string }[] = []
  const add = (owner: Record<string, unknown>, key: string) => {
    const src = owner[key] as string
    if (src) refs.push({ owner, key, src })
  }
  for (const expression of state.expressions as Record<string, unknown>[]) {
    for (const slot of imageSlots) add(expression, slot)
    for (const accessory of expression.accessories as Record<string, unknown>[])
      add(accessory, 'image')
  }
  return refs
}

function unpackState(contents: Map<string, Uint8Array>) {
  const legacy = contents.has(manifestName)
  const configPath = legacy ? manifestName : reactConfigName
  const configBytes = contents.get(configPath)
  if (!configBytes) throw new Error('压缩包缺少模型配置')
  const config: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(configBytes))
  if (!legacy) return { legacy, configPath, state: normalizePackageState(config, true) }
  const manifest = record(config)
  if (manifest.format !== format || manifest.version !== 1) {
    throw new Error('不支持的 PNGTuber 模型包格式或版本')
  }
  return { legacy, configPath, state: normalizePackageState(manifest.state, true) }
}

function isExternalImage(src: string) {
  return /^(?:https?:\/\/|\/(?!\/)|data:image\/(?:png|gif|webp|jpeg);base64,)/i.test(src)
}

async function readZipContents(file: Blob) {
  if (file.size > PACKAGE_LIMITS.compressed) throw new Error('模型包不能超过 64MB')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const entries = inspectPackageZip(bytes)
  const zip = await JSZip.loadAsync(bytes)
  const output = new Map<string, Uint8Array>()
  for (const entry of entries) {
    const member = zip.files[entry.name]
    if (!member) throw new Error(`ZIP 条目丢失：${entry.name}`)
    const content = await inflateBounded(member, entry)
    if (!entry.directory) output.set(entry.name, content)
    else if (content.length) throw new Error('ZIP 目录包含非法数据')
  }
  return output
}

export async function importPngtuberPackage(file: Blob, upload: (file: File) => Promise<string>) {
  const contents = await readZipContents(file)
  const { state, configPath, legacy } = unpackState(contents)
  const refs = imageReferences(state)
  const paths = new Set<string>()
  for (const { src } of refs) {
    if (!legacy && isExternalImage(src)) continue
    const pattern = legacy
      ? /^assets\/[\w-]+\.(?:png|gif|webp)$/
      : /^images\/[\w-]+\.(?:png|gif|webp)$/
    if (!pattern.test(src) || !contents.has(src)) throw new Error(`模型包素材引用无效：${src}`)
    paths.add(src)
  }
  const assets = new Map<string, File>()
  for (const [path, bytes] of contents) {
    if (path === configPath) continue
    if (!paths.has(path)) throw new Error(`模型包含未引用的文件：${path}`)
    const type = await validateImage(bytes)
    if (legacy && !path.endsWith(`.${type.extension}`))
      throw new Error(`素材扩展名与实际格式不一致：${path}`)
    assets.set(
      path,
      new File(
        [new Uint8Array(bytes)],
        `${path.split('/').pop()!.split('.')[0]}.${type.extension}`,
        { type: type.mime },
      ),
    )
  }
  const resolved = new Map<string, string>()
  for (const [path, asset] of assets) resolved.set(path, await upload(asset))
  for (const { owner, key, src } of refs) owner[key] = resolved.get(src) ?? src
  return state
}

export async function exportPngtuberPackage(value: Record<string, unknown>) {
  const state = normalizePackageState(value)
  const zip = new JSZip()
  const sources = new Map<string, string>()
  const paths = new Set<string>()
  let total = 0
  for (const { owner, key, src } of imageReferences(state)) {
    let path = sources.get(src)
    if (!path) {
      const content = await download(src)
      const { extension } = await validateImage(content)
      const hash = await crypto.subtle.digest('SHA-256', content)
      const digest = Array.from(new Uint8Array(hash), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
      path = `assets/${digest}.${extension}`
      if (!paths.has(path)) {
        total += content.length
        if (paths.size + 2 > PACKAGE_LIMITS.entries || total > PACKAGE_LIMITS.total)
          throw new Error('模型包素材总大小或数量超出限制')
        paths.add(path)
        zip.file(path, content, { createFolders: false })
      }
      sources.set(src, path)
    }
    owner[key] = path
  }
  const manifest = new TextEncoder().encode(JSON.stringify({ format, version: 1, state }))
  if (manifest.length > PACKAGE_LIMITS.file || total + manifest.length > PACKAGE_LIMITS.total)
    throw new Error('模型包配置超出大小限制')
  zip.file(manifestName, manifest)
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  if (blob.size > PACKAGE_LIMITS.compressed) throw new Error('模型包不能超过 64MB')
  return blob
}
