<script setup lang="ts">
import { computed } from 'vue'

import {
  type EventTypeOptionDto,
  FALLBACK_EVENT_TYPE_OPTIONS,
  type RealtimeEventFilterDto,
} from '@/api/webhookEndpoint'
import { Badge } from '@/shared/ui/badge'

const props = defineProps<{
  filter: RealtimeEventFilterDto
  eventTypeOptions?: EventTypeOptionDto[]
}>()

const typeLabelMap = computed(() => {
  const options = props.eventTypeOptions?.length ? props.eventTypeOptions : FALLBACK_EVENT_TYPE_OPTIONS
  return new Map(options.map((item) => [item.type, item.label]))
})

const isAllEventTypes = computed(() => {
  const types = props.filter.eventTypes ?? []
  return types.length === 0 || types.includes('*')
})

const eventTypeLabels = computed(() => {
  if (isAllEventTypes.value) return []
  return (props.filter.eventTypes ?? []).map((t) => typeLabelMap.value.get(t) || t)
})

const guardLevelText = computed(() => {
  switch (props.filter.maxGuardLevel) {
    case 1:
      return '仅总督'
    case 2:
      return '提督及以上'
    case 3:
      return '舰长及以上'
    default:
      return ''
  }
})
</script>

<template>
  <div class="flex flex-wrap items-center gap-1">
    <Badge
      v-if="isAllEventTypes"
      variant="secondary"
      size="xs"
    >
      全部事件
    </Badge>
    <Badge
      v-for="label in eventTypeLabels"
      :key="label"
      variant="secondary"
      size="xs"
    >
      {{ label }}
    </Badge>

    <Badge
      v-if="filter.paidOnly"
      variant="outline"
      size="xs"
    >
      仅付费
    </Badge>
    <Badge
      v-if="filter.minPriceCny != null && filter.minPriceCny > 0"
      variant="outline"
      size="xs"
      class="tabular-nums"
    >
      ≥ ¥{{ filter.minPriceCny }}
    </Badge>
    <Badge
      v-if="guardLevelText"
      variant="outline"
      size="xs"
    >
      {{ guardLevelText }}
    </Badge>
    <Badge
      v-if="filter.minMedalLevel != null && filter.minMedalLevel > 0"
      variant="outline"
      size="xs"
      class="tabular-nums"
    >
      粉丝牌 ≥ Lv.{{ filter.minMedalLevel }}
    </Badge>
    <Badge
      v-if="filter.requireWearingMedal"
      variant="outline"
      size="xs"
    >
      需佩戴本房粉丝牌
    </Badge>
    <Badge
      v-if="filter.textPrefixes?.length"
      variant="outline"
      size="xs"
      class="font-mono"
    >
      前缀：{{ filter.textPrefixes.join(' / ') }}
    </Badge>
  </div>
</template>
