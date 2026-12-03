import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { fetchBiliRelationStats, type BiliRelationStats } from '../api/biliLiveApi'
import { desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'

const CACHE_KEY = 'client.fans_viewer.stat_cache'
const QUERY_KEY = [CACHE_KEY] as const
const TTL_MS = 7 * 24 * 60 * 60 * 1000

type StatsCache = Record<string, BiliRelationStats & { expireAt: number }>

async function readCache(): Promise<StatsCache> {
  const cache = await readPreviousDesktopKv<StatsCache>(CACHE_KEY)
  const now = Date.now()
  return Object.fromEntries(Object.entries(cache ?? {}).filter(([, entry]) => entry.expireAt > now))
}

export function useFollowerStats(demo: boolean) {
  const queryClient = useQueryClient()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const queryKey = demo ? [...QUERY_KEY, 'demo'] : QUERY_KEY
  const query = useQuery<StatsCache>({
    queryKey,
    queryFn: demo ? async () => ({}) : readCache,
    staleTime: Infinity,
  })
  const batch = useMutation({
    scope: { id: CACHE_KEY },
    mutationFn: async ({
      uids,
      request,
    }: {
      uids: readonly number[]
      request: AbortController
    }) => {
      try {
        let cache = queryClient.getQueryData<StatsCache>(queryKey) ?? {}
        const pending = uids.filter((uid) => (cache[uid]?.expireAt ?? 0) <= Date.now())
        for (const uid of pending) {
          if (request.signal.aborted) break
          const stats = demo
            ? { follower: uid % 100, following: 0 }
            : await fetchBiliRelationStats(uid)
          cache = { ...cache, [uid]: { ...stats, expireAt: Date.now() + TTL_MS } }
          if (!demo) await desktopKvSet(CACHE_KEY, cache)
          queryClient.setQueryData(queryKey, cache)
          // Keep a fixed interval between requests to the relation endpoint.
          if (!demo && uid !== pending.at(-1))
            await new Promise((resolve) => setTimeout(resolve, 350))
        }
      } finally {
        controller.current = null
      }
    },
  })
  function load(uids: readonly number[]) {
    if (controller.current) return
    const request = new AbortController()
    controller.current = request
    batch.mutate({ uids, request })
  }

  return { query, batch, load, stop: () => controller.current?.abort() }
}
