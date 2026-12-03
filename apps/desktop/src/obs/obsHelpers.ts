import { appCacheDir, join } from '@tauri-apps/api/path'
import { mkdir, writeFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import type {
  RpcObsFilterCapabilities,
  RpcObsStageFilterAssetParams,
  RpcObsStageFilterAssetResult,
  RpcObsSyncFiltersParams,
  RpcObsSyncFiltersResult,
} from '@vtsuru/platform/rpc'
import type OBSWebSocket from 'obs-websocket-js'

import { isTauriRuntime } from '../tauri/runtime'

const VTSURU_OBS_FILTER_PREFIX = '[VTsuru] '
const ALLOWED_FILTER_EXTS = new Set(['.cube', '.png', '.shader', '.effect', '.hlsl'])
const MAX_FILTER_ASSET_BYTES = 16 * 1024 * 1024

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
