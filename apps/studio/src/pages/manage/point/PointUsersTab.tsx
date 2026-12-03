import type {
  GivePointResult,
  PostApiPointGivePointParams,
  RequestSeasonResetModel,
  ResponseSeasonResetResult,
  TempRequestDelUserModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  Empty,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  StatMetric,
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
import { Coins, Download, Info, RefreshCw, Search, Settings2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoPointUsers } from './demoData'
import { PointUserDetailSheet } from './PointUserDetailSheet'
import {
  GivePointDialog,
  RESET_CONFIRM_TEXT,
  ResetAllPointsDialog,
  SeasonResetDialog,
} from './PointUsersDialogs'
import { PointCheckInOverview, PointGlobalHistoryView } from './PointUsersSubTabs'
import {
  downloadCsv,
  EMPTY_OPEN_ID,
  EventDataTypes,
  formatDateTime,
  type ResponsePointUserModel,
  type SettingPoint,
} from './types'

type UsersSubTab = 'list' | 'histories' | 'checkin'
type UserSortKey = 'updateAt_desc' | 'point_desc' | 'point_asc' | 'order_desc'
type PointUserTargetParams = { authId: number } | { uId: number } | { oId: string }

interface PointUsersTabProps {
  accountName?: string
  pointSetting?: SettingPoint
  isDemoMode: boolean
  onOpenSourceSettings: () => void
}

function getPointUserTargetParams(user: ResponsePointUserModel): PointUserTargetParams | null {
  const info = user.info
  if (!info) return null
  if (info.id > 0) return { authId: info.id }
  if (info.userId > 0) return { uId: info.userId }
  if (info.openId && info.openId !== EMPTY_OPEN_ID) return { oId: info.openId }
  return null
}

function getPointUserKey(user: ResponsePointUserModel): string {
  const info = user.info
  if (!info) return 'unknown'
  if (info.id > 0) return `auth:${info.id}`
  if (info.userId > 0) return `uid:${info.userId}`
  return `oid:${info.openId}`
}

export function PointUsersTab({
  accountName,
  pointSetting,
  isDemoMode,
  onOpenSourceSettings,
}: PointUsersTabProps) {
  const [subTab, setSubTab] = useState<UsersSubTab>('list')
  const [users, setUsers] = useState<ResponsePointUserModel[]>(() =>
    isDemoMode ? createDemoPointUsers() : [],
  )
  const [isLoading, setIsLoading] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [sortBy, setSortBy] = useState<UserSortKey>('updateAt_desc')
  const [onlyAuthed, setOnlyAuthed] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  const [detailUser, setDetailUser] = useState<ResponsePointUserModel | null>(null)
  const [showDetailSheet, setShowDetailSheet] = useState(false)

  const [showGivePointModal, setShowGivePointModal] = useState(false)
  const [presetTargetUser, setPresetTargetUser] = useState<ResponsePointUserModel | null>(null)
  const [manualUidInput, setManualUidInput] = useState('')
  const [addPointCount, setAddPointCount] = useState(0)
  const [addPointReason, setAddPointReason] = useState('')
  const [isSubmittingAction, setIsSubmittingAction] = useState(false)

  const [showSeasonResetModal, setShowSeasonResetModal] = useState(false)
  const [seasonCarryOverPercent, setSeasonCarryOverPercent] = useState(20)
  const [seasonNameInput, setSeasonNameInput] = useState('')
  const [seasonUpdateSetting, setSeasonUpdateSetting] = useState(true)

  const [showResetAllModal, setShowResetAllModal] = useState(false)
  const [resetConfirmText, setResetConfirmText] = useState('')

  const loadUsers = async () => {
    setIsLoading(true)
    try {
      if (isDemoMode) {
        setUsers((prev) => (prev.length > 0 ? prev : createDemoPointUsers()))
      } else {
        const list = await studioGet<ResponsePointUserModel[]>('/api/point/get-all-users')
        setUsers(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取用户失败')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const fetchUsers = async () => {
      try {
        const list = await studioGet<ResponsePointUserModel[]>('/api/point/get-all-users')
        if (!cancelled) {
          setUsers(Array.isArray(list) ? list : [])
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '获取用户失败')
        }
      }
    }
    void fetchUsers()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  const enabledSources = useMemo(() => {
    const allowType = pointSetting?.allowType ?? []
    const opts = [
      { type: EventDataTypes.Guard, label: '上舰' },
      { type: EventDataTypes.SC, label: 'Superchat' },
      { type: EventDataTypes.Gift, label: '礼物' },
    ]
    return opts.filter((o) => allowType.includes(o.type)).map((o) => o.label)
  }, [pointSetting?.allowType])

  const hasPaymentSource = useMemo(() => {
    const allowType = pointSetting?.allowType ?? []
    return allowType.includes(EventDataTypes.SC) || allowType.includes(EventDataTypes.Gift)
  }, [pointSetting?.allowType])

  const filteredUsers = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    return users
      .filter((u) => {
        if (onlyAuthed && !u.isAuthed) return false
        if (!kw) return true
        return (
          u.info?.name?.toLowerCase().includes(kw) ||
          u.info?.userId?.toString().includes(kw) ||
          u.info?.openId?.toLowerCase().includes(kw)
        )
      })
      .sort((a, b) => {
        if (sortBy === 'point_desc') return b.point - a.point
        if (sortBy === 'point_asc') return a.point - b.point
        if (sortBy === 'order_desc') return (b.orderCount || 0) - (a.orderCount || 0)
        return b.updateAt - a.updateAt
      })
  }, [users, onlyAuthed, searchKeyword, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedUsers = useMemo(
    () => filteredUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredUsers, currentPage, pageSize],
  )

  const userStats = useMemo(() => {
    const totalPoints = users.reduce((sum, u) => sum + u.point, 0)
    const avgPoints = users.length > 0 ? totalPoints / users.length : 0
    return {
      total: users.length,
      authed: users.filter((u) => u.isAuthed).length,
      totalPoints: Number(totalPoints.toFixed(1)),
      totalOrders: users.reduce((sum, u) => sum + (u.orderCount > 0 ? u.orderCount : 0), 0),
      avgPoints: Number(avgPoints.toFixed(1)),
    }
  }, [users])

  const isAllPageSelected =
    pagedUsers.length > 0 && pagedUsers.every((u) => selectedKeys.includes(getPointUserKey(u)))

  const toggleSelectPage = (checked: boolean) => {
    const pageKeys = pagedUsers.map(getPointUserKey)
    if (checked) {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...pageKeys])))
    } else {
      const removeSet = new Set(pageKeys)
      setSelectedKeys((prev) => prev.filter((k) => !removeSet.has(k)))
    }
  }

  const openGivePointModal = (user: ResponsePointUserModel | null) => {
    setPresetTargetUser(user)
    setManualUidInput('')
    setAddPointCount(0)
    setAddPointReason('')
    setShowGivePointModal(true)
  }

  const parsedManualUid = /^\d+$/.test(manualUidInput.trim()) ? Number(manualUidInput.trim()) : null

  const canSubmitGivePoint =
    addPointCount !== 0 &&
    (presetTargetUser
      ? getPointUserTargetParams(presetTargetUser) !== null
      : Boolean(parsedManualUid && parsedManualUid > 0))

  const handleGivePoint = async () => {
    if (!canSubmitGivePoint) return
    const targetParams = presetTargetUser
      ? getPointUserTargetParams(presetTargetUser)
      : parsedManualUid
        ? { uId: parsedManualUid }
        : null
    if (!targetParams) return

    setIsSubmittingAction(true)
    try {
      let totalPoint: number | undefined
      let userName = presetTargetUser?.info?.name || `UID ${parsedManualUid}`
      if (!isDemoMode) {
        const res = await studioPost<GivePointResult>('/api/point/give-point', undefined, {
          params: {
            ...targetParams,
            count: addPointCount,
            reason: addPointReason.trim(),
          } satisfies PostApiPointGivePointParams,
        })
        totalPoint = res?.totalPoint
        if (res?.userName) userName = res.userName
      }

      if (presetTargetUser) {
        const key = getPointUserKey(presetTargetUser)
        const nextPt =
          typeof totalPoint === 'number'
            ? Number(totalPoint.toFixed(1))
            : Number((presetTargetUser.point + addPointCount).toFixed(1))
        setUsers((prev) =>
          prev.map((u) =>
            getPointUserKey(u) === key ? { ...u, point: nextPt, updateAt: Date.now() } : u,
          ),
        )
      } else if (isDemoMode && parsedManualUid) {
        const existing = users.find((u) => u.info?.userId === parsedManualUid)
        if (existing) {
          setUsers((prev) =>
            prev.map((u) =>
              u.info?.userId === parsedManualUid
                ? {
                    ...u,
                    point: Number((u.point + addPointCount).toFixed(1)),
                    updateAt: Date.now(),
                  }
                : u,
            ),
          )
        } else {
          setUsers((prev) => [
            {
              point: addPointCount,
              orderCount: 0,
              isAuthed: false,
              updateAt: Date.now(),
              info: {
                id: 0,
                userId: parsedManualUid,
                openId: `uid-${parsedManualUid}`,
                name: `UID ${parsedManualUid}`,
                createAt: Date.now(),
              },
            },
            ...prev,
          ])
        }
      } else {
        void loadUsers()
      }

      toast.success(
        `成功为 ${userName} ${addPointCount > 0 ? '给予' : '扣除'}了 ${Math.abs(addPointCount)} 积分`,
      )
      setShowGivePointModal(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '调整积分失败')
    } finally {
      setIsSubmittingAction(false)
    }
  }

  const handleDeleteUser = async (user: ResponsePointUserModel) => {
    const params = getPointUserTargetParams(user)
    if (!params) {
      toast.error('无法识别积分用户')
      return
    }
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/delete-user', undefined, { params })
      }
      const key = getPointUserKey(user)
      setUsers((prev) => prev.filter((u) => getPointUserKey(u) !== key))
      setSelectedKeys((prev) => prev.filter((k) => k !== key))
      toast.success('已删除用户')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleBatchDelete = async () => {
    const targets = users.filter((u) => selectedKeys.includes(getPointUserKey(u)))
    const payloads = targets
      .map((u) => getPointUserTargetParams(u))
      .filter((p): p is PointUserTargetParams => p !== null)
    if (!payloads.length) {
      toast.warning('所选用户均无法识别删除标识')
      return
    }
    setIsSubmittingAction(true)
    try {
      let deletedCount = payloads.length
      if (!isDemoMode) {
        deletedCount = await studioPost<number>(
          '/api/point/batch-delete-user',
          payloads satisfies TempRequestDelUserModel[],
        )
      }
      const removeKeys = new Set(targets.map(getPointUserKey))
      setUsers((prev) => prev.filter((u) => !removeKeys.has(getPointUserKey(u))))
      setSelectedKeys([])
      toast.success(`已批量删除 ${deletedCount} 位用户`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量删除失败')
    } finally {
      setIsSubmittingAction(false)
    }
  }

  const openSeasonReset = () => {
    setSeasonNameInput(pointSetting?.seasonName ?? '')
    const defaultRate = pointSetting?.defaultCarryOverRate ?? 0.2
    setSeasonCarryOverPercent(Math.round(defaultRate * 100))
    setSeasonUpdateSetting(true)
    setShowSeasonResetModal(true)
  }

  const estimatedSeasonAfter = useMemo(() => {
    const rate = Math.max(0, Math.min(100, seasonCarryOverPercent)) / 100
    return Number((userStats.totalPoints * rate).toFixed(1))
  }, [userStats.totalPoints, seasonCarryOverPercent])

  const handleSeasonReset = async () => {
    const rate = Math.max(0, Math.min(100, seasonCarryOverPercent)) / 100
    setIsSubmittingAction(true)
    try {
      if (isDemoMode) {
        const before = userStats.totalPoints
        setUsers((prev) =>
          prev.map((u) => ({
            ...u,
            point: Number((u.point * rate).toFixed(1)),
            updateAt: Date.now(),
          })),
        )
        toast.success(
          `赛季结算完成：影响 ${users.length} 人，结算前 ${before} -> 结算后 ${estimatedSeasonAfter}`,
        )
      } else {
        const res = await studioPost<ResponseSeasonResetResult>('/api/point/season-reset', {
          carryOverRate: rate,
          seasonName: seasonNameInput.trim() || undefined,
          updateSeasonSetting: seasonUpdateSetting,
        } satisfies RequestSeasonResetModel)
        toast.success(
          `赛季结算完成：影响 ${res.affectedUsers} 人，结算前 ${Number(res.totalBefore.toFixed(1))} -> 结算后 ${Number(res.totalAfter.toFixed(1))}`,
        )
        void loadUsers()
      }
      setShowSeasonResetModal(false)
      setSelectedKeys([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '赛季结算失败')
    } finally {
      setIsSubmittingAction(false)
    }
  }

  const handleResetAll = async () => {
    if (resetConfirmText !== RESET_CONFIRM_TEXT) {
      toast.error(`请输入「${RESET_CONFIRM_TEXT}」以确认操作`)
      return
    }
    setIsSubmittingAction(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/reset')
      }
      setUsers([])
      setSelectedKeys([])
      setResetConfirmText('')
      setShowResetAllModal(false)
      toast.success('已重置所有用户积分')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置失败')
    } finally {
      setIsSubmittingAction(false)
    }
  }

  const exportCsv = () => {
    if (!filteredUsers.length) {
      toast.warning('当前没有可导出的用户')
      return
    }
    downloadCsv(
      filteredUsers.map((u) => ({
        用户ID: u.info?.userId || u.info?.openId || '',
        用户名: u.info?.name || '未知',
        认证状态: u.isAuthed ? '已认证' : '未认证',
        积分: Number(u.point.toFixed(1)),
        订单数量: u.orderCount || 0,
        最后更新时间: formatDateTime(u.updateAt),
      })),
      `用户积分_${accountName || 'studio'}_${Date.now()}.csv`,
    )
    toast.success(`已导出 ${filteredUsers.length} 位用户`)
  }

  return (
    <div className="space-y-4">
      <div className="flex-between flex-wrap gap-2">
        <ToggleGroup
          value={[subTab]}
          onValueChange={(vals) => {
            const v = vals[vals.length - 1] as UsersSubTab | undefined
            if (v) setSubTab(v)
          }}
        >
          <ToggleGroupItem value="list">用户列表</ToggleGroupItem>
          <ToggleGroupItem value="histories">全站流水</ToggleGroupItem>
          <ToggleGroupItem value="checkin">签到榜</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {subTab === 'list' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <StatMetric
              label="总用户"
              value={userStats.total}
            />
            <StatMetric
              label="已认证"
              value={userStats.authed}
            />
            <StatMetric
              label="总积分"
              value={userStats.totalPoints}
            />
            <StatMetric
              label="总订单"
              value={userStats.totalOrders}
            />
            <StatMetric
              label="平均积分"
              value={userStats.avgPoints}
            />
          </div>

          <Alert>
            <div className="flex-between flex-wrap gap-2 w-full">
              <div>
                <span className="text-xs font-semibold block">
                  当前积分来源：{enabledSources.length > 0 ? enabledSources.join('、') : '未启用'}
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block">
                  {hasPaymentSource
                    ? '只有启用的来源会写入积分记录。'
                    : 'SC / 礼物未启用时，送礼记录不会生成积分用户。'}
                </span>
              </div>
              <Button
                size="xs"
                variant="outline"
                onClick={onOpenSourceSettings}
              >
                <Settings2 className="size-3.5" />
                来源设置
              </Button>
            </div>
          </Alert>

          <div className="flex-between gap-2.5 flex-wrap bg-card p-3 rounded-lg border border-border">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative w-56">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={searchKeyword}
                  onChange={(e) => {
                    setSearchKeyword(e.target.value)
                    setPage(1)
                  }}
                  placeholder="搜索用户名 / UID / OpenId"
                  className="pl-8"
                />
              </div>

              <Select
                value={sortBy}
                onValueChange={(v) => {
                  if (!v) return
                  setSortBy(v as UserSortKey)
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updateAt_desc">最近活跃</SelectItem>
                  <SelectItem value="point_desc">积分从高到低</SelectItem>
                  <SelectItem value="point_asc">积分从低到高</SelectItem>
                  <SelectItem value="order_desc">订单最多</SelectItem>
                </SelectContent>
              </Select>

              <label className="flex items-center gap-1.5 cursor-pointer text-xs select-none">
                <Checkbox
                  checked={onlyAuthed}
                  onCheckedChange={(v) => {
                    setOnlyAuthed(Boolean(v))
                    setPage(1)
                  }}
                />
                <span>仅已认证</span>
              </label>

              <SimpleTooltip content="若 EventFetcher 使用开放平台连接，未认证用户无 UID（仅 OpenId）。用户名默认保留首次事件出现时的记录。">
                <Info className="size-3.5 text-muted-foreground cursor-help" />
              </SimpleTooltip>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                disabled={isLoading}
                onClick={() => void loadUsers()}
              >
                <RefreshCw className={isLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
                <span className="hidden sm:inline">刷新</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => openGivePointModal(null)}
              >
                <Coins className="size-3.5" />
                积分调整
              </Button>
              <Button
                variant="outline"
                onClick={exportCsv}
              >
                <Download className="size-3.5" />
                <span className="hidden sm:inline">导出 CSV</span>
              </Button>
              <Button
                variant="outline"
                onClick={openSeasonReset}
              >
                赛季结算
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setResetConfirmText('')
                  setShowResetAllModal(true)
                }}
              >
                <Trash2 className="size-3.5" />
                <span className="hidden sm:inline">重置全部</span>
              </Button>
            </div>
          </div>

          {selectedKeys.length > 0 && (
            <div className="flex-between flex-wrap gap-2 px-3.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground">
                  已选择 {selectedKeys.length} 位用户
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setSelectedKeys([])}
                >
                  取消选择
                </Button>
              </div>
              <Popconfirm
                title="确认批量删除所选积分用户？"
                description="操作不可恢复，将清空选中用户的积分记录。"
                confirmText="确认批量删除"
                destructive
                onConfirm={handleBatchDelete}
              >
                <Button
                  variant="destructive"
                  size="xs"
                  disabled={isSubmittingAction}
                >
                  批量删除 ({selectedKeys.length})
                </Button>
              </Popconfirm>
            </div>
          )}

          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="py-12 flex-center">
                  <Spin />
                </div>
              ) : filteredUsers.length === 0 ? (
                <Empty
                  description={onlyAuthed ? '没有已认证的用户' : '没有匹配用户'}
                  className="py-12"
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10 px-3">
                            <Checkbox
                              checked={isAllPageSelected}
                              onCheckedChange={(v) => toggleSelectPage(Boolean(v))}
                            />
                          </TableHead>
                          <TableHead className="w-20">认证</TableHead>
                          <TableHead>用户</TableHead>
                          <TableHead className="w-28 text-right">积分</TableHead>
                          <TableHead className="w-24 text-right">订单数</TableHead>
                          <TableHead className="w-44">最后更新于</TableHead>
                          <TableHead className="w-44 text-right pr-4">操作</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedUsers.map((user) => {
                          const key = getPointUserKey(user)
                          const info = user.info
                          return (
                            <TableRow
                              key={key}
                              className="hover:bg-muted/30"
                            >
                              <TableCell className="px-3">
                                <Checkbox
                                  checked={selectedKeys.includes(key)}
                                  onCheckedChange={(v) =>
                                    setSelectedKeys((prev) =>
                                      v
                                        ? prev.includes(key)
                                          ? prev
                                          : [...prev, key]
                                        : prev.filter((k) => k !== key),
                                    )
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={user.isAuthed ? 'success' : 'secondary'}
                                  size="xs"
                                >
                                  {user.isAuthed ? '已认证' : '未认证'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col text-xs">
                                  <span className="font-medium text-foreground">
                                    {info?.name || '未知'}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground font-mono">
                                    {(info?.userId ?? 0) > 0
                                      ? `UID ${info?.userId}`
                                      : info?.openId && info.openId !== EMPTY_OPEN_ID
                                        ? `OID ${info.openId.slice(0, 10)}...`
                                        : '--'}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-semibold text-foreground">
                                {Number(user.point.toFixed(1)).toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {user.isAuthed ? (
                                  user.orderCount
                                ) : (
                                  <span className="text-muted-foreground text-[11px]">未认证</span>
                                )}
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs">
                                {formatDateTime(user.updateAt)}
                              </TableCell>
                              <TableCell className="text-right pr-4">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    disabled={!getPointUserTargetParams(user)}
                                    onClick={() => openGivePointModal(user)}
                                  >
                                    调分
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    className="text-primary"
                                    onClick={() => {
                                      setDetailUser(user)
                                      setShowDetailSheet(true)
                                    }}
                                  >
                                    详情
                                  </Button>
                                  <Popconfirm
                                    title={`确定删除「${info?.name || '该用户'}」？`}
                                    description="记录将无法恢复。"
                                    confirmText="删除"
                                    destructive
                                    onConfirm={() => handleDeleteUser(user)}
                                  >
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      className="text-destructive hover:bg-destructive/10"
                                    >
                                      删除
                                    </Button>
                                  </Popconfirm>
                                </div>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex-between px-4 py-3 border-t text-xs">
                    <span className="text-muted-foreground">
                      共 {filteredUsers.length} 位用户，第 {currentPage} / {totalPages} 页
                    </span>
                    <div className="flex items-center gap-2">
                      <Select
                        value={String(pageSize)}
                        onValueChange={(v) => {
                          if (!v) return
                          setPageSize(Number(v))
                          setPage(1)
                        }}
                      >
                        <SelectTrigger className="w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10 条/页</SelectItem>
                          <SelectItem value="25">25 条/页</SelectItem>
                          <SelectItem value="50">50 条/页</SelectItem>
                          <SelectItem value="100">100 条/页</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={currentPage <= 1}
                        onClick={() => setPage(currentPage - 1)}
                      >
                        上一页
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={currentPage >= totalPages}
                        onClick={() => setPage(currentPage + 1)}
                      >
                        下一页
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'histories' && <PointGlobalHistoryView isDemoMode={isDemoMode} />}

      {subTab === 'checkin' && <PointCheckInOverview isDemoMode={isDemoMode} />}

      <PointUserDetailSheet
        open={showDetailSheet}
        onOpenChange={setShowDetailSheet}
        user={detailUser}
        isDemoMode={isDemoMode}
        onUserUpdated={(payload) => {
          if (!detailUser) return
          const key = getPointUserKey(detailUser)
          setUsers((prev) =>
            prev.map((u) => (getPointUserKey(u) === key ? { ...u, ...payload } : u)),
          )
          setDetailUser((prev) => (prev ? { ...prev, ...payload } : prev))
        }}
      />

      <GivePointDialog
        open={showGivePointModal}
        onOpenChange={setShowGivePointModal}
        presetTargetUser={presetTargetUser}
        onClearPreset={() => setPresetTargetUser(null)}
        manualUidInput={manualUidInput}
        onManualUidChange={setManualUidInput}
        addPointCount={addPointCount}
        onAddPointCountChange={setAddPointCount}
        addPointReason={addPointReason}
        onAddPointReasonChange={setAddPointReason}
        isSubmitting={isSubmittingAction}
        canSubmit={canSubmitGivePoint}
        onSubmit={() => void handleGivePoint()}
      />

      <SeasonResetDialog
        open={showSeasonResetModal}
        onOpenChange={setShowSeasonResetModal}
        seasonNameInput={seasonNameInput}
        onSeasonNameChange={setSeasonNameInput}
        seasonCarryOverPercent={seasonCarryOverPercent}
        onCarryOverPercentChange={setSeasonCarryOverPercent}
        totalBefore={userStats.totalPoints}
        estimatedAfter={estimatedSeasonAfter}
        seasonUpdateSetting={seasonUpdateSetting}
        onUpdateSettingChange={setSeasonUpdateSetting}
        isSubmitting={isSubmittingAction}
        onSubmit={() => void handleSeasonReset()}
      />

      <ResetAllPointsDialog
        open={showResetAllModal}
        onOpenChange={setShowResetAllModal}
        confirmText={resetConfirmText}
        onConfirmTextChange={setResetConfirmText}
        isSubmitting={isSubmittingAction}
        onSubmit={() => void handleResetAll()}
      />
    </div>
  )
}
