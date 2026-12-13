<script setup lang="ts">
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { Badge } from '@/shared/ui/badge'
import { useObsStoreLocalPreview } from '../../sync/previewContext'

const client = useDanmakuClient()
const localPreview = useObsStoreLocalPreview()
</script>

<template>
  <div v-if="!localPreview" class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="status">
    <Badge :variant="client.connected ? 'success' : 'warning'" size="xs">
      弹幕{{ client.connected ? '已连接' : '未连接' }}
    </Badge>
    实时事件需保持控制台或桌面客户端运行
  </div>
</template>
