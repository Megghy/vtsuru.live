import { appCacheDir, join } from '@tauri-apps/api/path'
import { mkdir, writeFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import type {
  RpcObsFilterCapabilities,
  RpcObsSceneItemRef,
  RpcObsSceneItemsResult,
  RpcObsStageFilterAssetParams,
  RpcObsStageFilterAssetResult,
  RpcObsSyncFiltersParams,
  RpcObsSyncFiltersResult,
  RpcObsSyncSceneLayoutParams,
  RpcObsSyncSceneLayoutResult,
} from '@vtsuru/platform/rpc'
import type OBSWebSocket from 'obs-websocket-js'

import { isTauriRuntime } from '../tauri/runtime'

const VTSURU_OBS_FILTER_PREFIX = '[VTsuru] '
const ALLOWED_FILTER_EXTS = new Set(['.cube', '.png', '.shader', '.effect', '.hlsl'])
const MAX_FILTER_ASSET_BYTES = 16 * 1024 * 1024

interface RawSceneItemTransform {
  positionX?: number
  positionY?: number
  width?: number
  height?: number
  sourceWidth?: number
  sourceHeight?: number
  scaleX?: number
  scaleY?: number
  rotation?: number
  alignment?: number
}

interface RawSceneItem {
  sceneItemId?: number
  sourceName?: string
  inputKind?: string | null
  sceneItemEnabled?: boolean
  sceneItemTransform?: RawSceneItemTransform
}

function computeTopLeftFromAlignment(
  positionX: number,
  positionY: number,
  width: number,
  height: number,
  alignment: number,
): { x: number; y: number } {
  let x = positionX
  let y = positionY
  if ((alignment & 1) !== 0) x = positionX
  else if ((alignment & 2) !== 0) x = positionX - width
  else x = positionX - width / 2

  if ((alignment & 4) !== 0) y = positionY
  else if ((alignment & 8) !== 0) y = positionY - height
  else y = positionY - height / 2

  return { x: Math.round(x), y: Math.round(y) }
}

async function fetchObsCanvasSize(
  obs: OBSWebSocket,
): Promise<{ baseWidth: number; baseHeight: number }> {
  try {
    const res = await obs.call('GetVideoSettings')
    const baseWidth = typeof res.baseWidth === 'number' && res.baseWidth > 0 ? res.baseWidth : 1920
    const baseHeight =
      typeof res.baseHeight === 'number' && res.baseHeight > 0 ? res.baseHeight : 1080
    return { baseWidth, baseHeight }
  } catch {
    return { baseWidth: 1920, baseHeight: 1080 }
  }
}

export async function fetchObsSceneItems(
  obs: OBSWebSocket,
  sceneName: string,
): Promise<RpcObsSceneItemsResult> {
  const [{ baseWidth, baseHeight }, listRes] = await Promise.all([
    fetchObsCanvasSize(obs),
    obs.call('GetSceneItemList', { sceneName }),
  ])
  const rawItems = (listRes.sceneItems ?? []) as unknown as RawSceneItem[]
  const items: RpcObsSceneItemRef[] = rawItems.map((raw) => {
    const t = raw.sceneItemTransform ?? {}
    const width = Math.round(
      typeof t.width === 'number' && t.width > 0 ? t.width : (t.sourceWidth ?? 0) * (t.scaleX ?? 1),
    )
    const height = Math.round(
      typeof t.height === 'number' && t.height > 0
        ? t.height
        : (t.sourceHeight ?? 0) * (t.scaleY ?? 1),
    )
    const alignment = typeof t.alignment === 'number' ? t.alignment : 5
    const { x, y } = computeTopLeftFromAlignment(
      t.positionX ?? 0,
      t.positionY ?? 0,
      width,
      height,
      alignment,
    )
    return {
      sceneItemId: Number(raw.sceneItemId ?? 0),
      sourceName: String(raw.sourceName ?? ''),
      inputKind: String(raw.inputKind ?? 'unknown'),
      x,
      y,
      width,
      height,
      rotation: Math.round(Number(t.rotation ?? 0)),
      enabled: raw.sceneItemEnabled !== false,
    }
  })
  return { sceneName, baseWidth, baseHeight, items }
}

export async function upsertObsBrowserSource(
  obs: OBSWebSocket,
  params: { sceneName: string; sourceName: string; url: string; width: number; height: number },
): Promise<{ ok: boolean; created?: boolean; sceneItemId?: number; message?: string }> {
  const sceneName = params.sceneName.trim()
  const sourceName = params.sourceName.trim()
  const width = Math.max(16, Math.round(params.width))
  const height = Math.max(16, Math.round(params.height))
  if (!sceneName || !sourceName || !params.url) {
    return { ok: false, message: '场景名、源名称和 URL 不能为空' }
  }
  const inputSettings = {
    url: params.url,
    width,
    height,
    reroute_audio: false,
    shutdown: false,
    restart_when_active: false,
  }
  try {
    const listRes = await obs.call('GetSceneItemList', { sceneName })
    const rawItems = (listRes.sceneItems ?? []) as unknown as RawSceneItem[]
    const existing = rawItems.find((item) => item.sourceName === sourceName)
    if (existing && typeof existing.sceneItemId === 'number') {
      await obs.call('SetInputSettings', {
        inputName: sourceName,
        inputSettings,
        overlay: true,
      })
      await obs.call('SetSceneItemEnabled', {
        sceneName,
        sceneItemId: existing.sceneItemId,
        sceneItemEnabled: true,
      })
      return {
        ok: true,
        created: false,
        sceneItemId: existing.sceneItemId,
        message: `已更新浏览器源「${sourceName}」`,
      }
    }

    const inputsRes = await obs.call('GetInputList', { inputKind: 'browser_source' })
    const existingGlobal = (inputsRes.inputs ?? []).find(
      (inp) => String((inp as Record<string, unknown>).inputName ?? '') === sourceName,
    )
    let sceneItemId: number
    let created = false
    if (existingGlobal) {
      await obs.call('SetInputSettings', { inputName: sourceName, inputSettings, overlay: true })
      const added = await obs.call('CreateSceneItem', {
        sceneName,
        sourceName,
        sceneItemEnabled: true,
      })
      sceneItemId = added.sceneItemId
    } else {
      const createdRes = await obs.call('CreateInput', {
        sceneName,
        inputName: sourceName,
        inputKind: 'browser_source',
        inputSettings,
        sceneItemEnabled: true,
      })
      sceneItemId = createdRes.sceneItemId
      created = true
    }

    const { baseWidth, baseHeight } = await fetchObsCanvasSize(obs)
    await obs.call('SetSceneItemTransform', {
      sceneName,
      sceneItemId,
      sceneItemTransform: {
        alignment: 5,
        positionX: 0,
        positionY: 0,
        boundsType: 'OBS_BOUNDS_SCALE_INNER',
        boundsAlignment: 5,
        boundsWidth: baseWidth,
        boundsHeight: baseHeight,
      },
    })
    return {
      ok: true,
      created,
      sceneItemId,
      message: created ? `已创建浏览器源「${sourceName}」` : `已添加浏览器源「${sourceName}」`,
    }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

export async function syncObsSceneLayout(
  obs: OBSWebSocket,
  params: RpcObsSyncSceneLayoutParams,
): Promise<RpcObsSyncSceneLayoutResult> {
  const sceneName = params.sceneName.trim()
  if (!sceneName) return { ok: false, message: '目标 OBS 场景名不能为空' }
  const warnings: string[] = []
  try {
    const { baseWidth, baseHeight } = await fetchObsCanvasSize(obs)
    const sx = baseWidth / Math.max(1, params.canvasWidth)
    const sy = baseHeight / Math.max(1, params.canvasHeight)

    for (const unused of params.unusedBrowserSlots ?? []) {
      const res = await upsertObsBrowserSource(obs, {
        sceneName,
        sourceName: unused.sourceName,
        url: unused.url,
        width: unused.width,
        height: unused.height,
      })
      if (!res.ok) warnings.push(`槽位「${unused.sourceName}」失败: ${res.message ?? ''}`)
    }

    const slotIds = new Map<string, number>()
    for (const item of params.items) {
      if (item.kind !== 'browser-slot') continue
      const res = await upsertObsBrowserSource(obs, {
        sceneName,
        sourceName: item.sourceName,
        url: item.url,
        width: item.width,
        height: item.height,
      })
      if (res.ok && typeof res.sceneItemId === 'number') {
        slotIds.set(item.sourceName, res.sceneItemId)
      } else {
        warnings.push(`槽位「${item.sourceName}」写入失败: ${res.message ?? ''}`)
      }
    }

    const [sceneListRes, globalInputsRes] = await Promise.all([
      obs.call('GetSceneItemList', { sceneName }),
      obs.call('GetInputList'),
    ])
    const sceneItems = (sceneListRes.sceneItems ?? []) as unknown as RawSceneItem[]
    const globalNames = new Set(
      (globalInputsRes.inputs ?? []).map((i) =>
        String((i as Record<string, unknown>).inputName ?? ''),
      ),
    )

    const orderedIds: number[] = []
    for (const item of params.items) {
      if (item.kind === 'browser-slot') {
        const sid = slotIds.get(item.sourceName)
        if (sid !== undefined) orderedIds.push(sid)
        continue
      }
      const sourceName = item.sourceName.trim()
      if (!sourceName) continue
      let sceneItemId = sceneItems.find((raw) => raw.sourceName === sourceName)?.sceneItemId
      if (typeof sceneItemId !== 'number') {
        if (globalNames.has(sourceName)) {
          const created = await obs.call('CreateSceneItem', {
            sceneName,
            sourceName,
            sceneItemEnabled: item.visible,
          })
          sceneItemId = created.sceneItemId
          sceneItems.push({ sceneItemId, sourceName, sceneItemEnabled: item.visible })
        } else {
          warnings.push(`OBS 中未找到源「${sourceName}」`)
          continue
        }
      }
      await obs.call('SetSceneItemEnabled', {
        sceneName,
        sceneItemId,
        sceneItemEnabled: item.visible,
      })
      if (item.applyTransform) {
        await obs.call('SetSceneItemTransform', {
          sceneName,
          sceneItemId,
          sceneItemTransform: {
            alignment: 0,
            positionX: Math.round((item.x + item.width / 2) * sx),
            positionY: Math.round((item.y + item.height / 2) * sy),
            rotation: item.rotation,
            boundsType: 'OBS_BOUNDS_SCALE_INNER',
            boundsAlignment: 0,
            boundsWidth: Math.max(16, Math.round(item.width * sx)),
            boundsHeight: Math.max(16, Math.round(item.height * sy)),
            ...(item.crop
              ? {
                  cropTop: Math.max(0, Math.round(item.crop.top * sy)),
                  cropRight: Math.max(0, Math.round(item.crop.right * sx)),
                  cropBottom: Math.max(0, Math.round(item.crop.bottom * sy)),
                  cropLeft: Math.max(0, Math.round(item.crop.left * sx)),
                }
              : {}),
          },
        })
      }
      orderedIds.push(sceneItemId)
    }

    const latestList = await obs.call('GetSceneItemList', { sceneName })
    const topIdx = Math.max(0, (latestList.sceneItems?.length ?? orderedIds.length) - 1)
    for (const sceneItemId of orderedIds) {
      await obs.call('SetSceneItemIndex', { sceneName, sceneItemId, sceneItemIndex: topIdx })
    }
    return {
      ok: true,
      syncedCount: orderedIds.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      message: `已同步 ${orderedIds.length} 个图层到「${sceneName}」`,
    }
  } catch (err) {
    return {
      ok: false,
      warnings: warnings.length > 0 ? warnings : undefined,
      message: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function fetchObsFilterCapabilities(
  obs: OBSWebSocket,
  canStageLocalAssets: boolean,
): Promise<RpcObsFilterCapabilities> {
  try {
    const res = await obs.call('GetSourceFilterKindList')
    const filterKinds = Array.isArray(res.sourceFilterKinds)
      ? res.sourceFilterKinds.map((k) => String(k))
      : []
    const lower = new Set(filterKinds.map((k) => k.toLowerCase()))
    return {
      filterKinds,
      hasShaderFilter: lower.has('shader_filter'),
      hasCompositeBlur: lower.has('obs_composite_blur') || lower.has('composite_blur_filter'),
      canStageLocalAssets,
    }
  } catch {
    return {
      filterKinds: [],
      hasShaderFilter: false,
      hasCompositeBlur: false,
      canStageLocalAssets,
    }
  }
}

interface RawObsFilterItem {
  filterName?: string
  filterKind?: string
  filterEnabled?: boolean
}

export async function syncObsSourceFilters(
  obs: OBSWebSocket,
  params: RpcObsSyncFiltersParams,
): Promise<RpcObsSyncFiltersResult> {
  const sourceName = params.sourceName.trim()
  if (!sourceName) return { ok: false, message: '目标 OBS 源或场景名不能为空' }
  const prefix = params.managedPrefix ?? VTSURU_OBS_FILTER_PREFIX
  const warnings: string[] = []
  let appliedCount = 0

  try {
    const listRes = await obs.call('GetSourceFilterList', { sourceName })
    const existing = ((listRes.filters ?? []) as unknown as RawObsFilterItem[]).filter(
      (f) => typeof f.filterName === 'string' && f.filterName.startsWith(prefix),
    )
    const existingByName = new Map(existing.map((f) => [f.filterName!, f]))
    const desiredNames = new Set(params.filters.map((f) => f.filterName))

    for (const old of existing) {
      if (!old.filterName || desiredNames.has(old.filterName)) continue
      if (old.filterEnabled !== false) {
        await obs
          .call('SetSourceFilterEnabled', {
            sourceName,
            filterName: old.filterName,
            filterEnabled: false,
          })
          .catch(() => {})
      }
    }

    for (const spec of params.filters) {
      const prev = existingByName.get(spec.filterName)
      try {
        if (!prev) {
          if (!spec.enabled) continue
          await obs.call('CreateSourceFilter', {
            sourceName,
            filterName: spec.filterName,
            filterKind: spec.filterKind,
            filterSettings: spec.settings as Record<string, never>,
          })
          appliedCount += 1
        } else if (prev.filterKind && prev.filterKind !== spec.filterKind) {
          await obs.call('RemoveSourceFilter', { sourceName, filterName: spec.filterName })
          if (spec.enabled) {
            await obs.call('CreateSourceFilter', {
              sourceName,
              filterName: spec.filterName,
              filterKind: spec.filterKind,
              filterSettings: spec.settings as Record<string, never>,
            })
            appliedCount += 1
          }
        } else {
          if (spec.enabled) {
            await obs.call('SetSourceFilterSettings', {
              sourceName,
              filterName: spec.filterName,
              filterSettings: spec.settings as Record<string, never>,
              overlay: false,
            })
            appliedCount += 1
          }
          await obs.call('SetSourceFilterEnabled', {
            sourceName,
            filterName: spec.filterName,
            filterEnabled: spec.enabled,
          })
        }
      } catch (err) {
        warnings.push(
          `滤镜「${spec.filterName}」同步失败: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
    }

    return {
      ok: warnings.length === 0 || appliedCount > 0,
      appliedCount,
      warnings: warnings.length > 0 ? warnings : undefined,
      message: `已同步 ${appliedCount} 项受管滤镜到「${sourceName}」`,
    }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

export async function stageObsFilterAssetLocally(
  params: RpcObsStageFilterAssetParams,
): Promise<RpcObsStageFilterAssetResult> {
  const base = params.fileName.trim().replace(/^.*[\\/]/, '')
  const m = base.match(/^([a-zA-Z0-9._-]{1,80})(\.[a-zA-Z0-9]+)$/)
  const ext = m?.[2]?.toLowerCase() ?? ''
  if (!m || !ALLOWED_FILTER_EXTS.has(ext)) {
    return {
      ok: false,
      message: '仅支持 .cube / .png / .shader / .effect / .hlsl 滤镜资产',
    }
  }
  const stem = (m[1] ?? '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'asset'
  const safeName = `${stem}${ext}`

  if (!isTauriRuntime()) {
    return { ok: true, localPath: `memory://obs-filters/${safeName}` }
  }

  try {
    const cacheRoot = await appCacheDir()
    const filterDir = await join(cacheRoot, 'obs-filters')
    await mkdir(filterDir, { recursive: true })
    const localPath = await join(filterDir, safeName)

    if (typeof params.content === 'string') {
      if (params.content.length > MAX_FILTER_ASSET_BYTES) {
        return { ok: false, message: '滤镜文件超出 16 MB 限制' }
      }
      await writeTextFile(localPath, params.content)
      return { ok: true, localPath }
    }

    if (params.url && /^https?:\/\//i.test(params.url.trim())) {
      const resp = await tauriFetch(params.url.trim())
      if (!resp.ok) return { ok: false, message: `下载滤镜资产失败 (HTTP ${resp.status})` }
      const bytes = new Uint8Array(await resp.arrayBuffer())
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILTER_ASSET_BYTES) {
        return { ok: false, message: '下载的滤镜资产大小非法' }
      }
      await writeFile(localPath, bytes)
      return { ok: true, localPath }
    }

    return { ok: false, message: '缺少滤镜资产内容或下载链接' }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}
