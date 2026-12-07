<script setup lang="ts">
import { Ban, Copy, Send } from 'lucide-vue-next'
import { computed } from 'vue'

import type { PublicSongRequestSetting, ResponseSongModel } from '@/api/generated/model'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { copyToClipboard, useMessage } from '@/shared/utils'

import { formatSongRequestCommand, getCopyOnlyReason, getSongRequestTooltip } from '../utils/songRequestUtils'

const props = withDefaults(
  defineProps<{
    song: ResponseSongModel
    liveRequestSettings?: PublicSongRequestSetting
    authState: { isLoggedIn: boolean; isBiliAuthed: boolean }
    loading?: boolean
    disabled?: boolean
    hidden?: boolean
    circle?: boolean
    size?: 'tiny' | 'small' | 'medium' | 'large'
    secondary?: boolean
    label?: string
    showCopyCommand?: boolean
  }>(),
  {
    loading: false,
    disabled: false,
    hidden: false,
    circle: true,
    size: 'small',
    secondary: false,
    showCopyCommand: true,
  },
)

const emit = defineEmits<{
  request: [song: ResponseSongModel]
}>()

const message = useMessage()

const isUnavailable = computed(() => props.disabled || Boolean(props.song.isDisabled))
const tooltip = computed(() => getSongRequestTooltip(props.song, props.liveRequestSettings, props.authState))
const isCopyOnly = computed(() => Boolean(getCopyOnlyReason(props.song, props.liveRequestSettings, props.authState)))
const showCopyAction = computed(
  () => !props.hidden && props.showCopyCommand && !isUnavailable.value && !isCopyOnly.value,
)

const buttonSize = computed(() => {
  if (props.circle && !props.label) {
    return props.size === 'tiny' ? 'icon-xs' : 'icon-sm'
  }
  if (props.size === 'tiny') return 'xs'
  if (props.size === 'large') return 'default'
  return 'sm'
})

const copyButtonSize = computed(() => (props.size === 'tiny' ? 'icon-xs' : 'icon-sm'))

async function handleCopyCommand() {
  const command = formatSongRequestCommand(props.song, props.liveRequestSettings)
  const copied = await copyToClipboard(command, false)
  if (copied) {
    message.success(`已复制点歌指令：${command}`)
  }
}
</script>

<template>
  <div
    v-if="!hidden"
    class="inline-flex items-center gap-1 shrink-0"
  >
    <SimpleTooltip
      v-if="showCopyAction"
      content="复制点歌弹幕指令"
    >
      <Button
        variant="ghost"
        :size="copyButtonSize"
        :class="[circle && !label ? 'rounded-full' : '']"
        :aria-label="`复制《${song.name}》点歌指令`"
        @click.stop="handleCopyCommand"
      >
        <Copy class="size-3.5" />
      </Button>
    </SimpleTooltip>

    <Tooltip>
      <TooltipTrigger as-child>
        <span class="inline-flex">
          <Button
            :variant="secondary ? 'secondary' : 'default'"
            :size="buttonSize"
            :class="[circle && !label ? 'rounded-full' : '']"
            :disabled="isUnavailable || loading"
            :aria-label="song.isDisabled ? `${song.name} 暂不接歌` : `点歌《${song.name}》`"
            @click="emit('request', song)"
          >
            <component
              :is="song.isDisabled ? Ban : Send"
              class="size-3.5"
              :class="{ 'mr-1': !!label }"
            />
            <span v-if="label">{{ song.isDisabled ? '暂不接歌' : label }}</span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{{ tooltip }}</TooltipContent>
    </Tooltip>
  </div>
</template>
