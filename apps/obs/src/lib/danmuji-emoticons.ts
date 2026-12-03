import { unwrapOk } from '@vtsuru/api'
import { getApiAccountSelf } from '@vtsuru/api/generated/account'
import { getApiBiliRoomEmoticons } from '@vtsuru/api/generated/bili'
import { getApiUserInfo } from '@vtsuru/api/generated/user'
import { getApiVtsuruBlivechatEmoticon } from '@vtsuru/api/generated/vtsuru'
import type { DanmakuEmoteInfo } from '@vtsuru/danmaku'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { useEffect, useMemo, useState } from 'react'

interface TextEmoticon {
  keyword: string
  url: string
}

const emptyEmoticons: readonly TextEmoticon[] = []

async function fetchRoomEmoticons(id: string, token: string, signal: AbortSignal) {
  const account = id
    ? unwrapOk(await getApiUserInfo({ id }, { signal }))
    : unwrapOk(await getApiAccountSelf({ headers: { Authorization: `Bearer ${token}` }, signal }))
  const roomId = account.biliRoomId
  if (!roomId || roomId < 1) return emptyEmoticons

  const { room } = unwrapOk(await getApiBiliRoomEmoticons({ roomId }, { signal }))
  return Object.entries(room).map(([keyword, url]) => ({ keyword, url }))
}

export function useDanmujiEmoticons(
  custom: readonly TextEmoticon[] | undefined,
  id: string,
  token: string,
  demo: boolean,
): ReadonlyMap<string, DanmakuEmoteInfo> {
  const [official, setOfficial] = useState(emptyEmoticons)
  const [room, setRoom] = useState<{ identity: string; items: readonly TextEmoticon[] }>()
  const identity = demo ? '' : id ? `user:${id}` : token

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void getApiVtsuruBlivechatEmoticon({ signal })
      .then(unwrapOk)
      .then((items) => {
        if (!signal.aborted) setOfficial(items ?? emptyEmoticons)
      })
      .catch(() => {
        // The dictionary is optional; plain text must still render.
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!identity) return
    const controller = new AbortController()
    const { signal } = controller
    void fetchRoomEmoticons(id, token, signal)
      .then((items) => {
        if (!signal.aborted) setRoom({ identity, items })
      })
      .catch(() => {
        // Room lookup failure must not suppress official or custom emotes.
      })
    return () => controller.abort()
  }, [id, identity, token])

  const roomEmoticons = room?.identity === identity ? room.items : emptyEmoticons
  return useMemo(() => {
    const map = new Map<string, DanmakuEmoteInfo>()
    for (const { keyword, url } of [...(custom ?? emptyEmoticons), ...official, ...roomEmoticons]) {
      if (keyword && isSafeHttpUrl(url)) map.set(keyword, { id: keyword, url })
    }
    return map
  }, [custom, official, roomEmoticons])
}
