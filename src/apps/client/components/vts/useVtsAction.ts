import { getClientErrorMessage } from '@/apps/client/utils/clientError'
import { useMessage } from '@/shared/utils'

export function useVtsAction() {
  const message = useMessage()

  async function run<T>(fn: () => T | Promise<T>, successMsg?: string): Promise<T | undefined> {
    try {
      const result = await fn()
      if (successMsg) message.success(successMsg)
      return result
    } catch (err) {
      message.error(getClientErrorMessage(err, 'VTube Studio 操作失败，请检查连接状态', 'vts'))
    }
  }

  return { run, message }
}
