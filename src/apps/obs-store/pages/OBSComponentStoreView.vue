<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import ObsComponentCard from '@/apps/obs-store/components/store/ObsComponentCard.vue'
import ObsComponentWorkbench from '@/apps/obs-store/components/store/ObsComponentWorkbench.vue'
import ObsStoreHeader from '@/apps/obs-store/components/store/ObsStoreHeader.vue'
import { OBS_CATEGORIES, filterObsComponents, getObsComponentById } from '@/apps/obs-store/registry'
import type { ObsCategory, ObsComponentStatus, ObsComponentDefinition } from '@/apps/obs-store/registry'
import { provideObsStoreLocalPreview, resolveObsSyncChannel } from '@/apps/obs-store/sync'
import { firstQueryValue } from '@/shared/obs/obsUrl'
import { MotionContentSwap } from '@/shared/motion'
import { trackGrowthEvent } from '@/shared/services/analytics'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

const props = withDefaults(
  defineProps<{
    publicMode?: boolean
  }>(),
  {
    publicMode: false,
  },
)

const emit = defineEmits<{
  requestLogin: [reason?: string]
}>()

const route = useRoute()
const router = useRouter()
const account = useAccount()

const isGuestPreview = computed(() => props.publicMode && !account.value.id)
provideObsStoreLocalPreview(isGuestPreview)

const category = ref<ObsCategory>('all')
const search = ref('')
const statusFilter = ref<ObsComponentStatus | 'all'>('all')

const components = computed(() =>
  filterObsComponents({
    category: category.value,
    search: search.value,
    status: statusFilter.value,
  }),
)

const groupedComponents = computed(() =>
  OBS_CATEGORIES.filter((cat) => cat.id !== 'all')
    .map((meta) => ({
      meta,
      items: components.value.filter((item) => item.category === meta.id),
    }))
    .filter((group) => group.items.length > 0),
)

const showGroupedDirectory = computed(() => category.value === 'all' && groupedComponents.value.length > 1)

const queryComponentId = computed(() => firstQueryValue(route.query.component || route.query.active).trim())

const selectedComponent = computed(() => {
  const item = getObsComponentById(queryComponentId.value)
  if (!item?.manageComponent || item.status === 'planned') return null
  if (!props.publicMode && item.standaloneRouteName) return null
  return item
})

function buildStandaloneRoute(item: ObsComponentDefinition) {
  if (!item.standaloneRouteName) return null
  const channel = firstQueryValue(route.query.channel).trim()
  return {
    name: item.standaloneRouteName,
    query: channel ? { channel } : undefined,
  }
}

function replaceQuery(component?: string) {
  const query = { ...route.query }
  delete query.active
  if (component) query.component = component
  else delete query.component
  return router.replace({ query })
}

function openConfig(item: ObsComponentDefinition) {
  if (!item.manageComponent || item.status === 'planned') return
  if (!props.publicMode || Boolean(account.value.id)) {
    const target = buildStandaloneRoute(item)
    if (target) {
      void router.push(target)
      return
    }
  }
  void replaceQuery(item.id)
}

function closeConfig() {
  void replaceQuery()
}

function resetFilters() {
  category.value = 'all'
  statusFilter.value = 'all'
  search.value = ''
}

watch(
  selectedComponent,
  (item) => {
    if (!item) return
    trackGrowthEvent('obs_store_preview_open', {
      component: item.id,
      public_mode: props.publicMode,
      is_logged_in: Boolean(account.value.id),
    })
  },
  { immediate: true },
)

watch(
  queryComponentId,
  (id) => {
    if (!id) return
    const item = getObsComponentById(id)
    if (!props.publicMode && item && item.status !== 'planned') {
      const target = buildStandaloneRoute(item)
      if (target) {
        void router.replace(target)
        return
      }
    }
    if (!selectedComponent.value) void replaceQuery()
  },
  { immediate: true },
)
</script>

