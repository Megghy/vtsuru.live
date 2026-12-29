import { computed, ref } from 'vue'

import { useAccount } from '@/api/account'
import type { ResponseBiliLiveReserveModel } from '@/api/generated/model'
import {
  getApiScheduleBiliReserve,
  postApiScheduleBiliReserveAutoSync,
  postApiScheduleBiliReserveRefresh,
} from '@/api/generated/schedule/schedule'
import { getUserErrorMessage, useMessage } from '@/shared/utils'

export function useScheduleReserve(accountInfo: ReturnType<typeof useAccount>, message: ReturnType<typeof useMessage>) {
  const biliReserve = ref<ResponseBiliLiveReserveModel>({
    items: [],
    fetchedAt: 0,
    intervalMinutes: 15,
    syncEnabled: false,
  })
  const refreshingReserve = ref(false)
  const syncingReserve = ref(false)
  const liveRoomUrl = computed(() =>
    accountInfo.value?.biliRoomId ? `https://live.bilibili.com/${accountInfo.value.biliRoomId}` : undefined,
  )

  async function loadBiliReserve() {
    if (!accountInfo.value?.id) return
    try {
      const response = await getApiScheduleBiliReserve({
        id: String(accountInfo.value.id),
      })
      if (response.code === 200 && response.data) {
        biliReserve.value = response.data
        if (accountInfo.value.settings) {
          accountInfo.value.settings.syncBiliLiveReserveToSchedule = response.data.syncEnabled
        }
      }
    } catch {
      message.error('加载 B站预约失败')
    }
  }

  async function refreshBiliReserve() {
    refreshingReserve.value = true
    try {
      const response = await postApiScheduleBiliReserveRefresh()
      if (response.code === 200 && response.data) {
        biliReserve.value = response.data
        message.success('已刷新 B站预约')
      } else {
        message.error(getUserErrorMessage(response.message, '刷新失败'))
      }
    } catch {
      message.error('刷新失败')
    } finally {
      refreshingReserve.value = false
    }
  }

  async function setBiliReserveAutoSync(enable: boolean) {
    syncingReserve.value = true
    try {
      const response = await postApiScheduleBiliReserveAutoSync({
        enable,
      })
      if (response.code === 200 && response.data) {
        biliReserve.value = response.data
        if (accountInfo.value?.settings) {
          accountInfo.value.settings.syncBiliLiveReserveToSchedule = response.data.syncEnabled
        }
        message.success(enable ? '已开启写入日程表' : '已关闭写入日程表')
      } else {
        message.error(getUserErrorMessage(response.message, '设置失败'))
      }
    } catch {
      message.error('设置失败')
    } finally {
      syncingReserve.value = false
    }
  }

  return {
    biliReserve,
    refreshingReserve,
    syncingReserve,
    liveRoomUrl,
    loadBiliReserve,
    refreshBiliReserve,
    setBiliReserveAutoSync,
  }
}
