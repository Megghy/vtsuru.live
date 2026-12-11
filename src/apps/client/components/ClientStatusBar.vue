<script setup lang="ts">
import {
  AlertTriangle,
  Eye,
  Gift,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Music2,
  Pause,
  Play,
  Plug,
  RefreshCw,
  ThumbsUp,
  Unlock,
  Users,
  Wallet,
} from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { useDanmakuWindow } from '@/apps/client/store/useDanmakuWindow'
import { useGiftWindow } from '@/apps/client/store/useGiftWindow'
import { useOBSStore } from '@/apps/client/store/useOBSStore'
import { useVtsStore } from '@/apps/client/store/useVtsStore'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { SimpleTooltip, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useMusicRequestProvider } from '@/domains/music/useMusicRequest'
import { useFetcherRpcServer } from '@/apps/client/store/useFetcherRpcServer'
import { useWebFetcher } from '@/domains/danmaku/useWebFetcher'
import {
  pendingReloadBlockerReasons,
  triggerImmediateFrontendReload,
} from '@/apps/client/data/clientIdleReload'
import { pendingFrontendUpdate } from '@/shared/services/frontendUpdate'

const router = useRouter()
const danmakuClient = useDanmakuClient()
const musicRequestStore = useMusicRequestProvider()
const danmakuWindow = useDanmakuWindow()
const giftWindow = useGiftWindow()
const obsStore = useOBSStore()
const vtsStore = useVtsStore()
const webfetcher = useWebFetcher()
const rpcServer = useFetcherRpcServer()

const liveStats = computed(() => danmakuWindow.liveStats)
const isIncomeHidden = computed(() => danmakuWindow.danmakuWindowSetting.hideIncomeAmount)

const danmakuStatusText = computed(() => {
  if (danmakuClient.phase === 'connected' || danmakuClient.hasRemoteSource) {
    if (danmakuClient.sourceType === 'direct') return '弹幕直连'
    if (danmakuClient.sourceType === 'openlive') return '开放平台'
    return '弹幕已连接'
  }
  if (danmakuClient.phase === 'connecting') return '连接弹幕中...'
  return '弹幕未连接'
})

const isDanmakuConnected = computed(() => {
  return danmakuClient.phase === 'connected' || danmakuClient.hasRemoteSource
})

