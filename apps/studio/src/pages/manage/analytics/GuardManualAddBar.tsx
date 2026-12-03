import type { ManualGuardEventRequest, EventModel } from '@vtsuru/api/generated'
import { EventDataTypes } from '@vtsuru/api/generated'
import {
  Button,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import { ArrowRightLeft, Loader2, Plus } from 'lucide-react'
import { useState } from 'react'

import { studioPost } from '../../../auth/account'

export function parseUserFilter(text: string): { uid?: number; ouid?: string; uname?: string } {
  const t = text.trim()
  if (!t) return {}
  if (/^\d+$/.test(t)) {
    const uid = Number(t)
    if (!Number.isFinite(uid) || uid <= 0) {
      throw new Error('UID 无效')
    }
    return { uid }
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) {
    return { ouid: t }
  }
  return { uname: t }
}

export function GuardManualAddBar({
  isDemoMode,
  disabled,
  onOpenReconcile,
  onDemoAdded,
  onServerAdded,
}: {
  isDemoMode: boolean
  disabled: boolean
  onOpenReconcile: () => void
  onDemoAdded: (item: EventModel) => void
  onServerAdded: () => Promise<void>
}) {
  const [manualUname, setManualUname] = useState('')
  const [manualUserKey, setManualUserKey] = useState('')
  const [manualMsg, setManualMsg] = useState<'舰长' | '提督' | '总督'>('舰长')
  const [manualTime, setManualTime] = useState('')
  const [manualNum, setManualNum] = useState(1)
  const [manualPrice, setManualPrice] = useState<number | null>(null)
  const [manualLoading, setManualLoading] = useState(false)

  const handleAddManualGuard = async () => {
    if (manualLoading) return
    const uname = manualUname.trim()
    if (!uname) {
      toast.error('用户名不能为空')
      return
    }
    const key = manualUserKey.trim()
    if (!key) {
      toast.error('请填写 UID 或 OUID')
      return
    }

    let uid: number | undefined
    let ouid: string | undefined
    try {
      const parsed = parseUserFilter(key)
      uid = parsed.uid
      ouid = parsed.ouid
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'UID/OUID 无效')
      return
    }
    if (!uid && !ouid) {
      toast.error('请填写有效的数字 UID 或 GUID 格式的 OUID')
      return
    }
    if (manualNum <= 0) {
      toast.error('数量必须大于 0')
      return
    }

    setManualLoading(true)
    try {
      const timeVal = manualTime ? new Date(manualTime).getTime() : undefined
      if (isDemoMode) {
        const unitPrice = manualMsg === '总督' ? 19998 : manualMsg === '提督' ? 1998 : 138
        onDemoAdded({
          id: Date.now(),
          type: EventDataTypes.Guard,
          uname,
          uid: uid ?? 0,
          uface: '',
          open_id: ouid ?? null,
          msg: manualMsg,
          time: timeVal ?? Date.now(),
          num: manualNum,
          price: manualPrice ?? unitPrice * manualNum,
          guard_level: manualMsg === '总督' ? 1 : manualMsg === '提督' ? 2 : 3,
          fans_medal_level: 0,
          fans_medal_name: '',
          fans_medal_wearing_status: false,
          ouId: ouid,
        })
      } else {
        await studioPost<EventModel>('/api/event/guard/manual', {
          uid,
          ouid,
          uname,
          msg: manualMsg,
          time: timeVal,
          num: manualNum,
          price: manualPrice ?? undefined,
        } satisfies ManualGuardEventRequest)
        await onServerAdded()
      }
      setManualUname('')
      setManualUserKey('')
      setManualPrice(null)
      toast.success('已添加上舰记录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加失败')
    } finally {
      setManualLoading(false)
    }
  }

  return (
    <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-2.5">
      <div className="flex-between flex-wrap gap-2">
        <div className="text-xs font-semibold text-muted-foreground">补录上舰流水记录</div>
        <Button
          variant="outline"
          size="xs"
          onClick={onOpenReconcile}
        >
          <ArrowRightLeft />
          从 B 站后台流水对账补录
        </Button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Input
          value={manualUname}
          onChange={(e) => setManualUname(e.target.value)}
          placeholder="用户名"
          className="w-32"
        />
        <Input
          value={manualUserKey}
          onChange={(e) => setManualUserKey(e.target.value)}
          placeholder="UID 或 OUID"
          className="w-44"
        />
        <Select
          value={manualMsg}
          onValueChange={(v) => {
            if (v) setManualMsg(v as '舰长' | '提督' | '总督')
          }}
        >
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="舰长">舰长</SelectItem>
            <SelectItem value="提督">提督</SelectItem>
            <SelectItem value="总督">总督</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="datetime-local"
          value={manualTime}
          onChange={(e) => setManualTime(e.target.value)}
          className="w-48"
        />
        <NumberField
          min={1}
          showButtons={false}
          placeholder="数量"
          className="w-20"
          value={manualNum}
          onValueChange={(v) => {
            if (v !== null) setManualNum(v)
          }}
        />
        <NumberField
          min={0}
          showButtons={false}
          placeholder="价格(可选)"
          className="w-28"
          value={manualPrice}
          onValueChange={(v) => setManualPrice(v)}
        />
        <Button
          disabled={manualLoading || disabled}
          onClick={() => void handleAddManualGuard()}
        >
          {manualLoading ? <Loader2 className="animate-spin" /> : <Plus />}
          添加记录
        </Button>
      </div>
    </div>
  )
}
