import { unwrapOk } from '@vtsuru/api'
import type {
  RequestCreateSceneProject,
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
import {
  deleteApiObsSceneId,
  getApiObsSceneId,
  getApiObsSceneList,
  postApiObsSceneAssetsUpload,
  postApiObsSceneAssetsUploadVfx,
  postApiObsSceneCreate,
  postApiObsSceneIdDraft,
  postApiObsSceneIdPublish,
  postApiObsSceneIdRotateKey,
  postApiObsSceneIdSwitchScene,
} from '@vtsuru/api/generated/obs-scene'
import {
  getApiObsStoreSyncGetState,
  postApiObsStoreSyncUpdateState,
} from '@vtsuru/api/generated/obs-store'

import { withAsParam } from '../../auth/account'

export async function listObsSceneProjects(): Promise<ResponseSceneProjectSummary[]> {
  return unwrapOk(await getApiObsSceneList(withAsParam())) ?? []
}

export async function getObsSceneProject(id: number): Promise<ResponseSceneProjectDetail> {
  return unwrapOk(await getApiObsSceneId(id, withAsParam()))
}

export async function createObsSceneProject(
  payload: RequestCreateSceneProject,
): Promise<ResponseSceneProjectDetail> {
  return unwrapOk(await postApiObsSceneCreate(payload, withAsParam()))
}

export async function saveObsSceneDraft(
  id: number,
  payload: RequestSaveDraft,
): Promise<ResponseSceneProjectDetail> {
  return unwrapOk(await postApiObsSceneIdDraft(id, payload, withAsParam()))
}

export async function publishObsSceneProject(
  id: number,
  payload: RequestPublishScene = {},
): Promise<ResponseSceneProjectDetail> {
  return unwrapOk(await postApiObsSceneIdPublish(id, payload, withAsParam()))
}

export async function rotateObsSceneShareKey(id: number): Promise<ResponseSceneProjectSummary> {
  return unwrapOk(await postApiObsSceneIdRotateKey(id, withAsParam()))
}

export async function switchObsActiveScene(
  id: number,
  payload: RequestSwitchScene,
): Promise<ResponseSwitchSceneResult> {
  return unwrapOk(await postApiObsSceneIdSwitchScene(id, payload, withAsParam()))
}

export async function deleteObsSceneProject(id: number): Promise<void> {
  unwrapOk(await deleteApiObsSceneId(id, withAsParam()))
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
  return unwrapOk(await postApiObsSceneAssetsUpload({ file }, withAsParam()))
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
  return unwrapOk(await postApiObsSceneAssetsUploadVfx({ file }, withAsParam()))
}

export async function getObsWidgetSyncState(
  component: string,
  channel: string,
  userId?: number,
): Promise<ResponseObsSyncState | null> {
  try {
    const response = await getApiObsStoreSyncGetState(
      { component, channel, id: userId && userId > 0 ? userId : undefined },
      withAsParam(),
    )
    return unwrapOk(response)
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
  return unwrapOk(
    await postApiObsStoreSyncUpdateState({ component, channel, data, expectedHash }, withAsParam()),
  )
}
