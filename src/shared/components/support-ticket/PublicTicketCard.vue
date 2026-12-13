<script setup lang="ts">
import { MessageSquare } from 'lucide-vue-next'
import { computed } from 'vue'

import type { SupportTicketSummary } from '@/api/client-types'
import { formatTicketRelativeTime, supportTicketStatusMeta, supportTicketTypeLabel } from '@/shared/supportTicket'
import { Badge } from '@/shared/ui/badge'
import { SmartImage } from '@/shared/ui/image'

const props = defineProps<{
  ticket: SupportTicketSummary
}>()

const emit = defineEmits<{
  open: []
}>()

const relativeTime = computed(() => formatTicketRelativeTime(props.ticket.lastMessageTime))

const statusMeta = computed(() => supportTicketStatusMeta[props.ticket.status])
</script>

<template>
  <article
    role="button"
    tabindex="0"
    class="card-interactive group flex min-w-0 flex-col gap-2.5 rounded-lg border border-border/80 bg-card p-3.5 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    @click="emit('open')"
    @keydown.enter.prevent="emit('open')"
    @keydown.space.prevent="emit('open')"
  >
    <div class="flex-between gap-2 text-[11px] text-muted-foreground">
      <div class="flex items-center gap-1.5 min-w-0">
        <Badge
          :variant="statusMeta.badgeVariant"
          size="xs"
        >
          {{ statusMeta.label }}
        </Badge>
        <Badge
          v-if="ticket.isOwner"
          variant="outline"
          size="xs"
        >
          我的
        </Badge>
      </div>
      <span class="shrink-0">{{ supportTicketTypeLabel(ticket.type) }}</span>
    </div>

    <div class="flex items-start gap-3 min-w-0 flex-1">
      <div class="min-w-0 flex-1 space-y-1">
        <h3 class="m-0 text-sm font-semibold text-foreground leading-snug line-clamp-2 wrap-anywhere group-hover:text-brand transition-colors">
          {{ ticket.title }}
        </h3>
        <p
          v-if="ticket.preview"
          class="m-0 text-xs text-muted-foreground leading-relaxed line-clamp-2 wrap-anywhere"
        >
          {{ ticket.preview }}
        </p>
      </div>

      <SmartImage
        v-if="ticket.images[0]"
        class="size-16 shrink-0 rounded-md object-cover border border-border/70"
        :src="ticket.images[0].path"
        :file-id="ticket.images[0].id"
        :is-public="true"
        :alt="ticket.images[0].name"
      />
    </div>

    <div class="flex-between gap-2 text-[11px] text-muted-foreground tabular-nums pt-1 border-t border-border/50">
      <span class="font-mono">#{{ ticket.id }}</span>
      <span class="flex items-center gap-2.5">
        <span
          v-if="ticket.messageCount"
          class="inline-flex items-center gap-1"
        >
          <MessageSquare class="size-3 opacity-70" />
          {{ ticket.messageCount }}
        </span>
        <span>{{ relativeTime }}</span>
      </span>
    </div>
  </article>
</template>
