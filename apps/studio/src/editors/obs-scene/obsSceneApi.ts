import { getDefaultApiClient, unwrapOk, type APIRoot } from '@vtsuru/api'
import type {
  RequestCreateSceneProject,
  RequestObsSyncUpdate,
  RequestPublishScene,
  RequestSaveDraft,
  RequestSwitchScene,
  ResponseObsSyncState,
  ResponseSceneProjectDetail,
  ResponseSceneProjectSummary,
  ResponseSwitchSceneResult,
  ResponseUploadedSceneAsset,
  ResponseUploadedSceneVfxAsset,
} from '@vtsuru/api/generated'

import { getImpersonationTarget } from '../../auth/account'

function asParams(): Record<string, string> | undefined {
  const asTarget = getImpersonationTarget()
  return asTarget ? { as: asTarget } : undefined
}

async function requestOk<T>(
  path: string,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE'
    body?: unknown
    params?: Record<string, string | number | boolean | undefined>
  },
): Promise<T> {
  const client = getDefaultApiClient()
  const asExtra = asParams()
  const mergedParams = asExtra || options.params ? { ...asExtra, ...options.params } : undefined
  const res = await client.request<APIRoot<T> | T>(path, {
    method: options.method,
    body: options.body,
    params: mergedParams,
  })
  if (res && typeof res === 'object' && 'code' in res && 'data' in res) {
    return unwrapOk(res as APIRoot<T>)
  }
  return res as T
}

export async function listObsSceneProjects(): Promise<ResponseSceneProjectSummary[]> {
  return requestOk<ResponseSceneProjectSummary[]>('/api/obs-scene/list', { method: 'GET' })
}

export async function getObsSceneProject(id: number): Promise<ResponseSceneProjectDetail> {
  return requestOk<ResponseSceneProjectDetail>(`/api/obs-scene/${id}`, { method: 'GET' })
}

export async function createObsSceneProject(
  payload: RequestCreateSceneProject,
): Promise<ResponseSceneProjectDetail> {
  return requestOk<ResponseSceneProjectDetail>('/api/obs-scene/create', {
    method: 'POST',
    body: payload,
  })
}

export async function saveObsSceneDraft(
  id: number,
  payload: RequestSaveDraft,
): Promise<ResponseSceneProjectDetail> {
  return requestOk<ResponseSceneProjectDetail>(`/api/obs-scene/${id}/draft`, {
    method: 'POST',
    body: payload,
  })
}

export async function publishObsSceneProject(
  id: number,
  payload?: RequestPublishScene,
): Promise<ResponseSceneProjectDetail> {
  return requestOk<ResponseSceneProjectDetail>(`/api/obs-scene/${id}/publish`, {
    method: 'POST',
    body: payload ?? {},
  })
}

export async function rotateObsSceneShareKey(id: number): Promise<ResponseSceneProjectSummary> {
  return requestOk<ResponseSceneProjectSummary>(`/api/obs-scene/${id}/rotate-key`, {
    method: 'POST',
    body: {},
  })
}

export async function switchObsActiveScene(
  id: number,
  payload: RequestSwitchScene,
): Promise<ResponseSwitchSceneResult> {
  return requestOk<ResponseSwitchSceneResult>(`/api/obs-scene/${id}/switch-scene`, {
    method: 'POST',
    body: payload,
  })
}

export async function deleteObsSceneProject(id: number): Promise<void> {
  await requestOk<null>(`/api/obs-scene/${id}`, { method: 'DELETE' })
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () =>
      resolve(typeof reader.result === 'string' ? reader.result : ''),
    )
    reader.addEventListener('error', () => reject(new Error('读取本地文件失败')))
    reader.readAsDataURL(file)
  })
}

function probeImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.addEventListener('load', () =>
      resolve({ width: img.naturalWidth || 480, height: img.naturalHeight || 320 }),
    )
    img.addEventListener('error', () => resolve({ width: 480, height: 320 }))
    img.src = src
  })
}

export async function uploadObsSceneAsset(
  file: File,
  isDemoMode = false,
): Promise<ResponseUploadedSceneAsset> {
  if (isDemoMode) {
    const url = await readFileAsDataUrl(file)
    const dims = await probeImageDimensions(url)
    return { url, width: dims.width, height: dims.height, size: file.size }
  }
  const form = new FormData()
  form.append('file', file)
  return requestOk<ResponseUploadedSceneAsset>('/api/obs-scene/assets/upload', {
    method: 'POST',
    body: form,
  })
}

export async function uploadObsSceneVfxAsset(
  file: File,
  isDemoMode = false,
): Promise<ResponseUploadedSceneVfxAsset> {
  if (isDemoMode) {
    const url = URL.createObjectURL(file)
    const dotIdx = file.name.lastIndexOf('.')
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : ''
    return { url, fileName: file.name, ext, size: file.size }
  }
  const form = new FormData()
  form.append('file', file)
  return requestOk<ResponseUploadedSceneVfxAsset>('/api/obs-scene/assets/upload-vfx', {
    method: 'POST',
    body: form,
  })
}

export async function getObsWidgetSyncState(
  component: string,
  channel: string,
  userId?: number,
): Promise<ResponseObsSyncState | null> {
  try {
    return await requestOk<ResponseObsSyncState>('/api/obs-store/sync/get-state', {
      method: 'GET',
      params: {
        component,
        channel,
        id: userId && userId > 0 ? userId : undefined,
      },
    })
  } catch {
    return null
  }
}

export async function updateObsWidgetSyncState(
  component: string,
  channel: string,
  data: string,
  expectedHash = '',
): Promise<ResponseObsSyncState | null> {
  const body: RequestObsSyncUpdate = { component, channel, data, expectedHash }
  return requestOk<ResponseObsSyncState>('/api/obs-store/sync/update-state', {
    method: 'POST',
    body,
  })
}
