export interface VtsParamSlot {
  id: string
  name: string
  parameterId: string
  min: number
  max: number
  step: number
  weight: number
  value: number
  defaultValue?: number
  mode?: 'add' | 'set'
  hold: boolean
}

export function createVtsParamSlot(name: string, min = 0, max = 1, value = 0): VtsParamSlot {
  return {
    id: crypto.randomUUID(),
    name,
    parameterId: name,
    min,
    max,
    step: 0.01,
    weight: 1,
    value,
    defaultValue: value,
    mode: 'add',
    hold: false,
  }
}

export const defaultVtsParamSlots = ['Blush', 'Pale', 'Body_Y', 'EyeOpen', 'MouthOpen'].map(
  (name) => ({
    ...createVtsParamSlot(name, name === 'Body_Y' ? -1 : 0),
    id: `slot-${name.toLowerCase().replace('_', '')}`,
  }),
)

export function inactiveVtsParamSlots(slots: VtsParamSlot[]) {
  return slots.map((slot) => ({ ...slot, hold: false }))
}

type Inject = (
  values: { id: string; value: number; weight: number }[],
  mode: 'add' | 'set',
) => Promise<{ ok: boolean; message?: string }>

export async function injectVtsParamSlots(
  slots: VtsParamSlot[],
  inject: Inject,
  signal?: AbortSignal,
) {
  const byParameter = new Map(slots.map((slot) => [slot.parameterId, slot]))
  const groups = Map.groupBy(byParameter.values(), (slot) => slot.mode ?? 'add')
  // VTS accepts only one injection mode per request; do not overlap requests.
  for (const [mode, group] of groups) {
    if (signal?.aborted) return
    // eslint-disable-next-line no-await-in-loop
    const result = await inject(
      group.map(({ parameterId, value, weight }) => ({ id: parameterId, value, weight })),
      mode,
    )
    if (!result.ok) throw new Error(result.message)
  }
}
