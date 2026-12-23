import { computed, onUnmounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import type { ObsDisplayFeedback } from '@/apps/obs/components/shared/obsDisplay'
import type { ObsFeedbackMode } from '@/apps/obs/core/obsWidgetConfig'
import {
  useOBSNotification,
  type ObsNotificationRecord,
  type ObsNotificationSource,
} from '@/domains/danmaku/useOBSNotification'

const FAILED_DURATION_MS = 5000
const SUCCESS_DURATION_MS = 3500

export interface UseObsListFeedbackOptions {
  source: ObsNotificationSource
  targetUserId: MaybeRefOrGetter<number | string | null | undefined>
  feedbackMode: MaybeRefOrGetter<ObsFeedbackMode | undefined>
  isPreview: MaybeRefOrGetter<boolean>
  previewFeedback?: MaybeRefOrGetter<ObsDisplayFeedback | null | undefined>
}

export function useObsListFeedback(options: UseObsListFeedbackOptions) {
  const obsNotification = useOBSNotification()

  const liveFeedback = ref<ObsDisplayFeedback | null>(null)
  let currentMeta: { userName: string; reasonCode?: string } | null = null
  let dismissTimer: ReturnType<typeof setTimeout> | null = null
  let unsubscribe: (() => void) | null = null

  function clearTimer() {
    if (dismissTimer) {
      clearTimeout(dismissTimer)
      dismissTimer = null
    }
  }

  function clearLiveFeedback() {
    clearTimer()
    liveFeedback.value = null
    currentMeta = null
  }

  function scheduleDismiss(durationMs: number) {
    clearTimer()
    dismissTimer = setTimeout(() => {
      liveFeedback.value = null
      currentMeta = null
      dismissTimer = null
    }, durationMs)
  }

  function handleNotification(record: ObsNotificationRecord) {
    const mode = toValue(options.feedbackMode) ?? 'failed'
    if (mode === 'off') return
    if (record.publicSilent) return
    if (mode === 'failed' && record.type !== 'failed') return

    const tone: 'danger' | 'success' = record.type === 'success' ? 'success' : 'danger'
    const durationMs = tone === 'danger' ? FAILED_DURATION_MS : SUCCESS_DURATION_MS

    // 同用户短时重复触发冷却时原地更新文本与倒计时，避免闪屏重新入场
    if (
      liveFeedback.value &&
      liveFeedback.value.tone === tone &&
      currentMeta &&
      currentMeta.userName === record.userName &&
      record.reasonCode === 'cooldown' &&
      currentMeta.reasonCode === 'cooldown'
    ) {
      liveFeedback.value = {
        ...liveFeedback.value,
        text: record.publicText,
      }
      scheduleDismiss(durationMs)
      return
    }

    liveFeedback.value = {
      id: record.id,
      tone,
      userName: record.userName || undefined,
      text: record.publicText,
    }
    currentMeta = {
      userName: record.userName,
      reasonCode: record.reasonCode,
    }
    scheduleDismiss(durationMs)
  }

  function detach() {
    unsubscribe?.()
    unsubscribe = null
  }

  watch(
    () => [toValue(options.isPreview), toValue(options.feedbackMode) ?? 'failed'] as const,
    ([isPreview, mode]) => {
      if (isPreview || mode === 'off') {
        detach()
        clearLiveFeedback()
        return
      }
      if (!unsubscribe) {
        unsubscribe = obsNotification.subscribe([options.source], handleNotification, options.targetUserId)
      }
    },
    { immediate: true },
  )

  onUnmounted(() => {
    detach()
    clearTimer()
  })

  const activeFeedback = computed<ObsDisplayFeedback | null>(() => {
    const mode = toValue(options.feedbackMode) ?? 'failed'
    if (mode === 'off') return null
    const preview = toValue(options.previewFeedback)
    if (preview) {
      if (mode === 'failed' && preview.tone === 'success') return null
      return preview
    }
    return liveFeedback.value
  })

  return {
    activeFeedback,
    clearLiveFeedback,
  }
}

const SAMPLE_FEEDBACK_BY_MODULE: Record<ObsNotificationSource, { failed: ObsDisplayFeedback; success: ObsDisplayFeedback }> = {
  'live-request': {
    failed: { id: 'demo-live-failed', tone: 'danger', userName: '星尘远航者', text: '冷却中 (42s)' },
    success: { id: 'demo-live-success', tone: 'success', userName: '星尘远航者', text: '已点播《夜航星》' },
  },
  'music-request': {
    failed: { id: 'demo-music-failed', tone: 'danger', userName: '橘子汽水', text: '点歌冷却中 (35s)' },
    success: { id: 'demo-music-success', tone: 'success', userName: '橘子汽水', text: '已点播《起风了》' },
  },
  queue: {
    failed: { id: 'demo-queue-failed', tone: 'danger', userName: '魔法少女喵', text: '排队冷却中 (120s)' },
    success: { id: 'demo-queue-success', tone: 'success', userName: '魔法少女喵', text: '已加入排队' },
  },
}

export function getSampleObsFeedback(
  moduleId: ObsNotificationSource,
  tone: 'danger' | 'success',
): ObsDisplayFeedback {
  const base = tone === 'success' ? SAMPLE_FEEDBACK_BY_MODULE[moduleId].success : SAMPLE_FEEDBACK_BY_MODULE[moduleId].failed
  return { ...base, id: `${base.id}-${Date.now()}` }
}
