<script setup lang="ts">
import { Globe, MessageSquare } from 'lucide-vue-next'
import { computed } from 'vue'

import type { SupportTicketSummary } from '@/api/client-types'
import {
  formatTicketRelativeTime,
  hasUnreadSupportTicket,
  supportTicketStatusMeta,
  supportTicketTypeLabel,
} from '@/shared/supportTicket'
import { Badge } from '@/shared/ui/badge'

const props = defineProps<{
  ticket: SupportTicketSummary
  active: boolean
}>()

const unread = computed(() => hasUnreadSupportTicket(props.ticket))

const relativeTime = computed(() => formatTicketRelativeTime(props.ticket.lastMessageTime))

const statusMeta = computed(() => supportTicketStatusMeta[props.ticket.status])
</script>

<template>
  <button
    type="button"
    class="group flex flex-col gap-1.5 w-full px-3.5 py-3 border-b border-border/70 last:border-b-0 text-left transition-colors cursor-pointer focus:outline-none focus-visible:bg-muted/70"
    :class="active ? 'bg-muted/80 shadow-[inset_3px_0_var(--brand)]' : 'hover:bg-muted/40'"
  >
    <div class="flex items-center gap-2 min-w-0">
      <span
        v-if="unread"
        class="size-1.5 shrink-0 rounded-full bg-[var(--brand)]"
        aria-label="有新消息"
      />
      <span
        class="flex-1 min-w-0 text-sm truncate"
        :class="unread ? 'font-semibold text-foreground' : 'font-medium text-foreground'"
      >
        {{ ticket.title }}
      </span>
      <Badge
        :variant="statusMeta.badgeVariant"
        size="xs"
      >
        {{ statusMeta.label }}
      </Badge>
    </div>

    <p
      v-if="ticket.preview"
      class="m-0 text-xs text-muted-foreground truncate"
    >
      {{ ticket.preview }}
    </p>

    <div class="flex-between gap-2 min-w-0 text-[11px] text-muted-foreground tabular-nums">
      <span class="flex items-center gap-1.5 min-w-0 truncate">
        <span class="font-mono">#{{ ticket.id }}</span>
        <span>·</span>
        <span>{{ supportTicketTypeLabel(ticket.type) }}</span>
        <Globe
          v-if="ticket.isPublic"
          class="size-3 shrink-0 opacity-70"
          aria-label="公开工单"
        />
      </span>
      <span class="flex items-center gap-2 shrink-0">
        <span
          v-if="ticket.messageCount"
          class="inline-flex items-center gap-0.5"
        >
          <MessageSquare class="size-3 opacity-70" />
          {{ ticket.messageCount }}
        </span>
        <span>{{ relativeTime }}</span>
      </span>
    </div>
  </button>
</template>
