<script setup lang="ts">
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-vue-next'
import { computed, inject, onMounted, ref, watch } from 'vue'

import { GetSelfAccount, PatchSetting, useAccount } from '@/api/account'
import type { ResponseUserIndexModel, SettingIndex } from '@/api/generated/model'
import {
  getApiUserIndexGet,
  postApiUserIndexAddVideo,
  postApiUserIndexDeleteVideo,
} from '@/api/generated/user-index/user-index'
import {
  INDEX_AUTO_SECTIONS,
  type IndexAutoSectionKey,
  normalizeHiddenIndexSections,
} from '@/apps/user/pages/indexTemplate/indexAutoSections'
import {
  getSiteTemplate,
  resolveSiteTemplateId,
  SITE_TEMPLATES,
  type SiteTemplateId,
} from '@/domains/user-page/site-templates/registry'
import SimpleVideoCard from '@/shared/components/SimpleVideoCard.vue'
import { resolveAccountPublicRouteId } from '@/domains/user-page/publicLinks'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { useMessage } from '@/shared/utils'

import { UserPageEditorKey } from '../../constants'

function normalizeIndexSetting(raw?: Partial<SettingIndex> | null): SettingIndex {
  const links = { ...raw?.links }
  const rawOrder = raw?.linkOrder ? [...raw.linkOrder] : []
  const linkOrder = rawOrder.length > 0 ? rawOrder : Object.keys(links)
  return {
    allowDisplayInIndex: raw?.allowDisplayInIndex ?? true,
    videos: [...(raw?.videos ?? [])],
    notification: raw?.notification ?? '',
    links,
    linkOrder,
    hiddenSections: normalizeHiddenIndexSections(raw?.hiddenSections),
  }
}

const accountInfo = useAccount()
const editor = inject(UserPageEditorKey, null)
const message = useMessage()

const currentIndexSetting = computed<SettingIndex>(() =>
  normalizeIndexSetting(accountInfo.value?.settings?.index),
)

const notificationDraft = ref('')
watch(
  () => accountInfo.value?.settings?.index?.notification,
  (next, prev) => {
    if (notificationDraft.value === (prev ?? '') || notificationDraft.value === '') {
      notificationDraft.value = next ?? ''
    }
  },
  { immediate: true },
)

const selectedIndexTemplateKey = computed<SiteTemplateId>({
  get: () => resolveSiteTemplateId(editor?.settings.value.siteTemplate),
  set: (val) => {
    if (!editor) return
    if (val === 'default') delete editor.settings.value.siteTemplate
    else editor.settings.value.siteTemplate = val
  },
})

const selectedIndexTemplate = computed(() => getSiteTemplate(selectedIndexTemplateKey.value))
const indexTemplateOptions = SITE_TEMPLATES.map((item) => ({
  label: `${item.name} · ${item.shellLabel}`,
  value: item.id,
}))
const showTemplatePreview = ref(false)

const showAddVideoModal = ref(false)
const addVideoUrl = ref('')

const showAddLinkModal = ref(false)
const addLinkName = ref('')
const addLinkUrl = ref('')

const linkKey = ref(0)
const editingLinkName = ref<string | null>(null)
const newLinkName = ref('')

const isLoading = ref(false)
const indexDisplayInfo = ref<ResponseUserIndexModel | null>(null)

async function loadIndexInfo() {
  const id = resolveAccountPublicRouteId(accountInfo.value)
  if (!id) return
  isLoading.value = true
  try {
    const data = await getApiUserIndexGet({
      id,
    })
    if (data.code === 200) {
      indexDisplayInfo.value = data.data
      return
    }
    if (data.code === 404) {
      indexDisplayInfo.value = { notification: '', links: {}, linkOrder: [], videos: [], hiddenSections: [] }
      return
    }
    throw new Error(data.message || `无法获取数据: ${data.code}`)
  } catch (e) {
    console.error('Failed to load user index info:', e)
    message.error(`无法获取数据: ${(e as Error).message || String(e)}`)
    indexDisplayInfo.value = null
  } finally {
    isLoading.value = false
  }
}

