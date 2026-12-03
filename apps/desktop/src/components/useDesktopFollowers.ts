import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { fetchBiliFollowers, type BiliFollowerItem } from '../api/biliLiveApi'

const PAGE_SIZE = 50
const MAX_PAGES = 20
const demoFollowers: BiliFollowerItem[] = [
  { mid: 20001, uname: '草莓牛奶糖', face: '', sign: '天天开心', attribute: 6, mtime: 1796270400 },
  { mid: 20002, uname: '夜航星', face: '', sign: '', attribute: 0, mtime: 1796266800 },
  { mid: 20003, uname: '小满', face: '', sign: '', attribute: 2, mtime: 1796263200 },
]

export function useDesktopFollowers({
  cookie,
  mid,
  demo,
  accountId,
}: {
  cookie: string
  mid: number
  demo: boolean
  accountId?: string
}) {
  return useInfiniteQuery({
    queryKey: ['desktop-followers', mid, accountId, demo],
    enabled: demo || Boolean(cookie && mid),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      demo
        ? Promise.resolve({ list: demoFollowers, total: demoFollowers.length })
        : fetchBiliFollowers(cookie, mid, pageParam, PAGE_SIZE),
    getNextPageParam: (lastPage, pages, lastPageParam) => {
      const loaded = pages.reduce((count, page) => count + page.list.length, 0)
      if (
        lastPageParam < MAX_PAGES &&
        lastPage.list.length === PAGE_SIZE &&
        loaded < lastPage.total
      ) {
        return lastPageParam + 1
      }
    },
  })
}

export function useLoadAllFollowers(query: ReturnType<typeof useDesktopFollowers>) {
  const controller = useRef<AbortController | null>(null)
  const [running, setRunning] = useState(false)
  useEffect(() => () => controller.current?.abort(), [])

  async function loadAll() {
    if (controller.current || query.isFetching || !query.hasNextPage) return
    const request = new AbortController()
    controller.current = request
    setRunning(true)
    try {
      while (!request.signal.aborted) {
        const result = await query.fetchNextPage({ cancelRefetch: false })
        if (result.isError || !result.hasNextPage) break
        // Follow the existing client's interval between Bilibili list requests.
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    } finally {
      controller.current = null
      setRunning(false)
    }
  }

  return { running, loadAll, stop: () => controller.current?.abort() }
}
