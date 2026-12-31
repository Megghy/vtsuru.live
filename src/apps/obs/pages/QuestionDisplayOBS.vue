<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, toRef, watch } from 'vue'

import { QuestionDisplayShadow } from '@/api/generated/model'
import { useAccount } from '@/api/account'
import { useQuestionDisplayOBS } from '@/apps/obs/composables/useQuestionDisplayOBS'
import { registerObsWidgetDebug } from '@/domains/obs-widgets/api'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import QuestionDisplayCard from '@/domains/obs-widgets/components/QuestionDisplayCard.vue'
import QuestionDisplayCustomSandbox from '@/domains/obs-widgets/components/QuestionDisplayCustomSandbox.vue'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'
import type { QaVoicePlaybackPayload, QaVoiceRole } from '@/shared/questionVoice'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'

interface ImagePreviewPayload {
  questionId?: number | null
  index?: number | null
}

const props = withDefaults(
  defineProps<{
    id?: number
    active?: boolean
    visible?: boolean
    /** 供场景编辑器内嵌时同步覆盖卡片圆角（独立 OBS 页面不传，沿用提问箱自身设置） */
    borderRadiusOverride?: number
  }>(),
  { active: true, visible: true, borderRadiusOverride: undefined },
)

const account = useAccount()
const idFromQuery = useRouteQueryParam('id')
const token = useRouteQueryParam('token')
const previewToken = useRouteQueryParam('previewToken')
const styleParam = useRouteQueryParam('style')
const userId = computed(() => parsePositiveId(props.id ?? idFromQuery.value))
const tokenStr = computed(() => firstQueryValue(token.value).trim())
const previewTokenStr = computed(() => firstQueryValue(previewToken.value).trim())
const { question, setting, customCss, renderMode, customTemplate, customAssets, state, version, refresh } =
  useQuestionDisplayOBS({
    userId,
    token: tokenStr,
    previewToken: previewTokenStr,
    active: toRef(props, 'active'),
    visible: toRef(props, 'visible'),
  })
const cardState = computed(() => (state.value === 'unauthorized' ? 'error' : state.value))
const effectiveSetting = computed(() => {
  const styleVal = firstQueryValue(styleParam.value).trim().toLowerCase()
  let next = setting.value
  if (styleVal === 'bare-stroke' || styleVal === 'bare' || styleVal === 'bare-soft' || styleVal === 'transparent') {
    next = {
      ...next,
      backgroundOpacity: 0,
      borderWidth: 0,
      borderRadius: 0,
      shadow: QuestionDisplayShadow.None,
      textShadow: styleVal === 'bare-soft' ? QuestionDisplayShadow.Soft : QuestionDisplayShadow.Strong,
      fontColor: 'FFFFFF',
    }
  }
  if (props.borderRadiusOverride === undefined) return next
  return {
    ...next,
    borderRadius: Math.max(0, props.borderRadiusOverride),
  }
})

const cardRef = ref<{ setScrollProgress: (progress: number) => void; customCssIssues?: string[] }>()
const voiceAudioRef = ref<HTMLAudioElement>()
const mounted = ref(false)
const activeImageIndex = ref<number | null>(null)
const pendingImagePreview = ref<{ questionId: number; index: number | null } | null>(null)
const playingVoiceRole = ref<QaVoiceRole | null>(null)
const playingVoiceProgress = ref(0)
const pendingVoicePlayback = ref<{ questionId: number; role: QaVoiceRole } | null>(null)
let voicePlaySeq = 0

function stopObsVoice() {
  voicePlaySeq++
  pendingVoicePlayback.value = null
  const el = voiceAudioRef.value
  if (el) {
    el.pause()
    el.removeAttribute('src')
    el.load()
  }
  playingVoiceRole.value = null
  playingVoiceProgress.value = 0
}

function playObsVoice(role: QaVoiceRole) {
  if (!mounted.value || !props.active || !props.visible) {
    stopObsVoice()
    return
  }
  const q = question.value
  const url = role === 'answer' ? q?.answerVoice?.path : q?.questionVoice?.path
  const el = voiceAudioRef.value
  if (!url || !el) {
    stopObsVoice()
    return
  }
  const seq = ++voicePlaySeq
  el.pause()
  el.src = url
  el.currentTime = 0
  playingVoiceRole.value = role
  playingVoiceProgress.value = 0
  void el.play().catch((err) => {
    if (seq !== voicePlaySeq) return
    console.warn('[QuestionDisplayOBS] 语音播放失败', err)
    stopObsVoice()
  })
}

const effectiveUserId = computed(() => userId.value || (account.value.id > 0 ? String(account.value.id) : ''))
const qaTopic = computed(() =>
  mounted.value && props.active && props.visible && effectiveUserId.value
    ? `obs:display:qa:${effectiveUserId.value}`
    : '',
)
const { on: onQaEvent } = useRealtimeTopic(qaTopic)

