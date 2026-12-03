import { desktopKvGet, desktopKvRemove, desktopKvSet } from '../tauri/storage'
import { inactiveVtsParamSlots } from './vtsParamSlots'
import type { VtsStoreState } from './vtsStore'

export const profileFields = {
  hotkeyCustomizations: 'vts.hotkeyCustom',
  paramSlots: 'vts.paramSlots',
  presets: 'vts.presets',
  macros: 'vts.macros',
  accessories: 'vts.accessories',
  pranks: 'vts.pranks',
  deckTiles: 'vts.deck',
  obsLink: 'vts.obsLink',
  panic: 'vts.panic',
} as const

export const profilesKey = 'vts.react.profiles'
export const currentProfileKey = 'vts.currentProfileId'

type VtsProfileData = Pick<VtsStoreState, keyof typeof profileFields>

export type VtsProfile = {
  id: string
  name: string
  modelId?: string
  modelName?: string
  autoApplyOnModelLoad: boolean
  data: VtsProfileData
}

export function snapshotVtsProfile(state: VtsProfileData): VtsProfileData {
  const {
    hotkeyCustomizations,
    paramSlots,
    presets,
    macros,
    accessories,
    pranks,
    deckTiles,
    obsLink,
    panic,
  } = state
  return {
    hotkeyCustomizations,
    paramSlots: inactiveVtsParamSlots(paramSlots),
    presets,
    macros,
    accessories,
    pranks,
    deckTiles,
    obsLink,
    panic,
  }
}

export function findVtsProfile(profiles: VtsProfile[], id: string): VtsProfile {
  const profile = profiles.find((item) => item.id === id)
  if (!profile) throw new Error('配置方案不存在')
  return profile
}

export async function persistVtsProfileSelection(profile: VtsProfile) {
  const fields = Object.entries(profileFields) as Array<[keyof VtsProfileData, string]>
  const entries = fields.map(([field, key]) => ({ key, value: profile.data[field] }))
  const updates = [...entries, { key: currentProfileKey, value: profile.id }]
  const previous = await Promise.all(updates.map(({ key }) => desktopKvGet(key)))
  const results = await Promise.allSettled(
    updates.map(({ key, value }) => desktopKvSet(key, value)),
  )
  const failure = results.find((result) => result.status === 'rejected')
  if (!failure) return

  const rollback = await Promise.allSettled(
    updates.map(({ key }, index) => {
      const value = previous[index]
      return value == null ? desktopKvRemove(key) : desktopKvSet(key, value)
    }),
  )
  const rollbackFailure = rollback.find((result) => result.status === 'rejected')
  if (rollbackFailure)
    throw new AggregateError(
      [failure.reason, rollbackFailure.reason],
      '应用方案失败，且未能恢复原配置',
    )
  throw new Error('应用方案失败，已恢复原配置', { cause: failure.reason })
}

export function uniqueVtsProfileName(profiles: VtsProfile[], name: string) {
  const names = new Set(profiles.map((profile) => profile.name))
  let unique = name
  let suffix = 2
  while (names.has(unique)) unique = `${name} (${suffix++})`
  return unique
}
