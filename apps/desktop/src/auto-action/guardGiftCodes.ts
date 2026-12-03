import type { TriggerConfig } from './types'

export function pickGuardCode(config: TriggerConfig, level: number) {
  const groups = config.giftCodes ?? []
  const group =
    groups.find((entry) => entry.level === level && entry.codes.length) ??
    groups.find((entry) => entry.level === 0 && entry.codes.length)
  if (!group) return undefined
  return { level: group.level, code: group.codes[Math.floor(Math.random() * group.codes.length)]! }
}

const pending = new Map<string, Promise<unknown>>()

export async function sequenceGuardCode<T>(workflowId: string, task: () => Promise<T>) {
  const previous = pending.get(workflowId) ?? Promise.resolve()
  const current = previous.then(task, task)
  pending.set(workflowId, current)
  try {
    return await current
  } finally {
    if (pending.get(workflowId) === current) pending.delete(workflowId)
  }
}
