<script lang="ts" setup>
import { getEnabledUserFunctions } from '@/domains/user-page/featureMeta'
import { useAccount } from '@/api/account'
import { FunctionTypes } from '@/api/generated/model'
import { Button } from '@/shared/ui/button'
import { computed, ref, watch } from 'vue'

import type { ResponseUserInfo, ResponseVideoCollectModel } from '@/api/generated/model'
import { getApiVideoCollectGetActive } from '@/api/generated/video-collect/video-collect'
import VideoCollectInfoCard from '@/apps/user/components/VideoCollectInfoCard.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { formatUserError, useMessage } from '@/shared/utils'

const props = defineProps<{
  userInfo: ResponseUserInfo
}>()
const accountInfo = useAccount()
const isOwner = computed(() => Boolean(props.userInfo?.id && props.userInfo.id === accountInfo.value.id))
const featureEnabled = computed(() => getEnabledUserFunctions(props.userInfo).has(FunctionTypes.VideoCollect))

const isLoading = ref(true)
const message = useMessage()

const videoTables = ref<ResponseVideoCollectModel[]>([])

async function get() {
  try {
    isLoading.value = true
    const data = await getApiVideoCollectGetActive({
      id: String(props.userInfo.id),
    })
    if (data.code === 200) {
      videoTables.value = data.data ?? []
    } else {
      message.error(formatUserError('加载征集列表失败', data.message))
    }
  } catch (err) {
    console.error(err)
    message.error(formatUserError('加载征集列表失败', err))
  } finally {
    isLoading.value = false
  }
}

watch(() => featureEnabled.value && props.userInfo.id, (id) => {
  videoTables.value = []
  if (id) void get()
  else isLoading.value = false
}, { immediate: true })
</script>

<template>
  <div v-if="!featureEnabled" class="min-w-0 flex flex-col items-center gap-3 py-12 text-muted-foreground">
    <template v-if="userInfo">
      <p>视频征集暂未开放</p>
      <Button v-if="isOwner" as-child variant="outline">
        <RouterLink :to="{ name: 'manage-videoCollect' }">前往后台开启</RouterLink>
      </Button>
    </template>
  </div>
  <div v-else class="flex flex-col gap-[var(--vtsuru-page-spacing)]">
    <Card v-reveal="'section'">
      <CardHeader class="py-3 px-4">
        <CardTitle class="text-base font-medium">视频征集</CardTitle>
      </CardHeader>
      <CardContent class="p-4">
        <MotionContentSwap
          :swap-key="isLoading ? 'loading' : videoTables.length === 0 ? 'empty' : 'ready'"
        >
          <PageSkeleton
            v-if="isLoading"
            variant="cards"
            :count="4"
            :columns="2"
          />
          <div
            v-else-if="videoTables.length === 0"
            class="flex justify-center py-5"
          >
            <Empty description="没有正在进行的征集表" />
          </div>
          <div
            v-else
            class="video-collect-list flex flex-col divide-y divide-border"
          >
            <div
              v-for="item in videoTables"
              :key="item.id"
              v-reveal="'card'"
              class="py-3 first:pt-0 last:pb-0"
            >
              <VideoCollectInfoCard
                :item="item"
                can-click
                from="user"
              />
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>
  </div>
</template>