async function toggleAllowDisplayInIndex(checked: boolean) {
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { allowDisplayInIndex: checked })
    if (ok) message.success('已保存')
  } catch (e) {
    message.error(`保存失败: ${(e as Error).message || String(e)}`)
  } finally {
    isLoading.value = false
  }
}

const hiddenSectionSet = computed(() => new Set(normalizeHiddenIndexSections(currentIndexSetting.value.hiddenSections)))

async function toggleAutoSection(key: IndexAutoSectionKey, visible: boolean) {
  const next = new Set(hiddenSectionSet.value)
  if (visible) next.delete(key)
  else next.add(key)

  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { hiddenSections: Array.from(next) })
    if (ok) message.success('已保存')
  } catch (e) {
    message.error(`保存失败: ${(e as Error).message || String(e)}`)
  } finally {
    isLoading.value = false
  }
}

async function saveNotification() {
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { notification: notificationDraft.value })
    if (ok) {
      message.success('已保存')
      await loadIndexInfo()
    }
  } catch (err) {
    message.error(`保存失败: ${(err as Error).message || String(err)}`)
  } finally {
    isLoading.value = false
  }
}

function saveIndexTemplate(templateKey: string) {
  const resolved = resolveSiteTemplateId(templateKey)
  selectedIndexTemplateKey.value = resolved
  message.success(`已切换整站模板为「${getSiteTemplate(resolved).name}」，发布后生效`)
}

