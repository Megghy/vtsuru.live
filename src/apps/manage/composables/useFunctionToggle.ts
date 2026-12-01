import { ref } from 'vue'

import { SetFunctionEnabled } from '@/api/account'
import type { FunctionTypes } from '@/api/generated/model'
import { useMessage } from '@/shared/utils'

/**
 * 统一封装「启用/禁用某个功能开关」的逻辑：调用 SetFunctionEnabled（内部请求成功后再同步 ACCOUNT.settings.enableFunctions）+ toast。
 */
export function useFunctionToggle(functionType: FunctionTypes, label: string) {
  const message = useMessage()
  const loading = ref(false)

  async function setEnable(enable: boolean) {
    loading.value = true
    try {
      const success = await SetFunctionEnabled(functionType, enable)
      if (!success) {
        message.error(`无法${enable ? '启用' : '禁用'}${label}功能`)
        return
      }
      message.success(`${label}功能已${enable ? '启用' : '禁用'}`)
    } catch (err) {
      message.error(`操作失败: ${String(err)}`)
    } finally {
      loading.value = false
    }
  }

  return { loading, setEnable }
}
