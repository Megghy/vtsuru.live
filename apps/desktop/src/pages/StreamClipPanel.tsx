import { revealItemInDir } from '@tauri-apps/plugin-opener'
import { Button, Empty, FormField, Input, SettingRow, StatusBadge, Switch } from '@vtsuru/ui'
import { Film, FolderOpen, Video } from 'lucide-react'
import { useId, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { reportStreamClipError, useStreamClipStore } from '../stores/streamClipStore'

const bufferLabels = {
  idle: '未开启缓存',
  starting: '正在启动',
  recording: '缓存录制中',
  stopping: '正在停止',
}

export function StreamClipPanel() {
  const { config, bufferState, clips, saving, error, start, stop, saveStreamClip, updateConfig } =
    useStreamClipStore((state) => state)
  const [label, setLabel] = useState('精彩操作')
  const labelId = useId()
  const outputId = useId()
  const durationId = useId()
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <SectionCard
        title="直播高能切片"
        actions={
          <StatusBadge tone={bufferState === 'recording' ? 'success' : 'neutral'}>
            {bufferLabels[bufferState]}
          </StatusBadge>
        }
      >
        <div className="flex flex-col gap-3">
          <SettingRow title="弹幕高峰自动切片">
            <Switch
              aria-label="弹幕高峰自动切片"
              checked={config.autoTriggerOnBurst}
              onCheckedChange={(checked) =>
                void updateConfig({ autoTriggerOnBurst: checked }).catch(reportStreamClipError)
              }
            />
          </SettingRow>
          <FormField
            htmlFor={labelId}
            label="片段名称"
          >
            <Input
              id={labelId}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </FormField>
          <FormField
            htmlFor={durationId}
            label="回溯时长（秒）"
          >
            <Input
              id={durationId}
              type="number"
              min={1}
              max={config.bufferSeconds}
              defaultValue={config.defaultClipSeconds}
              key={config.defaultClipSeconds}
              onBlur={(event) => {
                const seconds = event.target.valueAsNumber
                if (event.target.validity.valid && Number.isInteger(seconds)) {
                  void updateConfig({ defaultClipSeconds: seconds }).catch(reportStreamClipError)
                } else {
                  event.target.value = String(config.defaultClipSeconds)
                }
              }}
            />
          </FormField>
          <FormField
            htmlFor={outputId}
            label="输出目录"
          >
            <Input
              id={outputId}
              placeholder="视频目录中的 VTsuruClips"
              defaultValue={config.outputDir}
              key={config.outputDir}
              onBlur={(event) =>
                void updateConfig({ outputDir: event.target.value.trim() }).catch(
                  reportStreamClipError,
                )
              }
            />
          </FormField>
          {error && (
            <p
              role="status"
              className="text-destructive"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={bufferState !== 'idle'}
              onClick={() => void start().catch(reportStreamClipError)}
            >
              <Video /> 启动缓存
            </Button>
            <Button
              variant="outline"
              disabled={bufferState !== 'recording' || saving}
              onClick={() => void stop().catch(reportStreamClipError)}
            >
              停止缓存
            </Button>
            <Button
              variant="secondary"
              disabled={bufferState !== 'recording' || saving}
              onClick={() => void saveStreamClip(label).catch(reportStreamClipError)}
            >
              <Film /> {saving ? '正在导出' : `切出最近 ${config.defaultClipSeconds} 秒`}
            </Button>
          </div>
        </div>
      </SectionCard>
      <SectionCard title={`已保存切片 (${clips.length})`}>
        {clips.length ? (
          <ul className="flex flex-col gap-1.5">
            {clips.map((clip) => (
              <li
                key={clip.id}
                className="flex items-center justify-between gap-2 rounded border border-border px-3 py-1.5"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {clip.label} ({clip.durationSeconds}s)
                  </div>
                  <div className="truncate text-muted-foreground">{clip.path}</div>
                </div>
                <Button
                  variant="ghost"
                  className="shrink-0"
                  onClick={() => void revealItemInDir(clip.path).catch(reportStreamClipError)}
                >
                  <FolderOpen /> 打开位置
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty description="暂无已导出的高能片段" />
        )}
      </SectionCard>
    </div>
  )
}
