<script setup lang="ts">
import { Plus, ShieldBan } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { KeywordMatchType, TriggerType } from '@/apps/client/store/autoAction/types'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Tag } from '@/shared/ui/tag'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  rule: AutoActionRule
}>()

const tempKeyword = ref('')
const tempBlockword = ref('')
const showBlockwords = ref((props.rule.triggerConfig.blockwords?.length ?? 0) > 0)

if (!props.rule.triggerConfig.keywordMatchType) {
  props.rule.triggerConfig.keywordMatchType = KeywordMatchType.Contains
}
if (!props.rule.triggerConfig.blockwordMatchType) {
  props.rule.triggerConfig.blockwordMatchType = KeywordMatchType.Contains
}

function validateRegexPattern(pattern: string): string | null {
  try {
    void new RegExp(pattern)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : '无效的正则表达式'
  }
}

const keywordRegexError = computed(() => {
  if (props.rule.triggerConfig.keywordMatchType !== KeywordMatchType.Regex) return undefined
  if (tempKeyword.value.trim()) {
    const err = validateRegexPattern(tempKeyword.value.trim())
    if (err) return `输入正则语法错误：${err}`
  }
  const invalidExisting = (props.rule.triggerConfig.keywords ?? []).find((kw) => validateRegexPattern(kw))
  if (invalidExisting) {
    return `已添加的正则「${invalidExisting}」语法错误：${validateRegexPattern(invalidExisting)}`
  }
  return undefined
})

const blockwordRegexError = computed(() => {
  if (props.rule.triggerConfig.blockwordMatchType !== KeywordMatchType.Regex) return undefined
  if (tempBlockword.value.trim()) {
    const err = validateRegexPattern(tempBlockword.value.trim())
    if (err) return `输入正则语法错误：${err}`
  }
  const invalidExisting = (props.rule.triggerConfig.blockwords ?? []).find((bw) => validateRegexPattern(bw))
  if (invalidExisting) {
    return `已添加的正则「${invalidExisting}」语法错误：${validateRegexPattern(invalidExisting)}`
  }
  return undefined
})

const keywordPlaceholder = computed(() => {
  const mode = props.rule.triggerConfig.keywordMatchType
  if (mode === KeywordMatchType.Regex) return '输入正则表达式，例如 ^点数\\s*(\\d+)$'
  if (mode === KeywordMatchType.Prefix) return '输入指令前缀，例如 !点歌 或 /roll'
  return '输入触发关键词，回车添加...'
})

const matchModeHint = computed(() => {
  const mode = props.rule.triggerConfig.keywordMatchType
  if (mode === KeywordMatchType.Prefix) {
    return '前缀后的参数可通过 {{cmd.args}} / {{cmd.arg1}} 读取'
  }
  if (mode === KeywordMatchType.Regex) {
    return '正则捕获组可通过 {{match.1}} / {{match.2}} 引用'
  }
  return undefined
})

function addKeyword() {
  const keyword = tempKeyword.value.trim()
  if (!keyword) return

  if (props.rule.triggerConfig.keywordMatchType === KeywordMatchType.Regex) {
    const err = validateRegexPattern(keyword)
    if (err) {
      toast.error(getClientErrorMessage(err, '正则表达式语法有误，请检查后重试'))
      return
    }
  }

  props.rule.triggerConfig.keywords ??= []
  if (!props.rule.triggerConfig.keywords.includes(keyword)) {
    props.rule.triggerConfig.keywords.push(keyword)
    tempKeyword.value = ''
  } else {
    toast.warning('此关键词已存在')
  }
}

function removeKeyword(index: number) {
  props.rule.triggerConfig.keywords?.splice(index, 1)
}

function addBlockword() {
  const blockword = tempBlockword.value.trim()
  if (!blockword) return

  if (props.rule.triggerConfig.blockwordMatchType === KeywordMatchType.Regex) {
    const err = validateRegexPattern(blockword)
    if (err) {
      toast.error(getClientErrorMessage(err, '正则表达式语法有误，请检查后重试'))
      return
    }
  }

  props.rule.triggerConfig.blockwords ??= []
  if (!props.rule.triggerConfig.blockwords.includes(blockword)) {
    props.rule.triggerConfig.blockwords.push(blockword)
    tempBlockword.value = ''
  } else {
    toast.warning('此屏蔽词已存在')
  }
}

