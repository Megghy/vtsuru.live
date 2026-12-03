import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  StatusBadge,
  Switch,
} from '@vtsuru/ui'
import { Play } from 'lucide-react'
import { useState } from 'react'

import { useAutoActionStore } from './autoActionStore'
import { TRIGGER_META, type AutoActionWorkflow } from './types'

export function RuleTestDialog({
  workflow,
  open,
  onOpenChange,
}: {
  workflow: AutoActionWorkflow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const runTrigger = useAutoActionStore((s) => s.runTrigger)
  const [uname, setUname] = useState('测试舰长')
  const [msg, setMsg] = useState('主播晚上好，打卡！')
  const [giftName, setGiftName] = useState('小心心')
  const [price, setPrice] = useState<number>(10)
  const [medalLevel, setMedalLevel] = useState<number>(12)
  const [isCaptain, setIsCaptain] = useState(false)
  const [dryRun, setDryRun] = useState(true)
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<
    Array<{ workflowId: string; nodeId: string; rendered: string; ok: boolean; error?: string }>
  >([])

  if (!workflow) return null

  const triggerLabel =
    TRIGGER_META.find((t) => t.type === workflow.primaryTrigger)?.label ?? workflow.primaryTrigger

  const handleRun = async () => {
    setRunning(true)
    try {
      const out = await runTrigger(
        workflow.primaryTrigger,
        {
          uname,
          uid: 100086,
          msg,
          giftName,
          num: 1,
          price,
          fansMedalLevel: medalLevel,
          fansMedalName: '测试牌子',
          fansMedalWearing: medalLevel > 0,
          guardLevel: isCaptain ? 3 : 0,
        },
        { dryRun, workflowId: workflow.id },
      )
      setResults(out)
    } finally {
      setRunning(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>模拟测试规则：{workflow.name}</DialogTitle>
          <DialogDescription>
            触发事件：<Badge variant="outline">{triggerLabel}</Badge>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="模拟用户名">
            <Input
              value={uname}
              onChange={(e) => setUname(e.target.value)}
            />
          </FormField>
          <FormField label="弹幕 / SC 内容">
            <Input
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
            />
          </FormField>
          <FormField label="礼物名称">
            <Input
              value={giftName}
              onChange={(e) => setGiftName(e.target.value)}
            />
          </FormField>
          <FormField label="金额（元）">
            <NumberField
              value={price}
              min={0}
              onValueChange={(v) => setPrice(v ?? 0)}
            />
          </FormField>
          <FormField label="粉丝牌等级">
            <NumberField
              value={medalLevel}
              min={0}
              max={60}
              onValueChange={(v) => setMedalLevel(v ?? 0)}
            />
          </FormField>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <div className="flex items-center justify-between">
              <span className="text-xs">模拟大航海</span>
              <Switch
                checked={isCaptain}
                onCheckedChange={setIsCaptain}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs">沙盒试跑（不实际发弹幕/OBS）</span>
              <Switch
                checked={dryRun}
                onCheckedChange={setDryRun}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            size="sm"
            onClick={() => void handleRun()}
            disabled={running}
          >
            <Play className="size-3.5 mr-1.5" />
            {running ? '执行中...' : dryRun ? '运行沙盒预演' : '立即真实执行'}
          </Button>
        </div>

        {results.length > 0 ? (
          <div className="mt-2 flex flex-col gap-2 max-h-48 overflow-y-auto rounded-md border border-border p-2.5 bg-muted/30">
            {results.map((r, i) => (
              <div
                key={`${r.nodeId}-${i}`}
                className="text-xs flex flex-col gap-1 border-b border-border/60 pb-1.5 last:border-b-0"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">{r.nodeId}</span>
                  <StatusBadge tone={r.ok ? 'success' : 'danger'}>
                    {r.ok ? '执行成功' : '执行失败'}
                  </StatusBadge>
                </div>
                <div className="text-foreground break-all">{r.rendered || '(无输出文本)'}</div>
                {r.error && <div className="text-destructive text-[11px]">{r.error}</div>}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground text-center py-2">
            点击运行以查看模板渲染结果与节点执行链路
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
