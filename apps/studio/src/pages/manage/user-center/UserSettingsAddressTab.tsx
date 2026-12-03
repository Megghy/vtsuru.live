import type {
  PostApiPointUserDeleteAddressParams,
  ShippingAddressInfo,
} from '@vtsuru/api/generated'
import { Button, Empty, Popconfirm, SurfaceCard, toast } from '@vtsuru/ui'
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { AddressEditDialog } from './ShippingAddressPicker'
import { extractErrorMessage } from './userCenterApi'
import { AddressDisplay } from './UserCenterPrimitives'
import { createDemoAddresses } from './userDemoData'

export function UserSettingsAddressTab({ onOpenAgreement }: { onOpenAgreement: () => void }) {
  const { account, biliAuthRaw, isDemoMode, refreshBiliAuth } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoAddresses, setDemoAddresses] = useState<ShippingAddressInfo[]>(createDemoAddresses)
  const [addressDialogOpen, setAddressDialogOpen] = useState(false)
  const [editingAddress, setEditingAddress] = useState<ShippingAddressInfo | undefined>(undefined)
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null)

  const addresses = isDemoMode ? demoAddresses : (biliAuthRaw?.address ?? [])

  const handleDeleteAddress = async (addr: ShippingAddressInfo) => {
    if (!addr.id) {
      toast.error('该地址缺少标识，无法删除')
      return
    }
    setDeletingAddressId(addr.id)
    try {
      if (isDemoMode) {
        setDemoAddresses((prev) => prev.filter((item) => item.id !== addr.id))
        toast.success('收货地址已删除')
        return
      }
      await biliPost(
        '/api/point/user/delete-address',
        undefined,
        { params: { id: addr.id } satisfies PostApiPointUserDeleteAddressParams },
        hasStationSession,
      )
      await refreshBiliAuth()
      toast.success('收货地址已删除')
    } catch (err) {
      toast.error(`删除失败：${extractErrorMessage(err)}`)
    } finally {
      setDeletingAddressId(null)
    }
  }

  return (
    <>
      <SurfaceCard
        padding="md"
        className="space-y-4"
      >
        <div className="flex-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-brand-soft text-brand flex-center shrink-0">
              <MapPin className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">收货地址</h2>
              <span className="text-xs text-muted-foreground">
                共 {addresses.length} 个已保存地址
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={() => {
              setEditingAddress(undefined)
              setAddressDialogOpen(true)
            }}
          >
            <Plus className="size-3.5" />
            添加地址
          </Button>
        </div>

        {addresses.length === 0 ? (
          <Empty
            icon={<MapPin className="size-7" />}
            title="暂无收货地址"
            description="兑换或领取实物礼物时，可在此预先添加常用收件信息。"
            action={
              <Button
                variant="brand"
                onClick={() => {
                  setEditingAddress(undefined)
                  setAddressDialogOpen(true)
                }}
              >
                添加第一个地址
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {addresses.map((addr) => (
              <div
                key={addr.id ?? `${addr.name}-${addr.phone}`}
                className="p-3 rounded-lg border border-border/80 bg-background flex flex-col justify-between gap-2.5"
              >
                <AddressDisplay address={addr} />
                <div className="flex items-center justify-end gap-1 pt-2 border-t border-border/50">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setEditingAddress(addr)
                      setAddressDialogOpen(true)
                    }}
                  >
                    <Pencil className="size-3.5" />
                    编辑
                  </Button>
                  <Popconfirm
                    title="确认删除这个收货地址？"
                    confirmText="删除"
                    destructive
                    onConfirm={() => handleDeleteAddress(addr)}
                  >
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      disabled={deletingAddressId === addr.id}
                    >
                      <Trash2 className="size-3.5" />
                      删除
                    </Button>
                  </Popconfirm>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      <AddressEditDialog
        open={addressDialogOpen}
        onOpenChange={setAddressDialogOpen}
        initialAddress={editingAddress}
        onOpenAgreement={onOpenAgreement}
        onSaved={(saved) => {
          if (isDemoMode) {
            setDemoAddresses((prev) => {
              const idx = prev.findIndex((item) => item.id === saved.id)
              return idx >= 0 ? prev.map((item, i) => (i === idx ? saved : item)) : [...prev, saved]
            })
          }
        }}
      />
    </>
  )
}
