import type { RequestTestPointModel, ResponseTestPointModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoGoods, createDemoPointUsers } from './demoData'
import {
  EMPTY_OPEN_ID,
  EventDataTypes,
  GuardLevel,
  type ResponsePointGoodsEligibilityModel,
  type ResponsePointGoodsModel,
  type ResponsePointUserModel,
  type SettingPoint,
} from './types'

interface PointTestTabProps {
  goodsList: ResponsePointGoodsModel[]
  pointSetting?: SettingPoint
  isDemoMode: boolean
}

export function PointTestTab({ goodsList, pointSetting, isDemoMode }: PointTestTabProps) {
  const [testAccountPoint, setTestAccountPoint] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isTesting, setIsTesting] = useState(false)

  const [eventType, setEventType] = useState<EventDataTypes>(EventDataTypes.Message)
  const [giftName, setGiftName] = useState('')
  const [giftPrice, setGiftPrice] = useState(0)
  const [giftCount, setGiftCount] = useState(1)
  const [guardLevel, setGuardLevel] = useState('舰长')

  const [users, setUsers] = useState<ResponsePointUserModel[]>(() =>
    isDemoMode ? createDemoPointUsers() : [],
  )
  const [loadingOptions, setLoadingOptions] = useState(false)
  const [selectedUserKey, setSelectedUserKey] = useState('')
  const [selectedGoodsId, setSelectedGoodsId] = useState('')
  const [eligCount, setEligCount] = useState(1)
  const [checkingElig, setCheckingElig] = useState(false)
  const [eligResult, setEligResult] = useState<ResponsePointGoodsEligibilityModel | null>(null)

  const fetchTestPoint = useCallback(async () => {
    if (isDemoMode) return
    setIsLoading(true)
    try {
      const pts = await studioGet<number>('/api/point/get-test-account-point')
      setTestAccountPoint(typeof pts === 'number' ? pts : 0)
    } catch {
      // ignore initial read error
    } finally {
      setIsLoading(false)
    }
  }, [isDemoMode])

  const loadEligibilityOptions = useCallback(async () => {
    setLoadingOptions(true)
    try {
      if (isDemoMode) {
        setUsers(createDemoPointUsers())
      } else {
        const list = await studioGet<ResponsePointUserModel[]>('/api/point/get-all-users')
        setUsers(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载用户列表失败')
    } finally {
      setLoadingOptions(false)
    }
  }, [isDemoMode])

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const loadInitial = async () => {
      const [ptsRes, usersRes] = await Promise.allSettled([
        studioGet<number>('/api/point/get-test-account-point'),
        studioGet<ResponsePointUserModel[]>('/api/point/get-all-users'),
      ])
      if (cancelled) return
      if (ptsRes.status === 'fulfilled') {
        setTestAccountPoint(typeof ptsRes.value === 'number' ? ptsRes.value : 0)
      }
      if (usersRes.status === 'fulfilled') {
        setUsers(Array.isArray(usersRes.value) ? usersRes.value : [])
      } else {
        toast.error(usersRes.reason instanceof Error ? usersRes.reason.message : '加载用户列表失败')
      }
    }
    void loadInitial()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  const effectiveGoods = goodsList.length > 0 ? goodsList : isDemoMode ? createDemoGoods() : []

  const userOptions = useMemo(
    () =>
      users.map((u) => {
        const authId = u.info?.id ?? -1
        const uid = u.info?.userId ?? -1
        const openId = u.info?.openId ?? ''
        const key =
          u.isAuthed && authId > 0 ? `auth:${authId}` : uid > 0 ? `uid:${uid}` : `oid:${openId}`
        const suffix =
          u.isAuthed && authId > 0
            ? `AuthId: ${authId}`
            : uid > 0
              ? `UID: ${uid}`
              : `OID: ${openId}`
        return { label: `${u.info?.name || '未知用户'} (${suffix})`, value: key }
      }),
    [users],
  )

  const runTest = async () => {
    if (eventType === EventDataTypes.Gift && !giftName.trim()) {
      toast.error('请输入礼物名称')
      return
    }
    if (eventType === EventDataTypes.SC && giftPrice <= 0) {
      toast.error('SC 价格必须大于 0')
      return
    }
    setIsTesting(true)
    try {
      if (isDemoMode) {
        let delta = 0
        if (eventType === EventDataTypes.Message) {
          delta = pointSetting?.enableDailyFirstDanmaku ? pointSetting.dailyFirstDanmakuPoints : 0
        } else if (eventType === EventDataTypes.Gift) {
          const custom = pointSetting?.giftPercentMap?.[giftName.trim()]
          delta =
            custom != null
              ? custom * giftCount
              : Number((giftPrice * giftCount * (pointSetting?.giftPointPercent ?? 0.1)).toFixed(2))
        } else if (eventType === EventDataTypes.Guard) {
          delta =
            guardLevel === '总督'
              ? (pointSetting?.zongduPoint ?? 199980)
              : guardLevel === '提督'
                ? (pointSetting?.tiduPoint ?? 19980)
                : (pointSetting?.jianzhangPoint ?? 1380)
        } else if (eventType === EventDataTypes.SC) {
          delta = Number((giftPrice * (pointSetting?.scPointPercent ?? 0.1)).toFixed(2))
        }
        setTestAccountPoint((prev) => Number((prev + delta).toFixed(2)))
        toast.success(`模拟事件已入账 +${delta} 积分`)
        return
      }

      const payload: RequestTestPointModel = { type: eventType }
      if (eventType === EventDataTypes.Gift) {
        payload.giftName = giftName.trim()
        payload.giftPrice = giftPrice
        payload.giftCount = giftCount
      } else if (eventType === EventDataTypes.Guard) {
        payload.guardLevel = guardLevel
      } else if (eventType === EventDataTypes.SC) {
        payload.giftPrice = giftPrice
      }

      const res = await studioPost<ResponseTestPointModel>('/api/point/test-point', payload)
      if (res.success) {
        toast.success(res.message)
        await fetchTestPoint()
      } else {
        toast.warning(res.message)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '测试失败')
    } finally {
      setIsTesting(false)
    }
  }

  const resetTestAccount = async () => {
    setIsLoading(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/reset-test-account')
      }
      setTestAccountPoint(0)
      toast.success('测试账户已重置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置失败')
    } finally {
      setIsLoading(false)
    }
  }

  const checkEligibility = async () => {
    if (!selectedGoodsId || !selectedUserKey) {
      toast.error('请选择目标用户与礼物')
      return
    }
    setCheckingElig(true)
    setEligResult(null)
    try {
      if (isDemoMode) {
        const g = effectiveGoods.find((item) => String(item.id) === selectedGoodsId)
        const u = users.find((item) => {
          const authId = item.info?.id ?? -1
          const uid = item.info?.userId ?? -1
          const openId = item.info?.openId ?? ''
          const key =
            item.isAuthed && authId > 0
              ? `auth:${authId}`
              : uid > 0
                ? `uid:${uid}`
                : `oid:${openId}`
          return key === selectedUserKey
        })
        if (!g || !u) return
        const need = g.canFreeBuy ? 0 : g.price * eligCount
        const ok = u.point >= need && (g.count == null || g.count >= eligCount)
        setEligResult({
          eligible: ok,
          reason: ok ? null : u.point < need ? '用户积分不足' : '库存不足',
          userPoint: u.point,
          purchasedCount: 0,
          canFreeBuy: g.canFreeBuy,
          currentGuardLevel: GuardLevel.Jianzhang,
          requestCount: eligCount,
          needPoint: need,
        })
        return
      }

      const params: Record<string, string | number | boolean | null | undefined> = {
        goodsId: Number(selectedGoodsId),
        count: eligCount,
      }
      if (selectedUserKey.startsWith('auth:')) params.authId = Number(selectedUserKey.slice(5))
      else if (selectedUserKey.startsWith('uid:')) params.uId = Number(selectedUserKey.slice(4))
      else if (selectedUserKey.startsWith('oid:')) params.oId = selectedUserKey.slice(4)

      const data = await studioGet<ResponsePointGoodsEligibilityModel>(
        '/api/point/check-eligibility',
        { params },
      )
      setEligResult(data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '查询失败')
    } finally {
      setCheckingElig(false)
    }
  }

  return (
    <Card>
      <CardHeader className="p-4 flex flex-row items-center justify-between flex-wrap gap-2 space-y-0 border-b">
        <CardTitle className="text-sm font-semibold">积分测试与资格排查</CardTitle>
        <Badge variant="secondary">测试账户 OUId: {EMPTY_OPEN_ID}</Badge>
      </CardHeader>
      <CardContent className="p-4 space-y-6">
        <Alert>
          <AlertDescription>
            所有测试事件将写入专用 mock 账户（OUId=0），不会影响真实观众的积分记录。
          </AlertDescription>
        </Alert>

        <div className="rounded-lg border border-border bg-card p-4 flex-between">
          <div>
            <span className="text-xs text-muted-foreground block">测试账户当前积分</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-bold text-foreground font-mono">
                {testAccountPoint}
              </span>
              <span className="text-xs text-muted-foreground">分</span>
            </div>
          </div>
          <Popconfirm
            title="确定要重置测试账户的积分吗？"
            confirmText="确定重置"
            destructive
            onConfirm={resetTestAccount}
          >
            <Button
              variant="destructive"
              disabled={isLoading}
            >
              重置积分
            </Button>
          </Popconfirm>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider m-0">
              测试事件模拟
            </h4>
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              <FormField
                label="事件类型"
                required
              >
                <Select
                  value={String(eventType)}
                  onValueChange={(v) => v != null && setEventType(Number(v) as EventDataTypes)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={String(EventDataTypes.Message)}>弹幕</SelectItem>
                    <SelectItem value={String(EventDataTypes.Gift)}>礼物</SelectItem>
                    <SelectItem value={String(EventDataTypes.Guard)}>上舰</SelectItem>
                    <SelectItem value={String(EventDataTypes.SC)}>SC</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {eventType === EventDataTypes.Gift && (
                <>
                  <FormField
                    label="礼物名称"
                    required
                  >
                    <Input
                      value={giftName}
                      onChange={(e) => setGiftName(e.target.value)}
                      placeholder="例如: 小心心、辣条"
                    />
                  </FormField>
                  <FormField
                    label="礼物价格（元）"
                    required
                  >
                    <NumberField
                      min={0}
                      value={giftPrice}
                      onValueChange={(v) => setGiftPrice(v ?? 0)}
                    />
                  </FormField>
                  <FormField label="礼物数量">
                    <NumberField
                      min={1}
                      value={giftCount}
                      onValueChange={(v) => setGiftCount(v ?? 1)}
                    />
                  </FormField>
                </>
              )}

              {eventType === EventDataTypes.Guard && (
                <FormField
                  label="舰长等级"
                  required
                >
                  <Select
                    value={guardLevel}
                    onValueChange={(v) => v && setGuardLevel(v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="舰长">舰长</SelectItem>
                      <SelectItem value="提督">提督</SelectItem>
                      <SelectItem value="总督">总督</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              )}

              {eventType === EventDataTypes.SC && (
                <FormField
                  label="SC 价格（元）"
                  required
                >
                  <NumberField
                    min={0.01}
                    value={giftPrice}
                    onValueChange={(v) => setGiftPrice(v ?? 0)}
                  />
                </FormField>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  variant="brand"
                  disabled={isTesting}
                  onClick={() => void runTest()}
                >
                  {isTesting ? '执行中...' : '执行测试'}
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex-between">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider m-0">
                兑换资格排查
              </h4>
              <Button
                variant="ghost"
                size="xs"
                disabled={loadingOptions}
                onClick={() => void loadEligibilityOptions()}
              >
                <RefreshCw className={loadingOptions ? 'size-3 animate-spin' : 'size-3'} />
                刷新列表
              </Button>
            </div>
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              <FormField
                label="目标用户"
                required
              >
                <Select
                  value={selectedUserKey}
                  onValueChange={(v) => v != null && setSelectedUserKey(String(v))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择用户" />
                  </SelectTrigger>
                  <SelectContent>
                    {userOptions.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField
                label="礼物"
                required
              >
                <Select
                  value={selectedGoodsId}
                  onValueChange={(v) => v != null && setSelectedGoodsId(String(v))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择礼物" />
                  </SelectTrigger>
                  <SelectContent>
                    {effectiveGoods.map((g) => (
                      <SelectItem
                        key={g.id}
                        value={String(g.id)}
                      >
                        {g.name} (#{g.id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField
                label="兑换数量"
                required
              >
                <NumberField
                  min={1}
                  value={eligCount}
                  onValueChange={(v) => setEligCount(v ?? 1)}
                />
              </FormField>

              <div className="flex justify-end pt-1">
                <Button
                  variant="brand"
                  disabled={checkingElig || !selectedUserKey || !selectedGoodsId}
                  onClick={() => void checkEligibility()}
                >
                  {checkingElig ? '查询中...' : '查询资格'}
                </Button>
              </div>

              {eligResult && (
                <Alert variant={eligResult.eligible ? 'default' : 'destructive'}>
                  <AlertTitle>{eligResult.eligible ? '可兑换' : '不可兑换'}</AlertTitle>
                  <AlertDescription className="space-y-2">
                    {!eligResult.eligible && <div>原因: {eligResult.reason || '未知原因'}</div>}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Badge variant={eligResult.canFreeBuy ? 'success' : 'secondary'}>
                        {eligResult.canFreeBuy ? '可免费兑换' : '非免费兑换'}
                      </Badge>
                      <Badge variant="outline">当前积分: {eligResult.userPoint}</Badge>
                      <Badge variant="outline">已兑换: {eligResult.purchasedCount}</Badge>
                      <Badge variant="warning">需积分: {eligResult.needPoint}</Badge>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
