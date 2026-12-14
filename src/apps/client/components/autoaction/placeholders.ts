import { getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { TriggerType } from '@/apps/client/store/autoAction/types'

export interface Placeholder {
  name: string
  description: string
  category?: string
}

export type PlaceholderItem = Placeholder

export function getPlaceholdersForTrigger(triggerType: TriggerType): Placeholder[] {
  return getVariablesForTrigger(triggerType).map((v) => ({
    name: v.placeholder,
    description: v.label,
  }))
}

export const getMergedPlaceholders = getPlaceholdersForTrigger
