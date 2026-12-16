<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isLoadingAccount, useAccount } from '@/api/account'
import { BiliAuthCodeStatusType } from '@/api/generated/model'
import ManageAuthGate from '@/apps/manage/components/layout/ManageAuthGate.vue'
import ManageContentGate from '@/apps/manage/components/layout/ManageContentGate.vue'
import ManageDemoBanner from '@/apps/manage/components/layout/ManageDemoBanner.vue'

import '@/apps/manage/styles/manage-page.css'
import ManageMusicPlayer from '@/apps/manage/components/layout/ManageMusicPlayer.vue'
import ManageSider from '@/apps/manage/components/layout/ManageSider.vue'
import ManageTopBar from '@/apps/manage/components/layout/ManageTopBar.vue'
import ManageUserGate from '@/apps/manage/components/layout/ManageUserGate.vue'
import { useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import { currentAPIKey } from '@/shared/config'
import { buildManageTokens, getThemeCssVars } from '@/shared/config/theme'
import { provideThemeScope } from '@/shared/config/theme/scope'
import { isDarkMode, toast } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { useMusicRequestProvider } from '@/domains/music/useMusicRequest'
import { isDesktopBridgeAvailable, refreshDesktopMusicHostStatus } from '@/shared/rpc/desktopBridge'

const manageTokens = computed(() => buildManageTokens(isDarkMode.value))
const manageCssVars = computed(() => getThemeCssVars(manageTokens.value))
provideThemeScope(manageCssVars)

const accountInfo = useAccount()
const route = useRoute()
const router = useRouter()
const biliAuth = useBiliAuth()
const musicRequestStore = useMusicRequestProvider()
const { workspace } = useManageWorkspace()
const playerFooterHeight = ref(0)

musicRequestStore.setHostContext('manage')

watch(
  () => musicRequestStore.delegatedToClient,
  (delegated) => {
    if (delegated) {
      playerFooterHeight.value = 0
    }
  },
)

let musicHostProbeSeq = 0

async function syncManageMusicHost() {
  const seq = ++musicHostProbeSeq
  if (accountInfo.value.id <= 0) {
    musicRequestStore.stopDanmakuListener()
    return
  }
  await refreshDesktopMusicHostStatus(false)
  if (seq !== musicHostProbeSeq || accountInfo.value.id <= 0) return
  if (musicRequestStore.canListenDanmaku) {
    musicRequestStore.startDanmakuListener()
  } else {
    musicRequestStore.stopDanmakuListener()
  }
}

function handleWindowFocusOrVisible() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (accountInfo.value.id <= 0 || isDesktopBridgeAvailable.value) return
  void refreshDesktopMusicHostStatus(false)
}

const showShell = computed(() => {
  if (isLoadingAccount.value) return false
  if (workspace.value === 'user' && !biliAuth.sessionLoaded) return false
  if (workspace.value === 'user') return accountInfo.value.id > 0 || biliAuth.isAuthed
  return accountInfo.value.id > 0
})

watch(
  () => accountInfo.value.id,
  (accountId, previousId) => {
    if (accountId > 0) {
      void syncManageMusicHost()
      if (musicRequestStore.originMusics.length === 0) {
        void musicRequestStore.loadLibrary()
      }
    } else {
      musicRequestStore.stopDanmakuListener()
    }
    if (
      accountId > 0 &&
      !previousId &&
      workspace.value === 'streamer' &&
      route.name === 'manage-index' &&
      route.query.action !== 'bind-bili' &&
      !accountInfo.value.isBiliVerified &&
      accountInfo.value.biliUserAuthInfo
    ) {
      void router.replace({ name: 'bili-user-points', query: { fromStreamerAutoRedirect: '1' } })
    }
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('focus', handleWindowFocusOrVisible)
  document.addEventListener('visibilitychange', handleWindowFocusOrVisible)

  if (currentAPIKey.value !== 'main') {
    toast.warning('你当前使用的是备用API节点, 可能会速度比较慢')
  }

  setTimeout(() => {
    if (accountInfo.value?.biliAuthCodeStatus == BiliAuthCodeStatusType.Inactive) {
      toast.error('你的身份码已失效, 请及时更新')
    }
  }, 500)
})

onUnmounted(() => {
  musicHostProbeSeq++
  window.removeEventListener('focus', handleWindowFocusOrVisible)
  document.removeEventListener('visibilitychange', handleWindowFocusOrVisible)
  if (musicRequestStore.hostContext === 'manage') {
    musicRequestStore.stopDanmakuListener()
    musicRequestStore.setHostContext('none')
  }
})
</script>

<template>
  <div
    class="manage-theme bg-background text-foreground text-xs h-screen w-full flex flex-col overflow-hidden"
    :style="manageCssVars"
  >
    <div
      v-if="showShell"
      class="manage-shell flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <div class="manage-shell__body flex-1 min-h-0 flex overflow-hidden">
        <ManageSider :account-info="accountInfo" />

        <div class="manage-shell__main relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <ManageDemoBanner />
          <ManageTopBar :account-name="workspace === 'user' ? biliAuth.biliAuth.name : accountInfo?.name" />
          <div class="manage-shell__scroll flex-1 min-h-0 overflow-y-auto flex flex-col">
            <div
              class="manage-shell__content flex-1 w-full min-w-[370px] max-[600px]:min-w-0 flex flex-col p-0 box-border"
              :style="playerFooterHeight > 0 ? { paddingBottom: `${playerFooterHeight + 8}px` } : undefined"
            >
              <ManageUserGate v-if="workspace === 'user'" />
              <ManageContentGate
                v-else
                :account-info="accountInfo"
              />
            </div>
          </div>

          <ManageMusicPlayer
            v-if="!musicRequestStore.delegatedToClient"
            @height-change="playerFooterHeight = $event"
          />
        </div>
      </div>
    </div>

    <ManageAuthGate v-else />
  </div>
</template>
