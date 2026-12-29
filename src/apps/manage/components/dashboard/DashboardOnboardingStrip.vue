<script setup lang="ts">
import { ArrowRight, CheckCircle2, Layers, LifeBuoy, Link2, Radio, X } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { BiliAuthCodeStatusType, type ResponseAccountInfo } from '@/api/generated/model'
import { getAccountPublicLinkItems } from '@/domains/user-page/publicLinks'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'

const props = defineProps<{
  accountInfo: ResponseAccountInfo
}>()

const emit = defineEmits<{
  bindBili: []
  openSettings: []
  openLinks: []
}>()

const router = useRouter()
const dismissed = usePersistedStorage<boolean>(
  () => `vtsuru:dashboard:onboarding-dismissed:${props.accountInfo.id}`,
  false,
)
const obsStepVisited = usePersistedStorage<boolean>(
  () => `vtsuru:dashboard:onboarding-obs-visited:${props.accountInfo.id}`,
  false,
)

const step1Done = computed(
  () =>
    Boolean(props.accountInfo.isBiliVerified) &&
    props.accountInfo.biliAuthCodeStatus !== BiliAuthCodeStatusType.Inactive,
)

const step2Done = computed(() =>
  getAccountPublicLinkItems(props.accountInfo).some((item) => item.functionType != null && item.enabled),
)

const step3Done = computed(
  () => Boolean(props.accountInfo.eventFetcherState?.online) || Boolean(obsStepVisited.value),
)

const completedCount = computed(() => [step1Done.value, step2Done.value, step3Done.value].filter(Boolean).length)
const visible = computed(() => !dismissed.value && completedCount.value < 3)

function openObsStore() {
  obsStepVisited.value = true
  void router.push({ name: 'manage-obsStore' })
}

function openClientDownload() {
  obsStepVisited.value = true
  void router.push({ name: 'client-download' })
}
</script>

<template>
  <Card
    v-if="visible"
    class="border-brand/25 bg-card"
  >
    <CardContent class="p-3.5 space-y-3">
      <div class="flex-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-xs font-semibold text-foreground">开播准备</span>
          <Badge
            variant="secondary"
            size="xs"
            class="font-mono tabular-nums"
          >
            {{ completedCount }} / 3
          </Badge>
        </div>
        <div class="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            class="gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'support' })"
          >
            <LifeBuoy class="size-3.5 text-brand" />
            <span>技术支持</span>
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="收起开播准备"
            @click="dismissed = true"
          >
            <X class="size-3.5" />
          </Button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <!-- Step 1 -->
        <div
          class="flex flex-col justify-between gap-2.5 rounded-lg border p-2.5 transition-colors"
          :class="step1Done ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-muted/20'"
        >
          <div class="flex items-start gap-2">
            <component
              :is="step1Done ? CheckCircle2 : Radio"
              class="size-4 shrink-0 mt-0.5"
              :class="step1Done ? 'text-emerald-500' : 'text-brand'"
            />
            <div class="min-w-0 space-y-0.5">
              <div class="text-xs font-medium text-foreground">1. 绑定B站身份码</div>
              <div class="text-[11px] text-muted-foreground">
                {{ step1Done ? '已接入直播间' : '解锁弹幕点播、排队、投票与中控台' }}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <Button
              v-if="!step1Done"
              size="xs"
              variant="brand"
              class="gap-1"
              @click="emit('bindBili')"
            >
              立即绑定
              <ArrowRight class="size-3" />
            </Button>
            <span
              v-else
              class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium"
            >
              已完成
            </span>
          </div>
        </div>

        <!-- Step 2 -->
        <div
          class="flex flex-col justify-between gap-2.5 rounded-lg border p-2.5 transition-colors"
          :class="step2Done ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-muted/20'"
        >
          <div class="flex items-start gap-2">
            <component
              :is="step2Done ? CheckCircle2 : Link2"
              class="size-4 shrink-0 mt-0.5"
              :class="step2Done ? 'text-emerald-500' : 'text-foreground'"
            />
            <div class="min-w-0 space-y-0.5">
              <div class="text-xs font-medium text-foreground">2. 开启公开页功能</div>
              <div class="text-[11px] text-muted-foreground">
                {{ step2Done ? '已开启对外展示模块' : '挑选歌单、日程、提问箱等公开模块' }}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <Button
              size="xs"
              :variant="step2Done ? 'ghost' : 'outline'"
              @click="emit('openSettings')"
            >
              功能开关
            </Button>
            <Button
              size="xs"
              variant="ghost"
              @click="emit('openLinks')"
            >
              公开链接
            </Button>
          </div>
        </div>

        <!-- Step 3 -->
        <div
          class="flex flex-col justify-between gap-2.5 rounded-lg border p-2.5 transition-colors"
          :class="step3Done ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border bg-muted/20'"
        >
          <div class="flex items-start gap-2">
            <component
              :is="step3Done ? CheckCircle2 : Layers"
              class="size-4 shrink-0 mt-0.5"
              :class="step3Done ? 'text-emerald-500' : 'text-foreground'"
            />
            <div class="min-w-0 space-y-0.5">
              <div class="text-xs font-medium text-foreground">3. 了解 OBS 与客户端</div>
              <div class="text-[11px] text-muted-foreground">
                {{
                  accountInfo.eventFetcherState?.online
                    ? '桌面客户端已连接'
                    : step3Done
                      ? '已了解 OBS 组件与桌面客户端'
                      : '网页与 OBS 直接可用，桌面客户端可选后台常驻'
                }}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <Button
              size="xs"
              variant="outline"
              @click="openObsStore"
            >
              OBS 组件库
            </Button>
            <Button
              size="xs"
              variant="ghost"
              @click="openClientDownload"
            >
              桌面客户端
            </Button>
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
