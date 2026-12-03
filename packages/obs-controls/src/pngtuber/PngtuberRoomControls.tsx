import { Badge, Button, CopyButton, FormField, Input, toast } from '@vtsuru/ui'
import { LogIn, LogOut, Radio } from 'lucide-react'
import { useId, useState } from 'react'

import { buildObsSourceUrl } from '../useObsStoreSync'
import { createPngtuberRoom, parsePngtuberRoom, type PngtuberRoom } from './pngtuber-room'

export function PngtuberRoomControls({
  room,
  userId,
  channel,
  isDemoMode,
  join,
  leave,
}: {
  room: PngtuberRoom | undefined
  userId: string
  channel: string
  isDemoMode: boolean
  join: (room: PngtuberRoom, passcode: string) => Promise<void>
  leave: () => Promise<void>
}) {
  const id = useId()
  const [code, setCode] = useState('')
  const [passcode, setPasscode] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  async function connect(create: boolean) {
    const password = passcode.trim()
    const next = create
      ? await createPngtuberRoom(password, isDemoMode)
      : parsePngtuberRoom(code, password)
    await join(next, password)
    setPasscode('')
  }

  if (room) {
    const source = buildObsSourceUrl('pngtuber-collab', userId, channel, { room: room.code })
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge>当前房间：{room.code}</Badge>
        {room.hasPasscode && <Badge variant="secondary">已设口令</Badge>}
        {room.locked && <Badge variant="secondary">已锁定</Badge>}
        <CopyButton
          text={source}
          label="复制合台画布链接"
        />
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(leave)}
        >
          <LogOut /> 离开房间
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          label="房间码"
          htmlFor={`${id}-code`}
        >
          <Input
            id={`${id}-code`}
            value={code}
            placeholder="例如 ABC123"
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
        <FormField
          label="房间口令"
          htmlFor={`${id}-passcode`}
        >
          <Input
            id={`${id}-passcode`}
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
        </FormField>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !code.trim()}
          onClick={() => void run(() => connect(false))}
        >
          <LogIn /> 加入房间
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => connect(true))}
        >
          <Radio /> 创建联动房间
        </Button>
      </div>
    </div>
  )
}
