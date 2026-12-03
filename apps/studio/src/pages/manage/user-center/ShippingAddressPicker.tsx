import { useQuery } from '@tanstack/react-query'
import type { ShippingAddressInfo } from '@vtsuru/api/generated'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Plus, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage, loadAreaData } from './userCenterApi'
import { createDemoAddresses } from './userDemoData'

interface AddressDraft {
  id?: string | null
  province: string
  city: string
  district: string
  street: string
  address: string
  phone: string
  name: string
}

function createAddressDraft(address?: ShippingAddressInfo): AddressDraft {
  return {
    id: address?.id,
    province: address?.province ?? '',
    city: address?.city ?? '',
    district: address?.district ?? '',
    street: address?.street ?? '',
    address: address?.address ?? '',
    phone: address?.phone ? String(address.phone) : '',
    name: address?.name ?? '',
  }
}

function AddressEditDialogBody({
  initialAddress,
  onClose,
  onSaved,
  onOpenAgreement,
}: {
  initialAddress?: ShippingAddressInfo
  onClose: () => void
  onSaved: (saved: ShippingAddressInfo) => void
  onOpenAgreement?: () => void
}) {
  const { account, isDemoMode, refreshBiliAuth } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [draft, setDraft] = useState<AddressDraft>(() => createAddressDraft(initialAddress))
  const [agreed, setAgreed] = useState(false)
  const [saving, setSaving] = useState(false)

  const areaQuery = useQuery({
    queryKey: ['user-center', 'area-data'],
    queryFn: loadAreaData,
    staleTime: Number.POSITIVE_INFINITY,
  })

  const areaData = useMemo(() => areaQuery.data?.data ?? {}, [areaQuery.data])
  const provinceOptions = useMemo(() => Object.keys(areaData), [areaData])
  const cityOptions = useMemo(
    () => (draft.province ? Object.keys(areaData[draft.province] ?? {}) : []),
    [areaData, draft.province],
  )
  const districtOptions = useMemo(
    () =>
      draft.province && draft.city ? Object.keys(areaData[draft.province]?.[draft.city] ?? {}) : [],
    [areaData, draft.province, draft.city],
  )
  const streetOptions = useMemo(
    () =>
      draft.province && draft.city && draft.district
        ? (areaData[draft.province]?.[draft.city]?.[draft.district] ?? [])
        : [],
    [areaData, draft.province, draft.city, draft.district],
  )

  const handleSave = async () => {
    if (!draft.province || !draft.city || !draft.district) {
      toast.warning('请选择完整的省市区')
      return
    }
    if (!draft.address.trim()) {
      toast.warning('请输入详细地址')
      return
    }
    if (!draft.name.trim()) {
      toast.warning('请输入收件人姓名')
      return
    }
    const phoneNum = Number(draft.phone.trim())
    if (!draft.phone.trim() || !Number.isFinite(phoneNum) || phoneNum <= 0) {
      toast.warning('请输入有效的联系电话')
      return
    }
    if (!agreed) {
      toast.warning('请先确认信息真实有效并同意用户协议')
      return
    }

    const payload: ShippingAddressInfo = {
      ...(draft.id ? { id: draft.id } : {}),
      province: draft.province,
      city: draft.city,
      district: draft.district,
      street: draft.street,
      address: draft.address.trim(),
      phone: phoneNum,
      name: draft.name.trim(),
    }

    setSaving(true)
    try {
      if (isDemoMode) {
        const saved: ShippingAddressInfo = {
          ...payload,
          id: payload.id || `demo-addr-${Date.now()}`,
        }
        onSaved(saved)
        onClose()
        toast.success('收货地址已保存')
        return
      }

      const saved = await biliPost<ShippingAddressInfo>(
        '/api/point/user/update-address',
        payload satisfies ShippingAddressInfo,
        undefined,
        hasStationSession,
      )
      await refreshBiliAuth()
      onSaved(saved)
      onClose()
      toast.success('收货地址已保存')
    } catch (err) {
      toast.error(`保存失败：${extractErrorMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{draft.id ? '编辑收货地址' : '新增收货地址'}</DialogTitle>
      </DialogHeader>

      {areaQuery.isPending ? (
        <div className="py-10 flex-center">
          <Spin label="正在加载地区数据..." />
        </div>
      ) : (
        <div className="space-y-3 py-1 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <FormField
              label="省份"
              required
            >
              <Select
                value={draft.province}
                onValueChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    province: val ?? '',
                    city: '',
                    district: '',
                    street: '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择省份" />
                </SelectTrigger>
                <SelectContent>
                  {provinceOptions.map((opt) => (
                    <SelectItem
                      key={opt}
                      value={opt}
                    >
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="城市"
              required
            >
              <Select
                value={draft.city}
                disabled={!draft.province}
                onValueChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    city: val ?? '',
                    district: '',
                    street: '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择城市" />
                </SelectTrigger>
                <SelectContent>
                  {cityOptions.map((opt) => (
                    <SelectItem
                      key={opt}
                      value={opt}
                    >
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="区县"
              required
            >
              <Select
                value={draft.district}
                disabled={!draft.city}
                onValueChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    district: val ?? '',
                    street: '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择区县" />
                </SelectTrigger>
                <SelectContent>
                  {districtOptions.map((opt) => (
                    <SelectItem
                      key={opt}
                      value={opt}
                    >
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="街道（选填）">
              <Select
                value={draft.street}
                disabled={!draft.district}
                onValueChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    street: val ?? '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择街道" />
                </SelectTrigger>
                <SelectContent>
                  {streetOptions.map((opt) => (
                    <SelectItem
                      key={opt}
                      value={opt}
                    >
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField
            label="详细地址"
            required
          >
            <Textarea
              rows={2}
              value={draft.address}
              onChange={(e) => setDraft((prev) => ({ ...prev, address: e.target.value }))}
              placeholder="楼栋号、单元号、门牌号等"
              className="resize-none"
            />
          </FormField>

          <div className="grid grid-cols-2 gap-2.5">
            <FormField
              label="收件人"
              required
            >
              <Input
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="收件人姓名"
              />
            </FormField>

            <FormField
              label="联系电话"
              required
            >
              <Input
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="手机号"
                className="font-mono"
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
            <Checkbox
              checked={agreed}
              onCheckedChange={(v) => setAgreed(Boolean(v))}
            />
            <span className="text-xs text-foreground">
              我确认收件信息真实有效
              {onOpenAgreement ? (
                <>
                  ，并同意
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 ml-1 inline text-xs"
                    onClick={(e) => {
                      e.preventDefault()
                      onOpenAgreement()
                    }}
                  >
                    用户协议
                  </Button>
                </>
              ) : null}
            </span>
          </label>
        </div>
      )}

      <DialogFooter>
        <Button
          variant="outline"
          onClick={onClose}
        >
          取消
        </Button>
        <Button
          variant="brand"
          disabled={!agreed || saving || areaQuery.isPending}
          onClick={() => void handleSave()}
        >
          {saving ? '保存中...' : '保存地址'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function AddressEditDialog({
  open,
  onOpenChange,
  initialAddress,
  onSaved,
  onOpenAgreement,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialAddress?: ShippingAddressInfo
  onSaved: (saved: ShippingAddressInfo) => void
  onOpenAgreement?: () => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        {open ? (
          <AddressEditDialogBody
            key={initialAddress?.id ?? 'new'}
            initialAddress={initialAddress}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
            onOpenAgreement={onOpenAgreement}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function ShippingAddressPicker({
  value,
  onChange,
}: {
  value?: ShippingAddressInfo
  onChange: (next: ShippingAddressInfo | undefined) => void
}) {
  const { biliAuthRaw, isDemoMode, refreshBiliAuth } = useAccount()
  const [demoAddresses, setDemoAddresses] = useState<ShippingAddressInfo[]>(createDemoAddresses)
  const [addOpen, setAddOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const addressList = isDemoMode ? demoAddresses : (biliAuthRaw?.address ?? [])

  const handleRefresh = async () => {
    if (isDemoMode) {
      toast.success('已刷新地址列表')
      return
    }
    setRefreshing(true)
    try {
      await refreshBiliAuth()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Select
          value={value?.id ?? ''}
          onValueChange={(val) => {
            const found = addressList.find((item) => item.id === val)
            onChange(found)
          }}
        >
          <SelectTrigger className="flex-1 min-w-0">
            <SelectValue
              placeholder={addressList.length > 0 ? '请选择收货地址' : '暂无地址，请点击右侧新增'}
            />
          </SelectTrigger>
          <SelectContent>
            {addressList.map((addr) => (
              <SelectItem
                key={addr.id ?? `${addr.name}-${addr.phone}`}
                value={addr.id ?? ''}
              >
                {addr.name} ({addr.phone}) · {addr.province}
                {addr.city}
                {addr.district}
                {addr.address}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <SimpleTooltip content="新增收货地址">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="新增收货地址"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="size-3.5" />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip content="刷新地址列表">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="刷新地址列表"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>
        </SimpleTooltip>
      </div>

      <AddressEditDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSaved={(saved) => {
          if (isDemoMode) {
            setDemoAddresses((prev) => [...prev, saved])
          }
          onChange(saved)
        }}
      />
    </>
  )
}
