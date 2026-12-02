import {
  getDefaultApiClient,
  getDefaultApiEndpoints,
  unwrapOk,
  type APIRoot,
  type PaginationResponse,
} from '@vtsuru/api'
import { FileKind, type APIFileModel } from '@vtsuru/api/generated'

import { getImpersonationTarget } from '../../auth/account'

const DEMO_FILES: APIFileModel[] = [
  {
    id: 9001,
    name: 'demo-avatar.png',
    path: '',
    hash: 'demo-avatar',
    size: 48_200,
    store: 'user-page',
  },
  {
    id: 9002,
    name: 'demo-bg.webp',
    path: '',
    hash: 'demo-bg',
    size: 162_400,
    store: 'user-page',
  },
]

function demoFileStoreKey(): APIFileModel[] {
  return DEMO_FILES.map((item) => ({ ...item }))
}

const demoSessionFiles = demoFileStoreKey()

export function resolveBuilderFileUrl(input?: string | null): string {
  if (!input) return ''
  const trimmed = input.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/f/')) {
    return getDefaultApiEndpoints().resolveFileUrl(trimmed)
  }
  return trimmed
}

export function resolveFileModelUrl(
  file: { path?: string | null } | string | null | undefined,
): string {
  if (!file) return ''
  if (typeof file === 'string') return resolveBuilderFileUrl(file)
  return resolveBuilderFileUrl(file.path)
}

export async function listBuilderFiles(options: {
  kind?: FileKind
  store?: string
  page?: number
  pageSize?: number
  isDemoMode?: boolean
}): Promise<{ items: APIFileModel[]; total: number }> {
  if (options.isDemoMode) {
    return { items: [...demoSessionFiles], total: demoSessionFiles.length }
  }
  const asTarget = getImpersonationTarget()
  const resp = await getDefaultApiClient().request<PaginationResponse<APIFileModel[]>>(
    '/api/files/list',
    {
      method: 'GET',
      params: {
        kind: options.kind,
        store: options.store,
        page: options.page ?? 1,
        pageSize: options.pageSize ?? 60,
        ...(asTarget ? { as: asTarget } : {}),
      },
    },
  )
  const items = unwrapOk(resp, '加载资源列表失败') ?? []
  return { items, total: resp.total ?? items.length }
}

export async function uploadBuilderFiles(
  files: File[],
  options?: { store?: string; isDemoMode?: boolean },
): Promise<APIFileModel[]> {
  if (files.length === 0) return []
  if (options?.isDemoMode) {
    const uploaded = files.map((file, idx) => {
      const url = URL.createObjectURL(file)
      const entry: APIFileModel = {
        id: Date.now() + idx,
        name: file.name,
        path: url,
        hash: `demo-${Date.now()}-${idx}`,
        size: file.size,
        store: options?.store ?? 'user-page',
      }
      demoSessionFiles.unshift(entry)
      return entry
    })
    return uploaded
  }
  const formData = new FormData()
  for (const file of files) {
    formData.append('files', file)
  }
  formData.append('store', options?.store ?? 'user-page')
  const asTarget = getImpersonationTarget()
  const resp = await getDefaultApiClient().request<APIRoot<APIFileModel[]>>('/api/files/upload', {
    method: 'POST',
    params: asTarget ? { as: asTarget } : undefined,
    body: formData,
  })
  return unwrapOk(resp, '上传文件失败') ?? []
}

export async function deleteBuilderFile(
  id: number,
  options?: { isDemoMode?: boolean },
): Promise<void> {
  if (options?.isDemoMode) {
    const idx = demoSessionFiles.findIndex((item) => item.id === id)
    if (idx >= 0) demoSessionFiles.splice(idx, 1)
    return
  }
  const asTarget = getImpersonationTarget()
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>(`/api/files/delete/${id}`, {
    method: 'DELETE',
    params: asTarget ? { as: asTarget } : undefined,
  })
  unwrapOk(resp, '删除资源失败')
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

export function guessFileAccept(kind?: FileKind): string {
  switch (kind) {
    case FileKind.Image:
      return 'image/*'
    case FileKind.Audio:
      return 'audio/*,.mp3,.wav,.ogg,.m4a,.flac'
    case FileKind.Video:
      return 'video/*,.mp4,.webm'
    default:
      return '*/*'
  }
}
