<script setup lang="ts">
import { getEnabledUserFunctions } from '@/domains/user-page/featureMeta'
import { useAccount } from '@/api/account'
import { FunctionTypes } from '@/api/generated/model'
import { Button } from '@/shared/ui/button'
import { computed, ref, watch } from 'vue'

import type { ResponseQAInfo, ResponseUserInfo } from '@/api/generated/model'
import { getApiQaGetPublic, getApiQaGetTags } from '@/api/generated/qa/qa'
import LocalQuestionDrawer from '@/apps/user/components/question-box/LocalQuestionDrawer.vue'
import PublicQuestionFeed from '@/apps/user/components/question-box/PublicQuestionFeed.vue'
import { useQuestionBoxHistory } from '@/apps/user/components/question-box/questionBoxHistory'
import QuestionComposer from '@/apps/user/components/question-box/QuestionComposer.vue'
import { getUserErrorMessage, useMessage } from '@/shared/utils'

const props = defineProps<{
  userInfo?: ResponseUserInfo
  embedded?: boolean
  defaultTag?: string
  showPublicQuestions?: boolean
}>()
const accountInfo = useAccount()
const isOwner = computed(() => Boolean(props.userInfo?.id && props.userInfo.id === accountInfo.value.id))
const featureEnabled = computed(() => getEnabledUserFunctions(props.userInfo).has(FunctionTypes.QuestionBox))

const message = useMessage()
const target = computed(() => featureEnabled.value ? props.userInfo : undefined)
const history = useQuestionBoxHistory()
const publicQuestions = ref<ResponseQAInfo[]>([])
const tags = ref<string[]>([])
const isLoadingQuestions = ref(false)
const showHistory = ref(false)
const showPublicReplies = computed(() => {
  if (target.value?.extra?.showQuestionBoxPublicReplies === false) return false
  return !props.embedded || props.showPublicQuestions !== false
})

watch(
  () => target.value?.id,
  (id) => {
    publicQuestions.value = []
    tags.value = []
    if (!id) return
    void loadPublicQuestions()
    void loadTags()
  },
  { immediate: true },
)

function normalizeTag(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'name' in value && typeof value.name === 'string') return value.name
  console.warn('忽略格式异常的提问话题数据', value)
  return null
}

async function loadPublicQuestions() {
  if (!target.value?.id || !showPublicReplies.value) return
  isLoadingQuestions.value = true
  try {
    const response = await getApiQaGetPublic({
      id: String(target.value.id),
    })
    if (response.code !== 200) throw new Error(response.message)
    publicQuestions.value = Array.isArray(response.data) ? response.data : []
  } catch (error) {
    console.error('加载公开回复失败', error)
    message.error(getUserErrorMessage(error, '加载公开回复失败'))
  } finally {
    isLoadingQuestions.value = false
  }
}

async function loadTags() {
  if (!target.value?.id) return
  try {
    const response = await getApiQaGetTags({
      id: String(target.value.id),
    })
    if (response.code !== 200) throw new Error(response.message)
    tags.value = (Array.isArray(response.data) ? response.data : [])
      .map(normalizeTag)
      .filter((tag): tag is string => tag !== null)
  } catch (error) {
    console.error('加载提问话题失败', error)
    message.error(getUserErrorMessage(error, '加载提问话题失败'))
  }
}

function removeHistory(id: string) {
  history.remove(id)
  message.success('已删除本地记录')
}

function clearHistory() {
  history.clear()
  message.success('已清空本地记录')
}
</script>

<template>
  <div v-if="!featureEnabled" class="min-w-0 flex flex-col items-center gap-3 py-12 text-muted-foreground">
    <template v-if="userInfo">
      <p>提问箱暂未开放</p>
      <Button v-if="isOwner" as-child variant="outline">
        <RouterLink :to="{ name: 'manage-questionBox' }">前往后台开启</RouterLink>
      </Button>
    </template>
  </div>
  <main
    v-else
    class="grid w-full min-w-0 mx-auto max-w-[var(--vtsuru-page-max-width,880px)] gap-[clamp(28px,5vw,52px)] pb-6 max-[600px]:gap-[30px] max-[600px]:pb-2.5"
  >
    <div
      v-reveal="{ preset: 'section', disabled: Boolean(embedded) }"
      class="min-w-0"
    >
      <QuestionComposer
        :user-info="userInfo"
        :tags="tags"
        :embedded="embedded"
        :default-tag="defaultTag"
        @open-history="showHistory = true"
        @submitted="loadPublicQuestions"
      />
    </div>
    <div
      v-if="showPublicReplies"
      v-reveal="{ preset: 'section', disabled: Boolean(embedded) }"
      class="min-w-0"
    >
      <PublicQuestionFeed
        :questions="publicQuestions"
        :is-loading="isLoadingQuestions"
        :user-info="userInfo"
        :embedded="embedded"
      />
    </div>
    <LocalQuestionDrawer
      v-model:show="showHistory"
      :questions="history.questions.value"
      @remove="removeHistory"
      @clear="clearHistory"
    />
  </main>
</template>
