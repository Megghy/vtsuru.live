import {
  Badge,
  Button,
  confirm,
  CopyButton,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Progress,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { Clock, ExternalLink, Merge, Pause, Play, Plus, Square, Trash2, Vote } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'

interface VoteOption {
  id: number
  label: string
  votes: number
}

const INITIAL_OPTIONS: VoteOption[] = [
  { id: 1, label: '日语动漫歌回', votes: 86 },
  { id: 2, label: '怀旧华语专场', votes: 64 },
  { id: 3, label: '弹幕随机挑战', votes: 42 },
]

export default function VoteManagePage() {
  const { account } = useAccount()
  const [title, setTitle] = useState('下一轮直播环节投票')
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'ended'>('running')
  const [remainingSec, setRemainingSec] = useState(180)
  const [durationSec, setDurationSec] = useState(180)
  const [options, setOptions] = useState<VoteOption[]>(INITIAL_OPTIONS)
  const [newOptionLabel, setNewOptionLabel] = useState('')

  const obsUrl = buildObsUrl('/obs/danmaku-vote', {
    token: account?.token || 'demo',
    style: 'classic',
  })

  useEffect(() => {
    if (status !== 'running') return
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setStatus('ended')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [status])

  const totalVotes = options.reduce((acc, o) => acc + o.votes, 0)

  const handleStartNew = () => {
    if (options.length < 2) {
      toast.warning('至少需要 2 个投票选项')
      return
    }
    setOptions((prev) => prev.map((o) => ({ ...o, votes: 0 })))
    setRemainingSec(durationSec)
    setStatus('running')
    toast.success('已开启新一轮弹幕投票')
  }

  const handleAddOption = () => {
    const label = newOptionLabel.trim()
    if (!label) return
    setOptions((prev) => [...prev, { id: Date.now(), label, votes: 0 }])
    setNewOptionLabel('')
    toast.success(`已新增选项「${label}」`)
  }

  const handleMergeIntoPrev = (index: number) => {
    const current = options[index]
    const prevOpt = options[index - 1]
    if (!current || !prevOpt) return
    setOptions((prev) =>
      prev
        .filter((o) => o.id !== current.id)
        .map((o) => (o.id === prevOpt.id ? { ...o, votes: o.votes + current.votes } : o)),
    )
    toast.success(`已将「${current.label}」票数合并至「${prevOpt.label}」`)
  }

  const handleRemoveOption = async (opt: VoteOption) => {
    if (options.length <= 2) {
      toast.warning('至少保留两个选项')
      return
    }
    const ok = await confirm({
      title: `删除选项「${opt.label}」？`,
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    setOptions((prev) => prev.filter((o) => o.id !== opt.id))
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="弹幕投票控制台"
        description="实时创建与操控直播间弹幕投票，支持暂停、延时、合并相似选项并同步至 OBS。"
        badge={
          <StatusBadge
            tone={status === 'running' ? 'success' : status === 'paused' ? 'warning' : 'neutral'}
            pulse={status === 'running'}
          >
            {status === 'running'
              ? `投票进行中 (${remainingSec}s)`
              : status === 'paused'
                ? '已暂停'
                : status === 'ended'
                  ? '已结束'
                  : '未开始'}
          </StatusBadge>
        }
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 投票地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="总有效票数"
          value={totalVotes}
          icon={<Vote className="size-3.5" />}
        />
        <StatMetric
          label="当前选项数"
          value={options.length}
        />
        <StatMetric
          label="剩余时间"
          value={`${remainingSec} 秒`}
          icon={<Clock className="size-3.5" />}
        />
        <StatMetric
          label="当前领先"
          value={options.toSorted((a, b) => b.votes - a.votes)[0]?.label ?? '-'}
        />
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_180px] gap-4">
          <FormField label="投票主题">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </FormField>
          <FormField label="默认时长（秒）">
            <NumberField
              min={30}
              max={3600}
              step={30}
              value={durationSec}
              onValueChange={(v) => {
                if (v !== null) setDurationSec(v)
              }}
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="brand"
            onClick={handleStartNew}
          >
            <Play className="size-3.5" />
            开启新投票
          </Button>
          {status === 'running' ? (
            <Button
              variant="outline"
              onClick={() => setStatus('paused')}
            >
              <Pause className="size-3.5" />
              暂停计票
            </Button>
          ) : status === 'paused' ? (
            <Button
              variant="secondary"
              onClick={() => setStatus('running')}
            >
              <Play className="size-3.5" />
              继续计票
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={status === 'ended'}
            onClick={() => {
              setRemainingSec((s) => s + 60)
              toast.success('投票已延时 60 秒')
            }}
          >
            <Clock className="size-3.5" />
            +60 秒延时
          </Button>
          <Button
            variant="destructive"
            disabled={status === 'ended'}
            onClick={() => {
              setStatus('ended')
              setRemainingSec(0)
              toast.info('已手动结束当前投票')
            }}
          >
            <Square className="size-3.5" />
            立即结束
          </Button>
        </div>
      </SurfaceCard>

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <div className="flex-between flex-wrap gap-2">
          <h2 className="text-sm font-semibold">投票选项与实时进度</h2>
          <div className="flex items-center gap-2">
            <Input
              value={newOptionLabel}
              onChange={(e) => setNewOptionLabel(e.target.value)}
              placeholder="新增投票选项..."
              className="w-48"
            />
            <Button
              variant="outline"
              onClick={handleAddOption}
            >
              <Plus className="size-3.5" />
              添加选项
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {options.map((opt, index) => {
            const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0
            return (
              <div
                key={opt.id}
                className="rounded-md border border-border p-3 space-y-2"
              >
                <div className="flex-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="secondary"
                      className="font-mono"
                    >
                      #{index + 1}
                    </Badge>
                    <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium tabular-nums">
                      {opt.votes} 票 ({pct}%)
                    </span>
                    <Button
                      variant="outline"
                      onClick={() =>
                        setOptions((prev) =>
                          prev.map((o) => (o.id === opt.id ? { ...o, votes: o.votes + 1 } : o)),
                        )
                      }
                    >
                      +1 模拟票
                    </Button>
                    {index > 0 ? (
                      <SimpleTooltip content="合并至上一项">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="合并至上一项"
                          onClick={() => handleMergeIntoPrev(index)}
                        >
                          <Merge className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    ) : null}
                    <SimpleTooltip content="删除选项">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="删除选项"
                        onClick={() => void handleRemoveOption(opt)}
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </SimpleTooltip>
                  </div>
                </div>
                <Progress value={pct} />
              </div>
            )
          })}
        </div>
      </SurfaceCard>
    </div>
  )
}
