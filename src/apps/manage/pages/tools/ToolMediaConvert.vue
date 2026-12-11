<script setup lang="ts">
import { Cloud, Cpu, Film, Music, Zap } from 'lucide-vue-next'

import { formatFileSize } from '@/apps/manage/composables/formatters'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Tag } from '@/shared/ui/tag'

import MediaTrimmer from './MediaTrimmer.vue'
import MediaConvertSettings from './tool-media-convert/MediaConvertSettings.vue'
import { useMediaConversion } from './tool-media-convert/useMediaConversion'

const {
  items,
  settings,
  processMode,
  setProcessMode,
  activePreset,
  loadingCore,
  processing,
  processedCount,
  lastLog,
  acceleration,
  dropZoneRef,
  isOverDropZone,
  openFilePicker,
  doneItems,
  pendingItems,
  totalOriginalSize,
  totalOutputSize,
  invalidItems,
  canProcess,
  statusText,
  accelerationLabel,
  applyPreset,
  processAll,
  cancelAll,
  downloadOne,
  downloadAll,
  removeItem,
  clearAll,
  formattedDuration,
  trimmedHint,
  savingText,
  savingVariant,
  statusVariant,
  statusLabel,
  engineLabel,
  formattedElapsed,
} = useMediaConversion()
</script>

<template>
  <div class="media-page">
    <Card>
      <CardHeader class="flex flex-row items-center justify-between pb-4">
        <CardTitle class="text-base">音视频转换与压缩</CardTitle>
        <div class="flex items-center gap-2">
          <div class="w-36">
            <Select
              :model-value="processMode"
              :disabled="processing"
              @update:model-value="(val) => setProcessMode(val === 'local' ? 'local' : 'server')"
            >
              <SelectTrigger class="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="server">服务端优先</SelectItem>
                <SelectItem value="local">仅浏览器本地</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Tag
            size="small"
            :variant="processMode === 'server' || acceleration === 'hardware' ? 'default' : 'secondary'"
            class="inline-flex items-center gap-1"
          >
            <Cloud
              v-if="processMode === 'server'"
              class="size-3"
            />
            <Zap
              v-else-if="acceleration !== 'none'"
              class="size-3"
            />
            <Cpu
              v-else
              class="size-3"
            />
            {{ processMode === 'server' ? '服务端加速' : accelerationLabel }}
          </Tag>
        </div>
      </CardHeader>

      <CardContent>
        <div class="flex flex-col gap-4">
          <Alert>
            <AlertDescription>
              支持视频压缩、无损快剪、转 GIF、提取音频、格式互转与片段截取。默认优先调用服务端转码加速（≤100 MB 的标准 MP4/WebM），复杂滤镜、截取或离线时自动回退浏览器本地 WebCodecs / FFmpeg 处理，也可切换为纯本地模式。
            </AlertDescription>
          </Alert>

          <MediaConvertSettings
            v-model:active-preset="activePreset"
            :settings="settings"
            :apply-preset="applyPreset"
          />

          <Alert
            v-if="invalidItems.length"
            variant="destructive"
          >
            <AlertDescription>
              当前输出为视频/GIF，{{ invalidItems.length }} 个音频源文件无法处理；请改选音频输出格式。
            </AlertDescription>
          </Alert>

          <div
            ref="dropZoneRef"
            class="drop-zone"
            :class="{ active: isOverDropZone }"
            @click="openFilePicker()"
          >
            <span class="text-sm font-medium"> 拖拽音视频到此处，或点击选择 </span>
            <span class="text-xs text-muted-foreground"> 支持批量处理，转换期间请保持页面打开 </span>
          </div>

          <div class="flex justify-between items-center flex-wrap gap-2">
            <span class="text-xs text-muted-foreground">
              {{ statusText }}
            </span>
            <div class="flex items-center gap-2">
              <Button
                v-if="processing"
                variant="destructive"
                @click="cancelAll"
              >
                取消处理
              </Button>
              <Button
                v-else
                :loading="loadingCore"
                :disabled="!canProcess"
                @click="processAll"
              >
                开始处理{{ pendingItems.length ? `（${pendingItems.length}）` : '' }}
              </Button>
              <Button
                variant="outline"
                :disabled="!doneItems.length || processing"
                @click="downloadAll"
              >
                打包下载 ZIP
              </Button>
              <Button
                variant="ghost"
                :disabled="!items.length || processing"
                @click="clearAll"
              >
                清空
              </Button>
            </div>
          </div>

          <div
            v-if="processing"
            class="overall"
          >
            <div class="flex justify-between items-center text-xs text-muted-foreground">
              <span> 整体进度 {{ processedCount }} / {{ pendingItems.length + processedCount }} </span>
              <span class="last-log">
                {{ lastLog }}
              </span>
            </div>
            <Progress
              :model-value="Math.round((processedCount / Math.max(1, pendingItems.length + processedCount)) * 100)"
            />
          </div>

          <div
            v-if="items.length"
            class="summary"
          >
            <span class="text-xs text-muted-foreground">
              已添加 {{ items.length }} 个文件，原始 {{ formatFileSize(totalOriginalSize) }}
            </span>
            <span
              v-if="doneItems.length"
              class="text-xs text-muted-foreground"
            >
              已输出 {{ doneItems.length }} 个，结果 {{ formatFileSize(totalOutputSize) }}
            </span>
          </div>

          <div
            v-if="items.length"
            class="item-list"
          >
            <div
              v-for="(item, index) in items"
              :key="item.id"
              class="media-item"
            >
              <div
                class="item-thumb"
                :class="{ audio: !item.isVideo }"
              >
                <img
                  v-if="item.poster"
                  :src="item.poster"
                  alt=""
                />
                <Film
                  v-else-if="item.isVideo"
                  class="size-5 text-muted-foreground"
                />
                <Music
                  v-else
                  class="size-5 text-muted-foreground"
                />
              </div>

              <div class="item-main">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="filename font-medium text-sm"
                    :title="item.file.name"
                  >
                    {{ item.file.name }}
                  </span>
                  <Tag
                    size="small"
                    :variant="statusVariant(item)"
                  >
                    {{ statusLabel(item) }}
                  </Tag>
                  <Tag
                    v-if="item.engine"
                    size="small"
                    :variant="item.engine === 'ffmpeg' ? 'outline' : 'secondary'"
                    class="tabular-nums"
                  >
                    {{ engineLabel(item.engine)
                    }}<template v-if="item.elapsedMs"> · {{ formattedElapsed(item.elapsedMs) }}</template>
                  </Tag>
                </div>

                <div class="flex items-center gap-3 flex-wrap meta text-xs text-muted-foreground">
                  <span>{{ item.isVideo ? '视频' : '音频' }}</span>
                  <span v-if="item.width">{{ item.width }}×{{ item.height }}</span>
                  <span>{{ formatFileSize(item.file.size) }}</span>
                  <span>{{ formattedDuration(item.duration) }}</span>
                  <span
                    v-if="trimmedHint(item)"
                    class="text-primary font-medium"
                  >
                    {{ trimmedHint(item) }}
                  </span>
                  <span
                    v-if="item.outputBlob"
                    :class="
                      savingVariant(item) === 'secondary'
                        ? 'text-emerald-600 font-medium'
                        : 'text-amber-500 font-medium'
                    "
                  >
                    → {{ formatFileSize(item.outputSize) }} ({{ savingText(item) }})
                  </span>
                </div>

                <Progress
                  v-if="item.status === 'processing'"
                  :model-value="item.progress"
                />
                <span
                  v-if="item.error"
                  class="error-text text-destructive text-xs"
                >
                  {{ item.error }}
                </span>

                <Button
                  size="xs"
                  variant="ghost"
                  class="trim-toggle px-1.5 text-muted-foreground"
                  @click="item.expanded = !item.expanded"
                >
                  {{ item.expanded ? '收起预览/截取' : '预览 / 截取片段' }}
                </Button>

                <div v-if="item.expanded">
                  <MediaTrimmer
                    v-model:start="item.trimStart"
                    v-model:end="item.trimEnd"
                    :src="item.srcUrl"
                    :is-video="item.isVideo"
                    :duration="item.duration"
                  />
                </div>

                <template v-if="item.outputUrl">
                  <span class="output-label text-xs text-muted-foreground"> 输出预览 </span>
                  <ImagePreview
                    v-if="item.outputKind === 'gif'"
                    :src="item.outputUrl"
                    :alt="item.outputName || 'GIF 输出预览'"
                    wrapper-class="block w-full"
                  >
                    <template #default="{ open }">
                      <button
                        type="button"
                        class="block cursor-zoom-in p-0 border-0 bg-transparent text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                        :aria-label="`放大查看 ${item.outputName || 'GIF 输出预览'}`"
                        @click="open()"
                      >
                        <img
                          :src="item.outputUrl"
                          class="preview"
                          :alt="item.outputName || 'GIF 输出预览'"
                        />
                      </button>
                    </template>
                  </ImagePreview>
                  <video
                    v-else-if="item.outputKind === 'video'"
                    :src="item.outputUrl"
                    controls
                    class="preview"
                  />
                  <audio
                    v-else
                    :src="item.outputUrl"
                    controls
                    class="preview"
                  />
                </template>
              </div>

              <div class="item-actions flex flex-col gap-1.5">
                <Button
                  variant="outline"
                  :disabled="!item.outputBlob"
                  @click="downloadOne(item)"
                >
                  下载
                </Button>
                <Button
                  variant="ghost"
                  class="text-muted-foreground hover:text-destructive"
                  :disabled="processing"
                  @click="removeItem(index)"
                >
                  移除
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>

