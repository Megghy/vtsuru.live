<script setup lang="ts">
import { Check, Copy, ExternalLink, LifeBuoy, MessageSquarePlus, Users } from 'lucide-vue-next'
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'banner' | 'inline'
    hint?: string
    showFeedbackAction?: boolean
    showSupportAction?: boolean
  }>(),
  {
    variant: 'inline',
    hint: '',
    showFeedbackAction: false,
    showSupportAction: false,
  },
)

const router = useRouter()
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

async function copyGroupNumber() {
  const ok = await copyToClipboard(COMMUNITY_INFO.qqGroupNumber, `已复制 QQ 群号 ${COMMUNITY_INFO.qqGroupNumber}`)
  if (!ok) return
  copied.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copied.value = false
  }, 1500)
}

function goFeedback() {
  void router.push({ name: isLoggedIn.value ? 'manage-feedback' : 'feedback' })
}

function goSupport() {
  void router.push({ name: 'support' })
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<template>
  <div
    v-if="variant === 'banner'"
    class="flex flex-col gap-2.5 rounded-lg border border-border/80 bg-muted/35 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
  >
    <div class="flex items-start gap-2.5 min-w-0">
      <span
        class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-brand/12 text-brand ring-1 ring-brand/20"
      >
        <Users class="size-3.5" />
      </span>
      <div class="min-w-0 space-y-0.5">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span class="font-semibold text-foreground">{{ COMMUNITY_INFO.qqGroupName }}</span>
          <span class="font-mono font-medium tabular-nums text-brand">{{ COMMUNITY_INFO.qqGroupNumber }}</span>
        </div>
        <p
          v-if="props.hint"
          class="m-0 text-xs text-muted-foreground leading-relaxed"
        >
          {{ props.hint }}
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
      <Button
        variant="outline"
        size="xs"
        class="gap-1"
        @click="copyGroupNumber"
      >
        <Check
          v-if="copied"
          class="size-3.5 text-emerald-500"
        />
        <Copy
          v-else
          class="size-3.5"
        />
        <span>{{ copied ? '已复制' : '复制群号' }}</span>
      </Button>

      <Button
        as="a"
        variant="outline"
        size="xs"
        class="gap-1"
        :href="COMMUNITY_INFO.qqGroupJoinUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>加入 QQ 群</span>
        <ExternalLink class="size-3" />
      </Button>

      <Button
        v-if="props.showFeedbackAction"
        variant="secondary"
        size="xs"
        class="gap-1"
        @click="goFeedback"
      >
        <MessageSquarePlus class="size-3.5" />
        <span>工单反馈</span>
      </Button>

      <Button
        v-if="props.showSupportAction"
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground hover:text-foreground"
        @click="goSupport"
      >
        <LifeBuoy class="size-3.5 text-brand" />
        <span>免费技术支持</span>
      </Button>
    </div>
  </div>

  <span
    v-else
    class="inline-flex items-center gap-1.5"
  >
    <a
      :href="COMMUNITY_INFO.qqGroupJoinUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center gap-1 font-mono font-medium tabular-nums text-primary hover:underline"
    >
      <Users class="size-3.5 shrink-0" />
      <span>{{ COMMUNITY_INFO.qqGroupNumber }}</span>
      <ExternalLink class="size-3 opacity-70" />
    </a>
    <SimpleTooltip :content="copied ? '已复制群号' : '复制 QQ 群号'">
      <Button
        variant="ghost"
        size="icon-xs"
        class="text-muted-foreground hover:text-foreground"
        aria-label="复制 QQ 群号"
        @click="copyGroupNumber"
      >
        <Check
          v-if="copied"
          class="size-3 text-emerald-500"
        />
        <Copy
          v-else
          class="size-3"
        />
      </Button>
    </SimpleTooltip>
  </span>
</template>