onQaEvent<number>('Scroll', (progress) => {
  cardRef.value?.setScrollProgress(Math.min(1, Math.max(0, Number(progress) || 0)))
})

onQaEvent<ImagePreviewPayload>('ImagePreview', (payload) => {
  const index = typeof payload?.index === 'number' && Number.isInteger(payload.index) && payload.index >= 0 ? payload.index : null
  const qid = typeof payload?.questionId === 'number' ? payload.questionId : null
  if (index === null) {
    activeImageIndex.value = null
    pendingImagePreview.value = null
    return
  }
  if (qid !== null && question.value?.id === qid) {
    activeImageIndex.value = index
    pendingImagePreview.value = null
  } else if (qid !== null) {
    pendingImagePreview.value = { questionId: qid, index }
    void refresh(true)
  } else if (question.value) {
    activeImageIndex.value = index
  }
})

onQaEvent<QaVoicePlaybackPayload>('VoicePlayback', (payload) => {
  const action = payload?.action
  const role: QaVoiceRole = payload?.role === 'answer' ? 'answer' : 'question'
  const qid = typeof payload?.questionId === 'number' ? payload.questionId : null
  if (action !== 'play' || !mounted.value || !props.active || !props.visible) {
    stopObsVoice()
    return
  }
  if (qid !== null && question.value?.id === qid) {
    pendingVoicePlayback.value = null
    playObsVoice(role)
  } else if (qid !== null) {
    pendingVoicePlayback.value = { questionId: qid, role }
    void refresh(true)
  } else if (question.value) {
    playObsVoice(role)
  }
})

onQaEvent<{ hash?: string }>('Changed', (payload) => {
  if (payload?.hash && payload.hash === version.value) return
  void refresh(true, payload?.hash)
})

watch(
  () => question.value?.id,
  (newId) => {
    if (newId && pendingImagePreview.value?.questionId === newId) {
      activeImageIndex.value = pendingImagePreview.value.index
      pendingImagePreview.value = null
    } else {
      activeImageIndex.value = null
    }
    if (newId && pendingVoicePlayback.value?.questionId === newId) {
      const targetRole = pendingVoicePlayback.value.role
      pendingVoicePlayback.value = null
      playObsVoice(targetRole)
    } else {
      pendingVoicePlayback.value = null
      stopObsVoice()
    }
  },
)

watch(
  () => [props.active, props.visible],
  ([active, visible]) => {
    if (!active || !visible) stopObsVoice()
  },
)

watch(getRealtimeBus().getReconnectedCount(), () => {
  if (mounted.value && props.active && props.visible) {
    void refresh(true)
  }
})

let unregisterDebug: (() => void) | null = null

onMounted(() => {
  mounted.value = true
  unregisterDebug = registerObsWidgetDebug({
    module: 'question-display',
    rootSelector: '[data-vtsuru-widget="question-display"]',
    getMode: () => renderMode.value,
    getIsPreview: () => Boolean(previewTokenStr.value),
    getCssIssues: () => cardRef.value?.customCssIssues ?? [],
  })
})
onActivated(() => {
  mounted.value = true
})
onDeactivated(() => {
  mounted.value = false
  stopObsVoice()
})
onUnmounted(() => {
  mounted.value = false
  stopObsVoice()
  unregisterDebug?.()
  unregisterDebug = null
})
</script>

<template>
  <audio
    ref="voiceAudioRef"
    class="hidden"
    preload="none"
    @timeupdate="
      () => {
        const el = voiceAudioRef
        if (el && Number.isFinite(el.duration) && el.duration > 0) {
          playingVoiceProgress = Math.min(1, Math.max(0, el.currentTime / el.duration))
        }
      }
    "
    @ended="stopObsVoice"
    @error="stopObsVoice"
  />
  <QuestionDisplayCustomSandbox
    v-if="renderMode === 'custom' && customTemplate.trim()"
    :source="customTemplate"
    :assets="customAssets"
    :question="question"
    :setting="effectiveSetting"
    :status="cardState"
    :active-image-index="activeImageIndex"
    :playing-voice-role="playingVoiceRole"
    :playing-voice-progress="playingVoiceProgress"
    :preview="Boolean(previewTokenStr)"
  />
  <QuestionDisplayCard
    v-else
    ref="cardRef"
    :question="question"
    :setting="effectiveSetting"
    :status="cardState"
    :active-image-index="activeImageIndex"
    :playing-voice-role="playingVoiceRole"
    :playing-voice-progress="playingVoiceProgress"
    :custom-css="customCss"
    :assets="customAssets"
  />
</template>
