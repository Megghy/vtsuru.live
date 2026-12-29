import { ref, computed, watch, onMounted } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import {
  startLive,
  stopLive,
  updateRoom,
  getLiveAreas,
  getLiveVersion,
  getMainManageUid,
  resolveStartLiveFaceAuth,
  updateRoomNews,
} from '@/apps/client/api/live-manage'
import type { FaceAuthChallenge, LiveArea } from '@/apps/client/api/live-manage'
import { isLiveStreaming, roomInfo } from '@/apps/client/data/info'
import { useOBSStore } from '@/apps/client/store/useOBSStore'
import { useTauriStore } from '@/apps/client/store/useTauriStore'
import { safeTauriLog } from '@/apps/client/utils/tauriRuntime'
import { formatClientError, getClientErrorMessage } from '@/apps/client/utils/clientError'

import { useLiveCover } from './useLiveCover'

interface RtmpInfoState {
  server: string
  code: string
}

const RTMP_INFO_KEY = 'webfetcher.rtmpInfo'

/**
 * 直播控制 composable: 集中管理开播/停播/房间设置/公告/封面/推流码等状态与逻辑。
 * 在页面容器中调用一次, 将返回对象作为 prop 传递给各子组件。
 */
export function useLiveControl() {
  const accountInfo = useAccount()
  const obsStore = useOBSStore()
  const tauriStore = useTauriStore()
  const cover = useLiveCover()

  // 直播状态（初始与全局单一真源同步，后续随 roomInfo/streamingInfo 保持同步）
  const isLiving = ref(isLiveStreaming.value)
  const rtmpServer = ref('')
  const rtmpCode = ref('')

  // 直播设置
  const liveAreaId = ref(0)
  const liveTitle = ref('')
  const hasEditedTitle = ref(false)
  const hasEditedArea = ref(false)
  const roomAnnouncement = ref('')
  const liveAreas = ref<LiveArea[]>([])
  const isUpdatingAnnouncement = ref(false)

  // 人脸认证
  const faceAuthQrCode = ref('')
  const faceAuthChallenge = ref<FaceAuthChallenge | null>(null)
  const showFaceAuthModal = ref(false)
  const isStartingLive = ref(false)

  // 直播姬版本信息
  const liveVersionInfo = ref<{ version: string; build: number } | null>(null)

  const areaOptions = computed(() => {
    const parentMap = new Map<number, { label: string; value: number; children: { label: string; value: number }[] }>()
    liveAreas.value.forEach((area) => {
      if (!parentMap.has(area.parent_id)) {
        parentMap.set(area.parent_id, {
          label: area.parent_name,
          value: area.parent_id,
          children: [],
        })
      }
      parentMap.get(area.parent_id).children.push({
        label: area.name,
        value: area.id,
      })
    })
    return Array.from(parentMap.values())
  })

  const titleChanged = computed(() => {
    const info = roomInfo.value
    if (!info) return false
    // 只有用户实际编辑过标题且当前值与房间信息不同，才认为已修改
    return !!hasEditedTitle.value && !!liveTitle.value && liveTitle.value !== (info.title || '')
  })

  const areaChanged = computed(() => {
    const info = roomInfo.value
    if (!info) return false
    return !!hasEditedArea.value && !!liveAreaId.value && liveAreaId.value !== Number(info.area_id)
  })

  const needUpdateBeforeLive = computed(() => {
    const info = roomInfo.value
    if (!info) return false
    return titleChanged.value || areaChanged.value
  })

  // 根据房间信息尝试同步直播分区（仅在当前未选择分区且分区存在于列表中时生效）
  function syncAreaFromRoomInfo() {
    const info = roomInfo.value
    if (!info || liveAreaId.value) return

    const areaId = Number(info.area_id)
    const areaName = info.area_name?.trim()
    const parentName = info.parent_area_name?.trim()

    if (!areaId && !areaName) return

    // 1. 优先按 id 精确匹配
    let matched = liveAreas.value.find((area) => area.id === areaId)

    // 2. 如果 id 找不到，尝试用名称匹配（父分区名 + 子分区名）
    if (!matched && areaName) {
      matched = liveAreas.value.find((area) => {
        const childNameMatch = area.name === areaName
        const parentMatch = parentName ? area.parent_name === parentName : true
        return childNameMatch && parentMatch
      })
    }

    if (matched) {
      liveAreaId.value = matched.id
    }
  }

  const loadLiveAreas = async () => {
    try {
      liveAreas.value = await getLiveAreas()
    } catch (err) {
      console.error('加载直播分区失败:', err)
      toast.error('加载直播分区失败')
    }
  }

  // 获取直播姬版本号
  const fetchLiveVersion = async () => {
    const versionInfo = await getLiveVersion()
    if (versionInfo) {
      liveVersionInfo.value = {
        version: versionInfo.curr_version,
        build: versionInfo.build,
      }
    }
  }

  const markTitleEdited = () => {
    hasEditedTitle.value = true
  }

  const markAreaEdited = () => {
    hasEditedArea.value = true
  }

  const handleUpdateAnnouncement = async () => {
    const roomId = accountInfo.value.biliRoomId || accountInfo.value.streamerInfo?.roomId
    if (!roomId) {
      toast.error('无法获取直播间ID')
      return
    }

    if (roomAnnouncement.value.length > 60) {
      toast.error('公告内容不能超过60个字符')
      return
    }

    try {
      isUpdatingAnnouncement.value = true
      toast.info('正在更新直播间公告...')
      const response = await updateRoomNews({
        roomId,
        content: roomAnnouncement.value,
      })

      if (response.code === 0) {
        toast.success('直播间公告已更新')
      } else {
        toast.error(formatClientError('更新公告失败', response.message, 'bili'))
      }
    } catch (err: any) {
      console.error('更新直播间公告失败:', err)
      toast.error(formatClientError('更新公告失败', err, 'bili'))
    } finally {
      isUpdatingAnnouncement.value = false
    }
  }

  // __LIVE_METHODS__
  // 开始直播
  const handleStartLive = async () => {
    if (isStartingLive.value) return
    if (!liveAreaId.value) {
      toast.error('请选择直播分区')
      return
    }

    const roomId = accountInfo.value.biliRoomId || accountInfo.value.streamerInfo?.roomId
    if (!roomId) {
      toast.error('无法获取直播间ID')
      return
    }

    isStartingLive.value = true
    try {
      toast.info('正在开播...')

      // 确保已获取直播姬版本
      if (!liveVersionInfo.value) {
        await fetchLiveVersion()
      }

      // 调用B站开播API，使用真实的直播姬版本号
      const response = await startLive({
        roomId,
        areaV2: liveAreaId.value,
        platform: 'pc_link',
        version: liveVersionInfo.value?.version || '7.19.0.9432',
        build: liveVersionInfo.value?.build || 9432,
      })

      // 统一识别 B站各类人脸认证风控（60024 / 60043 / need_face_auth / 含人脸文案等）
      let faceAuth = resolveStartLiveFaceAuth(response)
      if (faceAuth && !faceAuth.qrContent) {
        const uid = await getMainManageUid(accountInfo.value.biliId)
        faceAuth = resolveStartLiveFaceAuth(response, uid)
      }
      if (faceAuth) {
        safeTauriLog.warn(
          `开播触发人脸认证: code=${response.code}, msg=${faceAuth.reason}, hasQr=${Boolean(response.data?.qr)}, fallback=${faceAuth.isFallbackUrl}`,
        )
        faceAuthChallenge.value = faceAuth
        faceAuthQrCode.value = faceAuth.qrContent
        showFaceAuthModal.value = true
        toast.warning(getClientErrorMessage(faceAuth.reason, '需要进行人脸认证', 'bili'))
        return
      }

      if (response.code === 0 && response.data?.rtmp) {
        const rtmp = response.data.rtmp
        rtmpServer.value = rtmp.addr
        rtmpCode.value = rtmp.code

        try {
          await tauriStore.set(RTMP_INFO_KEY, {
            server: rtmpServer.value,
            code: rtmpCode.value,
          })
        } catch (err) {
          console.error('保存推流信息失败:', err)
        }

        toast.success('已开播')

        // 设置直播状态
        isLiving.value = true

        // 自动切换到开播场景（不影响直播流程）
        if (obsStore.obsSceneConfig.autoSwitchEnabled && obsStore.obsSceneConfig.startScene) {
          try {
            const switched = await obsStore.switchToScene(obsStore.obsSceneConfig.startScene)
            if (!switched) {
              console.warn('开播场景切换失败，但直播已正常开始')
            }
          } catch (err) {
            console.error('开播场景切换异常:', err)
          }
        }

        // 自动开始 OBS 推流（在开播之后）
        if (obsStore.obsSceneConfig.autoToggleStream && obsStore.obsConnected) {
          try {
            await obsStore.startObsStream()
          } catch (err) {
            console.error('自动开始 OBS 推流异常:', err)
          }
        }

        // 开播自动发动态（若主播开启了联动）
        void import('@/apps/client/store/useBiliDynamicAutomation').then(({ useBiliDynamicAutomation }) => {
          void useBiliDynamicAutomation().handleLiveStarted(liveTitle.value || roomInfo.value?.title, roomId)
        })
      } else {
        toast.error(formatClientError('开播失败', response.message || response.msg, 'bili'))
        console.error('开播失败详情:', response)
      }
    } catch (err: any) {
      console.error('开播失败:', err)
      toast.error(formatClientError('开播失败', err, 'bili'))
    } finally {
      isStartingLive.value = false
    }
  }

  // __LIVE_METHODS2__
  const handleStartLiveWithUpdate = async () => {
    const roomId = accountInfo.value.biliRoomId || accountInfo.value.streamerInfo?.roomId
    if (!roomId) {
      toast.error('无法获取直播间ID')
      return
    }

    try {
      toast.info('正在更新直播间信息...')

      const response = await updateRoom({
        roomId,
        title: liveTitle.value || undefined,
        areaId: liveAreaId.value || undefined,
      })

      if (response.code === 0) {
        toast.success('直播间信息更新成功，开始开播...')
        if (roomInfo.value) {
          if (liveTitle.value) {
            roomInfo.value.title = liveTitle.value
          }
          if (liveAreaId.value) {
            // @ts-ignore - roomInfo 中的 area_id 为后端返回字段
            roomInfo.value.area_id = liveAreaId.value
          }
        }
        await handleStartLive()
      } else {
        toast.error(formatClientError('更新直播间信息失败', response.message || response.msg, 'bili'))
      }
    } catch (err: any) {
      console.error('更新直播间信息失败:', err)
      toast.error(formatClientError('更新直播间信息失败', err, 'bili'))
    }
  }

  // 停止直播
  const handleStopLive = async () => {
    const roomId = accountInfo.value.biliRoomId || accountInfo.value.streamerInfo?.roomId
    if (!roomId) {
      toast.error('无法获取直播间ID')
      return
    }

    try {
      toast.info('正在下播...')

      // 自动停止 OBS 推流（在下播之前）
      if (obsStore.obsSceneConfig.autoToggleStream && obsStore.obsConnected) {
        try {
          await obsStore.stopObsStream()
        } catch (err) {
          console.error('自动停止 OBS 推流异常:', err)
        }
      }

      // 调用B站下播API
      const response = await stopLive({
        roomId,
        platform: 'pc_link',
      })

      if (response.code === 0) {
        toast.success('已下播')

        // 设置直播状态
        isLiving.value = false

        // 自动切换到下播场景（不影响下播流程）
        if (obsStore.obsSceneConfig.autoSwitchEnabled && obsStore.obsSceneConfig.stopScene) {
          try {
            const switched = await obsStore.switchToScene(obsStore.obsSceneConfig.stopScene)
            if (!switched) {
              console.warn('下播场景切换失败，但下播已正常完成')
            }
          } catch (err) {
            console.error('下播场景切换异常:', err)
          }
        }

        // 下播自动清理开播动态并恢复原置顶
        void import('@/apps/client/store/useBiliDynamicAutomation').then(({ useBiliDynamicAutomation }) => {
          void useBiliDynamicAutomation().handleLiveEnded()
        })
      } else {
        toast.error(formatClientError('下播失败', response.message || response.msg, 'bili'))
      }
    } catch (err: any) {
      console.error('下播失败:', err)
      toast.error(formatClientError('下播失败', err, 'bili'))
    }
  }

  // 更新直播间信息
  const handleUpdateRoom = async () => {
    if (!liveTitle.value && !liveAreaId.value) {
      toast.error('请至少填写一项要修改的信息')
      return
    }

    const roomId = accountInfo.value.biliRoomId || accountInfo.value.streamerInfo?.roomId
    if (!roomId) {
      toast.error('无法获取直播间ID')
      return
    }

    try {
      toast.info('正在更新直播间信息...')

      const response = await updateRoom({
        roomId,
        title: liveTitle.value || undefined,
        areaId: liveAreaId.value || undefined,
      })

      if (response.code === 0) {
        toast.success('直播间信息已更新')
        if (roomInfo.value) {
          if (liveTitle.value) {
            roomInfo.value.title = liveTitle.value
          }
          if (liveAreaId.value) {
            // @ts-ignore
            roomInfo.value.area_id = liveAreaId.value
          }
        }
      } else {
        toast.error(formatClientError('更新直播间信息失败', response.message || response.msg, 'bili'))
      }
    } catch (err: any) {
      console.error('更新直播间信息失败:', err)
      toast.error(formatClientError('更新直播间信息失败', err, 'bili'))
    }
  }

  // 关闭人脸认证弹窗
  const closeFaceAuthModal = () => {
    showFaceAuthModal.value = false
    faceAuthQrCode.value = ''
    faceAuthChallenge.value = null
  }

  // 完成人脸认证后关闭弹窗并立即重试开播
  const retryStartLiveAfterFaceAuth = async () => {
    closeFaceAuthModal()
    await handleStartLive()
  }

  // 复制到剪贴板
  const copyToClipboard = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast.success('已复制到剪贴板')
      })
      .catch((err) => {
        console.error('复制失败:', err)
        toast.error('复制失败')
      })
  }

  // 同步推流码到 OBS
  const handleSyncStreamKeyToObs = async () => {
    if (!rtmpServer.value || !rtmpCode.value) {
      toast.error('推流信息不完整')
      return
    }
    await obsStore.syncStreamKeyToObs(rtmpServer.value, rtmpCode.value)
  }

  // 初始化
  onMounted(async () => {
    await loadLiveAreas()
    await fetchLiveVersion() // 获取直播姬版本号

    // 初始化OBS store
    await obsStore.init()

    try {
      const savedRtmp = await tauriStore.get<RtmpInfoState | null>(RTMP_INFO_KEY)
      if (savedRtmp) {
        rtmpServer.value = savedRtmp.server || ''
        rtmpCode.value = savedRtmp.code || ''
      }
    } catch (err) {
      console.error('加载已保存的推流信息失败:', err)
    }

    // 从当前直播间信息获取初始值
    if (roomInfo.value) {
      liveTitle.value = roomInfo.value.title || ''
      roomAnnouncement.value = roomInfo.value.description || ''
      syncAreaFromRoomInfo()
    }
  })

  // 与全局在播状态保持同步（覆盖外部/直播姬开播或下播场景）
  watch(isLiveStreaming, (live) => {
    isLiving.value = live
  })

  // 当 roomInfo 异步更新且当前未选择分区时，同步一次分区
  watch(roomInfo, (val) => {
    if (!val) return
    isLiving.value = val.live_status === 1
    if (!liveTitle.value) {
      liveTitle.value = val.title || ''
    }
    if (!roomAnnouncement.value) {
      roomAnnouncement.value = val.description || ''
    }
    syncAreaFromRoomInfo()
  })

  // 当分区列表异步加载完成后，如果当前未选择分区且 roomInfo 中已有分区信息，也尝试同步一次
  watch(liveAreas, () => {
    syncAreaFromRoomInfo()
  })

  return {
    ...cover,
    isLiving,
    rtmpServer,
    rtmpCode,
    liveAreaId,
    liveTitle,
    roomAnnouncement,
    liveAreas,
    isUpdatingAnnouncement,
    faceAuthQrCode,
    faceAuthChallenge,
    showFaceAuthModal,
    isStartingLive,
    areaOptions,
    titleChanged,
    areaChanged,
    needUpdateBeforeLive,
    handleUpdateAnnouncement,
    markTitleEdited,
    markAreaEdited,
    handleStartLive,
    handleStartLiveWithUpdate,
    handleStopLive,
    handleUpdateRoom,
    closeFaceAuthModal,
    retryStartLiveAfterFaceAuth,
    copyToClipboard,
    handleSyncStreamKeyToObs,
  }
}

export type LiveControl = ReturnType<typeof useLiveControl>