async function addVideo() {
  if (!addVideoUrl.value) {
    message.error('请输入视频链接')
    return
  }
  isLoading.value = true
  try {
    const response = await postApiUserIndexAddVideo({
      video: addVideoUrl.value,
    })
    if (response.code !== 200) throw new Error(response.message || `保存失败: ${response.code}`)
    message.success('添加成功')
    if (indexDisplayInfo.value) {
      indexDisplayInfo.value.videos.push(response.data)
    }
    void GetSelfAccount()
    showAddVideoModal.value = false
    addVideoUrl.value = ''
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

async function removeVideo(id: string) {
  isLoading.value = true
  try {
    const response = await postApiUserIndexDeleteVideo({
      video: id,
    })
    if (response.code !== 200) throw new Error(response.message || `删除失败: ${response.code}`)
    message.success('删除成功')
    if (indexDisplayInfo.value) {
      indexDisplayInfo.value.videos = indexDisplayInfo.value.videos.filter((v) => v.id !== id)
    }
    void GetSelfAccount()
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

async function moveVideo(id: string, direction: 'up' | 'down') {
  const videos = [...currentIndexSetting.value.videos]
  const currentIndex = videos.indexOf(id)
  if (currentIndex === -1) return
  if (direction === 'up' && currentIndex > 0) {
    ;[videos[currentIndex], videos[currentIndex - 1]] = [videos[currentIndex - 1], videos[currentIndex]]
  } else if (direction === 'down' && currentIndex < videos.length - 1) {
    ;[videos[currentIndex], videos[currentIndex + 1]] = [videos[currentIndex + 1], videos[currentIndex]]
  } else {
    return
  }
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { videos })
    if (ok) {
      message.success('已保存')
      await loadIndexInfo()
    }
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

async function addLink() {
  if (!addLinkName.value || !addLinkUrl.value) {
    message.error('请输入链接名称和地址')
    return
  }
  let normalizedUrl = ''
  try {
    const validatedUrl = new URL(addLinkUrl.value)
    normalizedUrl = validatedUrl.toString()
  } catch {
    message.error('请输入正确的链接')
    return
  }
  const links = { ...currentIndexSetting.value.links }
  if (links[addLinkName.value]) {
    message.error('链接名称已存在')
    return
  }
  links[addLinkName.value] = normalizedUrl
  const linkOrder = [...(currentIndexSetting.value.linkOrder ?? []), addLinkName.value]

  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { links, linkOrder })
    if (!ok) return
    await loadIndexInfo()
    message.success('添加成功')
    showAddLinkModal.value = false
    addLinkName.value = ''
    addLinkUrl.value = ''
    linkKey.value++
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

async function removeLink(name: string) {
  const links = { ...currentIndexSetting.value.links }
  delete links[name]
  const linkOrder = (currentIndexSetting.value.linkOrder ?? []).filter((item) => item !== name)
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { links, linkOrder })
    if (!ok) return
    await loadIndexInfo()
    message.success('删除成功')
    linkKey.value++
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

function startEditLink(name: string) {
  editingLinkName.value = name
  newLinkName.value = name
}

function cancelEditLink() {
  editingLinkName.value = null
  newLinkName.value = ''
}

async function confirmEditLink(oldName: string) {
  if (!newLinkName.value || newLinkName.value === oldName) {
    cancelEditLink()
    return
  }
  const links = { ...currentIndexSetting.value.links }
  const linkOrder = [...(currentIndexSetting.value.linkOrder ?? [])]
  if (links[newLinkName.value]) {
    message.error('新链接名称已存在')
    return
  }
  links[newLinkName.value] = links[oldName]
  delete links[oldName]
  const index = linkOrder.indexOf(oldName)
  if (index !== -1) {
    linkOrder[index] = newLinkName.value
  }
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { links, linkOrder })
    if (!ok) return
    await loadIndexInfo()
    message.success('改名成功')
    cancelEditLink()
    linkKey.value++
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

async function moveLink(name: string, direction: 'up' | 'down') {
  const linkOrder = [...(currentIndexSetting.value.linkOrder ?? [])]
  const currentIndex = linkOrder.indexOf(name)
  if (currentIndex === -1) return
  if (direction === 'up' && currentIndex > 0) {
    ;[linkOrder[currentIndex], linkOrder[currentIndex - 1]] = [linkOrder[currentIndex - 1], linkOrder[currentIndex]]
  } else if (direction === 'down' && currentIndex < linkOrder.length - 1) {
    ;[linkOrder[currentIndex], linkOrder[currentIndex + 1]] = [linkOrder[currentIndex + 1], linkOrder[currentIndex]]
  } else {
    return
  }
  isLoading.value = true
  try {
    const ok = await PatchSetting('Index', { linkOrder })
    if (!ok) return
    await loadIndexInfo()
    linkKey.value++
  } catch (err) {
    message.error((err as Error).message || String(err))
  } finally {
    isLoading.value = false
  }
}

const orderedLinks = computed<[string, string][]>(() => {
  const links = indexDisplayInfo.value?.links || {}
  const order = currentIndexSetting.value.linkOrder || []
  const ordered: [string, string][] = []
  order.forEach((key) => {
    if (links[key]) {
      ordered.push([key, links[key]])
    }
  })
  Object.entries(links).forEach(([key, value]) => {
    if (!order.includes(key)) {
      ordered.push([key, value])
    }
  })
  return ordered
})

onMounted(() => {
  void loadIndexInfo()
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 整站展示模板 -->
    <div class="flex flex-col gap-2">
      <div class="text-xs font-semibold text-muted-foreground">整站展示模板 · 发布后生效</div>
      <div class="flex flex-col gap-2.5 p-3 border border-border rounded-lg bg-muted">
        <div class="flex min-w-0 flex-col gap-1">
          <div class="text-foreground text-sm font-semibold">
            {{ selectedIndexTemplate.name }}
          </div>
          <div class="text-muted-foreground text-xs leading-normal">{{ selectedIndexTemplate.tagline }}</div>
        </div>
        <div class="flex items-center gap-2 w-full">
          <Select
            v-model="selectedIndexTemplateKey"
            class="flex-1 min-w-0"
            @update:model-value="saveIndexTemplate"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in indexTemplateOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            @click="showTemplatePreview = true"
          >
            浏览预览
          </Button>
        </div>
      </div>
    </div>

    <!-- 常规 -->
    <div class="flex flex-col gap-2 pt-2 border-t border-border">
      <div class="text-xs font-semibold text-muted-foreground">基础资料 · 保存后立即生效</div>
      <label class="flex items-center gap-2 text-xs cursor-pointer select-none">
        <Checkbox
          :checked="currentIndexSetting.allowDisplayInIndex"
          :disabled="isLoading"
          @update:checked="(val) => toggleAllowDisplayInIndex(Boolean(val))"
        />
        允许显示在网站主页与直播列表
      </label>
    </div>

    <!-- 自动展示模块 -->
    <div class="flex flex-col gap-2 pt-2 border-t border-border">
      <div class="text-xs font-semibold text-muted-foreground">默认展示模块 · 保存后立即生效</div>
      <div class="flex flex-col gap-1.5">
        <SettingRow
          v-for="section in INDEX_AUTO_SECTIONS"
          :key="section.key"
          variant="compact"
          type="switch"
          :title="section.label"
          :model-value="!hiddenSectionSet.has(section.key)"
          :disabled="isLoading"
          @change="(val) => toggleAutoSection(section.key, Boolean(val))"
        />
      </div>
    </div>

    <!-- 通知 -->
    <div class="flex flex-col gap-2 pt-2 border-t border-border">
      <div class="text-xs font-semibold text-muted-foreground uppercase">通知</div>
      <Textarea
        v-model="notificationDraft"
        placeholder="可选，向访问你主页的访客展示的置顶通知"
        rows="3"
      />
      <div class="flex justify-end">
        <Button
          :disabled="isLoading"
          @click="saveNotification"
        >
          保存
        </Button>
      </div>
    </div>

    <!-- 展示视频 -->
    <div class="flex flex-col gap-2 pt-2 border-t border-border">
      <div class="flex-between">
        <div class="text-xs font-semibold text-muted-foreground uppercase">展示视频</div>
        <Button
          variant="outline"
          :disabled="isLoading"
          @click="showAddVideoModal = true"
        >
          添加视频
        </Button>
      </div>

      <Empty
        v-if="(indexDisplayInfo?.videos?.length ?? 0) === 0"
        description="暂无展示视频"
        class="py-4"
      />
      <div
        v-else
        class="flex flex-col gap-3 w-full"
      >
        <div
          v-for="item in indexDisplayInfo?.videos ?? []"
          :key="item.id"
          class="w-full flex flex-col gap-1.5"
        >
          <SimpleVideoCard :video="item" />
          <div class="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="outline"
              :disabled="isLoading"
              @click="moveVideo(item.id, 'up')"
            >
              上移
            </Button>
            <Button
              size="xs"
              variant="outline"
              :disabled="isLoading"
              @click="moveVideo(item.id, 'down')"
            >
              下移
            </Button>
            <Button
              size="xs"
              variant="destructive"
              :disabled="isLoading"
              @click="removeVideo(item.id)"
            >
              删除
            </Button>
          </div>
        </div>
      </div>
    </div>

    <!-- 其他链接 -->
    <div class="flex flex-col gap-2 pt-2 border-t border-border">
      <div class="flex-between">
        <div class="text-xs font-semibold text-muted-foreground uppercase">其他链接</div>
        <Button
          variant="outline"
          :disabled="isLoading"
          @click="showAddLinkModal = true"
        >
          添加链接
        </Button>
      </div>

      <Empty
        v-if="Object.entries(indexDisplayInfo?.links ?? {}).length === 0"
        description="暂无外部链接"
        class="py-4"
      />
      <div
        v-else
        :key="linkKey"
        class="links-list flex flex-col gap-1.5"
      >
        <div
          v-for="link in orderedLinks"
          :key="link[0]"
          class="link-item-row flex-between p-2 rounded-lg border border-border bg-card text-xs gap-2"
        >
          <template v-if="editingLinkName === link[0]">
            <div class="flex items-center gap-1.5 w-full">
              <Input
                size="xs"
                v-model="newLinkName"
                class="flex-1"
              />
              <Button
                size="xs"
                class="px-2"
                @click="confirmEditLink(link[0])"
              >
                保存
              </Button>
              <Button
                size="xs"
                variant="outline"
                class="px-2"
                @click="cancelEditLink"
              >
                取消
              </Button>
            </div>
          </template>
          <template v-else>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <Tag
                    variant="secondary"
                    class="max-w-[140px] truncate cursor-help"
                  >
                    {{ link[0] }}
                  </Tag>
                </TooltipTrigger>
                <TooltipContent class="max-w-xs break-all">
                  {{ link[1] }}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <div class="flex items-center gap-1">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="上移链接"
                @click="moveLink(link[0], 'up')"
              >
                <ArrowUp class="size-3.5" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="下移链接"
                @click="moveLink(link[0], 'down')"
              >
                <ArrowDown class="size-3.5" />
              </Button>
              <Button
                size="xs"
                variant="outline"
                @click="startEditLink(link[0])"
              >
                改名
              </Button>
              <Popconfirm
                title="确定要删除这个链接吗？"
                ok-text="删除"
                cancel-text="取消"
                @confirm="removeLink(link[0])"
              >
                <Button
                  size="icon-xs"
                  variant="ghost"
                  class="text-destructive hover:text-destructive"
                  aria-label="删除链接"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </Popconfirm>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>

  <!-- 添加视频弹窗 -->
  <Dialog v-model:open="showAddVideoModal">
    <DialogContent class="max-w-md p-4">
      <DialogHeader>
        <DialogTitle class="text-sm">添加视频</DialogTitle>
        <DialogDescription class="sr-only">输入 Bilibili 视频链接或 BV 号以添加到经典主页。</DialogDescription>
      </DialogHeader>
      <div class="py-2 flex flex-col gap-2">
        <Input
          v-model="addVideoUrl"
          placeholder="请输入 Bilibili 视频链接或 BV 号"
        />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <Button
          variant="outline"
          @click="showAddVideoModal = false"
          >取消</Button
        >
        <Button
          :disabled="isLoading"
          @click="addVideo"
          >添加视频</Button
        >
      </div>
    </DialogContent>
  </Dialog>

  <!-- 添加链接弹窗 -->
  <Dialog v-model:open="showAddLinkModal">
    <DialogContent class="max-w-md p-4">
      <DialogHeader>
        <DialogTitle class="text-sm">添加链接</DialogTitle>
        <DialogDescription class="sr-only">输入外链名称与地址以添加到经典主页。</DialogDescription>
      </DialogHeader>
      <div class="py-2 flex flex-col gap-2">
        <Input
          v-model="addLinkName"
          placeholder="链接名称（如：个人博客、网易云等）"
        />
        <Input
          v-model="addLinkUrl"
          placeholder="链接地址（必须以 http:// 或 https:// 开头）"
        />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <Button
          variant="outline"
          @click="showAddLinkModal = false"
          >取消</Button
        >
        <Button
          :disabled="isLoading"
          @click="addLink"
          >添加链接</Button
        >
      </div>
    </DialogContent>
  </Dialog>

  <!-- 模板预览弹窗 -->
  <Dialog v-model:open="showTemplatePreview">
    <DialogContent class="max-w-4xl p-4 max-h-[85vh] flex flex-col">
      <DialogHeader>
        <DialogTitle class="text-sm">主页模板预览 - {{ selectedIndexTemplate.name }}</DialogTitle>
        <DialogDescription class="sr-only">预览所选经典主页模板的展示效果。</DialogDescription>
      </DialogHeader>
      <div
        class="builder-site-template-scope flex-1 overflow-y-auto mt-2 border border-border rounded-lg bg-background"
        :data-site-template="selectedIndexTemplateKey"
      >
        <component
          :is="selectedIndexTemplate.homeComponent"
          :user-info="accountInfo"
          :bili-info="undefined"
        />
      </div>
    </DialogContent>
  </Dialog>
</template>