function formatStatCount(num: number): string {
  if (!num || num <= 0) return '0'
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1).replace(/\.0$/, '')}w`
  }
  return num.toLocaleString()
}

function formatIncome(amount: number): string {
  if (!amount || amount <= 0) return '0'
  return amount % 1 === 0 ? String(amount) : amount.toFixed(1)
}

function formatOrigin(origin: string) {
  if (!origin) return '未知来源'
  try {
    return new URL(origin).host
  } catch {
    return origin
  }
}

function formatSince(connectedAt: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - connectedAt) / 1000))
  if (seconds < 60) return `${seconds} 秒前`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  return `${hours} 小时前`
}

function goToDashboard() {
  router.push({ name: 'client-live-dashboard' })
}

function goToFetcher() {
  router.push({ name: 'client-fetcher' })
}

function goToDiagnostics() {
  router.push({ name: 'client-settings', query: { tab: 'diagnostics' } })
}

function goToMusicRequest() {
  router.push({ name: 'client-music-request' })
}

const showMusicStatus = computed(
  () =>
    musicRequestStore.isPlaying ||
    Boolean(musicRequestStore.currentMusic.title) ||
    musicRequestStore.clientHostEnabled,
)

const isMusicActivelyListening = computed(
  () => musicRequestStore.settings.enabled && musicRequestStore.isDanmakuListening && isDanmakuConnected.value,
)

const musicStatusLabel = computed(() => {
  if (musicRequestStore.currentMusic.title) {
    return musicRequestStore.currentMusic.title
  }
  return isMusicActivelyListening.value ? '点歌机监听中' : '点歌机待机'
})

const musicStatusTooltip = computed(() => {
  if (musicRequestStore.isPlaying) {
    const requester = musicRequestStore.currentOriginMusic?.from?.name
    const title = musicRequestStore.currentMusic.title || '未知曲目'
    return requester
      ? `点歌机正在播放《${title}》（点歌：${requester}）· 点击前往点歌机`
      : `点歌机正在播放《${title}》· 点击前往点歌机`
  }
  if (musicRequestStore.currentMusic.title) {
    return `点歌机已暂停《${musicRequestStore.currentMusic.title}》· 点击前往点歌机`
  }
  return isMusicActivelyListening.value
    ? '客户端点歌机已启用并监听弹幕 · 点击前往点歌机'
    : '客户端点歌机已启用（当前未监听弹幕）· 点击前往点歌机'
})

function handleToggleMusicPlay() {
  if (musicRequestStore.isPlaying) {
    musicRequestStore.pauseMusic()
  } else {
    musicRequestStore.togglePlay()
  }
}

const frontendUpdateTooltip = computed(() => {
  if (!pendingFrontendUpdate.value) return ''
  const blockers = pendingReloadBlockerReasons.value
  if (blockers.length > 0) {
    return `检测到新版前端（当前：${blockers.join('、')}，空闲后将自动刷新）· 点击立即刷新`
  }
  return '检测到新版前端，空闲后将自动刷新 · 点击立即刷新'
})

function handleImmediateFrontendReload() {
  void triggerImmediateFrontendReload()
}

function toggleDanmakuWindow() {
  if (danmakuWindow.isDanmakuWindowOpen) {
    danmakuWindow.closeWindow()
  } else {
    danmakuWindow.openWindow()
  }
}

function toggleGiftWindow() {
  if (giftWindow.isGiftWindowOpen) {
    giftWindow.closeWindow()
  } else {
    giftWindow.openWindow()
  }
}
</script>

<template>
  <footer
    class="flex-between py-1 px-3 bg-card border-t border-border text-[11px] leading-none text-muted-foreground select-none box-border shrink-0 z-100 gap-3"
  >
    <!-- 左侧：连接与采集源状态 -->
    <div class="flex items-center gap-2 whitespace-nowrap shrink-0">
      <TooltipProvider>
        <!-- 弹幕源连接状态 -->
        <Tooltip>
          <TooltipTrigger as-child>
            <div
              class="inline-flex items-center gap-1.25 px-1.5 py-0.5 rounded bg-muted/40 text-[11px] cursor-pointer transition-colors hover:bg-muted/70"
              :class="isDanmakuConnected ? 'text-emerald-500' : 'text-rose-500'"
              @click="goToFetcher"
            >
              <span
                class="size-1.5 rounded-full bg-current"
                :class="{ 'animate-pulse': isDanmakuConnected }"
              />
              <span class="status-badge-text">{{ danmakuStatusText }}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent
            side="top"
            align="start"
          >
            <div>
              <div>
                <strong>弹幕连接状态：{{ danmakuClient.connectionStatus }}</strong>
              </div>
              <div class="text-[11px] opacity-85">
                {{ isDanmakuConnected ? '正在实时接收直播间事件流' : '点击前往 EventFetcher / 弹幕设置' }}
              </div>
            </div>
          </TooltipContent>
        </Tooltip>

        <!-- EventFetcher 服务状态 -->
        <Tooltip>
          <TooltipTrigger as-child>
            <div
              class="inline-flex items-center gap-1 cursor-pointer px-1 py-0.5 rounded transition-opacity hover:opacity-85"
              @click="goToFetcher"
            >
              <span
                class="size-1.25 rounded-full"
                :class="webfetcher.state === 'connected' ? 'bg-emerald-500' : 'bg-muted-foreground'"
              />
              <span>上报服务</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <div>EventFetcher 服务：{{ webfetcher.state === 'connected' ? '运行中' : '未连接' }}</div>
          </TooltipContent>
        </Tooltip>

        <!-- OBS 状态 -->
        <Tooltip>
          <TooltipTrigger as-child>
            <div
              class="inline-flex items-center gap-1 cursor-pointer px-1 py-0.5 rounded transition-opacity hover:opacity-85"
              @click="router.push({ name: 'client-tools' })"
            >
              <span
                class="size-1.25 rounded-full"
                :class="
                  obsStore.obsConnected
                    ? obsStore.obsStreamActive
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-sky-500'
                    : 'bg-muted-foreground/60'
                "
              />
              <span>OBS</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <div>
              OBS：{{
                obsStore.obsConnected
                  ? `${obsStore.obsStreamActive ? '推流中' : '已连接'} (${obsStore.currentObsScene || '无场景'})`
                  : '未连接（点击前往工具中心）'
              }}
            </div>
          </TooltipContent>
        </Tooltip>

        <!-- VTS 状态 -->
        <Tooltip>
          <TooltipTrigger as-child>
            <div
              class="inline-flex items-center gap-1 cursor-pointer px-1 py-0.5 rounded transition-opacity hover:opacity-85"
              @click="router.push({ name: 'client-vts' })"
            >
              <span
                class="size-1.25 rounded-full"
                :class="
                  vtsStore.connected
                    ? vtsStore.faceFound === false
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                    : vtsStore.connecting
                      ? 'bg-sky-500 animate-pulse'
                      : 'bg-muted-foreground/60'
                "
              />
              <span>VTS</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <div>
              VTube Studio：{{
                vtsStore.connected
                  ? `${vtsStore.currentModelName || '已连接'}${vtsStore.faceFound === false ? ' · 面部丢失' : ''}`
                  : vtsStore.connecting
                    ? '等待连接/授权中'
                    : '未连接（点击前往 VTS 控制）'
              }}
            </div>
          </TooltipContent>
        </Tooltip>

        <!-- 本地 RPC 端口异常提示 -->
        <Tooltip v-if="rpcServer.lastError">
          <TooltipTrigger as-child>
            <div
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] cursor-pointer text-destructive bg-destructive/10 hover:bg-destructive/15 transition-colors"
              @click="goToDiagnostics"
            >
              <AlertTriangle class="size-3" />
              <span>RPC 异常</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <div>{{ rpcServer.lastError }}（点击查看诊断）</div>
          </TooltipContent>
        </Tooltip>

        <!-- 本地 RPC 外部接入状态（可点击查看连接列表） -->
        <Popover v-else-if="rpcServer.running && rpcServer.connectionCount > 0">
          <PopoverTrigger as-child>
            <button
              type="button"
              class="inline-flex items-center gap-1.25 px-1.5 py-0.5 rounded text-[11px] cursor-pointer text-indigo-500 bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors border-0"
            >
              <Plug class="size-3" />
              <span>{{ rpcServer.connectionCount }} 外部接入</span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            class="w-64 space-y-2"
          >
            <div class="font-semibold text-foreground text-xs">外部接入连接 ({{ rpcServer.connectionCount }})</div>
            <Empty
              v-if="rpcServer.connectionCount === 0"
              description="暂无外部连接"
              class="py-3"
            />
            <div
              v-for="conn in rpcServer.connections"
              v-else
              :key="conn.connId"
              class="p-2 rounded bg-muted/40 space-y-1 text-xs"
            >
              <div class="flex-between gap-2">
                <span class="font-medium text-foreground truncate">{{ formatOrigin(conn.origin) }}</span>
                <Badge
                  :variant="conn.subscribed ? 'success' : 'secondary'"
                  size="xs"
                >
                  {{ conn.subscribed ? '已订阅' : '未订阅' }}
                </Badge>
              </div>
              <div class="text-[10px] text-muted-foreground">接入于 {{ formatSince(conn.connectedAt) }}</div>
            </div>
          </PopoverContent>
        </Popover>
      </TooltipProvider>
    </div>

    <!-- 中间：实时直播互动数据指标 (点击可一键前往中控台) -->
    <div
      class="group flex-1 flex-center cursor-pointer px-2 py-0.5 rounded whitespace-nowrap transition-colors duration-150 hover:bg-popover hover:text-foreground"
      @click="goToDashboard"
    >
      <div class="inline-flex items-center gap-3.5">
        <SimpleTooltip content="累计观看人次（点击前往中控台）">
          <div class="inline-flex items-center gap-1 font-medium">
            <Eye class="size-3.5 opacity-80" />
            <span class="text-foreground">{{ liveStats.watchedText || formatStatCount(liveStats.watchedCount) }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip content="本场累计点赞数（点击前往中控台）">
          <div class="inline-flex items-center gap-1 font-medium">
            <ThumbsUp class="size-3.5 opacity-80" />
            <span class="text-foreground">{{ formatStatCount(liveStats.likeCount) }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip content="在线观众人数（点击前往中控台）">
          <div class="inline-flex items-center gap-1 font-medium">
            <Users class="size-3.5 opacity-80" />
            <span class="text-foreground">{{ formatStatCount(liveStats.onlineCount) }} 在线</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip content="本场总收益（打赏 + SC + 大航海）">
          <div class="inline-flex items-center gap-1 font-medium">
            <Wallet class="size-3.5 opacity-80" />
            <span class="text-amber-500 font-semibold">¥ {{ isIncomeHidden ? '***' : formatIncome(liveStats.totalIncome) }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip content="进入中控台">
          <LayoutDashboard class="size-3.5 opacity-40 transition-transform duration-150 group-hover:opacity-90 group-hover:scale-110" />
        </SimpleTooltip>
      </div>
    </div>

    <!-- 右侧：前端更新提示、点歌机播放态与浮窗快捷开关 -->
    <div class="flex items-center gap-1.5 whitespace-nowrap shrink-0">
      <SimpleTooltip
        v-if="pendingFrontendUpdate"
        :content="frontendUpdateTooltip"
      >
        <Button
          type="button"
          size="xs"
          variant="outline"
          class="gap-1 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20"
          aria-label="立即刷新至新版前端"
          @click="handleImmediateFrontendReload"
        >
          <RefreshCw class="size-3" />
          <span>有新版本</span>
        </Button>
      </SimpleTooltip>

      <div
        v-if="showMusicStatus"
        class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition-colors"
        :class="
          musicRequestStore.isPlaying
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'border-border bg-muted/40 text-muted-foreground'
        "
      >
        <SimpleTooltip :content="musicStatusTooltip">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-inherit cursor-pointer max-w-[148px]"
            @click="goToMusicRequest"
          >
            <span
              v-if="musicRequestStore.isPlaying"
              class="relative flex size-1.5 shrink-0"
            >
              <span class="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
              <span class="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            <Music2 class="size-3 shrink-0" />
            <span class="truncate font-medium">{{ musicStatusLabel }}</span>
          </button>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="musicRequestStore.isPlaying || Boolean(musicRequestStore.currentMusic.src)"
          :content="musicRequestStore.isPlaying ? '暂停点歌机' : '继续播放'"
        >
          <Button
            type="button"
            size="none"
            variant="ghost"
            class="p-0.5 text-inherit hover:bg-background/60"
            :aria-label="musicRequestStore.isPlaying ? '暂停点歌机' : '继续播放点歌机'"
            @click="handleToggleMusicPlay"
          >
            <Pause
              v-if="musicRequestStore.isPlaying"
              class="size-3"
            />
            <Play
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>
      </div>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              type="button"
              size="xs"
              variant="outline"
              class="gap-1.5"
              :class="
                danmakuWindow.isDanmakuWindowOpen
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-foreground'
                  : 'text-muted-foreground'
              "
              :aria-label="danmakuWindow.isDanmakuWindowOpen ? '关闭弹幕浮窗' : '打开弹幕浮窗'"
              @click="toggleDanmakuWindow"
            >
              <MessageSquare class="size-3" />
              <span>弹幕浮窗</span>
              <span
                class="inline-flex-center px-1 rounded text-[9px] font-semibold leading-tight"
                :class="
                  danmakuWindow.isDanmakuWindowOpen ? 'bg-emerald-500 text-white' : 'bg-muted text-muted-foreground'
                "
              >
                {{ danmakuWindow.isDanmakuWindowOpen ? '开' : '关' }}
              </span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{{
            danmakuWindow.isDanmakuWindowOpen ? '弹幕浮窗运行中 (点击关闭)' : '弹幕浮窗已关闭 (点击打开)'
          }}</TooltipContent>
        </Tooltip>

        <SimpleTooltip
          v-if="danmakuWindow.isDanmakuWindowOpen"
          :content="
            danmakuWindow.danmakuWindowSetting.interactive
              ? '弹幕浮窗已开启鼠标穿透（点击解锁）'
              : '点击开启弹幕浮窗鼠标穿透'
          "
        >
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            :class="
              danmakuWindow.danmakuWindowSetting.interactive
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground'
            "
            :aria-label="
              danmakuWindow.danmakuWindowSetting.interactive ? '关闭弹幕浮窗鼠标穿透' : '开启弹幕浮窗鼠标穿透'
            "
            @click="danmakuWindow.toggleInteractive()"
          >
            <Lock
              v-if="danmakuWindow.danmakuWindowSetting.interactive"
              class="size-3"
            />
            <Unlock
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>

        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              type="button"
              size="xs"
              variant="outline"
              class="gap-1.5"
              :class="
                giftWindow.isGiftWindowOpen
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-foreground'
                  : 'text-muted-foreground'
              "
              :aria-label="giftWindow.isGiftWindowOpen ? '关闭礼物排行浮窗' : '打开礼物排行浮窗'"
              @click="toggleGiftWindow"
            >
              <Gift class="size-3" />
              <span>礼物排行</span>
              <span
                class="inline-flex-center px-1 rounded text-[9px] font-semibold leading-tight"
                :class="giftWindow.isGiftWindowOpen ? 'bg-emerald-500 text-white' : 'bg-muted text-muted-foreground'"
              >
                {{ giftWindow.isGiftWindowOpen ? '开' : '关' }}
              </span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{{
            giftWindow.isGiftWindowOpen ? '礼物与排行浮窗运行中 (点击关闭)' : '礼物与排行浮窗已关闭 (点击打开)'
          }}</TooltipContent>
        </Tooltip>

        <SimpleTooltip
          v-if="giftWindow.isGiftWindowOpen"
          :content="
            giftWindow.settings.interactive
              ? '礼物浮窗已开启鼠标穿透（点击解锁）'
              : '点击开启礼物浮窗鼠标穿透'
          "
        >
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            :class="
              giftWindow.settings.interactive
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground'
            "
            :aria-label="giftWindow.settings.interactive ? '关闭礼物浮窗鼠标穿透' : '开启礼物浮窗鼠标穿透'"
            @click="giftWindow.toggleInteractive()"
          >
            <Lock
              v-if="giftWindow.settings.interactive"
              class="size-3"
            />
            <Unlock
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>
      </TooltipProvider>
    </div>
  </footer>
</template>
