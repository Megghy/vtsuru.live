import { VoteMultiMode, type VoteConfig, type VoteTemplateItem } from '@vtsuru/api/generated'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Bookmark, FileUp, Play, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  getMultiVoteModeLabel,
  VOTE_MULTI_MODE_OPTIONS,
  VOTE_QUICK_PRESETS,
  type CreateVotePayload,
  type VotePreset,
} from './types'

export interface ReuseVotePayload {
  seq: number
  title: string
  options: string[]
  multiVoteMode: VoteMultiMode
}

export function VoteCreatePanel({
  config,
  templates,
  hasActiveVote,
  busy,
  reusePayload,
  onCreate,
  onSaveTemplate,
  onDeleteTemplate,
}: {
  config: VoteConfig
  templates: VoteTemplateItem[]
  hasActiveVote: boolean
  busy: boolean
  reusePayload: ReuseVotePayload | null
  onCreate: (payload: CreateVotePayload) => void
  onSaveTemplate: (template: VoteTemplateItem) => void
  onDeleteTemplate: (templateId: string) => void
}) {
  const [title, setTitle] = useState(config.voteTitle || '观众投票')
  const [options, setOptions] = useState<string[]>(
    config.defaultOptions?.length >= 2 ? [...config.defaultOptions] : ['选项 1', '选项 2'],
  )
  const [durationSeconds, setDurationSeconds] = useState(config.voteDurationSeconds ?? 60)
  const [multiVoteMode, setMultiVoteMode] = useState<VoteMultiMode>(
    config.multiVoteMode ?? VoteMultiMode.Single,
  )
  const [hasEdited, setHasEdited] = useState(false)
  const [lastConfigSig, setLastConfigSig] = useState(() =>
    JSON.stringify([
      config.voteTitle,
      config.defaultOptions,
      config.voteDurationSeconds,
      config.multiVoteMode,
    ]),
  )
  const [lastReuseSeq, setLastReuseSeq] = useState(0)

  const currentConfigSig = JSON.stringify([
    config.voteTitle,
    config.defaultOptions,
    config.voteDurationSeconds,
    config.multiVoteMode,
  ])
  if (currentConfigSig !== lastConfigSig) {
    setLastConfigSig(currentConfigSig)
    if (!hasEdited) {
      if (config.voteTitle) setTitle(config.voteTitle)
      if (config.defaultOptions?.length >= 2) setOptions([...config.defaultOptions])
      setDurationSeconds(config.voteDurationSeconds ?? 60)
      setMultiVoteMode(config.multiVoteMode ?? VoteMultiMode.Single)
    }
  }

  if (reusePayload && reusePayload.seq !== lastReuseSeq) {
    setLastReuseSeq(reusePayload.seq)
    setHasEdited(true)
    setTitle(reusePayload.title)
    setOptions(reusePayload.options.length >= 2 ? [...reusePayload.options] : ['选项 1', '选项 2'])
    setMultiVoteMode(reusePayload.multiVoteMode)
  }

  const [overwriteConfirmOpen, setOverwriteConfirmOpen] = useState(false)
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [batchText, setBatchText] = useState('')
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const validOptions = useMemo(() => {
    const seen = new Set<string>()
    const list: string[] = []
    for (const raw of options) {
      const clean = raw.trim()
      if (!clean) continue
      const key = clean.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        list.push(clean)
      }
    }
    return list
  }, [options])

  const canSubmit = !busy && title.trim().length > 0 && validOptions.length >= 2

  const applyPreset = (preset: VotePreset) => {
    setHasEdited(true)
    setTitle(preset.title)
    setOptions([...preset.options])
    if (preset.durationSeconds !== undefined) setDurationSeconds(preset.durationSeconds)
    if (preset.multiVoteMode !== undefined) setMultiVoteMode(preset.multiVoteMode)
    toast.success(`已应用「${preset.name}」`)
  }

  const emitCreate = () => {
    setOverwriteConfirmOpen(false)
    onCreate({
      title: title.trim(),
      options: validOptions,
      multiVoteMode,
      durationSeconds: durationSeconds > 0 ? durationSeconds : null,
    })
  }

  const activeModeMeta = VOTE_MULTI_MODE_OPTIONS.find((m) => m.value === multiVoteMode)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
      {/* 左：发起投票表单 */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold">发起新投票</CardTitle>
              <CardDescription className="text-xs">
                {config.allowDirectVote || !config.voteCommand?.trim()
                  ? `观众发送序号、选项文本或「${config.voteCommand || '投票'} 选项」即可参与`
                  : `观众发送「${config.voteCommand} 序号」或「${config.voteCommand} 选项」即可参与`}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {VOTE_QUICK_PRESETS.map((preset) => (
                <Button
                  key={preset.name}
                  variant="ghost"
                  size="xs"
                  onClick={() => applyPreset(preset)}
                >
                  <Sparkles className="size-3 text-brand" />
                  {preset.name}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <FormField
            label="投票主题"
            extra={`${title.length}/100`}
          >
            <Input
              value={title}
              maxLength={100}
              placeholder="例如：下一局玩什么游戏？"
              onChange={(e) => {
                setHasEdited(true)
                setTitle(e.target.value)
              }}
            />
          </FormField>

          <div className="space-y-2">
            <div className="flex-between gap-2">
              <span className="text-xs font-medium text-foreground">
                投票选项（{validOptions.length}/{options.length}）
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setBatchText(options.filter((o) => o.trim()).join('\n'))
                    setBatchModalOpen(true)
                  }}
                >
                  <FileUp className="size-3.5" />
                  批量导入
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setHasEdited(true)
                    setOptions(['', ''])
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  重置
                </Button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
              {options.map((opt, index) => (
                <div
                  key={`opt-slot-${index + 1}-${options.length}`}
                  className="flex items-center gap-1.5"
                >
                  <span className="w-5 text-center text-xs text-muted-foreground tabular-nums shrink-0">
                    {index + 1}.
                  </span>
                  <Input
                    value={opt}
                    maxLength={40}
                    placeholder={`选项 ${index + 1}`}
                    onChange={(e) => {
                      const val = e.target.value
                      setHasEdited(true)
                      setOptions((prev) => prev.map((item, i) => (i === index ? val : item)))
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={options.length <= 2}
                    aria-label="删除该选项"
                    onClick={() => {
                      if (options.length <= 2) return
                      setHasEdited(true)
                      setOptions((prev) => prev.filter((_, i) => i !== index))
                    }}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>

            <Button
              variant="outline"
              className="w-full border-dashed"
              disabled={options.length >= 50}
              onClick={() => {
                if (options.length >= 50) {
                  toast.warning('最多支持 50 个选项')
                  return
                }
                setHasEdited(true)
                setOptions((prev) => [...prev, ''])
              }}
            >
              <Plus className="size-3.5" />
              添加选项（最多 50 项）
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="持续时长（秒）"
              description="设为 0 表示不限时，需手动结束"
            >
              <NumberField
                value={durationSeconds}
                min={0}
                max={3600}
                step={30}
                onValueChange={(v) => {
                  if (v !== null) {
                    setHasEdited(true)
                    setDurationSeconds(Math.max(0, v))
                  }
                }}
              />
            </FormField>

            <FormField
              label="投票模式"
              description={activeModeMeta?.description}
            >
              <Select
                value={String(multiVoteMode)}
                onValueChange={(v) => {
                  if (v !== null) {
                    setHasEdited(true)
                    setMultiVoteMode(Number(v) as VoteMultiMode)
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VOTE_MULTI_MODE_OPTIONS.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={String(opt.value)}
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (!title.trim() || validOptions.length < 2) {
                  toast.warning('请先填写标题和至少 2 个有效选项')
                  return
                }
                setTemplateName(title.trim().slice(0, 24))
                setSaveTemplateOpen(true)
              }}
            >
              <Bookmark className="size-3.5" />
              存为云端模板
            </Button>

            <Button
              variant="brand"
              disabled={!canSubmit}
              onClick={() => {
                if (hasActiveVote) {
                  setOverwriteConfirmOpen(true)
                } else {
                  emitCreate()
                }
              }}
            >
              <Play className="size-3.5" />
              {hasActiveVote ? '覆盖并重新发起' : '立即发起投票'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 右：云端模板库 */}
      <Card className="border-border bg-card flex flex-col">
        <CardHeader className="pb-3">
          <div className="flex-between gap-2">
            <CardTitle className="text-sm font-semibold">我的模板</CardTitle>
            <Badge
              variant="secondary"
              className="tabular-nums"
            >
              {templates.length}
            </Badge>
          </div>
          <CardDescription className="text-xs">
            模板已自动同步至账号云端，换设备开播可直接复用
          </CardDescription>
        </CardHeader>

        <CardContent className="flex-1 min-h-0">
          {templates.length === 0 ? (
            <Empty
              title="暂无自定义模板"
              description="填好左侧内容后点击「存为云端模板」"
            />
          ) : (
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="group rounded-md border border-border p-2.5 space-y-1 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex-between gap-2">
                    <Button
                      variant="ghost"
                      size="xs"
                      className="px-1 font-semibold justify-start flex-1 min-w-0 truncate"
                      onClick={() => applyPreset(tpl)}
                    >
                      <span className="truncate">{tpl.name}</span>
                    </Button>
                    <Popconfirm
                      title={`确定删除模板「${tpl.name}」？`}
                      destructive
                      onConfirm={() => onDeleteTemplate(tpl.id)}
                    >
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="删除模板"
                      >
                        <Trash2 className="size-3 text-destructive" />
                      </Button>
                    </Popconfirm>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate px-1">{tpl.title}</p>
                  <div className="flex flex-wrap items-center gap-1 px-1">
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      {tpl.options.length} 项
                    </Badge>
                    <Badge
                      variant="outline"
                      size="xs"
                      className="tabular-nums"
                    >
                      {tpl.durationSeconds > 0 ? `${tpl.durationSeconds}s` : '不限时'}
                    </Badge>
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      {getMultiVoteModeLabel(tpl.multiVoteMode)}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 覆盖确认 */}
      <AlertDialog
        open={overwriteConfirmOpen}
        onOpenChange={setOverwriteConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>覆盖当前进行中的投票？</AlertDialogTitle>
            <AlertDialogDescription>
              当前仍有一场投票正在计票。确认后会立即结算当前投票，并用新配置开启下一场投票。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={emitCreate}>确认覆盖发起</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 批量导入弹窗 */}
      <Dialog
        open={batchModalOpen}
        onOpenChange={setBatchModalOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>批量导入选项</DialogTitle>
            <DialogDescription>
              每行一个选项，自动去除空行与首尾空格（最多 50 项）
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={batchText}
            rows={8}
            placeholder={'选项 A\n选项 B\n选项 C'}
            onChange={(e) => setBatchText(e.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBatchModalOpen(false)}
            >
              取消
            </Button>
            <Button
              onClick={() => {
                const lines = batchText
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .slice(0, 50)
                if (lines.length < 2) {
                  toast.warning('请至少输入 2 行有效选项')
                  return
                }
                setHasEdited(true)
                setOptions(lines)
                setBatchModalOpen(false)
                toast.success(`已导入 ${lines.length} 个选项`)
              }}
            >
              确认导入
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 保存模板弹窗 */}
      <Dialog
        open={saveTemplateOpen}
        onOpenChange={setSaveTemplateOpen}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>保存为云端模板</DialogTitle>
            <DialogDescription>将同时保存标题、选项、时长和投票模式</DialogDescription>
          </DialogHeader>
          <FormField label="模板名称">
            <Input
              value={templateName}
              maxLength={30}
              placeholder="例如：周末选游戏"
              onChange={(e) => setTemplateName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const name = templateName.trim()
                  if (!name) return
                  onSaveTemplate({
                    id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    name,
                    title: title.trim(),
                    options: [...validOptions],
                    durationSeconds: Math.max(0, durationSeconds || 0),
                    multiVoteMode,
                  })
                  setSaveTemplateOpen(false)
                }
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSaveTemplateOpen(false)}
            >
              取消
            </Button>
            <Button
              onClick={() => {
                const name = templateName.trim()
                if (!name) {
                  toast.warning('请输入模板名称')
                  return
                }
                onSaveTemplate({
                  id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  name,
                  title: title.trim(),
                  options: [...validOptions],
                  durationSeconds: Math.max(0, durationSeconds || 0),
                  multiVoteMode,
                })
                setSaveTemplateOpen(false)
              }}
            >
              保存模板
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