<style scoped>
.media-page {
  max-width: 1040px;
  margin: 0 auto;
}

.drop-zone {
  display: flex;
  min-height: 120px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 28px;
  border: 2px dashed var(--border, #e0e0e0);
  border-radius: 10px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
}

.drop-zone:hover,
.drop-zone.active {
  border-color: var(--primary-color, #18a058);
  background: rgba(24, 160, 88, 0.04);
}

.overall {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.last-log {
  max-width: 60%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--muted);
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.media-item {
  display: flex;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.item-thumb {
  flex: none;
  width: 96px;
  height: 64px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 8px;
  background: #111;
}

.item-thumb.audio {
  background: var(--muted);
}

.item-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.filename {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta,
.error-text {
  font-size: 12px;
}

.trim-toggle {
  align-self: flex-start;
}

.output-label {
  font-size: 12px;
  margin-top: 4px;
}

.preview {
  width: 100%;
  max-height: 220px;
  border-radius: 8px;
  background: #111;
}

img.preview {
  width: auto;
  max-width: 100%;
  object-fit: contain;
  background: transparent;
}

.item-actions {
  flex: none;
  align-self: flex-start;
}

@media (max-width: 640px) {
  .summary,
  .media-item {
    flex-direction: column;
  }

  .item-thumb {
    width: 100%;
    height: 120px;
  }

  .item-actions {
    flex-direction: row !important;
    align-self: stretch;
  }
}
</style>