<template>
  <div
    class="min-h-[calc(100dvh-var(--vtsuru-header-height))] py-5 px-6 pb-7 box-border max-w-[1480px] mx-auto max-sm:py-3.5 max-sm:px-3 max-sm:pb-5.5"
  >
    <div
      v-if="!isGuestPreview && !selectedComponent"
      class="mb-3 flex justify-end"
    >
      <AssistantTriggerButton
        label="AI 配置互动组件"
        tooltip="让 AI 直接设计大转盘奖池、盲盒价格表或目标进度并写入云端配置"
        prompt="请帮我设计并配置一个 OBS 互动组件（大转盘 wheel / 盲盒 mystery-box / 目标进度 goal），我的直播主题是："
        entity-type="obs_store"
        entity-label="OBS 组件库"
      />
    </div>
    <MotionContentSwap
      :swap-key="selectedComponent ? 'workbench' : 'directory'"
      variant="fade"
    >
      <div
        v-if="selectedComponent"
        class="grid grid-cols-1 lg:grid-cols-[280px_1fr] items-start gap-4"
      >
      <aside
        class="hidden lg:block panel-surface rounded-lg p-3 space-y-3"
        aria-label="组件目录"
      >
        <h2 class="m-0 text-sm font-semibold">组件目录</h2>
        <Input
          v-model="search"
          aria-label="搜索组件"
          placeholder="搜索组件或标签"
        />
        <Select v-model="category">
          <SelectTrigger
            class="w-full"
            aria-label="组件分类"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="group in OBS_CATEGORIES"
              :key="group.id"
              :value="group.id"
            >
              {{ group.name }}
            </SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="statusFilter">
          <SelectTrigger
            class="w-full"
            aria-label="组件状态"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="ready">已就绪</SelectItem>
            <SelectItem value="beta">内测</SelectItem>
            <SelectItem value="planned">规划中</SelectItem>
          </SelectContent>
        </Select>
        <nav
          class="max-h-[64dvh] overflow-y-auto scrollbar-thin space-y-1"
          aria-label="选择组件"
        >
          <template v-if="showGroupedDirectory">
            <div
              v-for="group in groupedComponents"
              :key="group.meta.id"
              class="space-y-1 pt-2 first:pt-0"
            >
              <div class="flex items-center justify-between px-2 pb-0.5 text-[11px] font-medium text-muted-foreground">
                <span>{{ group.meta.name }}</span>
                <span class="tabular-nums">{{ group.items.length }}</span>
              </div>
              <Button
                v-for="item in group.items"
                :key="item.id"
                :variant="selectedComponent.id === item.id ? 'secondary' : 'ghost'"
                :aria-current="selectedComponent.id === item.id ? 'true' : undefined"
                :disabled="!item.manageComponent || item.status === 'planned'"
                class="w-full justify-start"
                @click="openConfig(item)"
              >
                <component
                  :is="item.icon"
                  class="size-4 shrink-0"
                />
                <span class="truncate">{{ item.name }}</span>
              </Button>
            </div>
          </template>
          <template v-else>
            <Button
              v-for="item in components"
              :key="item.id"
              :variant="selectedComponent.id === item.id ? 'secondary' : 'ghost'"
              :aria-current="selectedComponent.id === item.id ? 'true' : undefined"
              :disabled="!item.manageComponent || item.status === 'planned'"
              class="w-full justify-start"
              @click="openConfig(item)"
            >
              <component
                :is="item.icon"
                class="size-4 shrink-0"
              />
              <span class="truncate">{{ item.name }}</span>
            </Button>
          </template>
          <Empty
            v-if="!components.length"
            description="没有匹配的组件"
          >
            <template #extra>
              <Button
                variant="secondary"
                @click="resetFilters"
              >
                清除筛选
              </Button>
            </template>
          </Empty>
        </nav>
      </aside>
      <div class="min-w-0">
        <MotionContentSwap
          :swap-key="selectedComponent.id"
          variant="fade"
        >
          <ObsComponentWorkbench
            :key="selectedComponent.id"
            :component="selectedComponent"
            :channel-id="resolveObsSyncChannel(route.query.channel)"
            :guest-preview="isGuestPreview"
            @change-channel="(channel) => router.replace({ query: { ...route.query, channel } })"
            @back="closeConfig"
            @request-login="emit('requestLogin', $event)"
          />
        </MotionContentSwap>
      </div>
    </div>

    <div v-else>
      <ObsStoreHeader
        v-reveal="'section'"
        :category="category"
        :search="search"
        :status-filter="statusFilter"
        @update:category="category = $event"
        @update:search="search = $event"
        @update:status-filter="statusFilter = $event"
      />

      <div
        v-reveal="'section'"
        class="flex-between gap-3 -mt-1 mb-3.5 text-xs text-muted-foreground max-sm:flex-col max-sm:items-start max-sm:gap-1"
      >
        <span class="text-foreground font-semibold">{{ components.length }} 个组件</span>
        <span
          v-if="isGuestPreview"
          class="text-right max-sm:text-left"
        >
          免登录即可交互试玩，登录后可云端保存并复制专属 OBS 源链接
        </span>
      </div>

      <div
        v-if="showGroupedDirectory"
        class="space-y-7"
      >
        <section
          v-for="group in groupedComponents"
          :key="group.meta.id"
          class="space-y-3"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-border/75">
            <div class="flex items-center gap-2 min-w-0">
              <component
                :is="group.meta.icon"
                v-if="group.meta.icon"
                class="size-4 text-brand shrink-0"
              />
              <h2 class="m-0 text-sm font-semibold text-foreground">
                {{ group.meta.name }}
              </h2>
              <span class="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {{ group.items.length }}
              </span>
            </div>
            <span class="text-xs text-muted-foreground">
              {{ group.meta.description }}
            </span>
          </div>

          <div class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5 items-stretch max-sm:grid-cols-1">
            <ObsComponentCard
              v-for="item in group.items"
              :key="item.id"
              v-reveal="'card'"
              :item="item"
              :guest-preview="isGuestPreview"
              @configure="openConfig"
              @request-login="emit('requestLogin', $event)"
            />
          </div>
        </section>
      </div>

      <div
        v-else-if="components.length"
        class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5 items-stretch max-sm:grid-cols-1"
      >
        <ObsComponentCard
          v-for="item in components"
          :key="item.id"
          v-reveal="'card'"
          :item="item"
          :guest-preview="isGuestPreview"
          @configure="openConfig"
          @request-login="emit('requestLogin', $event)"
        />
      </div>

      <div
        v-else
        class="min-h-[280px] grid place-items-center border border-dashed border-border rounded-[var(--radius)] bg-popover"
      >
        <Empty description="没有匹配的组件">
          <template #extra>
            <Button
              variant="secondary"
              @click="resetFilters"
            >
              清除筛选
            </Button>
          </template>
        </Empty>
      </div>
    </div>
    </MotionContentSwap>
  </div>
</template>
