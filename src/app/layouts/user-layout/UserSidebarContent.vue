<script setup lang="ts">
import { ChevronLeft as ChevronBackOutline, ChevronRight as ChevronForwardOutline, IdCard } from 'lucide-vue-next'

import type { ResponseUserInfo } from '@/api/generated/model'
import FollowButton from '@/domains/auth/FollowButton.vue'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { NavigateToNewTab } from '@/shared/utils'

import type { useUserLayoutNavigation } from './useUserLayoutNavigation'

defineProps<{
  showSiderProfile: boolean
  siderAvatarUrl: string
  siderPendantUrl: string
  siderAvatarSize: number
  siderWidth: number
  userInfo: ResponseUserInfo | null
  showFanCard: boolean
  followState?: { isFollowing?: boolean; followers?: number }
  followError?: string | null
  isLoading: boolean
  isMobileNav: boolean
  navGroups: ReturnType<typeof useUserLayoutNavigation>['navGroups']['value']
  activeMenuKey?: string
}>()
const siderCollapsed = defineModel<boolean>('collapsed', { required: true })
const emit = defineEmits<{ openFanCard: []; followChanged: [] }>()
</script>

<template>
  <div
    class="sider-shell"
    :class="{ collapsed: siderCollapsed }"
  >
    <div class="sider-top">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon-xs"
              class="sider-collapse-btn"
              @click="siderCollapsed = !siderCollapsed"
            >
              <component
                :is="siderCollapsed ? ChevronForwardOutline : ChevronBackOutline"
                class="sider-collapse-icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {{ siderCollapsed ? '展开侧栏' : '收起侧栏' }}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>

    <!-- 用户头像和昵称 -->
    <div
      v-if="showSiderProfile"
      class="sider-profile"
    >
      <div class="flex-col-center">
        <Button
          v-if="siderAvatarUrl"
          variant="ghost"
          size="none"
          class="sider-avatar-button rounded-full hover:opacity-90"
          :class="{ 'sider-avatar-button--with-pendant': Boolean(siderPendantUrl && !siderCollapsed) }"
          aria-label="前往用户B站主页"
          @click="NavigateToNewTab(`https://space.bilibili.com/${userInfo?.biliId}`)"
        >
          <Avatar
            class="sider-avatar"
            :class="{ 'streaming-avatar': userInfo?.streamerInfo?.isStreaming }"
            :style="{ width: `${siderAvatarSize}px`, height: `${siderAvatarSize}px` }"
          >
            <AvatarImage :src="siderAvatarUrl" />
            <AvatarFallback>{{ userInfo?.name?.slice(0, 1) || 'U' }}</AvatarFallback>
          </Avatar>
          <img
            v-if="siderPendantUrl && !siderCollapsed"
            class="sider-avatar-pendant"
            :src="siderPendantUrl"
            alt=""
            aria-hidden="true"
            referrerpolicy="no-referrer"
          />
        </Button>
        <div
          v-if="siderWidth > 100"
          class="truncate max-w-full mt-1.5 flex items-center gap-1 text-xs font-medium"
        >
          <span class="truncate">{{ userInfo?.streamerInfo?.name || userInfo?.name }}</span>
          <span
            v-if="userInfo?.streamerInfo?.isStreaming"
            class="live-indicator-dot"
            title="直播中"
          />
        </div>
      </div>
    </div>

    <div
      v-if="userInfo && !siderCollapsed"
      class="p-2 text-center space-y-1.5"
    >
      <FollowButton
        :user-id="userInfo.id"
        :following="followState?.isFollowing"
        :followers="followState?.followers"
        @changed="emit('followChanged')"
      />
      <Button
        v-if="showFanCard"
        variant="outline"
        size="xs"
        class="w-full"
        @click="emit('openFanCard')"
      >
        <IdCard class="size-3.5 mr-1 text-primary" />
        递交粉丝名片
      </Button>
      <div
        v-if="followError"
        class="text-[11px] text-destructive mt-1"
      >
        {{ followError }}
      </div>
    </div>

    <!-- 侧边栏加载状态 -->
    <div
      v-if="isLoading"
      class="sider-loading py-4 flex justify-center"
    >
      <Spin />
    </div>

    <Separator class="my-1.5" />

    <!-- 导航菜单 -->
    <div
      class="sider-scroll"
      :class="{ disabled: isLoading }"
    >
      <nav
        class="sider-nav"
        :class="{ collapsed: siderCollapsed }"
      >
        <template
          v-for="g in navGroups"
          :key="g.key"
        >
          <div class="nav-group">
            <div
              v-if="!siderCollapsed"
              class="nav-group__header"
            >
              <span class="nav-group__label">{{ g.label }}</span>
            </div>
            <div class="nav-group__items">
              <div
                v-for="item in g.items"
                :key="item.key"
                class="nav-item-row"
              >
                <template v-if="!item.disabled && item.to">
                  <TooltipProvider v-if="siderCollapsed && !isMobileNav">
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <RouterLink
                          :to="item.to"
                          class="nav-item"
                          :class="{ active: activeMenuKey === item.key }"
                          :aria-label="item.label"
                        >
                          <component
                            :is="item.icon"
                            class="nav-item__icon"
                          />
                        </RouterLink>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        {{ item.label }}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>

                  <RouterLink
                    v-else
                    :to="item.to"
                    class="nav-item"
                    :class="{ active: activeMenuKey === item.key }"
                    :aria-label="siderCollapsed ? item.label : undefined"
                  >
                    <component
                      :is="item.icon"
                      class="nav-item__icon"
                    />
                    <span
                      v-if="!siderCollapsed"
                      class="nav-item__label"
                    >
                      {{ item.label }}
                    </span>
                  </RouterLink>
                </template>

                <template v-else>
                  <TooltipProvider v-if="siderCollapsed && !isMobileNav">
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <div class="nav-item nav-item--disabled">
                          <component
                            :is="item.icon"
                            class="nav-item__icon"
                          />
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        {{ item.disabledReason || item.label }}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>

                  <div
                    v-else
                    class="nav-item nav-item--disabled"
                    :title="item.disabledReason || item.label"
                  >
                    <component
                      :is="item.icon"
                      class="nav-item__icon"
                    />
                    <span
                      v-if="!siderCollapsed"
                      class="nav-item__label"
                    >
                      {{ item.label }}
                    </span>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </template>
      </nav>
    </div>

    <!-- 侧边栏底部链接 -->
    <div
      v-if="siderWidth > 150"
      class="sider-footer"
    >
      <div class="flex-col-center gap-1.5 w-full text-xs text-muted-foreground">
        <span class="footer-text flex items-center gap-1.5">
          <a
            href="/feedback"
            target="_blank"
            class="text-primary hover:underline text-[11px]"
          >
            工单与反馈
          </a>
          <span class="opacity-40">·</span>
          <a
            :href="COMMUNITY_INFO.qqGroupJoinUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-primary hover:underline text-[11px]"
          >
            交流群
          </a>
        </span>
        <Separator class="my-0.5" />
        <span class="footer-text">
          <a
            href="/about"
            target="_blank"
            class="text-primary hover:underline text-[11px]"
          >
            关于本站
          </a>
        </span>
      </div>
    </div>
  </div>