function removeBlockword(index: number) {
  props.rule.triggerConfig.blockwords?.splice(index, 1)
}
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.DANMAKU"
    class="danmaku-trigger-settings space-y-3"
  >
    <!-- 核心主配置：关键词 + 内联匹配方式 -->
    <div class="space-y-2">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-xs font-medium text-foreground">触发关键词</span>
        <ToggleGroup
          type="single"
          :model-value="rule.triggerConfig.keywordMatchType"
          @update:model-value="(val) => { if (val) rule.triggerConfig.keywordMatchType = val as KeywordMatchType }"
        >
          <ToggleGroupItem :value="KeywordMatchType.Full">完全</ToggleGroupItem>
          <ToggleGroupItem :value="KeywordMatchType.Contains">包含</ToggleGroupItem>
          <ToggleGroupItem :value="KeywordMatchType.Prefix">指令前缀</ToggleGroupItem>
          <ToggleGroupItem :value="KeywordMatchType.Regex">正则</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div class="flex items-center gap-2">
        <Input
          v-model="tempKeyword"
          :placeholder="keywordPlaceholder"
          class="flex-1"
          @keyup.enter="addKeyword"
        />
        <Button
          type="button"
          variant="secondary"
          @click="addKeyword"
        >
          添加
        </Button>
      </div>

      <p
        v-if="keywordRegexError"
        class="text-xs text-destructive"
      >
        {{ keywordRegexError }}
      </p>
      <p
        v-else-if="matchModeHint"
        class="text-[11px] text-muted-foreground"
      >
        {{ matchModeHint }}
      </p>

      <!-- 已添加关键词列表（轻量标签行，无多余嵌套外框） -->
      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <template v-if="rule.triggerConfig.keywords && rule.triggerConfig.keywords.length > 0">
          <Tag
            v-for="(keyword, index) in rule.triggerConfig.keywords"
            :key="keyword"
            closable
            @close="removeKeyword(index)"
          >
            {{ keyword }}
          </Tag>
        </template>
        <span
          v-else
          class="text-xs text-amber-600 dark:text-amber-400"
        >
          至少添加 1 个关键词才会触发本规则
        </span>
      </div>
    </div>

    <!-- 次要可选配置：屏蔽词（未配置时折叠为单行入口，不抢主视线） -->
    <div v-if="!showBlockwords && (rule.triggerConfig.blockwords?.length ?? 0) === 0">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground hover:text-foreground px-1.5"
        @click="showBlockwords = true"
      >
        <Plus class="size-3.5" />
        添加屏蔽词（命中时不触发）
      </Button>
    </div>

    <div
      v-else
      class="rounded-md border bg-muted/20 p-2.5 space-y-2"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <ShieldBan class="size-3.5" />
          屏蔽词
        </span>
        <div class="flex items-center gap-2">
          <ToggleGroup
            type="single"
            :model-value="rule.triggerConfig.blockwordMatchType"
            @update:model-value="(val) => { if (val) rule.triggerConfig.blockwordMatchType = val as KeywordMatchType }"
          >
            <ToggleGroupItem :value="KeywordMatchType.Full">完全</ToggleGroupItem>
            <ToggleGroupItem :value="KeywordMatchType.Contains">包含</ToggleGroupItem>
            <ToggleGroupItem :value="KeywordMatchType.Regex">正则</ToggleGroupItem>
          </ToggleGroup>
          <Button
            v-if="(rule.triggerConfig.blockwords?.length ?? 0) === 0"
            type="button"
            variant="ghost"
            size="xs"
            class="text-muted-foreground"
            @click="showBlockwords = false"
          >
            收起
          </Button>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Input
          v-model="tempBlockword"
          placeholder="命中屏蔽词时不触发，回车添加..."
          class="flex-1"
          @keyup.enter="addBlockword"
        />
        <Button
          type="button"
          variant="secondary"
          @click="addBlockword"
        >
          添加
        </Button>
      </div>

      <p
        v-if="blockwordRegexError"
        class="text-xs text-destructive"
      >
        {{ blockwordRegexError }}
      </p>

      <div
        v-if="rule.triggerConfig.blockwords && rule.triggerConfig.blockwords.length > 0"
        class="flex flex-wrap items-center gap-1.5"
      >
        <Tag
          v-for="(blockword, index) in rule.triggerConfig.blockwords"
          :key="blockword"
          variant="outline"
          closable
          class="border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10"
          @close="removeBlockword(index)"
        >
          {{ blockword }}
        </Tag>
      </div>
    </div>
  </div>
</template>
