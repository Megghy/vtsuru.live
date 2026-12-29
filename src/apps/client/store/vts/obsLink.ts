import { watch } from 'vue'

import { useOBSStore } from '@/apps/client/store/useOBSStore'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import type { VtsConfig } from './config'
import type { VtsConnection } from './connection'
import type { VtsOperations } from './operations'

/** OBS 切场景 → 应用映射的 VTS 机位预设; 随 store 常驻, 不依赖面板是否打开 */
export function startVtsObsLink(config: VtsConfig, conn: VtsConnection, ops: VtsOperations) {
  const obs = useOBSStore()
  let timer: number | undefined

  function clearTimer() {
    window.clearTimeout(timer)
    timer = undefined
  }

  watch(
    () => config.obsLinkConfig.value.enabled,
    (enabled) => {
      if (!enabled) clearTimer()
    },
  )

  watch(
    () => obs.currentObsScene,
    (scene) => {
      clearTimer()
      const { enabled, sceneToPresetId, debounceMs } = config.obsLinkConfig.value
      const presetId = scene && sceneToPresetId[scene]
      if (!enabled || !presetId || !conn.connected.value) return
      timer = window.setTimeout(() => {
        timer = undefined
        if (!config.obsLinkConfig.value.enabled || !conn.connected.value) return
        ops.applyPreset(presetId).catch((err) => {
          conn.lastError.value = getClientErrorMessage(err, '应用 VTube Studio 机位预设失败', 'vts')
        })
      }, debounceMs)
    },
    { immediate: true },
  )
}
