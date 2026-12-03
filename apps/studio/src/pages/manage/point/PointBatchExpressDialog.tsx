import type {
  RequestBatchUpdateExpressModel,
  ResponseBatchUpdateExpressResult,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Download, RefreshCw, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { studioPost } from '../../../auth/account'
import {
  downloadCsv,
  GoodsTypes,
  parseExpressCsvRows,
  PointOrderStatus,
  type ResponsePointOrder2OwnerModel,
} from './types'

interface BatchExpressDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orders: ResponsePointOrder2OwnerModel[]
  isDemoMode: boolean
  onUpdated: (
    updatedIds: number[],
    updates: Record<number, { expressCompany: string; trackingNumber: string }>,
    markShipped: boolean,
  ) => void
}

export function BatchExpressDialog({
  open,
  onOpenChange,
  orders,
  isDemoMode,
  onUpdated,
}: BatchExpressDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open ? (
        <BatchExpressDialogBody
          onOpenChange={onOpenChange}
          orders={orders}
          isDemoMode={isDemoMode}
          onUpdated={onUpdated}
        />
      ) : null}
    </Dialog>
  )
}

function BatchExpressDialogBody({
  onOpenChange,
  orders,
  isDemoMode,
  onUpdated,
}: Omit<BatchExpressDialogProps, 'open'>) {
  const [rawInput, setRawInput] = useState('')
  const [markShipped, setMarkShipped] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const pendingPhysical = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.type === GoodsTypes.Physical &&
          !o.trackingNumber &&
          o.status !== PointOrderStatus.Cancelled &&
          o.status !== PointOrderStatus.Rejected &&
          o.status !== PointOrderStatus.Completed,
      ),
    [orders],
  )

  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders])
  const parsedRows = useMemo(
    () => parseExpressCsvRows(rawInput, orderMap, '顺丰'),
    [rawInput, orderMap],
  )
  const validRows = useMemo(
    () => parsedRows.filter((r) => !r.error && r.orderId != null),
    [parsedRows],
  )

  const exportTemplate = () => {
    if (!pendingPhysical.length) {
      toast.warning('当前没有待填写单号的实体订单')
      return
    }
    downloadCsv(
      pendingPhysical.map((o) => ({
        订单号: o.id,
        用户名: o.customer.name || '',
        礼物: o.goods?.name || '',
        收件人: o.address?.name || '',
        联系电话: o.address?.phone || '',
        收货地址: o.address
          ? `${o.address.province}${o.address.city}${o.address.district}${o.address.street}${o.address.address}`
          : '',
        快递公司: o.expressCompany || '顺丰',
        快递单号: '',
      })),
      `待填单号订单模板_${Date.now()}.csv`,
    )
    toast.success(`已导出 ${pendingPhysical.length} 笔待填单号订单模板`)
  }

  const submitImport = async () => {
    if (!validRows.length) {
      toast.warning('没有可导入的有效单号行')
      return
    }
    setIsSubmitting(true)
    try {
      const items = validRows.map((r) => ({
        orderId: r.orderId!,
        expressCompany: r.expressCompany,
        trackingNumber: r.trackingNumber,
      }))
      let updatedOrderIds = items.map((i) => i.orderId)
      let errors: string[] = []
      if (!isDemoMode) {
        const res = await studioPost<ResponseBatchUpdateExpressResult>(
          '/api/point/batch-update-express',
          { items, markShipped } satisfies RequestBatchUpdateExpressModel,
        )
        updatedOrderIds = res.updatedOrderIds ?? updatedOrderIds
        errors = res.errors ?? []
      }
      const updates: Record<number, { expressCompany: string; trackingNumber: string }> = {}
      for (const item of items) {
        if (updatedOrderIds.includes(item.orderId)) {
          updates[item.orderId] = {
            expressCompany: item.expressCompany,
            trackingNumber: item.trackingNumber,
          }
        }
      }
      onUpdated(updatedOrderIds, updates, markShipped)
      if (errors.length > 0) {
        toast.warning(
          `已更新 ${updatedOrderIds.length} 笔订单，${errors.length} 笔跳过: ${errors[0]}`,
        )
      } else {
        toast.success(`已成功回填 ${updatedOrderIds.length} 笔订单的快递单号`)
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-3xl max-h-[88vh] flex flex-col p-0 overflow-hidden">
      <DialogHeader className="px-5 py-3.5 border-b border-border/70">
        <DialogTitle className="text-sm font-semibold">批量导入快递单号</DialogTitle>
      </DialogHeader>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 text-xs scrollbar-thin">
        <div className="p-3 rounded-lg border border-border/70 bg-muted/20 flex-between flex-wrap gap-2">
          <div className="space-y-0.5">
            <div className="font-medium text-foreground">
              当前有{' '}
              <span className="font-mono text-primary font-semibold">{pendingPhysical.length}</span>{' '}
              笔待填单号实体订单
            </div>
            <div className="text-[11px] text-muted-foreground">
              支持导出模板填入单号后上传 CSV，或直接从 Excel
              复制「订单号、快递公司、快递单号」三列粘贴。
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={exportTemplate}
            >
              <Download className="size-3.5" />
              导出待填单模板
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3.5" />
              上传 CSV 文件
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  setRawInput(await file.text())
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : '读取文件失败')
                }
              }}
            />
          </div>
        </div>

        <FormField
          label="粘贴表格内容或 CSV 文本"
          extra="示例: 5001,顺丰,SF1234567890"
        >
          <Textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={5}
            placeholder={'订单号,快递公司,快递单号\n5001,顺丰,SF1234567890'}
            className="font-mono"
          />
        </FormField>

        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex-between">
              <span className="font-medium text-foreground">解析预览</span>
              <span className="text-[11px] text-muted-foreground">
                有效 <strong className="text-emerald-600 font-mono">{validRows.length}</strong> / 共{' '}
                <strong className="font-mono">{parsedRows.length}</strong> 行
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-border/70 scrollbar-thin">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>订单号</TableHead>
                    <TableHead>买家 / 礼物</TableHead>
                    <TableHead>快递公司</TableHead>
                    <TableHead>快递单号</TableHead>
                    <TableHead className="text-right">校验</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedRows.map((row) => (
                    <TableRow
                      key={`${row.lineNo}-${row.orderId}`}
                      className={row.error ? 'bg-destructive/5' : undefined}
                    >
                      <TableCell className="font-mono">#{row.orderId ?? '-'}</TableCell>
                      <TableCell className="truncate max-w-44">
                        {row.matchedOrder
                          ? `${row.matchedOrder.customer.name || '未知'} · ${row.matchedOrder.goods?.name || ''}`
                          : '-'}
                      </TableCell>
                      <TableCell>{row.expressCompany}</TableCell>
                      <TableCell className="font-mono">{row.trackingNumber || '-'}</TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={row.error ? 'destructive' : 'success'}
                          size="xs"
                        >
                          {row.error || '就绪'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Checkbox
            id="express-mark-shipped"
            checked={markShipped}
            onCheckedChange={(v) => setMarkShipped(Boolean(v))}
          />
          <label
            htmlFor="express-mark-shipped"
            className="text-foreground cursor-pointer"
          >
            导入单号后自动将「待处理」实体订单状态变更为「已发货」
          </label>
        </div>
      </div>

      <DialogFooter className="px-5 py-3 border-t bg-muted/20">
        <Button
          type="button"
          variant="ghost"
          onClick={() => onOpenChange(false)}
        >
          取消
        </Button>
        <Button
          type="button"
          variant="brand"
          disabled={isSubmitting || validRows.length === 0}
          onClick={() => void submitImport()}
        >
          {isSubmitting ? <RefreshCw className="size-3.5 animate-spin" /> : null}
          导入并更新 ({validRows.length})
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
