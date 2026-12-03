import type { ResponseQAInfo } from '@vtsuru/api/generated'

interface QuestionThread<T> {
  root: T
  followUps: T[]
}

type ThreadEntry = Pick<ResponseQAInfo, 'id' | 'threadRootId' | 'sendAt'>

export function groupQuestionThreads<T extends ThreadEntry>(
  list: readonly T[],
): QuestionThread<T>[] {
  const ids = new Set(list.map((q) => q.id))
  const followUpsMap = new Map<number, T[]>()
  for (const item of list) {
    if (item.threadRootId && ids.has(item.threadRootId)) {
      const existing = followUpsMap.get(item.threadRootId) ?? []
      existing.push(item)
      followUpsMap.set(item.threadRootId, existing)
    }
  }
  return list
    .filter((q) => !q.threadRootId || !ids.has(q.threadRootId))
    .map((root) => ({
      root,
      followUps: (followUpsMap.get(root.id) ?? []).toSorted((a, b) => a.sendAt - b.sendAt),
    }))
}
