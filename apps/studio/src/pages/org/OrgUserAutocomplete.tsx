import { type ResponseUserAutocompleteInfo } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spin,
} from '@vtsuru/ui'
import { Check, ChevronsUpDown, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { searchUserAutocomplete } from './api'
import { withImageSize } from './types'

const DEMO_USERS: ResponseUserAutocompleteInfo[] = [
  {
    id: 10001,
    name: '星野璃音',
    biliUid: 38291044,
    isBiliAuthed: true,
    streamerName: '星野璃音Official',
  },
  {
    id: 10002,
    name: '白雾 Kirika',
    biliUid: 49201822,
    isBiliAuthed: true,
    streamerName: '白雾Kirika',
  },
  { id: 10003, name: '夜航船长', biliUid: 55102933, isBiliAuthed: false, streamerName: '夜航船长' },
  {
    id: 10010,
    name: '场控助理 A',
    biliUid: 61029384,
    isBiliAuthed: true,
    streamerName: '场控助理A',
  },
]

interface OrgUserAutocompleteProps {
  value: number | null
  onChange: (userId: number | null, user?: ResponseUserAutocompleteInfo | null) => void
  placeholder?: string
}

export function OrgUserAutocomplete({
  value,
  onChange,
  placeholder = '输入用户名或 B 站 UID 搜索',
}: OrgUserAutocompleteProps) {
  const isDemoMode = useAccountDemoMode()
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<ResponseUserAutocompleteInfo[]>([])
  const [selectedUser, setSelectedUser] = useState<ResponseUserAutocompleteInfo | null>(null)

  useEffect(() => {
    if (!open) return
    const q = keyword.trim()
    if (!q) {
      return
    }
    if (isDemoMode) {
      const lower = q.toLowerCase()
      const matched = DEMO_USERS.filter(
        (u) =>
          (u.name ?? '').toLowerCase().includes(lower) ||
          (u.streamerName ?? '').toLowerCase().includes(lower) ||
          String(u.id).includes(lower) ||
          String(u.biliUid ?? '').includes(lower),
      )
      const timer = window.setTimeout(() => setItems(matched), 80)
      return () => window.clearTimeout(timer)
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await searchUserAutocomplete(q)
        if (!cancelled) {
          setItems(Array.isArray(res) ? res : [])
        }
      } catch {
        if (!cancelled) setItems([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isDemoMode, keyword, open])

  const displayItems = keyword.trim() ? items : isDemoMode ? DEMO_USERS : []

  return (
    <div className="flex items-center gap-1.5">
      <Popover
        open={open}
        onOpenChange={setOpen}
      >
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className="w-full justify-between font-normal"
            >
              <span className="truncate text-left">
                {value
                  ? selectedUser
                    ? `${selectedUser.name || selectedUser.streamerName || `UID ${value}`} (ID: ${value})`
                    : `已选用户 ID: ${value}`
                  : placeholder}
              </span>
              <ChevronsUpDown className="size-3.5 text-muted-foreground shrink-0" />
            </Button>
          }
        />
        <PopoverContent className="w-72 p-2 space-y-2">
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="输入用户名 / B站UID..."
              className="pl-8"
            />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1">
            {loading ? (
              <div className="py-5 flex-center">
                <Spin />
              </div>
            ) : displayItems.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                {keyword.trim() ? '未找到匹配用户' : '输入关键词搜索站内用户'}
              </div>
            ) : (
              displayItems.map((user) => {
                const isSelected = value === user.id
                return (
                  <Button
                    key={user.id}
                    type="button"
                    variant={isSelected ? 'secondary' : 'ghost'}
                    className="w-full justify-start gap-2 h-auto py-1.5 px-2"
                    onClick={() => {
                      setSelectedUser(user)
                      onChange(user.id, user)
                      setOpen(false)
                    }}
                  >
                    <Avatar className="size-6 shrink-0">
                      <AvatarImage src={withImageSize(user.faceUrl, '@48w')} />
                      <AvatarFallback>{(user.name ?? 'U').slice(0, 1)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="text-xs font-medium truncate">
                        {user.name || user.streamerName || `UID ${user.id}`}
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono truncate">
                        ID: {user.id}
                        {user.biliUid ? ` · B站: ${user.biliUid}` : ''}
                      </div>
                    </div>
                    {isSelected ? <Check className="size-3.5 text-primary shrink-0" /> : null}
                  </Button>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="清除选择"
          onClick={() => {
            setSelectedUser(null)
            onChange(null, null)
          }}
        >
          <X className="size-3.5" />
        </Button>
      ) : null}
    </div>
  )
}
