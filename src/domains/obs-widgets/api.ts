import type { ResponseResult } from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'
import type { ObsWidgetModuleId } from '@/apps/obs/core/obsWidgetConfig'
import type { CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'
import { resolveFileUrl } from '@/shared/config'

export type ObsWidgetRenderMode = 'preset' | 'custom'

export interface ObsWidgetEntry<TConfig = unknown> {
  mode?: ObsWidgetRenderMode
  config?: TConfig
  customCss?: string
  template?: string
  assets?: CustomHtmlAsset[]
}

export interface ObsWidgetsRoot {
  version: 1
  widgets: Partial<Record<ObsWidgetModuleId, ObsWidgetEntry>>
}

export interface PublicObsWidgetSnapshot<TConfig = unknown> {
  module: ObsWidgetModuleId
  mode: ObsWidgetRenderMode
  config: TConfig | null
  customCss: string
  template: string
  assets: CustomHtmlAsset[]
  commitId: string | null
}

function resolveDeepUrls<T>(value: T): T {
  if (!value || typeof value !== 'object') return value
  return JSON.parse(
    JSON.stringify(value),
    (_key, val) => (typeof val === 'string' ? resolveFileUrl(val) : val),
  ) as T
}

export function parseObsWidgetsRoot(raw: string | null | undefined): ObsWidgetsRoot {
  if (!raw?.trim()) return { version: 1, widgets: {} }
  const parsed = JSON.parse(raw, (_key, val) => (typeof val === 'string' ? resolveFileUrl(val) : val))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OBS 组件配置格式无效')
  }
  const widgets =
    parsed.widgets && typeof parsed.widgets === 'object' && !Array.isArray(parsed.widgets)
      ? (parsed.widgets as Partial<Record<ObsWidgetModuleId, ObsWidgetEntry>>)
      : {}
  return { version: 1, widgets }
}

export async function fetchPublicObsWidget<TConfig = unknown>(
  userId: number,
  moduleId: ObsWidgetModuleId,
  previewToken?: string | null,
): Promise<PublicObsWidgetSnapshot<TConfig> | null> {
  const params = new URLSearchParams({ id: String(userId), module: moduleId })
  if (previewToken?.trim()) params.set('previewToken', previewToken.trim())
  const resp = await vtsuruMutator<ResponseResult & { data?: Partial<PublicObsWidgetSnapshot<TConfig>> }>(
    `/api/obs-widgets/public?${params}`,
    { method: 'GET' },
  )
  if (resp.code === 404 || !resp.data) return null
  if (resp.code !== 200) throw new Error(resp.message || '加载 OBS 组件配置失败')
  const raw = resolveDeepUrls(resp.data)
  return {
    module: moduleId,
    mode: raw.mode === 'custom' ? 'custom' : 'preset',
    config: (raw.config ?? null) as TConfig | null,
    customCss: typeof raw.customCss === 'string' ? raw.customCss : '',
    template: typeof raw.template === 'string' ? raw.template : '',
    assets: Array.isArray(raw.assets) ? raw.assets : [],
    commitId: typeof raw.commitId === 'string' ? raw.commitId : null,
  }
}

export const DEFAULT_QUESTION_DISPLAY_TEMPLATE = `<script setup lang="ts">
import { onMounted, ref } from 'vue'

const ctx = ref<any>(null)

onMounted(async () => {
  ctx.value = await window.vtsuru.getContext()
  window.vtsuru.onContextChange((next: any) => {
    ctx.value = next
  })
})
</script>

<template>
  <div v-if="ctx?.question" class="qa-card">
    <div v-if="ctx.setting?.showUserName" class="qa-author">
      {{ ctx.question.isAnonymous ? (ctx.question.anonymousName || '匿名提问') : (ctx.question.sender?.name || '匿名提问') }}
    </div>
    <p class="qa-text">{{ ctx.question.question?.message }}</p>
  </div>
</template>

<style>
.qa-card {
  padding: 24px;
  border-radius: 16px;
  background: rgba(18, 22, 32, 0.88);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.14);
}
.qa-author {
  font-size: 14px;
  opacity: 0.78;
  margin-bottom: 10px;
}
.qa-text {
  margin: 0;
  font-size: 20px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
`

export interface VtsuruWidgetDebugSnapshot {
  module: ObsWidgetModuleId
  mode: ObsWidgetRenderMode
  isPreview: boolean
  parts: string[]
  cssIssues: string[]
  viewport: { width: number; height: number; scrollWidth: number; clientWidth: number }
}

declare global {
  interface Window {
    __VTSURU_WIDGET_DEBUG__?: {
      module: ObsWidgetModuleId
      inspect: () => VtsuruWidgetDebugSnapshot
    }
  }
}

export function registerObsWidgetDebug(options: {
  module: ObsWidgetModuleId
  rootSelector: string
  getMode: () => ObsWidgetRenderMode
  getIsPreview: () => boolean
  getCssIssues: () => string[]
}) {
  if (typeof window === 'undefined') return () => {}
  const debugApi = {
    module: options.module,
    inspect(): VtsuruWidgetDebugSnapshot {
      const root = document.querySelector<HTMLElement>(options.rootSelector)
      const parts = root
        ? Array.from(root.querySelectorAll<HTMLElement>('[data-vtsuru-part]'))
            .map((el) => el.dataset.vtsuruPart || '')
            .filter(Boolean)
        : []
      const docEl = document.documentElement
      return {
        module: options.module,
        mode: options.getMode(),
        isPreview: options.getIsPreview(),
        parts: Array.from(new Set(parts)),
        cssIssues: options.getCssIssues(),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
        },
      }
    },
  }
  window.__VTSURU_WIDGET_DEBUG__ = debugApi
  return () => {
    if (window.__VTSURU_WIDGET_DEBUG__ === debugApi) {
      delete window.__VTSURU_WIDGET_DEBUG__
    }
  }
}
