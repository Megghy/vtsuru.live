<script setup lang="ts">
import { Cake, Crown, ListTodo, Star } from 'lucide-vue-next'

import { type FanListItem, getRelationStageLabel } from '@/api/fanProfile'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { Badge } from '@/shared/ui/badge'
import { Checkbox } from '@/shared/ui/checkbox'
import { SimpleTooltip } from '@/shared/ui/tooltip'

defineProps<{
  fan: FanListItem
  selected: boolean
  birthdayRevealed: boolean
}>()

const emit = defineEmits<{
  open: []
  toggleSelect: [checked: boolean]
  toggleStar: []
  toggleBirthday: []
}>()

const { privacyMode, formatBirthday, formatPrice } = useFanPrivacy()

function formatShortDate(iso?: string | null) {
  if (!iso) return '-'
  return iso.slice(0, 10)
}

function guardName(level: number) {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}
</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="w-full text-left px-4 py-2.5 list-item-interactive flex items-center gap-3 cursor-pointer"
    @click="emit('open')"
    @keydown.enter="emit('open')"
  >
    <div
      class="shrink-0 flex items-center"
      @click.stop
    >
      <Checkbox
        :model-value="selected"
        @update:model-value="emit('toggleSelect', Boolean($event))"
      />
    </div>

    <SimpleTooltip :content="fan.isStarred ? '取消重点粉丝' : '设为重点粉丝'">
      <button
        type="button"
        class="p-1 rounded-md hover:bg-accent transition-colors shrink-0"
        @click.stop="emit('toggleStar')"
      >
        <Star
          class="size-4"
          :class="fan.isStarred ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground/50 hover:text-amber-500'"
        />
      </button>
    </SimpleTooltip>

    <img
      v-if="fan.avatar"
      :src="fan.avatar"
      referrerpolicy="no-referrer"
      loading="lazy"
      class="size-9 rounded-full object-cover border border-border shrink-0"
    />
    <div
      v-else
      class="size-9 rounded-full bg-muted flex-center text-xs font-semibold text-muted-foreground shrink-0"
    >
      {{ fan.displayName.slice(0, 1) }}
    </div>

    <div class="min-w-0 flex-1 space-y-0.5">
      <div class="flex items-center gap-1.5 flex-wrap">
        <span class="text-sm font-medium text-foreground">{{ fan.displayName }}</span>
        <span
          v-if="fan.pronunciation"
          class="text-[11px] text-muted-foreground"
        >
          [{{ fan.pronunciation }}]
        </span>
        <span
          v-if="fan.nickname && fan.latestKnownName && fan.nickname !== fan.latestKnownName"
          class="text-xs text-muted-foreground"
        >
          ({{ fan.latestKnownName }})
        </span>

        <Badge
          v-if="getRelationStageLabel(fan.relationStage)"
          variant="secondary"
          class="text-[10px]"
        >
          {{ getRelationStageLabel(fan.relationStage) }}
        </Badge>

        <Badge
          v-if="fan.isActiveGuard"
          variant="secondary"
          class="text-[10px] gap-0.5"
        >
          <Crown class="size-3 text-amber-500" />
          {{ guardName(fan.guardLevel) }}
        </Badge>

        <Badge
          v-if="fan.hasSelfProfile"
          variant="outline"
          class="text-[10px] border-primary/40 text-primary"
        >
          自填名片
        </Badge>

        <SimpleTooltip
          v-if="fan.birthdayMonth && fan.birthdayDay"
          :content="privacyMode ? '已开启防露屏模式' : '点击展开或收起生日'"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 hover:bg-accent px-2 py-0.5 text-[11px] text-amber-600 dark:text-amber-400 transition-colors"
            @click.stop="emit('toggleBirthday')"
          >
            <Cake class="size-3" />
            <span>{{ formatBirthday(fan.birthdayMonth, fan.birthdayDay, birthdayRevealed) }}</span>
            <span
              v-if="fan.birthdaySource === 'self'"
              class="text-[10px] opacity-75"
            >
              ·自填
            </span>
            <span
              v-if="fan.daysUntilBirthday !== null && fan.daysUntilBirthday !== undefined && fan.daysUntilBirthday <= 30"
              class="text-[10px] opacity-80"
            >
              ({{ fan.daysUntilBirthday === 0 ? '今天' : `${fan.daysUntilBirthday}天` }})
            </span>
          </button>
        </SimpleTooltip>

        <Badge
          v-if="fan.openTodoCount > 0"
          variant="secondary"
          class="text-[10px] text-amber-600 dark:text-amber-400 gap-0.5 tabular-nums"
        >
          <ListTodo class="size-3" />
          待办 {{ fan.openTodoCount }}
        </Badge>

        <Badge
          v-if="fan.taboos && !privacyMode"
          variant="outline"
          class="text-[10px] border-destructive/40 text-destructive"
        >
          有注意项
        </Badge>

        <Badge
          v-if="fan.pendingFactCount > 0"
          variant="secondary"
          class="text-[10px] text-brand tabular-nums"
        >
          {{ fan.pendingFactCount }} 待确认
        </Badge>

        <Badge
          v-for="tag in fan.tags.slice(0, 3)"
          :key="tag"
          variant="outline"
          class="text-[10px]"
        >
          {{ tag }}
        </Badge>
      </div>

      <p
        v-if="fan.aiSummary || fan.likes || fan.notePreview"
        class="text-xs text-muted-foreground truncate"
      >
        <template v-if="privacyMode && !fan.aiSummary">
          已开启防露屏遮罩（备注与偏好已隐藏）
        </template>
        <template v-else>
          <span
            v-if="fan.likes && !privacyMode"
            class="text-foreground/80 mr-2"
          >
            喜好：{{ fan.likes }}
          </span>
          <span
            v-if="fan.aiSummary"
            class="text-brand mr-1"
          >
            [AI]
          </span>
          {{ fan.aiSummary || fan.notePreview }}
        </template>
      </p>
    </div>

    <div class="hidden md:grid grid-cols-3 gap-4 text-right text-xs tabular-nums shrink-0">
      <div>
        <div class="font-medium text-foreground">{{ fan.liveCount }} 场</div>
        <div class="text-[11px] text-muted-foreground">弹幕 {{ fan.danmakuCount }}</div>
      </div>
      <div>
        <div class="font-medium text-foreground">{{ formatPrice(fan.totalPrice) }}</div>
        <div class="text-[11px] text-muted-foreground">累计消费</div>
      </div>
      <div>
        <div class="font-medium text-foreground">{{ formatShortDate(fan.lastActiveAt) }}</div>
        <div class="text-[11px] text-muted-foreground">
          {{ fan.dormantDays ? `${fan.dormantDays}天前` : '近期活跃' }}
        </div>
      </div>
    </div>
  </div>
</template>
