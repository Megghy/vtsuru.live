import type {
  ResponseUserBasicInfo,
  PostApiAccountBlackListAddBiliParams,
  PostApiAccountBlackListDeleteBiliParams,
  PostApiAccountBlackListDeleteParams,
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
  confirm,
  Empty,
  Input,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import { Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioPost } from '../../../auth/account'

export type SiteBlacklistUser = ResponseUserBasicInfo

/** 将 B 站数字 UID 编码为后端约定 OUId (与旧站 GuidUtils.numToGuid 对齐) */
function uidToOuid(uid: number): string {
  const hex = BigInt(uid).toString(16).padStart(16, '0')
  // 低 8 字节放前，高 8 字节置 0: 00000000-0000-0000-xxxx-xxxxxxxxxxxx
  return `00000000-0000-0000-${hex.slice(0, 4)}-${hex.slice(4, 16)}`
}

/** 判断是否为 UID 派生的 OUId 并还原可读展示 */
function formatOuidDisplay(ouid: string): string {
  const match = /^00000000-0000-0000-([0-9a-f]{4})-([0-9a-f]{12})$/i.exec(ouid.trim())
  if (match && match[1] && match[2]) {
    try {
      const num = BigInt(`0x${match[1]}${match[2]}`)
      if (num > 0n) return `UID ${num.toString()}`
    } catch {
      return ouid
    }
  }
  if (/^\d+$/.test(ouid.trim())) {
    return `UID ${ouid.trim()}`
  }
  return ouid
}

export function BlacklistTab({
  isDemoMode,
  biliBlackList,
  siteBlackList,
  onBiliBlackListChange,
  onSiteBlackListChange,
}: {
  isDemoMode: boolean
  biliBlackList: Record<string, string>
  siteBlackList: SiteBlacklistUser[]
  onBiliBlackListChange: (next: Record<string, string>) => void
  onSiteBlackListChange: (next: SiteBlacklistUser[]) => void
}) {
  const [uidInput, setUidInput] = useState('')
  const [nameInput, setNameInput] = useState('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [selectedOuids, setSelectedOuids] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const biliEntries = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    return Object.entries(biliBlackList)
      .map(([ouid, name]) => ({
        ouid,
        name: name || ouid,
        displayId: formatOuidDisplay(ouid),
      }))
      .filter((entry) => {
        if (!kw) return true
        return (
          entry.name.toLowerCase().includes(kw) ||
          entry.ouid.toLowerCase().includes(kw) ||
          entry.displayId.toLowerCase().includes(kw)
        )
      })
  }, [biliBlackList, searchKeyword])

  const filteredSiteList = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    if (!kw) return siteBlackList
    return siteBlackList.filter(
      (item) => item.name.toLowerCase().includes(kw) || String(item.id).includes(kw),
    )
  }, [siteBlackList, searchKeyword])

  const allBiliSelected =
    biliEntries.length > 0 && biliEntries.every((item) => selectedOuids.includes(item.ouid))

  const toggleSelectAllBili = (checked: boolean) => {
    if (checked) {
      setSelectedOuids(biliEntries.map((e) => e.ouid))
    } else {
      setSelectedOuids([])
    }
  }

  const toggleSelectBili = (ouid: string, checked: boolean) => {
    setSelectedOuids((prev) =>
      checked ? (prev.includes(ouid) ? prev : [...prev, ouid]) : prev.filter((id) => id !== ouid),
    )
  }

  const handleAddBili = async () => {
    const rawUid = uidInput.trim()
    if (!rawUid) {
      toast.warning('请输入 B 站 UID')
      return
    }
    const parsedUid = Number(rawUid)
    if (!Number.isInteger(parsedUid) || parsedUid <= 0) {
      toast.warning('请输入有效的正整数 B 站 UID')
      return
    }
    const ouid = uidToOuid(parsedUid)
    const displayName = nameInput.trim() || String(parsedUid)
    if (Object.hasOwn(biliBlackList, ouid)) {
      toast.warning('该用户已在 B 站黑名单中')
      return
    }

    setIsSubmitting(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/black-list/add-bili', undefined, {
          params: { id: ouid, name: displayName } satisfies PostApiAccountBlackListAddBiliParams,
        })
      }
      onBiliBlackListChange({ ...biliBlackList, [ouid]: displayName })
      setUidInput('')
      setNameInput('')
      toast.success(`已将 ${displayName} 加入 B 站黑名单`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRemoveBili = async (ouid: string, displayName: string) => {
    const ok = await confirm({
      title: `移出 B 站黑名单？`,
      description: `移出「${displayName} (${formatOuidDisplay(ouid)})」后，该观众将恢复参与弹幕点播、排队等互动。`,
      confirmText: '确认移出',
      destructive: true,
    })
    if (!ok) return

    setIsSubmitting(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/black-list/delete-bili', undefined, {
          params: { id: ouid } satisfies PostApiAccountBlackListDeleteBiliParams,
        })
      }
      const next = { ...biliBlackList }
      delete next[ouid]
      onBiliBlackListChange(next)
      setSelectedOuids((prev) => prev.filter((id) => id !== ouid))
      toast.success('已移出 B 站黑名单')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移出失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleBatchRemoveBili = async () => {
    if (selectedOuids.length === 0) return
    const ok = await confirm({
      title: `批量移出 ${selectedOuids.length} 条 B 站黑名单？`,
      description: '移出后这些账号将恢复直播间弹幕点歌与排队权限。',
      confirmText: '确认清理',
      destructive: true,
    })
    if (!ok) return

    setIsSubmitting(true)
    try {
      const next = { ...biliBlackList }
      if (!isDemoMode) {
        await Promise.all(
          selectedOuids.map((ouid) =>
            studioPost('/api/account/black-list/delete-bili', undefined, {
              params: { id: ouid } satisfies PostApiAccountBlackListDeleteBiliParams,
            }),
          ),
        )
      }
      for (const ouid of selectedOuids) {
        delete next[ouid]
      }
      onBiliBlackListChange(next)
      setSelectedOuids([])
      toast.success(`已批量移出 ${selectedOuids.length} 条记录`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量清理失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRemoveSiteUser = async (user: SiteBlacklistUser) => {
    const ok = await confirm({
      title: `移出站内黑名单（${user.name}）？`,
      description: '移出后该注册用户将恢复提问箱等站内互动权限。',
      confirmText: '确认移出',
      destructive: true,
    })
    if (!ok) return

    setIsSubmitting(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/black-list/delete', undefined, {
          params: { id: user.id } satisfies PostApiAccountBlackListDeleteParams,
        })
      }
      onSiteBlackListChange(siteBlackList.filter((item) => item.id !== user.id))
      toast.success(`已移出 ${user.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移出失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-3">
      <Alert className="border-border bg-muted/30">
        <AlertDescription className="text-muted-foreground">
          B
          站黑名单用于屏蔽直播间弹幕点播与排队互动；站内黑名单用于限制本站注册用户向提问箱等模块投递。
        </AlertDescription>
      </Alert>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="搜索黑名单昵称或 UID..."
            className="pl-8"
          />
        </div>
        {selectedOuids.length > 0 ? (
          <Button
            variant="destructive"
            size="xs"
            disabled={isSubmitting}
            onClick={() => void handleBatchRemoveBili()}
          >
            <Trash2 />
            批量移出 ({selectedOuids.length})
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <CardTitle className="text-xs font-semibold">B 站黑名单</CardTitle>
            <Badge variant="secondary">{Object.keys(biliBlackList).length}</Badge>
          </div>
          {biliEntries.length > 0 ? (
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
              <Checkbox
                checked={allBiliSelected}
                onCheckedChange={(checked) => toggleSelectAllBili(Boolean(checked))}
              />
              <span>全选当前</span>
            </label>
          ) : null}
        </CardHeader>
        <CardContent className="p-3.5 pt-2 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              value={uidInput}
              onChange={(e) => setUidInput(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="输入 B 站 UID"
              className="w-40 font-mono"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAddBili()
              }}
            />
            <Input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="备注名称（选填）"
              className="w-48"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAddBili()
              }}
            />
            <Button
              variant="brand"
              disabled={isSubmitting || !uidInput.trim()}
              onClick={() => void handleAddBili()}
            >
              <Plus />
              添加
            </Button>
          </div>

          {biliEntries.length === 0 ? (
            <Empty
              title="暂无 B 站黑名单"
              description={searchKeyword ? '没有匹配搜索条件的记录。' : '尚未屏蔽任何 B 站观众。'}
            />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {biliEntries.map((item) => {
                const checked = selectedOuids.includes(item.ouid)
                return (
                  <div
                    key={item.ouid}
                    className="flex-between gap-2 px-3 py-2 text-xs hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(val) => toggleSelectBili(item.ouid, Boolean(val))}
                        aria-label={`选择 ${item.name}`}
                      />
                      <span className="font-medium text-foreground truncate">{item.name}</span>
                      <code className="px-1.5 py-0.5 rounded bg-muted text-[11px] text-muted-foreground font-mono shrink-0">
                        {item.displayId}
                      </code>
                    </div>
                    <SimpleTooltip content="移出黑名单">
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        disabled={isSubmitting}
                        aria-label={`移出 ${item.name}`}
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => void handleRemoveBili(item.ouid, item.name)}
                      >
                        <Trash2 />
                      </Button>
                    </SimpleTooltip>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <CardTitle className="text-xs font-semibold">站内黑名单</CardTitle>
            <Badge variant="secondary">{siteBlackList.length}</Badge>
          </div>
          <span className="text-[11px] text-muted-foreground">
            站内用户在提问箱等页面屏蔽后将显示于此
          </span>
        </CardHeader>
        <CardContent className="p-3.5 pt-2">
          {filteredSiteList.length === 0 ? (
            <Empty
              title="暂无站内黑名单"
              description={searchKeyword ? '没有匹配搜索条件的记录。' : '尚未屏蔽任何站内用户。'}
            />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {filteredSiteList.map((user) => (
                <div
                  key={user.id}
                  className="flex-between gap-2 px-3 py-2 text-xs hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-foreground truncate">{user.name}</span>
                    <code className="px-1.5 py-0.5 rounded bg-muted text-[11px] text-muted-foreground font-mono">
                      #{user.id}
                    </code>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={isSubmitting}
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => void handleRemoveSiteUser(user)}
                  >
                    移出
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
