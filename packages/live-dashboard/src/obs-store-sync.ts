import { ApiBusinessError, ApiHttpError, unwrapOk } from '@vtsuru/api'
import {
  getApiObsStoreSyncGetState,
  postApiObsStoreSyncUpdateState,
} from '@vtsuru/api/generated/obs-store'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { parseObsStoreData } from '@vtsuru/shared'

type ObsState = Record<string, unknown>

export async function updateObsStoreState(
  component: string,
  rawChannel: string,
  update: (state: ObsState) => ObsState,
) {
  const channel = resolveObsSyncChannel(rawChannel)
  async function write() {
    const snapshot = unwrapOk(await getApiObsStoreSyncGetState({ component, channel }))
    const current = snapshot.data == null ? {} : parseObsStoreData(snapshot.data)
    if (!current) throw new Error('OBS 组件状态格式无效')
    return unwrapOk(
      await postApiObsStoreSyncUpdateState({
        component,
        channel,
        data: JSON.stringify(update(current)),
        expectedHash: snapshot.hash,
      }),
    )
  }

  try {
    return await write()
  } catch (error) {
    const conflict =
      (error instanceof ApiBusinessError && error.code === 409) ||
      (error instanceof ApiHttpError && error.status === 409)
    if (!conflict) throw error
    return write()
  }
}

export function patchObsStoreRuntime(state: ObsState, patch: ObsState): ObsState {
  const runtime = parseObsStoreData(state.runtime)
  if (runtime) return { ...state, runtime: { ...runtime, ...patch } }
  const legacyRuntime = parseObsStoreData(state.state)
  if (legacyRuntime) return { ...state, state: { ...legacyRuntime, ...patch } }
  if (state.config || state.settings) return { ...state, runtime: patch }
  return { ...state, ...patch }
}
