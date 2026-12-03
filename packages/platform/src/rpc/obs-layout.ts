import type OBSWebSocket from 'obs-websocket-js'

import type {
  RpcObsSceneItemRef,
  RpcObsSceneItemsResult,
  RpcObsSceneLayoutItem,
  RpcObsSyncSceneLayoutParams,
  RpcObsSyncSceneLayoutResult,
  RpcObsUpsertBrowserSourceParams,
  RpcObsUpsertBrowserSourceResult,
} from './contract'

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

async function addBrowserSource(
  obs: OBSWebSocket,
  sceneName: string,
  sourceName: string,
  inputSettings: Record<string, string | number | boolean>,
) {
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
  return { sceneItemId, created }
}

export async function upsertObsBrowserSource(
  obs: OBSWebSocket,
  params: RpcObsUpsertBrowserSourceParams,
): Promise<RpcObsUpsertBrowserSourceResult> {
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

    const { sceneItemId, created } = await addBrowserSource(
      obs,
      sceneName,
      sourceName,
      inputSettings,
    )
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

function nativeSourceTransform(
  item: Extract<RpcObsSceneLayoutItem, { kind: 'obs-source' }>,
  sx: number,
  sy: number,
) {
  return {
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
  }
}

async function syncBrowserSlots(
  obs: OBSWebSocket,
  sceneName: string,
  params: RpcObsSyncSceneLayoutParams,
  warnings: string[],
) {
  const slots = [
    ...(params.unusedBrowserSlots ?? []),
    ...params.items.filter((item) => item.kind === 'browser-slot'),
  ]
  const slotIds = new Map<string, number>()
  for (const { sourceName, url, width, height } of slots) {
    const result = await upsertObsBrowserSource(obs, { sceneName, sourceName, url, width, height })
    if (result.ok && result.sceneItemId !== undefined) slotIds.set(sourceName, result.sceneItemId)
    else warnings.push(`槽位「${sourceName}」写入失败：${result.message ?? '未知错误'}`)
  }
  return slotIds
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

    const slotIds = await syncBrowserSlots(obs, sceneName, params, warnings)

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
      if (!sourceName) {
        warnings.push('存在未绑定来源名称的 OBS 原生源图层')
        continue
      }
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
          sceneItemTransform: nativeSourceTransform(item, sx, sy),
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
