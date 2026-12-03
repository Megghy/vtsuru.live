export type QueueOrder = 'time' | 'guard' | 'price' | 'medal'

export interface QueueOrderFields {
  createdAt: number
  guardLevel?: number
  price?: number | null
  medalLevel?: number
  wearingMedal?: boolean
  priorityLevel?: number
  sortOrder?: number | null
  isPinned?: boolean
}

function compareRule(a: QueueOrderFields, b: QueueOrderFields, order: QueueOrder): number {
  let difference = 0
  switch (order) {
    case 'guard':
      difference = (a.guardLevel || 4) - (b.guardLevel || 4)
      break
    case 'price':
      difference = (b.price ?? 0) - (a.price ?? 0)
      break
    case 'medal':
      difference = Number(Boolean(b.wearingMedal)) - Number(Boolean(a.wearingMedal)) ||
        (b.medalLevel ?? 0) - (a.medalLevel ?? 0)
      break
  }
  return difference || a.createdAt - b.createdAt
}

export function sortQueue<T>(
  items: readonly T[],
  order: QueueOrder,
  reverse: boolean,
  getFields: (item: T) => QueueOrderFields,
): T[] {
  return items.map((item) => ({ item, fields: getFields(item) })).sort(({ fields: a }, { fields: b }) => {
    const pinned = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))
    if (pinned) return pinned

    const orderA = a.sortOrder ?? Infinity
    const orderB = b.sortOrder ?? Infinity
    if (orderA !== orderB) return orderA - orderB

    const priority = (b.priorityLevel ?? 0) - (a.priorityLevel ?? 0)
    if (priority) return priority

    // Reversal changes the automatic policy, not manually positioned items.
    const byRule = compareRule(a, b, order)
    return reverse && a.sortOrder == null ? -byRule : byRule
  }).map(({ item }) => item)
}
