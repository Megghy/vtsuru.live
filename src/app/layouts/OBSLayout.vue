<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import '@/apps/obs-store/components/shared/obsThemes.css'
import { useAccount } from '@/api/account'
import { firstQueryValue } from '@/shared/obs/obsUrl'
import type { AuthInfo } from '@/shared/services/DanmakuClients/OpenLiveClient'
import { Spin } from '@/shared/ui/spin'

const route = useRoute()
const visible = ref(true)
const active = ref(true)
const accountInfo = useAccount()

const code = computed(() => {
  const queryCode = firstQueryValue(route.query.code).trim()
  if (queryCode) return queryCode
  return accountInfo.value.id ? accountInfo.value.biliAuthCode : undefined
})
const openLiveAuth = computed(() => (accountInfo.value.id ? undefined : (route.query as unknown as AuthInfo)))

onMounted(() => {
  if (window.obsstudio) {
    window.obsstudio.onVisibilityChange = function (visibility: boolean) {
      visible.value = visibility
    }
    window.obsstudio.onActiveChange = function (a: boolean) {
      active.value = a
    }
  }
})
</script>

<template>
  <div class="obs-container">
    <RouterView v-slot="{ Component }">
      <KeepAlive :max="4">
        <Suspense>
          <component
            :is="Component"
            :active
            :visible
            :code="code"
            :open-live-auth="openLiveAuth"
          />
          <template #fallback>
            <div class="flex-center w-full h-full min-h-[100px]">
              <Spin size="medium" />
            </div>
          </template>
        </Suspense>
      </KeepAlive>
    </RouterView>
  </div>
</template>

<style>
.obs-container {
  height: 100vh;
  overflow: hidden;
  position: relative;
}
</style>
