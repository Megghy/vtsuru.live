import type {
  GetApiPointGetDuplicateGuardDetailParams,
  GetApiPointScanDuplicateGuardsParams,
  RequestApplyPointGuardDuplicateFixModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Empty,
  NumberField,
  Popconfirm,
  Spin,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Eye, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoGuardDuplicateDetail, createDemoGuardDuplicateScan } from './demoData'
import {
  formatDateTime,
  guardLevelName,
  type GuardLevel,
  type PointGuardDuplicateApplyResult,
  type ResponsePointGuardDuplicateDetailModel,
  type ResponsePointGuardDuplicateScanModel,
  type ResponsePointGuardDuplicateUserModel,
  type SettingPoint,
} from './types'

export function PointGuardDuplicatesTab({
  pointSetting,
  isDemoMode,
}: {
  pointSetting?: SettingPoint
  isDemoMode: boolean
}) {
  const [dayCount, setDayCount] = useState(7)
  const [windowSeconds, setWindowSeconds] = useState(3)
  const [includeLiving, setIncludeLiving] = useState(true)
  const [includeFinished, setIncludeFinished] = useState(true)
  const [excludeFixed, setExcludeFixed] = useState(true)

  const [deductPoints, setDeductPoints] = useState(true)
  const [deleteEvents, setDeleteEvents] = useState(true)
  const [cleanLiveData, setCleanLiveData] = useState(true)

  const [pointMode, setPointMode] = useState<'current' | 'manual'>('current')
  const [manualPoints, setManualPoints] = useState({
    jianzhang: pointSetting?.jianzhangPoint ?? 1380,
    tidu: pointSetting?.tiduPoint ?? 19980,
    zongdu: pointSetting?.zongduPoint ?? 199980,
  })

  const [scanLoading, setScanLoading] = useState(false)
  const [applyLoading, setApplyLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [scanResult, setScanResult] = useState<ResponsePointGuardDuplicateScanModel | null>(null)
  const [detailResult, setDetailResult] = useState<ResponsePointGuardDuplicateDetailModel | null>(
    null,
  )
  const [applyResult, setApplyResult] = useState<PointGuardDuplicateApplyResult | null>(null)
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 10

  const currentPointValues = useMemo(
    () => ({
      jianzhang: pointSetting?.jianzhangPoint ?? 0,
      tidu: pointSetting?.tiduPoint ?? 0,
      zongdu: pointSetting?.zongduPoint ?? 0,
    }),
    [pointSetting?.jianzhangPoint, pointSetting?.tiduPoint, pointSetting?.zongduPoint],
  )

  const effectivePointValues = pointMode === 'manual' ? manualPoints : currentPointValues

  const rows = useMemo(
    () =>
      (scanResult?.users ?? []).map((u) => ({
        ...u,
        previewPoints: Number(
          (
            u.levelCounts.jianzhang * effectivePointValues.jianzhang +
            u.levelCounts.tidu * effectivePointValues.tidu +
            u.levelCounts.zongdu * effectivePointValues.zongdu
          ).toFixed(2),
        ),
      })),
    [scanResult, effectivePointValues],
  )

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const pagedRows = rows.slice((page - 1) * pageSize, page * pageSize)
  const isAllSelected = rows.length > 0 && rows.every((r) => selectedRowKeys.includes(r.guardOUId))

  const selectedUsers = rows.filter((r) => selectedRowKeys.includes(r.guardOUId))
  const selectedPreviewPoints = selectedUsers.reduce((sum, r) => sum + r.previewPoints, 0)

  const scanDuplicates = async () => {
    setScanLoading(true)
    setApplyResult(null)
    try {
      const result = isDemoMode
        ? createDemoGuardDuplicateScan()
        : await studioGet<ResponsePointGuardDuplicateScanModel>(
            '/api/point/scan-duplicate-guards',
            {
              params: {
                dayCount,
                windowSeconds,
                includeLiving,
                includeFinished,
                excludeFixed,
              } satisfies GetApiPointScanDuplicateGuardsParams,
            },
          )
      setScanResult(result)
      setSelectedRowKeys(result.users.map((u) => u.guardOUId))
      setPage(1)
      toast.success(`扫描完成，共 ${result.duplicatedUserCount} 位用户存在重复上舰`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '扫描重复上舰失败')
    } finally {
      setScanLoading(false)
    }
  }

  const openDetail = async (row: ResponsePointGuardDuplicateUserModel) => {
    setShowDetailModal(true)
    setDetailLoading(true)
    setDetailResult(null)
    try {
      const detail = isDemoMode
        ? createDemoGuardDuplicateDetail(row)
        : await studioGet<ResponsePointGuardDuplicateDetailModel>(
            '/api/point/get-duplicate-guard-detail',
            {
              params: {
                guardOuId: row.guardOUId,
                dayCount,
                windowSeconds,
                includeLiving,
                includeFinished,
                excludeFixed,
              } satisfies GetApiPointGetDuplicateGuardDetailParams,
            },
          )
      setDetailResult(detail)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取重复详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const applyCleanup = async (applyAll: boolean) => {
    if (!deductPoints && !deleteEvents && !cleanLiveData) {
      toast.error('扣分 / 删除事件 / 清理 Live 数据 至少选择一项')
      return
    }
    if (!applyAll && selectedRowKeys.length === 0) {
      toast.error('请先选择至少一个用户')
      return
    }
    setApplyLoading(true)
    try {
      if (isDemoMode) {
        const targets = applyAll ? rows : selectedUsers
        const deducted = targets.reduce((s, r) => s + r.previewPoints, 0)
        const dupEvents = targets.reduce((s, r) => s + r.duplicateEventCount, 0)
        const dupLives = targets.reduce((s, r) => s + r.duplicateLiveCount, 0)
        setApplyResult({
          batchId: `demo-${Date.now()}`,
          selectedUserCount: targets.length,
          fixRowsInserted: targets.length,
          pointHistoryInserted: deductPoints ? targets.length : 0,
          totalPointsDeducted: deducted,
          eventRowsDeleted: deleteEvents ? dupEvents : 0,
          tempEventRowsDeleted: 0,
          liveRowsUpdated: targets.reduce((s, r) => s + r.affectedLiveCount, 0),
          liveDuplicateRowsRemoved: cleanLiveData ? dupLives : 0,
        })
        setScanResult((prev) =>
          prev
            ? {
                ...prev,
                users: applyAll
                  ? []
                  : prev.users.filter((u) => !selectedRowKeys.includes(u.guardOUId)),
                duplicatedUserCount: applyAll
                  ? 0
                  : prev.users.filter((u) => !selectedRowKeys.includes(u.guardOUId)).length,
              }
            : null,
        )
        setSelectedRowKeys([])
        toast.success(`执行完成，扣除 ${deducted} 积分，清理 ${dupLives} 条 Live 重复`)
        return
      }

      const res = await studioPost<PointGuardDuplicateApplyResult>(
        '/api/point/apply-duplicate-guards-fix',
        {
          dayCount,
          windowSeconds,
          includeLiving,
          includeFinished,
          excludeFixed,
          deductPoints,
          deleteEvents,
          cleanLiveData,
          useManualPointValues: pointMode === 'manual',
          manualPointValues: pointMode === 'manual' ? manualPoints : undefined,
          guardOuIds: applyAll ? null : [...selectedRowKeys],
        } satisfies RequestApplyPointGuardDuplicateFixModel,
      )
      setApplyResult(res)
      toast.success(
        `执行完成，扣除 ${res.totalPointsDeducted} 积分，清理 ${res.liveDuplicateRowsRemoved} 条 Live 重复`,
      )
      await scanDuplicates()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '执行重复上舰清理失败')
    } finally {
      setApplyLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <Alert>
        <AlertDescription>
          默认会同时扣除重复积分、删除重复事件，并清理直播历史里的重复上舰。可在执行前取消任意动作，或切换为手动三档积分值预览与执行。
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">扫描条件</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1">
          <div className="flex items-center gap-3 flex-wrap text-xs">
            <span className="text-muted-foreground">最近</span>
            <NumberField
              min={1}
              max={90}
              className="w-24"
              value={dayCount}
              onValueChange={(v) => setDayCount(v ?? 7)}
            />
            <span className="text-muted-foreground">天，窗口</span>
            <NumberField
              min={1}
              max={30}
              className="w-24"
              value={windowSeconds}
              onValueChange={(v) => setWindowSeconds(v ?? 3)}
            />
            <span className="text-muted-foreground">秒</span>

            <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
              <Switch
                checked={includeLiving}
                onCheckedChange={(v) => setIncludeLiving(Boolean(v))}
              />
              <span>包含正在直播</span>
            </label>
            <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
              <Switch
                checked={includeFinished}
                onCheckedChange={(v) => setIncludeFinished(Boolean(v))}
              />
              <span>包含历史直播</span>
            </label>
            <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
              <Switch
                checked={excludeFixed}
                onCheckedChange={(v) => setExcludeFixed(Boolean(v))}
              />
              <span>排除已处理</span>
            </label>

            <Button
              variant="brand"
              className="ml-auto"
              disabled={scanLoading}
              onClick={() => void scanDuplicates()}
            >
              <RefreshCw className={scanLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
              {scanLoading ? '扫描中...' : '扫描重复上舰'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">扣分设置</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-3 text-xs">
          <ToggleGroup
            value={[pointMode]}
            onValueChange={(vals) => {
              const v = vals[vals.length - 1] as 'current' | 'manual' | undefined
              if (v) setPointMode(v)
            }}
          >
            <ToggleGroupItem value="current">按当前积分设置</ToggleGroupItem>
            <ToggleGroupItem value="manual">手动三档设置</ToggleGroupItem>
          </ToggleGroup>

          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-muted-foreground">舰长</span>
            <NumberField
              min={0}
              disabled={pointMode !== 'manual'}
              className="w-24"
              value={manualPoints.jianzhang}
              onValueChange={(v) => setManualPoints((p) => ({ ...p, jianzhang: v ?? 0 }))}
            />
            <span className="text-muted-foreground">提督</span>
            <NumberField
              min={0}
              disabled={pointMode !== 'manual'}
              className="w-24"
              value={manualPoints.tidu}
              onValueChange={(v) => setManualPoints((p) => ({ ...p, tidu: v ?? 0 }))}
            />
            <span className="text-muted-foreground">总督</span>
            <NumberField
              min={0}
              disabled={pointMode !== 'manual'}
              className="w-24"
              value={manualPoints.zongdu}
              onValueChange={(v) => setManualPoints((p) => ({ ...p, zongdu: v ?? 0 }))}
            />
            <Button
              variant="outline"
              size="xs"
              disabled={pointMode !== 'manual'}
              onClick={() => setManualPoints({ ...currentPointValues })}
            >
              恢复当前设置
            </Button>
          </div>

          <p className="text-[11px] text-muted-foreground m-0">
            当前生效：舰长 {effectivePointValues.jianzhang} / 提督 {effectivePointValues.tidu} /
            总督 {effectivePointValues.zongdu}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">执行选项</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-3 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Switch
                checked={deductPoints}
                onCheckedChange={(v) => setDeductPoints(Boolean(v))}
              />
              <span>扣除重复积分</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Switch
                checked={deleteEvents}
                onCheckedChange={(v) => setDeleteEvents(Boolean(v))}
              />
              <span>删除重复事件</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Switch
                checked={cleanLiveData}
                onCheckedChange={(v) => setCleanLiveData(Boolean(v))}
              />
              <span>清理 Live 数据</span>
            </label>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-2 border-t">
            <Badge variant="warning">已选 {selectedUsers.length} 人</Badge>
            <Badge variant="destructive">预计扣分 {selectedPreviewPoints}</Badge>
            <div className="flex items-center gap-2 ml-auto">
              <Popconfirm
                title="确认按当前筛选条件清理全部重复上舰数据？"
                confirmText="确认清理"
                destructive
                onConfirm={() => applyCleanup(true)}
              >
                <Button
                  variant="destructive"
                  disabled={applyLoading}
                >
                  <Trash2 className="size-3.5" />
                  一键清理全部
                </Button>
              </Popconfirm>
              <Popconfirm
                title="确认仅清理已选中的重复上舰用户？"
                confirmText="确认清理"
                onConfirm={() => applyCleanup(false)}
              >
                <Button
                  variant="brand"
                  disabled={applyLoading || selectedRowKeys.length === 0}
                >
                  清理已选用户 ({selectedRowKeys.length})
                </Button>
              </Popconfirm>
            </div>
          </div>
        </CardContent>
      </Card>

      {scanResult && (
        <Alert>
          <AlertDescription>
            扫描结果：{scanResult.duplicatedUserCount} 位用户，{scanResult.duplicateGroupCount}{' '}
            组重复，事件重复 {scanResult.duplicateEventCount} 条，Live 重复{' '}
            {scanResult.duplicateLiveCount} 条。
          </AlertDescription>
        </Alert>
      )}

      {applyResult && (
        <Alert>
          <AlertDescription>
            本次执行：扣除 {applyResult.totalPointsDeducted} 积分，删除事件{' '}
            {applyResult.eventRowsDeleted} 条，更新 Live {applyResult.liveRowsUpdated} 场，清理 Live
            重复 {applyResult.liveDuplicateRowsRemoved} 条。
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">重复用户列表</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!scanResult ? (
            <Empty
              description="先扫描重复上舰数据"
              className="py-8"
            />
          ) : rows.length === 0 ? (
            <Empty
              description="当前筛选条件下没有重复上舰"
              className="py-8"
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={isAllSelected}
                          onCheckedChange={(v) =>
                            setSelectedRowKeys(v ? rows.map((r) => r.guardOUId) : [])
                          }
                        />
                      </TableHead>
                      <TableHead>用户</TableHead>
                      <TableHead>组数</TableHead>
                      <TableHead>事件重复</TableHead>
                      <TableHead>Live 重复</TableHead>
                      <TableHead>影响场次</TableHead>
                      <TableHead>预计扣分</TableHead>
                      <TableHead>时间范围</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedRows.map((row) => (
                      <TableRow key={row.guardOUId}>
                        <TableCell>
                          <Checkbox
                            checked={selectedRowKeys.includes(row.guardOUId)}
                            onCheckedChange={(v) =>
                              setSelectedRowKeys((prev) =>
                                v
                                  ? [...prev, row.guardOUId]
                                  : prev.filter((k) => k !== row.guardOUId),
                              )
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col text-xs">
                            <span className="font-medium text-foreground">
                              {row.info?.name || '未知用户'}
                            </span>
                            <span className="text-[11px] text-muted-foreground font-mono">
                              {row.info?.userId
                                ? `UID ${row.info.userId}`
                                : row.info?.openId
                                  ? `OID ${row.info.openId.slice(0, 8)}...`
                                  : row.guardOUId}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono">{row.duplicateGroups}</TableCell>
                        <TableCell className="font-mono">{row.duplicateEventCount}</TableCell>
                        <TableCell className="font-mono">{row.duplicateLiveCount}</TableCell>
                        <TableCell className="font-mono">{row.affectedLiveCount}</TableCell>
                        <TableCell className="font-mono font-medium text-destructive">
                          {row.previewPoints}
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          {formatDateTime(row.firstEventAt)} ~ {formatDateTime(row.lastEventAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => void openDetail(row)}
                          >
                            <Eye className="size-3.5" />
                            详情
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {totalPages > 1 && (
                <div className="flex-between px-4 py-3 border-t text-xs">
                  <span className="text-muted-foreground">
                    共 {rows.length} 条，第 {page} / {totalPages} 页
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      上一页
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={showDetailModal}
        onOpenChange={setShowDetailModal}
      >
        <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">重复上舰详情</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2 space-y-3 scrollbar-thin">
            {detailLoading ? (
              <div className="py-10 flex-center">
                <Spin />
              </div>
            ) : !detailResult ? (
              <Empty description="暂无详情" />
            ) : (
              <>
                <Alert>
                  <AlertDescription>
                    {detailResult.user.info?.name || '未知用户'}：
                    {detailResult.user.duplicateGroups} 组重复，事件重复{' '}
                    {detailResult.user.duplicateEventCount} 条，Live 重复{' '}
                    {detailResult.user.duplicateLiveCount} 条。
                  </AlertDescription>
                </Alert>
                <div className="space-y-3">
                  {detailResult.groups.map((group, idx) => (
                    <Card
                      key={idx}
                      className="p-3 space-y-2"
                    >
                      <div className="flex-between text-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="warning"
                            size="xs"
                          >
                            {group.sourceType === 'Event'
                              ? '事件记录'
                              : group.sourceType === 'LivingLive'
                                ? '直播中 Live'
                                : '历史 Live'}
                          </Badge>
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            重复 {group.duplicateCount} 条
                          </Badge>
                          {group.liveTitle && (
                            <span className="font-medium text-foreground">{group.liveTitle}</span>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(group.anchorAt)} ~ {formatDateTime(group.lastAt)}
                        </span>
                      </div>
                      <div className="space-y-1.5 pt-1">
                        {group.entries.map((entry) => (
                          <div
                            key={`${entry.eventId}-${entry.time}`}
                            className="flex-between p-2 rounded bg-muted/40 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={entry.isDuplicate ? 'warning' : 'success'}
                                size="xs"
                              >
                                {entry.isDuplicate ? '重复' : '保留'}
                              </Badge>
                              <span className="font-mono text-[11px]">
                                {formatDateTime(entry.time)}
                              </span>
                              <span className="text-muted-foreground">{entry.message}</span>
                            </div>
                            <div className="flex items-center gap-2.5 text-muted-foreground text-[11px]">
                              <span>数量 {entry.num}</span>
                              <span>价格 {entry.price}</span>
                              <span>等级 {guardLevelName(entry.guardLevel as GuardLevel)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
