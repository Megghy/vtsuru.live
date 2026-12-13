<script setup lang="ts">
import { BookOpen, Copy as Copy24Regular, ExternalLink, Info as Info24Filled } from 'lucide-vue-next'
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { FunctionTypes } from '@/api/generated/model'
import { getManageDocByRouteName, getManageDocBySlug } from '@/apps/docs/routeMap'
import { useFunctionToggle } from '@/apps/manage/composables/useFunctionToggle'
import { getFunctionToggleTooltip } from '@/domains/user-page/publicLinks'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Switch } from '@/shared/ui/switch'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard } from '@/shared/utils'

export interface ManageHeaderLink {
  label: string
  value: string
  copyValue?: string
  description?: string
  /** 是否在复制按钮旁展示“新窗口打开/预览”按钮 */
  openable?: boolean
}

const props = defineProps<{
  title: string
  subtitle?: string
  description?: string
  functionType?: FunctionTypes
  links?: ManageHeaderLink[]
  loading?: boolean
  /** 显式指定对应文档 slug；省略时按当前路由自动关联文档 */
  docSlug?: string
  /** 隐藏页头自动匹配的使用文档入口 */
  hideDoc?: boolean
}>()

const route = useRoute()
const accountInfo = useAccount()
const toggle = props.functionType != null ? useFunctionToggle(props.functionType, props.title) : null
const links = computed(() => props.links?.filter((link) => link.value) ?? [])
const switchLoading = computed(() => toggle?.loading.value ?? false)
const displayedSubtitle = computed(() => props.subtitle || props.description || '')

const isFunctionEnabled = computed(() => {
  if (props.functionType == null || !accountInfo.value) return false
  return accountInfo.value.settings?.enableFunctions?.includes(props.functionType) ?? false
})

const functionToggleHint = computed(() =>
  props.functionType != null ? getFunctionToggleTooltip(props.functionType) : '',
)

const matchedDoc = computed(() => {
  if (props.hideDoc) return undefined
  if (typeof props.docSlug === 'string' && props.docSlug.trim()) {
    return getManageDocBySlug(props.docSlug)
  }
  return getManageDocByRouteName(route.name)
})

const matchedDocTo = computed(() =>
  matchedDoc.value
    ? { name: 'docs-article', params: { slug: matchedDoc.value.slug.split('/') } }
    : undefined,
)
</script>

<template>
  <div class="flex flex-col gap-3 w-full">
    <div class="flex items-start justify-between gap-3 flex-wrap">
      <div class="flex flex-col gap-1 min-w-0 w-full sm:w-auto">
        <div class="flex items-center gap-3 flex-wrap">
          <h1 class="text-xl font-bold tracking-tight text-foreground m-0">
            {{ title }}
          </h1>

          <div
            v-if="functionType != null && accountInfo"
            class="flex items-center gap-2 pl-2 border-l border-border"
          >
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"> 功能 </span>
            <SimpleTooltip :content="functionToggleHint">
              <div class="flex items-center gap-1.5 cursor-pointer">
                <Switch
                  :model-value="isFunctionEnabled"
                  :disabled="loading || switchLoading"
                  @update:model-value="(val) => toggle?.setEnable(Boolean(val))"
                />
                <span class="text-xs text-muted-foreground select-none">
                  {{ isFunctionEnabled ? '已启用' : '已禁用' }}
                </span>
              </div>
            </SimpleTooltip>
          </div>

          <SimpleTooltip
            v-if="matchedDoc && matchedDocTo"
            :content="`查看使用文档：${matchedDoc.title}`"
          >
            <Button
              variant="ghost"
              size="xs"
              class="gap-1 text-muted-foreground hover:text-foreground"
              as-child
            >
              <RouterLink :to="matchedDocTo">
                <BookOpen class="size-3.5" />
                <span>文档</span>
              </RouterLink>
            </Button>
          </SimpleTooltip>
        </div>

        <p
          v-if="displayedSubtitle"
          class="text-xs text-muted-foreground m-0 leading-relaxed max-w-3xl"
        >
          {{ displayedSubtitle }}
        </p>
      </div>

      <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto max-w-full min-w-0">
        <slot name="action">
          <slot name="actions" />
        </slot>
      </div>
    </div>

    <div v-if="$slots.default">
      <slot />
    </div>

    <!-- 链接展示区 -->
    <Card
      v-if="links.length > 0 || $slots['links-extra']"
      class="border-border bg-card shadow-none"
    >
      <CardContent class="p-3">
        <div class="flex items-end gap-3 flex-wrap">
          <div
            v-for="link in links"
            :key="`${link.label}:${link.value}`"
            class="flex flex-col gap-1.5 flex-1 min-w-[240px]"
          >
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {{ link.label }}
              </span>
              <SimpleTooltip
                v-if="link.description"
                :content="link.description"
                content-class="max-w-xs"
              >
                <span class="inline-flex text-muted-foreground cursor-help">
                  <component
                    :is="Info24Filled"
                    class="size-3.5"
                  />
                </span>
              </SimpleTooltip>
            </div>

            <div class="flex items-center gap-1.5">
              <Input
                :model-value="link.value"
                readonly
                class="flex-1 font-mono bg-muted/40 min-w-0"
              />
              <Button
                variant="outline"
                @click="copyToClipboard(link.copyValue ?? link.value)"
              >
                <component
                  :is="Copy24Regular"
                  class="size-3.5 mr-1"
                />
                复制
              </Button>
              <SimpleTooltip
                v-if="link.openable"
                content="新窗口打开"
              >
                <Button
                  variant="outline"
                  size="icon-sm"
                  :aria-label="`新窗口打开${link.label}`"
                  as-child
                >
                  <a
                    :href="link.value"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink class="size-3.5" />
                  </a>
                </Button>
              </SimpleTooltip>
            </div>
          </div>

          <div
            v-if="$slots['links-extra']"
            class="shrink-0"
          >
            <slot name="links-extra" />
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