</template>

<style lang="stylus" scoped>
.sider-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.sider-top {
  display: flex;
  justify-content: flex-end;
  padding: 8px;
}

.sider-collapse-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  color: var(--muted-foreground, var(--muted-foreground));
  display: flex;
  align-items: center;
  justify-content: center;
}

.sider-collapse-btn:hover {
  background-color: var(--brand-soft, var(--accent));
}

.sider-collapse-icon {
  width: 16px;
  height: 16px;
}

.sider-profile {
  padding: 8px;
}

.sider-avatar-button {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  transition: opacity 0.15s ease;
}

.sider-avatar-button--with-pendant {
  margin: 15px 0;
}

.sider-avatar-pendant {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 170%;
  height: 170%;
  max-width: none;
  max-height: none;
  object-fit: contain;
  pointer-events: none;
}

.live-indicator-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #ef4444;
  display: inline-block;
}

.sider-scroll {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}

.sider-nav {
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nav-group__header {
  padding: 4px 8px;
  font-size: 11px;
  color: var(--muted-foreground, var(--muted-foreground));
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  text-decoration: none;
  color: var(--muted-foreground, var(--muted-foreground));
  font-size: 13px;
  transition: all 0.15s ease;
}

.nav-item:hover {
  background-color: var(--brand-soft, var(--accent));
  color: var(--foreground, var(--foreground));
}

.nav-item.active {
  background-color: var(--brand-soft, var(--accent));
  color: var(--brand, var(--primary));
  font-weight: 500;
}

.nav-item--disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.nav-item__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

/* 折叠状态下侧边栏元素水平居中对齐 */
.sider-shell.collapsed .sider-top {
  justify-content: center;
  padding: 8px 0;
}

.sider-shell.collapsed .sider-profile {
  display: flex;
  justify-content: center;
  padding: 8px 0;
}

.sider-shell.collapsed .nav-item,
.sider-nav.collapsed .nav-item {
  justify-content: center;
  padding: 8px 0;
  gap: 0;
}

.sider-shell.collapsed .nav-item__icon,
.sider-nav.collapsed .nav-item__icon {
  margin: 0 auto;
}

.sider-footer {
  padding: 8px;
  border-top: 1px solid var(--border, var(--border));
}
</style>
