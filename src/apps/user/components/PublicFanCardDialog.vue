<script setup lang="ts">
import { Cake, Crown, Heart, IdCard, MessageCircle } from 'lucide-vue-next'
import { ref, watch } from 'vue'

import { getPublicFanCard, type PublicFanCard } from '@/api/fanProfile'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'

const props = defineProps<{
  open: boolean
  target?: string | number
  ouid?: string
  uid?: number
  fallbackName?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const loading = ref(false)
const card = ref<PublicFanCard | null>(null)

function guardLabel(level: number) {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

watch(
  () => [props.open, props.target, props.ouid, props.uid],
  async ([isOpen]) => {
    if (!isOpen || !props.target || (!props.ouid && !props.uid)) return
    loading.value = true
    card.value = null
    try {
      const res = await getPublicFanCard({
        target: props.target,
        ouid: props.ouid,
        uid: props.uid,
      })
      if (res.code === 200) {
        card.value = res.data ?? null
      }
    } finally {
      loading.value = false
    }
  },
)
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[420px]">
      <DialogHeader>
        <DialogTitle class="text-sm flex items-center gap-1.5">
          <IdCard class="size-4 text-primary" />
          粉丝名片
        </DialogTitle>
        <DialogDescription class="text-xs">
          由观众本人自愿填写并开启公开展示
        </DialogDescription>
      </DialogHeader>

      <div
        v-if="loading"
        class="space-y-3 py-2"
      >
        <Skeleton class="h-14 rounded-md" />
        <Skeleton class="h-20 rounded-md" />
      </div>

      <div
        v-else-if="card"
        class="space-y-3.5 py-1 text-xs"
      >
        <div class="flex items-center gap-3">
          <Avatar class="size-12 border border-border">
            <AvatarImage
              v-if="card.avatar"
              :src="card.avatar"
            />
            <AvatarFallback>{{ (card.displayName || fallbackName || 'U').slice(0, 1) }}</AvatarFallback>
          </Avatar>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-semibold text-foreground truncate">
                {{ card.preferredNickname || card.displayName }}
              </span>
              <span
                v-if="card.pronunciation"
                class="text-[11px] text-muted-foreground"
              >
                [{{ card.pronunciation }}]
              </span>
              <Badge
                v-if="card.isActiveGuard"
                variant="secondary"
                class="text-[10px] gap-0.5"
              >
                <Crown class="size-3 text-amber-500" />
                {{ guardLabel(card.guardLevel) }}
              </Badge>
            </div>
            <div class="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
              <span v-if="card.preferredNickname && card.displayName !== card.preferredNickname">
                ID：{{ card.displayName }}
              </span>
              <span v-if="card.accompanyDays > 0">已陪伴 {{ card.accompanyDays }} 天</span>
              <span
                v-if="card.birthdayMonth && card.birthdayDay"
                class="inline-flex items-center gap-1 text-primary font-medium"
              >
                <Cake class="size-3" />
                {{ card.birthdayMonth }}月{{ card.birthdayDay }}日
              </span>
            </div>
          </div>
        </div>

        <div
          v-if="card.bio"
          class="rounded-md border border-border bg-muted/30 px-3 py-2 text-foreground leading-relaxed wrap-anywhere"
        >
          {{ card.bio }}
        </div>

        <div
          v-if="card.likes || card.interactionPreference"
          class="space-y-1.5"
        >
          <div
            v-if="card.likes"
            class="flex items-start gap-1.5 text-muted-foreground"
          >
            <Heart class="size-3.5 text-primary shrink-0 mt-0.5" />
            <span><strong class="text-foreground font-medium">喜好：</strong>{{ card.likes }}</span>
          </div>
          <div
            v-if="card.interactionPreference"
            class="flex items-start gap-1.5 text-muted-foreground"
          >
            <MessageCircle class="size-3.5 text-primary shrink-0 mt-0.5" />
            <span><strong class="text-foreground font-medium">互动偏好：</strong>{{ card.interactionPreference }}</span>
          </div>
        </div>
      </div>

      <div
        v-else
        class="py-6"
      >
        <Empty :description="`${fallbackName ? `「${fallbackName}」` : '该观众'}暂未公开展示粉丝名片`" />
      </div>
    </DialogContent>
  </Dialog>
</template>
