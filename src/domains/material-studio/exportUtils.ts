import { snapdom } from '@zumer/snapdom'
import { saveAs } from 'file-saver'
import JSZip from 'jszip'

import { loadProxiedBiliImage } from '@/api/thank-you'

export interface CaptureOptions {
  /** 输出像素倍率，默认 2 */
  dpr?: number
  /** 背景色，null 表示透明背景导出 */
  backgroundColor?: string | null
  /** 导出文件名（不含后缀） */
  fileName: string
}

async function waitForPaint() {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready
    } catch {
      // 忽略字体就绪检测异常，继续截图
    }
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

const captureLocks = new WeakMap<HTMLElement, Promise<unknown>>()

export function captureElementToPngBlob(el: HTMLElement, options: Omit<CaptureOptions, 'fileName'>): Promise<Blob> {
  const previous = captureLocks.get(el) ?? Promise.resolve()
  const current = previous
    .catch(() => {})
    .then(async () => {
      // 临时复位预览缩放 transform，避免 snapdom 边界计算按缩放后的 rect 截图
      const prevTransform = el.style.transform
      el.style.transform = 'none'
      try {
        await waitForPaint()
        return await snapdom.toBlob(el, {
          type: 'png',
          backgroundColor: options.backgroundColor ?? null,
          dpr: options.dpr ?? 2,
          embedFonts: false,
        })
      } finally {
        el.style.transform = prevTransform
      }
    })
  captureLocks.set(el, current)
  return current.finally(() => {
    if (captureLocks.get(el) === current) {
      captureLocks.delete(el)
    }
  })
}

export async function exportElementAsPng(el: HTMLElement, options: CaptureOptions): Promise<Blob> {
  const blob = await captureElementToPngBlob(el, options)
  saveAs(blob, `${sanitizeFileName(options.fileName)}.png`)
  return blob
}

export async function copyElementPngToClipboard(el: HTMLElement, options: Omit<CaptureOptions, 'fileName'>): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('当前浏览器不支持复制图片到剪贴板，请直接下载 PNG')
  }
  const blob = await captureElementToPngBlob(el, options)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

export async function exportPagesAsZip(
  totalPages: number,
  renderPageElement: (pageIndex: number) => Promise<HTMLElement | null>,
  zipFileName: string,
  options?: { dpr?: number; backgroundColor?: string | null; onProgress?: (current: number, total: number) => void },
): Promise<void> {
  const zip = new JSZip()
  const safeBase = sanitizeFileName(zipFileName)
  for (let i = 0; i < totalPages; i++) {
    options?.onProgress?.(i + 1, totalPages)
    const el = await renderPageElement(i)
    if (!el) throw new Error(`第 ${i + 1} 页渲染节点缺失`)
    const blob = await captureElementToPngBlob(el, {
      dpr: options?.dpr ?? 2,
      backgroundColor: options?.backgroundColor ?? null,
    })
    const num = String(i + 1).padStart(2, '0')
    zip.file(`${safeBase}_P${num}.png`, blob)
  }
  const content = await zip.generateAsync({ type: 'blob' })
  saveAs(content, `${safeBase}.zip`)
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'material'
}

/**
 * 将外链（如 B 站头像/封面）安全转为同源 blob URL，确保 snapdom 导图不被 CORS 污染。
 */
export async function resolveExportSafeImageUrl(rawUrl: string | null | undefined): Promise<string | null> {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed
  try {
    return await loadProxiedBiliImage(trimmed)
  } catch {
    return null
  }
}

export function formatShortDate(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${m}/${d}`
}

export function createUid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}
